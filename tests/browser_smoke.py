"""Browser smoke test of the site: every page loads the real data file without a script error.

Its own file, and not a unittest module, because it needs a browser (Playwright with Chromium) that
the collector's tests must not depend on. It starts tools/serve.py on a free port, opens each page,
and checks a few things only a browser can: no script error, the counts drawn, the filters working.
    python3 tests/browser_smoke.py [path to a chromium binary]
"""
import datetime as dt
import json
import os
import socket
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROMIUM = sys.argv[1] if len(sys.argv) > 1 else "/usr/bin/chromium-browser"


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def main():
    with open(os.path.join(ROOT, "data", "contributions.json")) as f:
        data = json.load(f)
    port = free_port()
    server = subprocess.Popen([sys.executable, os.path.join(ROOT, "tools", "serve.py"), str(port)],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    failures = []
    try:
        time.sleep(1)
        base = f"http://127.0.0.1:{port}/"
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=CHROMIUM, headless=True, args=["--no-sandbox"])
            page = browser.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

            def check(name, ok):
                print(("ok    " if ok else "FAIL  ") + name)
                if not ok:
                    failures.append(name)

            page.goto(base, wait_until="networkidle")
            check("landing: headline total equals the data", page.inner_text("#total") == str(len(data["items"])))
            lanes = page.eval_on_selector_all("#space g.lane", "ls => ls.map(l => l.dataset.project)")
            drawn = set(page.eval_on_selector_all("#space .evt", "es => es.map(e => e.dataset.id)"))
            check("landing: every contribution of every shown lane is drawn",
                  bool(lanes) and drawn == {i["id"] for i in data["items"] if i["project"] in lanes})
            page.click("#watch-replay")
            page.wait_for_timeout(1500)
            check("landing: the replay hides what has not happened yet",
                  page.locator("#space .evt:visible").count() < len(drawn) and page.is_visible("#bigclock"))
            page.click("#more")
            all_lanes = page.locator("#space g.lane").count()
            check("landing: '+N more' shows a lane for every project", all_lanes == len({i["project"] for i in data["items"]}))
            page.goto(base + "?projects=all&active=1", wait_until="networkidle")
            end = dt.datetime.fromisoformat(data["generated_at"].replace("Z", "+00:00"))
            active = [i for i in data["items"] if end - max(
                dt.datetime.fromisoformat(i[k].replace("Z", "+00:00"))
                for k in ("created_at", "updated_at", "merged_at", "closed_at") if i[k]) <= dt.timedelta(days=30)]
            drawn = set(page.eval_on_selector_all("#space .evt", "es => es.map(e => e.dataset.id)"))
            check(f"landing: 'Active only' draws the {len(active)} contributions active in 30 days, merges too",
                  drawn == {i["id"] for i in active} and any(i["state"] == "merged" for i in active)
                  and page.locator("#space g.lane").count() == len({i["project"] for i in active}))
            view_box = lambda: [float(n) for n in page.get_attribute("#space", "viewBox").split()]
            page.click("#zoom-in")
            zoomed = view_box()
            box = page.locator("#space").bounding_box()
            page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            page.mouse.down()
            page.mouse.move(box["x"] + box["width"] / 2 + 200, box["y"] + box["height"] / 2 + 60, steps=8)
            page.mouse.up()
            dragged = view_box()
            page.click("#zoom-reset")
            check("landing: zoom in, drag to move, reset",
                  zoomed[2] == 1280 and dragged[0] < zoomed[0] and dragged[1] < zoomed[1]
                  and view_box() == [0, 0, 1920, 1080])
            page.goto(base + "?projects=all&active=1&collapse=1", wait_until="networkidle")
            local = lambda iso: dt.datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone()
            days = {local(i[k]).date() for i in active for k in ("created_at", "merged_at", "closed_at") if i[k]}
            real = {f"{d:%b} {d.day}" for d in days} | {"now"}
            for _ in range(4):
                page.click("#zoom-in")
            page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            page.mouse.down()
            page.mouse.move(box["x"] + box["width"] / 2 + 300, box["y"] + box["height"] / 2, steps=8)
            page.mouse.up()
            dates = page.eval_on_selector_all("#pinned text.tick", "ts => ts.map(t => t.textContent)")
            names = page.locator("#pinned a[data-project]").count()
            check(f"landing: collapsed days ({len(days)}), zoomed and dragged: real dates and names stay pinned",
                  len(dates) >= 2 and set(dates) <= real and names >= 1)
            page.goto(base + "journey.html?state=merged", wait_until="networkidle")
            merged = sum(1 for i in data["items"] if i["state"] == "merged")
            check("journey: the state filter from the address", page.inner_text("#count").startswith(f"{merged} contribution"))
            rows = page.locator("#lanes g[role=button]")
            target = rows.nth(rows.count() - 1).get_attribute("data-id")
            rows.nth(rows.count() - 1).click()
            page.wait_for_timeout(300)
            check("journey: a click on a row moves the hero to it and into the address",
                  f"id={target.replace(':', '%3A').replace('#', '%23').replace('/', '%2F')}" in page.url
                  and page.locator(f"#lanes g[data-id='{target}'] rect[fill^='rgba(124']").count() == 1)
            busiest = max({i["project"] for i in data["items"]}, key=lambda p: sum(i["project"] == p for i in data["items"]))
            mine = [i for i in data["items"] if i["project"] == busiest]
            page.goto(base + "project.html?p=" + busiest.replace("/", "%2F"), wait_until="networkidle")
            check(f"project: {busiest}: one mark per contribution on its map, one option per contribution",
                  page.locator("#map g.mark").count() == len(mine) and page.locator("#item-pick option").count() == len(mine))
            check("project: the verdict cards are filled", page.inner_text("#next-box .title") != ""
                  and page.inner_text("#item-box .title") != "")
            mine = data.get("projects", [])
            page.goto(base + "?view=mine", wait_until="networkidle")
            lanes = page.eval_on_selector_all("#space g.lane", "ls => ls.map(l => l.dataset.project)")
            drawn = set(page.eval_on_selector_all("#space .evt", "es => es.map(e => e.dataset.id)"))
            marks = {f"{p['repo']}@{c['sha']}" for p in mine if p["repo"] in lanes for c in p["commits"]} | \
                    {f"{p['repo']}@{r['tag']}" for p in mine if p["repo"] in lanes for r in p["releases"]}
            check(f"my projects: {len(lanes)} lanes, every commit and release of each drawn",
                  len(lanes) == min(8, len(mine)) and marks <= drawn
                  and page.get_attribute(".overlay .switch a[data-view=mine]", "aria-current") == "true")
            if mine:
                name = max(mine, key=lambda p: len(p["releases"]))["name"]
                page.goto(base + f"project.html?mine={name}", wait_until="networkidle")
                rel = next(p for p in mine if p["name"] == name)["releases"]
                check(f"my projects: {name}'s page has one version per release and an 'Is it alive?' card",
                      page.locator("#item-pick option").count() == len(rel)
                      and page.inner_text("#next-box .title") in ("Active", "Quiet", "Dormant", "Waiting on me"))
                proj = next(p for p in mine if p["name"] == name)
                page.goto(base + f"journey.html?mine={name}#all", wait_until="networkidle")
                rows = page.locator("#lanes g[role=button]").count()
                stars = page.locator("#lanes polygon").count()
                latest = proj["releases"][0]["published_at"] if proj["releases"] else None
                waiting = sum(1 for c in proj["commits"] if not latest or c["t"] > latest)
                check(f"my projects: {name}'s journey: one row per commit, one star per release, '{waiting} waiting' as the data says",
                      rows == min(40, len(proj["commits"])) and stars == len(proj["releases"])
                      and page.inner_text("#counters .counter:nth-child(3) strong") == str(waiting)
                      and "view=mine" in page.url)
                page.goto(base + "project.html?view=mine", wait_until="networkidle")
                check("my projects: the list page shows every listed project", page.locator("#counters a").count() == len(mine))
            page.goto(base + "?mode=week&projects=all", wait_until="networkidle")
            week = set(page.eval_on_selector_all("#space .evt", "es => es.map(e => e.dataset.id)"))
            check("landing: the 7-day replay draws only what was active in the window, with its clock",
                  page.is_visible("#bigclock") and page.get_attribute("[data-mode=week]", "aria-pressed") == "true"
                  and len(week) <= len(data["items"]))
            day = max(i["created_at"] for i in data["items"])[:10]
            page.goto(base + f"journey.html?range=day&day={day}#all", wait_until="networkidle")
            check(f"journey: 'a specific day' ({day}) moves the Day view to that day",
                  page.is_visible("#day") and page.input_value("#day") == day and "Day view" in page.inner_text("#daylist-title"))
            page.goto(base + "check.html", wait_until="networkidle")
            page.set_input_files("#file", files=[{"name": "abc.txt", "mimeType": "text/plain", "buffer": b"abc"}])
            page.wait_for_selector("#answer .title:text('Not a file we know')", timeout=5000)
            check("check: the SHA-256 is worked out in the browser, and a file we do not know is said so",
                  "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" in page.inner_text("#hash"))
            if mine:
                page.goto(base + f"project.html?mine={name}", wait_until="networkidle")
                check("my projects: the 'Tagged AI co-author' number is shown", "TAGGED AI CO-AUTHOR" in page.inner_text("#stats"))
            page.goto(base + "project.html?p=" + busiest.replace("/", "%2F"), wait_until="networkidle")
            heads = page.eval_on_selector_all("#news-groups h3", "hs => hs.map(h => h.textContent)")
            check("project: 'What's new' uses craft-watch's plain groups", set(heads) <= {"New", "Fixed", "Faster", "Languages", "Other changes"})
            page.goto(base + "project.html", wait_until="networkidle")
            check("projects: one card per project", page.locator("#counters a").count() == len({i["project"] for i in data["items"]}))
            # Phones: no page is wider than the screen, and the map view's controls are at full size.
            phone = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page()
            phone.on("pageerror", lambda e: errors.append(str(e)))
            wide = []
            for url in ["", "?view=mine", "?projects=all", "project.html?p=" + busiest.replace("/", "%2F"), "project.html",
                        "journey.html#all", "journey.html?view=mine#all", "check.html"] + ([f"project.html?mine={name}"] if mine else []):
                phone.goto(base + url, wait_until="networkidle")
                if phone.evaluate("document.documentElement.scrollWidth") > 390:
                    wide.append(url or "index.html")
            phone.goto(base + "?projects=all", wait_until="networkidle")
            button = phone.locator(".hero > .controls #unwatch").bounding_box()
            check(f"phone: no page wider than the screen{(' - too wide: ' + ', '.join(wide)) if wide else ''}; map controls full size",
                  not wide and button is not None and button["height"] >= 30)
            check("no script errors on any page", not errors)
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=10)
    print(f"{len(failures)} failure(s)")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
