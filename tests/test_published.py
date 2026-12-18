"""The published-work count (collector/published.py) and its once-a-day run, with no network.

Its own file because the counting rules are the owner's and must not drift: formats counted apart,
English and Arabic copies counted once, short and index pages left out unless a rule names them,
API listings counted as their own kind, a site or the channel failing on its own and keeping its
last good numbers, and the count made at most once a day.
"""
import datetime as dt
import json
import os
import tempfile
import unittest

from collector import __main__ as run_mod
from collector import published
from collector.http import HttpError

BASE = "https://example.github.io/site/"
WORDS = " ".join(["word"] * 200)


def page(title, links=(), words=WORDS):
    a = "".join(f'<a href="{h}">x</a>' for h in links)
    return f"<html><head><title>{title}</title><script>var x = 1;</script></head><body><nav>menu</nav>{a}<p>{words}</p></body></html>"


SITE = {
    BASE: page("Home", ["lesson-1.html", "ar/lesson-1.html", "short.html", "guide/", "_modules/a.html",
                        "api/b.html", "changelog.html", "skip.html", "img.png", "https://other.example/x.html"]),
    BASE + "lesson-1.html": page("Lesson 1"),
    BASE + "ar/lesson-1.html": page("الدرس 1"),
    BASE + "short.html": page("Short", words="too few words here"),
    BASE + "guide/": page("Guide hub", ["guide/../guide/index.html"]),
    BASE + "guide/index.html": page("Guide hub"),
    BASE + "_modules/a.html": page("module a"),
    BASE + "api/b.html": page("api b"),
    BASE + "changelog.html": page("Changelog"),
    BASE + "skip.html": page("Skipped"),
}
CONFIG = {"name": "Site", "base": BASE, "topic": "Linux and Unix", "format": "tutorial",
          "rules": [{"match": r"^api/", "format": "api"}, {"match": r"^skip\.html$", "format": "skip"}]}


def fake_fetch(pages):
    def fetch(url):
        if url not in pages:
            raise HttpError(f"HTTP 404 from {url}", 404)
        return "text/html; charset=utf-8", pages[url]
    return fetch


def channel_page(videos, token=None):
    items = [{"lockupViewModel": {"contentId": vid, "metadata": {"lockupMetadataViewModel": {"title": {"content": title}}},
                                  "contentImage": {"overlays": [{"badge": {"text": length}}]}}} for vid, title, length in videos]
    if token:
        items.append({"continuationItemRenderer": {"continuationEndpoint": {"continuationCommand": {"token": token}}}})
    data = {"contents": {"items": items}}
    return f'<script>ytcfg.set({{"INNERTUBE_CLIENT_VERSION":"2.0"}});</script><script>var ytInitialData = {json.dumps(data)};</script>'


class Pages(unittest.TestCase):
    def test_counts_by_the_rules(self):
        found = published.site_pages(CONFIG, fake_fetch(SITE))
        kinds = {p["url"][len(BASE):]: p["format"] for p in found}
        self.assertEqual(kinds, {"lesson-1.html": "tutorial", "_modules/a.html": "api", "api/b.html": "api"})

    def test_english_and_arabic_are_one_page(self):
        lesson = next(p for p in published.site_pages(CONFIG, fake_fetch(SITE)) if p["title"] == "Lesson 1")
        self.assertEqual(lesson["langs"], ["en", "ar"])
        self.assertEqual(lesson["url"], BASE + "lesson-1.html")

    def test_index_pages_need_a_rule_that_names_them(self):
        site = dict(CONFIG, rules=[{"match": r"^guide/", "format": "documentation"}])
        self.assertFalse(any(p["title"] == "Guide hub" for p in published.site_pages(site, fake_fetch(SITE))))
        site = dict(CONFIG, rules=[{"match": r"^guide/(index\.html)?$", "format": "documentation", "include_index": True}])
        hub = [p for p in published.site_pages(site, fake_fetch(SITE)) if p["title"] == "Guide hub"]
        self.assertEqual(len(hub), 1)   # guide/ and guide/index.html are the same page

    def test_only_rules_counts_nothing_else(self):
        site = dict(CONFIG, only_rules=True, rules=[{"match": r"^lesson-1\.html$", "format": "post"}])
        found = published.site_pages(site, fake_fetch(SITE))
        self.assertEqual([(p["format"], p["langs"]) for p in found], [("post", ["en"])])

    def test_a_site_that_is_down_raises(self):
        with self.assertRaises(HttpError):
            published.site_pages(CONFIG, fake_fetch({}))

    def test_page_key_and_language(self):
        self.assertEqual(published.page_key("documentation/html-ar/x.html"), "documentation/x.html")
        self.assertEqual(published.page_key("posts/a/"), "posts/a/index.html")
        self.assertEqual(published.language("ar/posts/a/"), "ar")
        self.assertEqual(published.language("arch/x.html"), "en")


class Videos(unittest.TestCase):
    def test_reads_titles_lengths_and_the_next_page(self):
        first = channel_page([("a1", "MHVTL one", "3:20"), ("a2", "GNS3 trailer", "1:00")], token="T1")
        more = json.loads(channel_page([("a3", "Long one", "1:02:03")]).split("var ytInitialData = ")[1].rsplit(";", 1)[0])
        posts = []

        def post(url, data):
            posts.append(data["continuation"])
            return more
        vids = published.videos("https://yt/@c/videos", fake_fetch({"https://yt/@c/videos": first}), post)
        self.assertEqual([(v["id"], v["seconds"]) for v in vids], [("a1", 200), ("a2", 60), ("a3", 3723)])
        self.assertEqual(posts, ["T1"])

    def test_topic_rules(self):
        cfg = {"topic": "Storage and backup", "rules": [{"match": "GNS3", "topic": "Networking and telecom"}]}
        self.assertEqual(published.video_topic(cfg, "GNS3 trailer"), "Networking and telecom")
        self.assertEqual(published.video_topic(cfg, "MHVTL one"), "Storage and backup")

    def test_a_changed_page_is_an_error(self):
        with self.assertRaises(ValueError):
            published.videos("https://yt/c", fake_fetch({"https://yt/c": "<html>nothing</html>"}))


class Collect(unittest.TestCase):
    CFG = {"topics": ["Linux and Unix"], "sites": [CONFIG],
           "youtube": {"channel": "https://yt/c", "topic": "Linux and Unix"}}

    def test_formats_are_never_added_together(self):
        pages = dict(SITE, **{"https://yt/c": channel_page([("v", "t", "2:00")])})
        out = published.collect(self.CFG, {}, "2026-12-18T00:00:00Z", log=lambda m: None, fetch=fake_fetch(pages))
        t = out["summary"]["totals"]
        self.assertEqual((t["tutorial"], t["api"], t["videos"], t["seconds"], t["bilingual_pages"]), (1, 2, 1, 120, 1))
        self.assertNotIn("total", t)

    def test_a_failing_site_keeps_its_last_pages(self):
        before = {"pages": [{"site": "Site", "format": "tutorial", "topic": "Linux and Unix", "langs": ["en"]}],
                  "videos": [{"id": "v", "title": "t", "seconds": 60, "topic": "Linux and Unix"}],
                  "sources": [{"name": "Site", "collected_at": "2026-12-17T00:00:00Z", "stale_since": None}]}
        out = published.collect(self.CFG, before, "2026-12-18T00:00:00Z", log=lambda m: None, fetch=fake_fetch({}))
        site = next(s for s in out["sources"] if s["name"] == "Site")
        self.assertFalse(site["ok"])
        self.assertEqual(site["stale_since"], "2026-12-17T00:00:00Z")
        self.assertEqual(out["summary"]["totals"]["tutorial"], 1)
        self.assertEqual(out["summary"]["totals"]["videos"], 1)


class OnceADay(unittest.TestCase):
    NOW = dt.datetime(2026, 12, 18, 12, 0, tzinfo=dt.timezone.utc)

    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.out = os.path.join(self.dir.name, "published.json")
        self.calls = 0

    def tearDown(self):
        self.dir.cleanup()

    def collect(self, cfg, previous, stamp, log):
        self.calls += 1
        return {"generated_at": stamp, "summary": {"totals": {f: 0 for f in ("tutorial", "documentation", "api", "post", "videos")}}}

    def run_at(self, now, force=False):
        return run_mod.run_published({"published": {"sites": []}}, now=now, out_path=self.out,
                                     log=lambda m: None, collect=self.collect, force=force)

    def test_counts_once_a_day(self):
        self.assertTrue(self.run_at(self.NOW))
        self.assertFalse(self.run_at(self.NOW + dt.timedelta(hours=3)))
        self.assertTrue(self.run_at(self.NOW + dt.timedelta(hours=3), force=True))
        self.assertTrue(self.run_at(self.NOW + dt.timedelta(hours=24)))
        self.assertEqual(self.calls, 3)

    def test_a_crash_keeps_the_last_file(self):
        self.assertTrue(self.run_at(self.NOW))
        with open(self.out) as f:
            before = f.read()

        def boom(*a, **k):
            raise RuntimeError("network down")
        ok = run_mod.run_published({"published": {"sites": []}}, now=self.NOW + dt.timedelta(days=2),
                                   out_path=self.out, log=lambda m: None, collect=boom)
        self.assertFalse(ok)
        with open(self.out) as f:
            self.assertEqual(f.read(), before)

    def test_no_config_no_count(self):
        self.assertFalse(run_mod.run_published({}, now=self.NOW, out_path=self.out, log=lambda m: None))


if __name__ == "__main__":
    unittest.main()
