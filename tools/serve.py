"""Local preview: serves site/ at / and data/ at /data/, the same paths the page uses on GitHub Pages.

Its own file because the preview is a tool, not part of the site or the collector: nothing on Pages
runs it. Standard library only. Listens on 127.0.0.1 only.
    python3 tools/serve.py [port]        # default 4321
"""
import functools
import http.server
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/data/"):
            base, rest = os.path.join(ROOT, "data"), clean[len("/data/"):]
        else:
            base, rest = os.path.join(ROOT, "site"), clean.lstrip("/")
        full = os.path.normpath(os.path.join(base, rest))
        return full if full.startswith(base) else base   # no escaping the two folders

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4321
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler))
    print(f"contrib-watch preview: http://127.0.0.1:{port}/  (Ctrl-C to stop)")
    server.serve_forever()


if __name__ == "__main__":
    main()
