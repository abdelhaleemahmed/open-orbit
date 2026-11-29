"""The one record every contribution becomes, and the rule for who acts next.

Its own file because it is the contract between the collector and the page: each
tracker's adapter fills these fields from its own words, and the page reads only
these fields. A state is copied from the tracker as reported; nothing is inferred
beyond the "waiting on" rule below, which names the reason it used. Failing checks
count against the author only when GitHub says they block the merge: a merge state of
UNSTABLE means the failing checks are not required (a link checker answering 503, say).
"""

KINDS = ("pull_request", "issue", "bug", "patch")  # patch: sent by e-mail to a mailing list
STATES = ("open", "merged", "closed")

# Every field a record has; adapters set what their tracker reports and leave the rest None.
FIELDS = (
    "id", "tracker", "kind", "project", "project_url", "number", "title", "url",
    "state", "status_text", "draft", "created_at", "updated_at", "closed_at", "merged_at",
    "review", "approvals", "checks", "checks_passed", "checks_total", "checks_retried", "mergeable",
    "merge_state", "merged_by", "labels", "comments", "links",
    "waiting_on", "waiting_reason",
)


def record(**values):
    """A record with every field present; unknown field names are a programming error."""
    unknown = set(values) - set(FIELDS)
    if unknown:
        raise ValueError(f"unknown record fields: {sorted(unknown)}")
    r = {f: values.get(f) for f in FIELDS}
    r["labels"] = list(r["labels"] or [])
    r["links"] = list(r["links"] or [])
    if r["kind"] not in KINDS:
        raise ValueError(f"kind must be one of {KINDS}: {r['kind']!r}")
    if r["state"] not in STATES:
        raise ValueError(f"state must be one of {STATES}: {r['state']!r}")
    r["waiting_on"], r["waiting_reason"] = waiting_on(r)
    return r


def waiting_on(r):
    """(who acts next, why) from the record's own fields: author, reviewers, maintainers or nobody."""
    if r["state"] == "merged":
        return "nobody", "merged"
    if r["state"] == "closed":
        return "nobody", "closed" if r["kind"] != "pull_request" else "closed without merging"
    if r["kind"] == "pull_request":
        if r["draft"]:
            return "author", "still a draft"
        if r["review"] == "CHANGES_REQUESTED":
            return "author", "changes requested"
        if r["checks"] in ("FAILURE", "ERROR") and r["merge_state"] != "UNSTABLE":
            return "author", "checks failing"
        if r["mergeable"] == "CONFLICTING":
            return "author", "conflicts with the target branch"
        note = " (a check that is not required fails)" if r["checks"] in ("FAILURE", "ERROR") else ""
        if r["review"] == "APPROVED":
            return "maintainers", "approved, waiting to be merged" + note
        if r["approvals"]:
            return "maintainers", f"{r['approvals']} approval(s), waiting to be merged" + note
        return "reviewers", "waiting for a review" + note
    if r["status_text"]:
        return "maintainers", f"open: {r['status_text']}"
    return "maintainers", "open"
