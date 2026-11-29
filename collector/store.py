"""Reading and writing the data files: the published file, the last good data, the history.

Its own file because these are the collector's safety rules, kept from craft-watch and
written fresh: the data file is written under a temporary name and renamed into place
(a reader never sees half a file); a tracker that fails keeps its last good items,
marked stale; and the first run of each UTC day leaves one small history file.
"""
import json
import os
from collections import Counter


def read_json(path, fallback):
    if not os.path.exists(path):
        return fallback
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def write_atomic(path, data):
    """Write JSON to `path` through `path.tmp` and an atomic rename."""
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1, sort_keys=False)
        f.write("\n")
    os.replace(tmp, path)


def last_good(previous, source_name):
    """The items and source entry a previous run published for `source_name` (or empty)."""
    entry = next((s for s in previous.get("sources", []) if s["name"] == source_name), None)
    items = [i for i in previous.get("items", []) if i.get("source") == source_name]
    return items, entry


def history_snapshot(items, day):
    """A small daily summary: counts by tracker, state and who acts next."""
    return {
        "date": day,
        "total": len(items),
        "by_tracker": dict(Counter(i["tracker"] for i in items)),
        "by_state": dict(Counter(i["state"] for i in items)),
        "by_waiting_on": dict(Counter(i["waiting_on"] for i in items)),
        "projects": len({i["project"] for i in items}),
    }


def write_history(data_dir, items, day):
    """Write data/history/<day>.json once a day; returns the path written, or None if it exists."""
    path = os.path.join(data_dir, "history", f"{day}.json")
    if os.path.exists(path):
        return None
    write_atomic(path, history_snapshot(items, day))
    return path
