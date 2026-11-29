"""My own projects: for each repository named in config.json, its commits, releases, and the issues and
pull requests other people opened there.

Its own file because these are not contributions: they are the owner's repositories, read the way
craft-watch reads its apps (commits, releases, pull requests and issues per repository), so they keep
their own shape and go into the data file as their own list, `projects`. Only the repositories listed
in config.json ("my_projects") are read - nothing appears until the owner adds it.

Also read, as craft-watch reads them for its apps: each release's files with GitHub's SHA-256 (for the
download checker), the security advisories the repository published, the OpenSSF Scorecard score when
there is one, and whether a commit message carries an AI "Co-authored-by" line (the message itself is
not kept). A project with no advisory or score says so; nothing is guessed.
"""
import re

from urllib.parse import quote

from .github import API, token
from .http import HttpError, request_json

COMMITS = 100   # newest commits per repository on its default branch
RELEASES = 30
OTHERS = 30     # newest issues and pull requests per repository
SCORECARD = "https://api.securityscorecards.dev/projects/github.com/{}"
ADVISORIES = "https://api.github.com/repos/{}/security-advisories?state=published&per_page=100"
# craft-watch's rule (scripts/collect.mjs AI_COAUTHOR, MIT): a Co-authored-by line naming an AI tool.
AI_COAUTHOR = re.compile(r"^Co-authored-by:.*\b(claude|copilot|cursor|codex|gemini|chatgpt|openai|anthropic)\b", re.I | re.M)

FIELDS = """
  nameWithOwner url description createdAt pushedAt stargazerCount forkCount isArchived
  primaryLanguage { name } licenseInfo { spdxId }
  defaultBranchRef { target { ... on Commit { history(first: %d) { totalCount
    nodes { oid committedDate messageHeadline message url author { user { login } } statusCheckRollup { state } } } } } }
  releases(first: %d, orderBy: {field: CREATED_AT, direction: DESC}) { totalCount
    nodes { tagName name publishedAt url isPrerelease isDraft releaseAssets(first: 30) { nodes { name size downloadUrl digest } } } }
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


def _asset(a):
    digest = a.get("digest") or ""
    return {"name": a["name"], "size": a["size"], "url": a["downloadUrl"],
            "sha256": digest.split(":", 1)[1] if digest.startswith("sha256:") else None}


def advisories(repo, get):
    """The advisories the repository published (none is an empty list)."""
    out = []
    for a in get(ADVISORIES.format(repo), None, {"Authorization": f"bearer {token()}"}):
        out.append({"ghsa": a["ghsa_id"], "summary": a["summary"], "severity": a.get("severity"), "url": a["html_url"],
                    "published_at": a["published_at"],
                    "patched": [v.get("patched_versions") for v in a.get("vulnerabilities") or [] if v.get("patched_versions")]})
    return out


def scorecard(repo, get):
    """OpenSSF Scorecard's score and date, or None when the project has not been scored (404)."""
    try:
        s = get(SCORECARD.format(quote(repo)))
    except HttpError as e:
        if e.status == 404:
            return None
        raise
    return {"score": s["score"], "date": s["date"], "url": f"https://scorecard.dev/viewer/?uri=github.com/{repo}"}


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
                     "checks": (c.get("statusCheckRollup") or {}).get("state"),
                     "ai": bool(AI_COAUTHOR.search(c.get("message") or ""))} for c in history["nodes"]],
        "releases_total": r["releases"]["totalCount"],
        "releases": [{"tag": x["tagName"], "name": x["name"], "published_at": x["publishedAt"], "url": x["url"],
                      "prerelease": x["isPrerelease"], "assets": [_asset(a) for a in (x.get("releaseAssets") or {}).get("nodes", [])]}
                     for x in r["releases"]["nodes"] if not x["isDraft"] and x["publishedAt"]],
        "issues_total": r["issues"]["totalCount"], "pulls_total": r["pullRequests"]["totalCount"],
        "others": _others(r["issues"]["nodes"], "issue", login) + _others(r["pullRequests"]["nodes"], "pull_request", login),
    }


def collect(login, repos, post=request_json, get=request_json):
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
    for p in found:
        p["advisories"] = advisories(p["repo"], get)
        p["scorecard"] = scorecard(p["repo"], get)
    return found, f"{len(found)} projects; GraphQL rate limit left: {data['rateLimit']['remaining']}"
