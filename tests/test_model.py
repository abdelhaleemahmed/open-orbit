"""model.record() and the "waiting on" rule, as a table of cases.

Its own file because the rule is the page's one judgement, and each row below is a case met in
the real data (a link checker answering 503 on a documentation pull request, for one).
"""
import unittest

from collector.model import record

BASE = dict(id="github:o/r#1", tracker="github", project="o/r", number=1, title="t", url="https://x")

CASES = [
    # (fields, waiting_on, reason starts with)
    (dict(kind="pull_request", state="merged"), "nobody", "merged"),
    (dict(kind="pull_request", state="closed"), "nobody", "closed without merging"),
    (dict(kind="pull_request", state="open", draft=True), "author", "still a draft"),
    (dict(kind="pull_request", state="open", review="CHANGES_REQUESTED", checks="FAILURE"), "author", "changes requested"),
    (dict(kind="pull_request", state="open", checks="FAILURE", merge_state="BLOCKED"), "author", "checks failing"),
    (dict(kind="pull_request", state="open", checks="FAILURE", merge_state="UNSTABLE"), "reviewers", "waiting for a review (a check"),
    (dict(kind="pull_request", state="open", mergeable="CONFLICTING"), "author", "conflicts"),
    (dict(kind="pull_request", state="open", review="APPROVED", checks="SUCCESS"), "maintainers", "approved"),
    (dict(kind="pull_request", state="open", review="APPROVED", checks="FAILURE", merge_state="UNSTABLE"), "maintainers", "approved, waiting to be merged (a check"),
    (dict(kind="pull_request", state="open", approvals=2), "maintainers", "2 approval(s)"),
    (dict(kind="pull_request", state="open"), "reviewers", "waiting for a review"),
    (dict(kind="bug", state="open", status_text="Ready For Testing"), "maintainers", "open: Ready For Testing"),
    (dict(kind="issue", state="open"), "maintainers", "open"),
    (dict(kind="bug", state="closed", status_text="Closed"), "nobody", "closed"),
]


class WaitingOn(unittest.TestCase):
    def test_cases(self):
        for fields, who, reason in CASES:
            with self.subTest(fields=fields):
                r = record(**BASE, **fields)
                self.assertEqual(r["waiting_on"], who)
                self.assertTrue(r["waiting_reason"].startswith(reason), r["waiting_reason"])


class Record(unittest.TestCase):
    def test_every_field_present(self):
        r = record(**BASE, kind="issue", state="open")
        self.assertIsNone(r["merged_at"])
        self.assertEqual(r["labels"], [])
        self.assertEqual(r["links"], [])

    def test_unknown_field_is_an_error(self):
        with self.assertRaises(ValueError):
            record(**BASE, kind="issue", state="open", colour="red")

    def test_bad_state_and_kind_are_errors(self):
        with self.assertRaises(ValueError):
            record(**BASE, kind="issue", state="approved")
        with self.assertRaises(ValueError):
            record(**BASE, kind="commit", state="open")


if __name__ == "__main__":
    unittest.main()


class Patches(unittest.TestCase):
    """A patch sent by e-mail (a hand-listed entry): its own kind, read like a merged change."""

    def test_a_merged_patch_waits_on_nobody(self):
        r = record(id="mail:linux/scsi#27c0f718d3b3", tracker="mail", kind="patch", project="Linux kernel / SCSI",
                   number="27c0f718d3b3", title="scsi: ch: ...", url="https://git.kernel.org/x", state="merged",
                   merged_at="2026-10-11T16:23:19Z")
        self.assertEqual((r["waiting_on"], r["waiting_reason"]), ("nobody", "merged"))

    def test_the_manual_file_is_valid(self):
        from collector import manual
        import os
        records, note = manual.collect(os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "manual.json"))
        self.assertTrue(all(r["kind"] in ("pull_request", "issue", "bug", "patch") for r in records), note)
