"""The owner's own projects (collector/repos.py) and how a run keeps them when GitHub fails.

Its own file because the projects are read and kept apart from the contributions: their own query,
their own shape, their own list in the data file, and their own last-good rule.
"""
import os
import unittest
from unittest import mock

from collector import __main__ as run_mod
from collector import repos
from collector.http import HttpError


def gh_repo(name, commits=2, releases=1, others=()):
    return {
        "nameWithOwner": f"me/{name}", "url": f"https://github.com/me/{name}", "description": "d",
        "createdAt": "2026-01-01T00:00:00Z", "pushedAt": "2026-11-01T00:00:00Z", "stargazerCount": 3,
        "forkCount": 0, "isArchived": False, "primaryLanguage": {"name": "Python"}, "licenseInfo": {"spdxId": "MIT"},
        "defaultBranchRef": {"target": {"history": {"totalCount": commits, "nodes": [
            {"oid": f"{k:040x}", "committedDate": f"2026-11-0{k + 1}T00:00:00Z", "messageHeadline": f"c{k}",
             "url": "https://github.com/x", "author": {"user": {"login": "me"}},
             "message": "x\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" if k == 0 else "y\n\nCo-authored-by: A Person <a@b>",
             "statusCheckRollup": {"state": "SUCCESS"} if k == 0 else None} for k in range(commits)]}}},
        "releases": {"totalCount": releases + 1, "nodes": [
            {"tagName": f"v1.{k}", "name": None, "publishedAt": "2026-11-02T00:00:00Z", "url": "https://github.com/x",
             "isPrerelease": False, "isDraft": False, "releaseAssets": {"nodes": [
                 {"name": "a.tar.gz", "size": 10, "downloadUrl": "https://x/a.tar.gz", "digest": "sha256:ab12"},
                 {"name": "b.zip", "size": 5, "downloadUrl": "https://x/b.zip", "digest": None}]}} for k in range(releases)]
            + [{"tagName": "draft", "name": None, "publishedAt": None, "url": "https://x", "isPrerelease": False, "isDraft": True}]},
        "issues": {"totalCount": len(others), "nodes": [
            {"number": n, "title": "i", "url": "https://x", "state": "OPEN", "createdAt": "2026-11-03T00:00:00Z",
             "closedAt": None, "author": {"login": who}} for n, who in others]},
        "pullRequests": {"totalCount": 0, "nodes": []},
    }


def reply(*repos_):
    data = {"rateLimit": {"remaining": 4999}}
    data.update({f"r{k}": r for k, r in enumerate(repos_)})
    return {"data": data}


class Repos(unittest.TestCase):
    def setUp(self):
        patch = mock.patch.dict(os.environ, {"GITHUB_TOKEN": "t"})
        patch.start()
        self.addCleanup(patch.stop)

    def test_reads_commits_releases_and_others(self):
        sent = []
        post = lambda url, body, headers: sent.append(body) or reply(gh_repo("a", others=[(7, "someone"), (8, "me")]))
        found, note = repos.collect("me", ["a"], post, get=self.get)
        p = found[0]
        self.assertEqual((p["repo"], p["commits_total"], len(p["commits"])), ("me/a", 2, 2))
        self.assertEqual([r["tag"] for r in p["releases"]], ["v1.0"], "drafts are not releases")
        self.assertEqual([c["checks"] for c in p["commits"]], ["SUCCESS", None], "no checks reported is None")
        self.assertEqual([c["ai"] for c in p["commits"]], [True, False], "only an AI tool's Co-authored-by line counts")
        self.assertNotIn("message", p["commits"][0], "the message itself is not kept")
        self.assertEqual([a["sha256"] for a in p["releases"][0]["assets"]], ["ab12", None])
        self.assertEqual(p["advisories"][0]["ghsa"], "GHSA-1")
        self.assertIsNone(p["scorecard"], "a project Scorecard has not scored is None, not an error")
        self.assertEqual([(o["number"], o["mine"]) for o in p["others"]], [(7, False), (8, True)])
        self.assertIn('repository(owner: "me", name: "a")', sent[0]["query"])
        self.assertIn("1 projects", note)

    @staticmethod
    def get(url, data=None, headers=None):
        if "security-advisories" in url:
            return [{"ghsa_id": "GHSA-1", "summary": "s", "severity": "low", "html_url": "https://x",
                     "published_at": "2026-11-01T00:00:00Z", "vulnerabilities": [{"patched_versions": "1.1"}]}]
        raise HttpError("HTTP 404", status=404)

    def test_names_are_checked_before_they_go_into_the_query(self):
        with self.assertRaises(ValueError):
            repos.query(['a") { x } evil: repository(owner: "y'], "me")
        self.assertIn('owner: "org", name: "b"', repos.query(["org/b"], "me"))

    def test_a_listed_repository_github_does_not_know_is_an_error(self):
        with self.assertRaises(HttpError):
            repos.collect("me", ["a", "gone"], lambda *a: reply(gh_repo("a")), get=self.get)

    def test_run_keeps_last_good_projects_when_github_fails(self):
        previous = {"projects": [{"repo": "me/a"}], "sources": [{"name": "projects", "collected_at": "2026-11-28T00:00:00Z"}]}

        def broken():
            raise HttpError("HTTP 502")
        kept, entry = run_mod.my_projects({"my_projects": ["a"], "owner": {"github": "me"}}, previous,
                                          "2026-11-29T00:00:00Z", lambda *_: None, collect=broken)
        self.assertEqual(kept, [{"repo": "me/a"}])
        self.assertFalse(entry["ok"])
        self.assertEqual(entry["stale_since"], "2026-11-28T00:00:00Z")

    def test_no_list_no_projects(self):
        self.assertEqual(run_mod.my_projects({"owner": {"github": "me"}}, {}, "s", lambda *_: None), ([], None))


if __name__ == "__main__":
    unittest.main()
