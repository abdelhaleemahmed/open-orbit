"""Published work: the owner's public tutorial, documentation, API and blog pages, and videos.

Its own file because this is not a tracker: it reads the owner's own published sites (GitHub
Pages) and YouTube channel, and counts what is there, by topic and by format, so the number in
the CV comes from one place and is never counted by hand again.

The rules, decided with the owner (Publishing_rules.md in the CV folder):
- formats are counted apart and never added together: tutorial, documentation, api, post;
- a page counts once whatever its language: English and Arabic copies are one page;
- a page needs MIN_WORDS words of its own text (scripts, styles and navigation not counted);
- index and hub pages, search, glossaries, "list of" pages, changelogs, tag and category pages
  do not count, unless a site's rule names them;
- each site in config.json gives its default topic and format, and rules for the exceptions,
  so nothing is guessed;
- videos are counted with their length.

Nothing is fetched outside the configured sites and the configured channel.
"""
import json
import re
import urllib.parse
from html.parser import HTMLParser

from .http import HttpError, request_json, request_text

MIN_WORDS = 150
LIMIT = 3000            # pages per site, a guard against a link loop
FORMATS = ("tutorial", "documentation", "api", "post")
SKIP_PATH = re.compile(r"/_(static|sources|images|downloads)/|\.(png|jpe?g|gif|svg|pdf|zip|tar|gz|js|css|json|cast|mp4|webm)$", re.I)
NOT_COUNTED = re.compile(
    r"(^|/)(genindex|search|py-modindex|404|glossary|changelog|list-of-[a-z-]+)\.html$"
    r"|(^|/)(tags|categories)(/|$)", re.I)
API_DEFAULT = re.compile(r"(^|/)_modules/")
LANG_AR = re.compile(r"(^|/)(ar|html-ar|learn-ar)(/|$)")
LANG_PART = re.compile(r"(^|/)(ar|en|html-ar|html-en)(?=/|$)")


class _Page(HTMLParser):
    """Visible words, title and links of one HTML page."""

    HIDDEN = ("script", "style", "nav", "noscript", "template")

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links, self.words, self.title = [], 0, ""
        self._hidden, self._in_title = 0, False

    def handle_starttag(self, tag, attrs):
        if tag in self.HIDDEN:
            self._hidden += 1
        elif tag == "title":
            self._in_title = True
        elif tag == "a":
            href = dict(attrs).get("href")
            if href:
                self.links.append(href)

    def handle_endtag(self, tag):
        if tag in self.HIDDEN and self._hidden:
            self._hidden -= 1
        elif tag == "title":
            self._in_title = False

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        if not self._hidden:
            self.words += len(re.findall(r"\w+", data))


def parse(html):
    p = _Page()
    p.feed(html)
    return p.words, " ".join(p.title.split()), p.links


def page_key(rel):
    """The page's identity across languages: 'ar/x.html' and 'x.html' are one page."""
    rel = rel or "index.html"
    if rel.endswith("/"):
        rel += "index.html"
    return LANG_PART.sub(lambda m: m.group(1), rel).replace("//", "/").lstrip("/")


def language(rel):
    return "ar" if LANG_AR.search(rel or "") else "en"


def is_index(rel):
    return not rel or rel.endswith("/") or re.search(r"(^|/)index\.html$", rel) is not None


def classify(site, rel, words):
    """(format, topic) for one page of `site`, or None when it does not count."""
    for rule in site.get("rules", []):
        if re.search(rule["match"], rel):
            if rule.get("format") == "skip":
                return None
            if words < site.get("min_words", MIN_WORDS):
                return None
            if is_index(rel) and not rule.get("include_index"):
                return None   # a hub page stays out unless the rule names it on purpose
            return rule.get("format", site.get("format")), rule.get("topic", site["topic"])
    if site.get("only_rules"):
        return None
    if any(re.search(x, rel) for x in site.get("exclude", [])):
        return None
    if is_index(rel) or NOT_COUNTED.search(rel) or words < site.get("min_words", MIN_WORDS):
        return None
    fmt = "api" if API_DEFAULT.search(rel) else site.get("format", "documentation")
    return fmt, site["topic"]


def crawl(base, fetch, others=()):
    """Every HTML page reachable from `base` inside `base`: {relative path: (words, title)}.

    `others` are sub-paths to leave alone (another project's site under the same address).
    Raises when `base` itself cannot be read: the site is down, not empty.
    """
    pages, seen, todo = {}, set(), [base]
    while todo and len(seen) < LIMIT:
        url = todo.pop()
        if url in seen:
            continue
        seen.add(url)
        try:
            kind, html = fetch(url)
        except HttpError:
            if url == base:
                raise
            continue
        if "html" not in kind:
            continue
        words, title, links = parse(html)
        pages[url[len(base):]] = (words, title)
        for href in links:
            nxt = urllib.parse.urljoin(url, href).split("#")[0].split("?")[0]
            if not nxt.startswith(base) or SKIP_PATH.search(nxt):
                continue
            rel = nxt[len(base):]
            if rel.split("/")[0] in others:
                continue
            if rel and not (rel.endswith(".html") or rel.endswith("/")):
                continue
            todo.append(nxt)
    return pages


def site_pages(site, fetch):
    """The counted pages of one site, one record per page (languages merged)."""
    found = {}
    for rel, (words, title) in crawl(site["base"], fetch, site.get("others", ())).items():
        c = classify(site, rel, words)
        if not c:
            continue
        key = page_key(rel)
        rec = found.setdefault(key, {"site": site["name"], "url": site["base"] + rel, "title": title,
                                     "format": c[0], "topic": c[1], "words": words, "langs": []})
        lang = language(rel)
        if lang not in rec["langs"]:
            rec["langs"].append(lang)
        if lang == "en":   # the English page names the record, when there is one
            rec.update(url=site["base"] + rel, title=title, words=words)
    for rec in found.values():
        rec["langs"].sort(key=lambda l: (l != "en", l))
    return sorted(found.values(), key=lambda r: r["url"])


# ---------- YouTube ----------

def _duration(text):
    parts = [int(x) for x in text.split(":")]
    return sum(v * 60 ** i for i, v in enumerate(reversed(parts)))


def _videos_in(node, out):
    """Collect (id, title, seconds) from YouTube's page data, old and new layouts."""
    if isinstance(node, dict):
        if "lockupViewModel" in node:
            lv = node["lockupViewModel"]
            vid = lv.get("contentId")
            try:
                title = lv["metadata"]["lockupMetadataViewModel"]["title"]["content"]
            except (KeyError, TypeError):
                title = None
            m = re.search(r'"text": "(\d{1,2}(?::\d{2}){1,2})"', json.dumps(lv))
            if vid and title:
                out.setdefault(vid, (title, _duration(m.group(1)) if m else None))
        if "videoRenderer" in node:
            v = node["videoRenderer"]
            title = "".join(r.get("text", "") for r in v.get("title", {}).get("runs", []))
            length = (v.get("lengthText") or {}).get("simpleText")
            out.setdefault(v["videoId"], (title, _duration(length) if length else None))
        for value in node.values():
            _videos_in(value, out)
    elif isinstance(node, list):
        for value in node:
            _videos_in(value, out)


def _continuation(node):
    """The token for the next page of videos, if YouTube gave one."""
    found = re.search(r'"continuationCommand": \{"token": "([^"]+)"', json.dumps(node))
    return found.group(1) if found else None


def videos(channel, fetch, post=request_json, pages=10):
    """Every public video on the channel's Videos tab: [{id, title, seconds, url}]."""
    kind, html = fetch(channel)
    m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
    if not m:
        raise ValueError("the channel page has no video data (YouTube changed its page)")
    data = json.loads(m.group(1))
    found = {}
    _videos_in(data, found)
    version = re.search(r'"INNERTUBE_CLIENT_VERSION":"([^"]+)"', html)
    token = _continuation(data)
    for _ in range(pages):
        if not token or not version:
            break
        more = post("https://www.youtube.com/youtubei/v1/browse",
                    {"context": {"client": {"clientName": "WEB", "clientVersion": version.group(1)}},
                     "continuation": token})
        before = len(found)
        _videos_in(more, found)
        token = _continuation(more) if len(found) > before else None
    return [{"id": vid, "title": t, "seconds": s, "url": f"https://www.youtube.com/watch?v={vid}"}
            for vid, (t, s) in found.items()]


def video_topic(cfg, title):
    for rule in cfg.get("rules", []):
        if re.search(rule["match"], title, re.I):
            return rule["topic"]
    return cfg["topic"]


# ---------- the whole count ----------

def summary(pages, vids, topics):
    """Totals by format and by topic, and the videos' minutes. Formats are never added together."""
    by_topic = {t: {f: 0 for f in FORMATS} | {"videos": 0, "seconds": 0} for t in topics}
    totals = {f: 0 for f in FORMATS} | {"videos": 0, "seconds": 0, "bilingual_pages": 0}
    for p in pages:
        by_topic.setdefault(p["topic"], {f: 0 for f in FORMATS} | {"videos": 0, "seconds": 0})[p["format"]] += 1
        totals[p["format"]] += 1
        if p["format"] != "post" and len(p["langs"]) > 1:
            totals["bilingual_pages"] += 1
    for v in vids:
        t = by_topic.setdefault(v["topic"], {f: 0 for f in FORMATS} | {"videos": 0, "seconds": 0})
        t["videos"] += 1
        t["seconds"] += v["seconds"] or 0
        totals["videos"] += 1
        totals["seconds"] += v["seconds"] or 0
    totals["bilingual_posts"] = sum(1 for p in pages if p["format"] == "post" and len(p["langs"]) > 1)
    return {"totals": totals, "by_topic": by_topic}


def collect(cfg, previous, stamp, log=print, fetch=request_text, post=request_json):
    """The published-work file: every configured site and the channel, each failing on its own."""
    def fetch_text(url):
        return fetch(url)

    old_sources = {s["name"]: s for s in previous.get("sources", [])}
    pages, sources = [], []
    for site in cfg.get("sites", []):
        try:
            found = site_pages(site, fetch_text)
            pages += found
            sources.append({"name": site["name"], "base": site["base"], "ok": True, "count": len(found),
                            "collected_at": stamp, "error": None, "stale_since": None})
            log(f"ok    published {site['name']}: {len(found)} pages")
        except Exception as e:  # one site down must not stop the rest
            kept = [p for p in previous.get("pages", []) if p.get("site") == site["name"]]
            old = old_sources.get(site["name"], {})
            pages += kept
            sources.append({"name": site["name"], "base": site["base"], "ok": False, "count": len(kept),
                            "collected_at": old.get("collected_at"), "error": str(e),
                            "stale_since": old.get("stale_since") or old.get("collected_at") or stamp})
            log(f"FAIL  published {site['name']}: {e} (kept {len(kept)} pages)")
    vids = []
    yt = cfg.get("youtube")
    if yt:
        try:
            vids = [v | {"topic": video_topic(yt, v["title"])} for v in videos(yt["channel"], fetch_text, post)]
            sources.append({"name": "YouTube", "base": yt["channel"], "ok": True, "count": len(vids),
                            "collected_at": stamp, "error": None, "stale_since": None})
            log(f"ok    published YouTube: {len(vids)} videos")
        except Exception as e:
            vids = previous.get("videos", [])
            old = old_sources.get("YouTube", {})
            sources.append({"name": "YouTube", "base": yt["channel"], "ok": False, "count": len(vids),
                            "collected_at": old.get("collected_at"), "error": str(e),
                            "stale_since": old.get("stale_since") or old.get("collected_at") or stamp})
            log(f"FAIL  published YouTube: {e} (kept {len(vids)} videos)")
    topics = cfg.get("topics", [])
    return {"generated_at": stamp, "topics": topics, "formats": list(FORMATS), "sources": sources,
            "summary": summary(pages, vids, topics), "pages": pages, "videos": vids}
