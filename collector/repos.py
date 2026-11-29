"""My own projects: for each repository named in config.json, its commits, releases, and the issues and
pull requests other people opened there.

Its own file because these are not contributions: they are the owner's repositories, read the way
craft-watch reads its apps (commits, releases, pull requests and issues per repository), so they keep
their own shape and go into the data file as their own list, `projects`. Only the repositories listed
in config.json ("my_projects") are read - nothing appears until the owner adds it.
"""
import re

from .github import API, token
from .http import HttpError, request_json

COMMITS = 100   # newest commits per repository on its default branch
RELEASES = 30
OTHERS = 30     # newest issues and pull requests per repository

FIELDS = """
  nameWithOwner url description createdAt pushedAt stargazerCount forkCount isArchived
  primaryLanguage { name } licenseInfo { spdxId }
  defaultBranchRef { target { ... on Commit { history(first: %d) { totalCount
    nodes { oid committedDate messageHeadline url author { user { login } } statusCheckRollup { state } } } } } }
  releases(first: %d, orderBy: {field: CREATED_AT, direction: DESC}) { totalCount
    nodes { tagName name publishedAt url isPrerelease isDraft } }
  issues(first: %d, orderBy: {field: UPDATED_AT, direction: DESC}) { totalCount
    nodes { number title url state createdAt closedAt author { login } } }
  pullRequests(first: %d, orderBy: {field: UPDATED_AT, direction: DESC}) { totalCount
    nodes { number title url state createdAt mergedAt closedAt author { login } } }
""" % (COMMITS, RELEASES, OTHERS, OTHERS)


def split(full, owner):
    """'name' or 'owner/name' -> (owner, name); names are checked, as they go into the query."""
    o, _, n = full.rpartition("/")
    o = o or owner
    for part in (o, n):
        if not re.fullmatch(r"[A-Za-z0-9_.-]+", part):
            raise ValueError(f"not a repository name: {full!r}")
    return o, n


def query(repos, owner):
    parts = [f'r{k}: repository(owner: "{o}", name: "{n}") {{ {FIELDS} }}' for k, (o, n) in
             enumerate(split(r, owner) for r in repos)]
    return "query { rateLimit { remaining } %s }" % "\n".join(parts)


def _others(nodes, kind, login):
    out = []
    for n in nodes:
        who = (n.get("author") or {}).get("login")
        state = n["state"].lower()
        out.append({"kind": kind, "number": n["number"], "title": n["title"], "url": n["url"],
                    "state": "merged" if state == "merged" else "open" if state == "open" else "closed",
                    "created_at": n["createdAt"], "merged_at": n.get("mergedAt"), "closed_at": n.get("closedAt"),
                    "author": who, "mine": who == login})
    return out


def project(r, login):
    """One repository as the page reads it."""
    history = ((r.get("defaultBranchRef") or {}).get("target") or {}).get("history") or {"totalCount": 0, "nodes": []}
    return {
        "repo": r["nameWithOwner"], "name": r["nameWithOwner"].split("/")[1], "url": r["url"],
        "description": r.get("description"), "language": (r.get("primaryLanguage") or {}).get("name"),
        "licence": (r.get("licenseInfo") or {}).get("spdxId"), "stars": r["stargazerCount"], "forks": r["forkCount"],
        "archived": r["isArchived"], "created_at": r["createdAt"], "pushed_at": r["pushedAt"],
        "commits_total": history["totalCount"],
        "commits": [{"sha": c["oid"][:12], "t": c["committedDate"], "title": c["messageHeadline"], "url": c["url"],
                     "author": ((c.get("author") or {}).get("user") or {}).get("login"),
                     "checks": (c.get("statusCheckRollup") or {}).get("state")} for c in history["nodes"]],
        "releases_total": r["releases"]["totalCount"],
        "releases": [{"tag": x["tagName"], "name": x["name"], "published_at": x["publishedAt"], "url": x["url"],
                      "prerelease": x["isPrerelease"]} for x in r["releases"]["nodes"] if not x["isDraft"] and x["publishedAt"]],
        "issues_total": r["issues"]["totalCount"], "pulls_total": r["pullRequests"]["totalCount"],
        "others": _others(r["issues"]["nodes"], "issue", login) + _others(r["pullRequests"]["nodes"], "pull_request", login),
    }


def collect(login, repos, post=request_json):
    """The listed repositories. Returns (projects, note). A repository GitHub does not know is an error."""
    if not repos:
        return [], "no repositories listed"
    reply = post(API, {"query": query(repos, login)}, {"Authorization": f"bearer {token()}"})
    if reply.get("errors"):
        raise HttpError("GitHub GraphQL: " + "; ".join(e.get("message", "?") for e in reply["errors"]))
    data = reply["data"]
    found = [project(data[f"r{k}"], login) for k in range(len(repos)) if data.get(f"r{k}")]
    if len(found) != len(repos):
        raise HttpError(f"only {len(found)} of {len(repos)} listed repositories were found")
    return found, f"{len(found)} projects; GraphQL rate limit left: {data['rateLimit']['remaining']}"
