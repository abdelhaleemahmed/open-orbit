"""Manual entries: contributions no tracker can be asked about (a mailing-list thread, say).

Its own file because these records are typed by hand and must pass the same checks as
the collected ones: each entry in data/manual.json goes through model.record(), so an
unknown field or a wrong state fails the run instead of reaching the page.
"""
import json
import os

from .model import record


def collect(path):
    """Records from the manual file at `path` (missing file = none). Returns (records, note)."""
    if not os.path.exists(path):
        return [], "no manual file"
    with open(path, encoding="utf-8") as f:
        entries = json.load(f).get("items", [])
    out = []
    for e in entries:
        e = dict(e)
        e.setdefault("tracker", "manual")
        e.setdefault("id", f"manual:{e.get('project')}#{e.get('number')}")
        out.append(record(**e))
    return out, f"{len(out)} manual entries"
