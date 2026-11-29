"""Redmine: the issues one person opened on a project's own Redmine (Foreman's, for one).

Its own file because Redmine is asked by user ID through its REST API, which answers
public issues without a key, and because Redmine links an issue to its fix in its own
way: a custom field named "Pull request" holding GitHub URLs. Those become `links`, so
the page can show an issue and the pull request that fixes it side by side.
"""
import re
import urllib.parse

from .http import request_json
from .model import record

PAGE = 100
PR_URL = re.compile(r"https://github\.com/([^/]+/[^/]+)/pull/(\d+)")


def _links(issue):
    links = []
    for field in issue.get("custom_fields", []):
        if field.get("name") != "Pull request":
            continue
        values = field.get("value") or []
        for v in values if isinstance(values, list) else [values]:
            m = PR_URL.match(v or "")
            if m:
                links.append(f"github:{m.group(1)}#{m.group(2)}")
    return links


def _record(base, name, issue):
    status = issue["status"]
    closed = bool(status.get("is_closed")) or bool(issue.get("closed_on"))
    return record(
        id=f"redmine:{name}#{issue['id']}", tracker="redmine",
        kind="bug" if issue["tracker"]["name"] == "Bug" else "issue",
        project=f"{name} / {issue['project']['name']}",
        project_url=f"{base}/projects/{issue['project']['id']}", number=issue["id"],
        title=issue["subject"], url=f"{base}/issues/{issue['id']}",
        state="closed" if closed else "open", status_text=status["name"],
        created_at=issue["created_on"], updated_at=issue["updated_on"], closed_at=issue.get("closed_on"),
        links=_links(issue),
    )


def collect(base, name, user_id, get=request_json):
    """Every issue on the Redmine at `base` whose author is `user_id`. Returns (records, note)."""
    issues, offset = [], 0
    while True:
        q = urllib.parse.urlencode({"author_id": user_id, "status_id": "*", "limit": PAGE,
                                    "offset": offset, "sort": "id:desc"})
        reply = get(f"{base}/issues.json?{q}")
        issues.extend(reply["issues"])
        offset += PAGE
        if offset >= reply["total_count"]:
            break
    return [_record(base, name, i) for i in issues], f"{len(issues)} issues on {base}"
