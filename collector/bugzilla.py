"""Bugzilla: bug reports on a project's Bugzilla, by bug number (the kernel's, for one).

Its own file because Bugzilla is asked differently again: its REST API can search by
the reporter, but only by e-mail address, which this public page must not hold. So the
owner lists the bug numbers in the configuration instead, and the collector reads each
bug's public fields.
"""
import urllib.parse

from .http import request_json
from .model import record

FIELDS = "id,summary,status,resolution,product,component,creation_time,last_change_time,is_open"


def _record(base, name, bug):
    is_open = bug.get("is_open", bug.get("resolution", "") == "")
    status = bug["status"] + (f" {bug['resolution']}" if bug.get("resolution") else "")
    return record(
        id=f"bugzilla:{name}#{bug['id']}", tracker="bugzilla", kind="bug",
        project=f"{name} / {bug['product']} / {bug['component']}",
        project_url=f"{base}/buglist.cgi?" + urllib.parse.urlencode(
            {"product": bug["product"], "component": bug["component"]}),
        number=bug["id"], title=bug["summary"], url=f"{base}/show_bug.cgi?id={bug['id']}",
        state="open" if is_open else "closed", status_text=status,
        created_at=bug["creation_time"], updated_at=bug["last_change_time"],
        closed_at=None if is_open else bug["last_change_time"],
    )


def collect(base, name, ids, get=request_json):
    """The listed bugs on the Bugzilla at `base`. Returns (records, note)."""
    if not ids:
        return [], f"no bug numbers listed for {base}"
    q = urllib.parse.urlencode({"id": ",".join(str(i) for i in ids), "include_fields": FIELDS})
    reply = get(f"{base}/rest/bug?{q}")
    bugs = reply.get("bugs", [])
    return [_record(base, name, b) for b in bugs], f"{len(bugs)} of {len(ids)} listed bugs on {base}"
