"""Recorded answers in each tracker's own shape, cut down to the fields the collector reads.

Its own file because three test modules share them, and because keeping them together makes it
easy to see that each one follows the real reply (GitHub GraphQL search, Redmine issues.json,
Bugzilla /rest/bug) rather than the collector's own idea of it.
"""


def gh_pull(number, state="OPEN", review=None, checks="SUCCESS", merge_state="CLEAN", draft=False,
            approvals=0, repo="theforeman/foreman", merged_at=None):
    return {
        "__typename": "PullRequest", "number": number, "title": f"PR {number}",
        "url": f"https://github.com/{repo}/pull/{number}", "state": state, "isDraft": draft,
        "createdAt": "2026-11-18T07:37:02Z", "updatedAt": "2026-11-24T20:14:23Z",
        "mergedAt": merged_at, "closedAt": merged_at, "reviewDecision": review,
        "mergeable": "MERGEABLE", "mergeStateStatus": merge_state,
        "repository": {"nameWithOwner": repo, "url": f"https://github.com/{repo}"},
        "labels": {"nodes": [{"name": "Templates"}]}, "comments": {"totalCount": 1},
        "reviews": {"totalCount": approvals},
        "commits": {"nodes": [{"commit": {"statusCheckRollup": {"state": checks} if checks else None}}]},
    }


def gh_issue(number, state="OPEN", reason=None, repo="fog/fog-proxmox"):
    return {
        "__typename": "Issue", "number": number, "title": f"Issue {number}",
        "url": f"https://github.com/{repo}/issues/{number}", "state": state, "stateReason": reason,
        "createdAt": "2026-11-25T10:00:00Z", "updatedAt": "2026-11-27T10:00:00Z", "closedAt": None,
        "repository": {"nameWithOwner": repo, "url": f"https://github.com/{repo}"},
        "labels": {"nodes": []}, "comments": {"totalCount": 0},
    }


def gh_page(nodes, has_next=False, cursor=None, remaining=4990):
    return {"data": {"rateLimit": {"remaining": remaining, "resetAt": "2026-11-29T09:00:00Z"},
                     "search": {"issueCount": len(nodes), "nodes": nodes,
                                "pageInfo": {"hasNextPage": has_next, "endCursor": cursor}}}}


def redmine_issue(number, status="New", closed=False, prs=()):
    return {
        "id": number, "project": {"id": 1, "name": "Foreman"}, "tracker": {"id": 1, "name": "Bug"},
        "status": {"id": 1, "name": status, "is_closed": closed}, "subject": f"Redmine {number}",
        "created_on": "2026-11-18T07:34:20Z", "updated_on": "2026-11-18T07:37:09Z",
        "closed_on": "2026-11-23T16:03:51Z" if closed else None,
        "custom_fields": [{"id": 7, "name": "Pull request", "multiple": True, "value": list(prs)},
                          {"id": 6, "name": "Bugzilla link", "value": ""}],
    }


def bugzilla_bug(number, status="NEW", resolution="", is_open=True):
    return {"id": number, "summary": f"Bug {number}", "status": status, "resolution": resolution,
            "product": "Other", "component": "Other", "creation_time": "2023-02-01T10:00:00Z",
            "last_change_time": "2023-03-01T10:00:00Z", "is_open": is_open}
