"""One whole collection run (collector.__main__.run) with the trackers replaced.

Its own file because the run's safety rules are only visible across runs: a tracker that fails keeps
its last good items, marked stale; with fewer than half the sources answering nothing is replaced;
the history file is written once a day; the data file is never left half-written.
"""
import datetime as dt
import json
import os
import tempfile
import unittest
from unittest import mock

from collector import __main__ as run_mod
from collector.model import record

NOW = dt.datetime(2026, 11, 29, 8, 0, tzinfo=dt.timezone.utc)


def item(n, tracker="github"):
    return record(id=f"{tracker}:o/r#{n}", tracker=tracker, kind="issue", project="o/r", number=n,
                  title=f"t{n}", url="https://x", state="open", updated_at=f"2026-11-2{n % 9}T00:00:00Z")


class Run(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.out = os.path.join(self.dir.name, "contributions.json")
        self.logs = []

    def tearDown(self):
        self.dir.cleanup()

    def run_with(self, sources, now=NOW):
        with mock.patch.object(run_mod, "sources", lambda config: sources):
            return run_mod.run({"owner": {"github": "me"}}, now=now, out_path=self.out,
                               data_dir=self.dir.name, log=self.logs.append)

    def read(self):
        with open(self.out) as f:
            return json.load(f)

    def test_publishes_and_writes_history_once(self):
        ok = lambda: ([item(1), item(2)], "2 items")
        self.assertEqual(self.run_with([("github", ok), ("manual", lambda: ([], "none"))]), 0)
        data = self.read()
        self.assertEqual(len(data["items"]), 2)
        self.assertTrue(all(i["source"] == "github" for i in data["items"]))
        history = os.path.join(self.dir.name, "history", "2026-11-29.json")
        self.assertTrue(os.path.exists(history))
        os.utime(history, (0, 0))
        self.run_with([("github", ok), ("manual", lambda: ([], "none"))])
        self.assertEqual(os.stat(history).st_mtime, 0, "the day's history file must not be rewritten")
        self.assertFalse(os.path.exists(self.out + ".tmp"))

    def test_failed_source_keeps_last_good_items(self):
        self.run_with([("github", lambda: ([item(1)], "1")), ("redmine:F", lambda: ([item(5, "redmine")], "1"))])

        def broken():
            raise RuntimeError("HTTP 503")
        later = NOW + dt.timedelta(hours=6)
        self.assertEqual(self.run_with([("github", lambda: ([item(1), item(3)], "2")), ("redmine:F", broken)], later), 0)
        data = self.read()
        red = next(s for s in data["sources"] if s["name"] == "redmine:F")
        self.assertFalse(red["ok"])
        self.assertEqual(red["count"], 1)
        self.assertEqual(red["stale_since"], "2026-11-29T08:00:00Z")
        self.assertIn("HTTP 503", red["error"])
        self.assertEqual(sorted(i["id"] for i in data["items"]), ["github:o/r#1", "github:o/r#3", "redmine:o/r#5"])

    def test_too_few_sources_replaces_nothing(self):
        self.run_with([("github", lambda: ([item(1)], "1")), ("a", lambda: ([], "")), ("b", lambda: ([], ""))])
        before = self.read()

        def broken():
            raise RuntimeError("down")
        self.assertEqual(self.run_with([("github", broken), ("a", broken), ("b", lambda: ([], ""))]), 1)
        self.assertEqual(self.read(), before)


if __name__ == "__main__":
    unittest.main()
