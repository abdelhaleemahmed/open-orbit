"""The three tracker adapters, fed recorded answers instead of the network.

Its own file because each adapter's job is the same - turn its tracker's reply into records - so
the checks sit side by side: paging, the fields copied, the states mapped, Redmine's links.
"""
import os
import unittest
from unittest import mock

from collector import bugzilla, github, redmine
from tests import fixtures as F


class GitHub(unittest.TestCase):
    def setUp(self):
        self.env = mock.patch.dict(os.environ, {"GITHUB_TOKEN": "test-token"})
        self.env.start()

    def tearDown(self):
        self.env.stop()

    def test_pages_and_both_kinds(self):
        pages = {
            ("author:me is:pr", None): F.gh_page([F.gh_pull(1)], has_next=True, cursor="c1"),
            ("author:me is:pr", "c1"): F.gh_page([F.gh_pull(2, state="MERGED", merged_at="2026-11-20T00:00:00Z")]),
            ("author:me is:issue", None): F.gh_page([F.gh_issue(7)], remaining=4980),
        }
        calls = []

        def post(url, data, headers):
            calls.append(headers["Authorization"])
            v = data["variables"]
            return pages[(v["q"], v["after"])]

        records, note = github.collect("me", post=post)
        self.assertEqual([r["id"] for r in records],
                         ["github:theforeman/foreman#1", "github:theforeman/foreman#2", "github:fog/fog-proxmox#7"])
        self.assertEqual(records[1]["state"], "merged")
        self.assertEqual(records[2]["kind"], "issue")
        self.assertIn("4980", note)
        self.assertEqual(set(calls), {"bearer test-token"})

    def test_graphql_errors_raise(self):
        def post(url, data, headers):
            return {"errors": [{"message": "Something went wrong"}]}
        with self.assertRaises(Exception) as e:
            github.collect("me", post=post)
        self.assertIn("Something went wrong", str(e.exception))

    def test_no_token_is_an_error(self):
        with mock.patch.dict(os.environ, {"GITHUB_TOKEN": ""}):
            with self.assertRaises(Exception) as e:
                github.collect("me", post=lambda *a: {})
        self.assertIn("GITHUB_TOKEN", str(e.exception))


class Redmine(unittest.TestCase):
    def test_pages_states_and_links(self):
        issues = [F.redmine_issue(100 + n) for n in range(150)]
        issues[0] = F.redmine_issue(100, status="Ready For Testing",
                                    prs=["https://github.com/theforeman/foreman/pull/11409"])
        issues[1] = F.redmine_issue(101, status="Closed", closed=True)
        seen = []

        def get(url):
            seen.append(url)
            offset = int(url.split("offset=")[1].split("&")[0])
            return {"issues": issues[offset:offset + 100], "total_count": len(issues)}

        records, note = redmine.collect("https://redmine.example", "Foreman", 42, get=get)
        self.assertEqual(len(records), 150)
        self.assertEqual(len(seen), 2)
        self.assertIn("author_id=42", seen[0])
        self.assertIn("status_id=%2A", seen[0])
        self.assertEqual(records[0]["links"], ["github:theforeman/foreman#11409"])
        self.assertEqual(records[0]["status_text"], "Ready For Testing")
        self.assertEqual(records[1]["state"], "closed")
        self.assertEqual(records[0]["kind"], "bug")
        self.assertEqual(records[0]["url"], "https://redmine.example/issues/100")


class Bugzilla(unittest.TestCase):
    def test_open_and_resolved(self):
        def get(url):
            self.assertIn("id=1%2C217000", url)
            return {"bugs": [F.bugzilla_bug(1, "CLOSED", "PATCH_ALREADY_AVAILABLE", False), F.bugzilla_bug(217000)]}
        records, note = bugzilla.collect("https://bugzilla.example", "kernel", [1, 217000], get=get)
        self.assertEqual([r["state"] for r in records], ["closed", "open"])
        self.assertEqual(records[0]["status_text"], "CLOSED PATCH_ALREADY_AVAILABLE")
        self.assertEqual(records[1]["url"], "https://bugzilla.example/show_bug.cgi?id=217000")

    def test_no_numbers_asks_nothing(self):
        records, note = bugzilla.collect("https://b", "kernel", [], get=lambda url: self.fail("asked"))
        self.assertEqual(records, [])


if __name__ == "__main__":
    unittest.main()


class Checks(unittest.TestCase):
    """Check counts and craft-watch's retry rule (collector/github.py)."""

    def test_retried_only_when_the_same_check_failed_then_passed(self):
        from collector.github import retried
        self.assertTrue(retried([{"name": "ci", "conclusion": "FAILURE", "startedAt": "1"},
                                 {"name": "ci", "conclusion": "SUCCESS", "startedAt": "2"}]))
        self.assertFalse(retried([{"name": "ci", "conclusion": "SUCCESS", "startedAt": "1"},
                                  {"name": "ci", "conclusion": "FAILURE", "startedAt": "2"}]))
        self.assertFalse(retried([{"name": "a", "conclusion": "FAILURE"}, {"name": "b", "conclusion": "SUCCESS"}]))

    def test_passed_is_unknown_when_github_sent_fewer_runs_than_it_counted(self):
        from collector.github import _checks
        rollup = {"state": "SUCCESS", "contexts": {"totalCount": 3, "nodes": [{"name": "a", "conclusion": "SUCCESS"}]}}
        self.assertEqual(_checks(rollup), (None, 3, False))
        rollup["contexts"]["totalCount"] = 1
        self.assertEqual(_checks(rollup), (1, 1, False))
        self.assertEqual(_checks(None), (None, None, None))
