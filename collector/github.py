"""GitHub: every pull request and issue one person opened, anywhere on GitHub.

Its own file because GitHub is asked in its own way: one GraphQL search,
`author:<login> is:pr` (then `is:issue`), across all repositories at once - where
craft-watch asks each listed repository for everything in it. Needs a token
(GITHUB_TOKEN); the token is sent in a header and never printed or stored.
"""
import os

from .http import request_json, HttpError
from .model import record

API = "https://api.github.com/graphql"
PAGE = 50            # nodes per search page (GraphQL allows up to 100; checks make nodes heavy)
SEARCH_CAP = 1000    # GitHub search returns at most 1000 results for one query

QUERY = """query($q: String!, $after: String, $first: Int!) {
  rateLimit { remaining resetAt }
  search(query: $q, type: ISSUE, first: $first, after: $after) {
    issueCount
    pageInfo { hasNextPage endCursor }
    nodes {
      ... on PullRequest {
        __typename number title url state isDraft createdAt updatedAt mergedAt closedAt
        reviewDecision mergeable mergeStateStatus
        repository { nameWithOwner url }
        labels(first: 20) { nodes { name } }
        comments { totalCount }
        reviews(states: APPROVED) { totalCount }
        mergedBy { login }
        commits(last: 1) { nodes { commit { statusCheckRollup { state contexts(first: 50) { totalCount nodes {
          ... on CheckRun { name conclusion startedAt } ... on StatusContext { context state createdAt } } } } } } }
      }
      ... on Issue {
        __typename number title url state stateReason createdAt updatedAt closedAt
        repository { nameWithOwner url }
        labels(first: 20) { nodes { name } }
        comments { totalCount }
      }
    }
  }
}"""


def token():
    t = os.environ.get("GITHUB_TOKEN", "").strip()
    if not t:
        raise HttpError("GITHUB_TOKEN is not set: GitHub's search API needs a token")
    return t


def search(query, post=request_json):
    """All nodes for one search query, following pages. Returns (nodes, rate_limit_remaining)."""
    headers = {"Authorization": f"bearer {token()}"}
    nodes, after, remaining = [], None, None
    while True:
        reply = post(API, {"query": QUERY, "variables": {"q": query, "after": after, "first": PAGE}},
                     headers)
        if reply.get("errors"):
            raise HttpError("GitHub GraphQL: " + "; ".join(e.get("message", "?") for e in reply["errors"]))
        data = reply["data"]
        remaining = data["rateLimit"]["remaining"]
        page = data["search"]
        nodes.extend(n for n in page["nodes"] if n)
        if not page["pageInfo"]["hasNextPage"] or len(nodes) >= SEARCH_CAP:
            return nodes, remaining
        after = page["pageInfo"]["endCursor"]


def retried(runs):
    """True when a check failed and later the same check passed on a rerun (craft-watch's sawRetry, MIT)."""
    by_name = {}
    for r in runs:
        by_name.setdefault(r.get("name") or r.get("context") or "", []).append(r)
    for runs_ in by_name.values():
        runs_.sort(key=lambda r: r.get("startedAt") or r.get("createdAt") or "")
        outcome = [r.get("conclusion") or r.get("state") for r in runs_]
        failed = next((k for k, o in enumerate(outcome) if o in ("FAILURE", "ERROR")), None)
        if failed is not None and "SUCCESS" in outcome[failed + 1:]:
            return True
    return False


def _checks(rollup):
    """(passed, total, retried); passed is None when GitHub sent fewer runs than it counted."""
    if not rollup or "contexts" not in rollup:
        return None, None, None
    runs = rollup["contexts"]["nodes"]
    total = rollup["contexts"]["totalCount"]
    passed = sum(1 for r in runs if (r.get("conclusion") or r.get("state")) == "SUCCESS") if total <= len(runs) else None
    return passed, total, retried(runs)


def _pull(n):
    rollup = (n["commits"]["nodes"] or [{}])[0].get("commit", {}).get("statusCheckRollup")
    passed, total, again = _checks(rollup)
    state = {"OPEN": "open", "MERGED": "merged", "CLOSED": "closed"}[n["state"]]
    repo = n["repository"]["nameWithOwner"]
    return record(
        id=f"github:{repo}#{n['number']}", tracker="github", kind="pull_request",
        project=repo, project_url=n["repository"]["url"], number=n["number"], title=n["title"],
        url=n["url"], state=state, status_text=n["reviewDecision"] or n["state"], draft=n["isDraft"],
        created_at=n["createdAt"], updated_at=n["updatedAt"], closed_at=n["closedAt"],
        merged_at=n["mergedAt"], review=n["reviewDecision"], approvals=n["reviews"]["totalCount"],
        checks=rollup["state"] if rollup else None, mergeable=n["mergeable"],
        merge_state=n["mergeStateStatus"], merged_by=(n.get("mergedBy") or {}).get("login"),
        checks_passed=passed, checks_total=total, checks_retried=again,
        labels=[l["name"] for l in n["labels"]["nodes"]], comments=n["comments"]["totalCount"],
    )


def _issue(n):
    repo = n["repository"]["nameWithOwner"]
    return record(
        id=f"github:{repo}#{n['number']}", tracker="github", kind="issue",
        project=repo, project_url=n["repository"]["url"], number=n["number"], title=n["title"],
        url=n["url"], state="open" if n["state"] == "OPEN" else "closed",
        status_text=(n.get("stateReason") or "").replace("_", " ").lower() or None,
        created_at=n["createdAt"], updated_at=n["updatedAt"], closed_at=n["closedAt"],
        labels=[l["name"] for l in n["labels"]["nodes"]], comments=n["comments"]["totalCount"],
    )


def collect(login, post=request_json):
    """Every pull request and issue by `login`. Returns (records, note)."""
    pulls, _ = search(f"author:{login} is:pr", post)
    issues, remaining = search(f"author:{login} is:issue", post)
    records = [_pull(n) for n in pulls if n.get("__typename") == "PullRequest"]
    records += [_issue(n) for n in issues if n.get("__typename") == "Issue"]
    return records, f"{len(records)} items; GraphQL rate limit left: {remaining}"
