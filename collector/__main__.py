"""One collection run: ask every configured tracker, merge, and publish data/contributions.json.

Its own file because it is the only place that knows the whole run: which sources exist
(from collector/config.json), what to do when one fails (keep its last good items,
marked stale), when to publish at all (at least half the sources answered), and the
daily history. The owner's own projects ("my_projects") are read after the contributions and
kept apart: if GitHub fails for them, the last good list stays, marked stale, and the
contributions are published all the same. Run from the code folder:  GITHUB_TOKEN=... python3 -m collector
"""
import datetime as dt
import json
import os
import sys

from . import bugzilla, github, manual, published, redmine, repos
from .store import last_good, read_json, write_atomic, write_history

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(DATA, "contributions.json")


def sources(config):
    """(name, callable) for every configured source, in a fixed order."""
    out = [("github", lambda: github.collect(config["owner"]["github"]))]
    for r in config.get("redmine", []):
        out.append((f"redmine:{r['name']}",
                    lambda r=r: redmine.collect(r["base"], r["name"], r["user_id"])))
    for b in config.get("bugzilla", []):
        out.append((f"bugzilla:{b['name']}",
                    lambda b=b: bugzilla.collect(b["base"], b["name"], b.get("ids", []))))
    path = os.path.join(ROOT, config.get("manual", "data/manual.json"))
    out.append(("manual", lambda: manual.collect(path)))
    return out


def my_projects(config, previous, stamp, log, collect=None):
    """(projects, source entry) for the owner's listed repositories; the last good list if GitHub fails."""
    listed = config.get("my_projects", [])
    if not listed:
        return [], None
    collect = collect or (lambda: repos.collect(config["owner"]["github"], listed))
    try:
        found, note = collect()
        log(f"ok    projects: {note}")
        return found, {"name": "projects", "ok": True, "count": len(found), "note": note,
                       "collected_at": stamp, "error": None, "stale_since": None}
    except Exception as e:  # the owner's projects failing must not stop the contributions
        old = next((s for s in previous.get("sources", []) if s["name"] == "projects"), None) or {}
        kept = previous.get("projects", [])
        log(f"FAIL  projects: {e} (kept {len(kept)} from the last good run)")
        return kept, {"name": "projects", "ok": False, "count": len(kept), "note": None,
                      "collected_at": old.get("collected_at"), "error": str(e),
                      "stale_since": old.get("stale_since") or old.get("collected_at") or stamp}


def run(config, now=None, out_path=OUT, data_dir=DATA, log=print):
    """Collect from every source; returns the exit status (0 published, 1 not published)."""
    now = now or dt.datetime.now(dt.timezone.utc)
    stamp = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    previous = read_json(out_path, {})
    items, entries = [], []
    for name, collect in sources(config):
        try:
            records, note = collect()
            for r in records:
                r["source"] = name
            items += records
            entries.append({"name": name, "ok": True, "count": len(records), "note": note,
                            "collected_at": stamp, "error": None, "stale_since": None})
            log(f"ok    {name}: {note}")
        except Exception as e:  # one tracker failing must not stop the others
            kept, old = last_good(previous, name)
            items += kept
            since = (old or {}).get("stale_since") or (old or {}).get("collected_at") or stamp
            entries.append({"name": name, "ok": False, "count": len(kept), "note": None,
                            "collected_at": (old or {}).get("collected_at"), "error": str(e),
                            "stale_since": since})
            log(f"FAIL  {name}: {e} (kept {len(kept)} items from the last good run)")
    answered = sum(1 for e in entries if e["ok"])
    if answered * 2 < len(entries):
        log(f"only {answered} of {len(entries)} sources answered: {out_path} was not replaced")
        return 1
    items.sort(key=lambda i: i.get("updated_at") or "", reverse=True)
    mine, entry = my_projects(config, previous, stamp, log)
    write_atomic(out_path, {"generated_at": stamp, "owner": config["owner"],
                            "sources": entries + ([entry] if entry else []), "items": items,
                            "projects": mine})
    log(f"wrote {out_path}: {len(items)} items from {answered} of {len(entries)} sources")
    written = write_history(data_dir, items, stamp[:10])
    if written:
        log(f"history: wrote {written}")
    return 0


PUBLISHED = os.path.join(DATA, "published.json")
PUBLISHED_EVERY = dt.timedelta(hours=20)   # once a day: the owner's sites change rarely


def run_published(config, now=None, out_path=PUBLISHED, log=print, collect=None, force=False):
    """Count the owner's published work, at most once a day; returns True when the file was written.

    Kept apart from the contributions: a crawl that fails can never stop them being published.
    """
    cfg = config.get("published")
    if not cfg:
        return False
    now = now or dt.datetime.now(dt.timezone.utc)
    previous = read_json(out_path, {})
    last = previous.get("generated_at")
    if last and not force:
        age = now - dt.datetime.strptime(last, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
        if age < PUBLISHED_EVERY:
            log(f"published work: counted {age} ago, not again yet")
            return False
    stamp = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    try:
        data = (collect or published.collect)(cfg, previous, stamp, log=log)
    except Exception as e:  # never let this stop the contributions
        log(f"FAIL  published work: {e} (kept the last file)")
        return False
    write_atomic(out_path, data)
    t = data["summary"]["totals"]
    log(f"wrote {out_path}: {t['tutorial']} tutorial, {t['documentation']} documentation, "
        f"{t['api']} API pages, {t['post']} posts, {t['videos']} videos")
    return True


def main():
    with open(os.path.join(ROOT, "collector", "config.json"), encoding="utf-8") as f:
        config = json.load(f)
    status = run(config)
    run_published(config, force=os.environ.get("PUBLISHED_FORCE") == "1")
    return status


if __name__ == "__main__":
    sys.exit(main())
