"""collector.http against a real HTTP server on 127.0.0.1: which failures are retried, which are not.

Its own file because it is the only test that opens sockets: a small server answers from a script
(503 then 200, a 404, a reply cut off mid-way), so the retry rule is checked on real HTTP, not mocks.
"""
import http.server
import json
import threading
import unittest

from collector import http as H


class Script(http.server.BaseHTTPRequestHandler):
    plan = []   # what to answer, one entry per request: (status, body)
    hits = 0

    def do_GET(self):
        Script.hits += 1
        status, body = Script.plan.pop(0)
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body) + (10 if body.startswith(b"{\"cut") else 0)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


class Retries(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Script)
        cls.url = f"http://127.0.0.1:{cls.server.server_address[1]}/x"
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def run_plan(self, plan):
        Script.plan, Script.hits = list(plan), 0
        return H.request_json(self.url, sleep=lambda s: None)

    def test_server_error_then_success(self):
        self.assertEqual(self.run_plan([(503, b"{}"), (502, b"{}"), (200, b'{"ok": 1}')]), {"ok": 1})
        self.assertEqual(Script.hits, 3)

    def test_not_found_is_not_retried(self):
        with self.assertRaises(H.HttpError) as e:
            self.run_plan([(404, b"{}")])
        self.assertEqual(e.exception.status, 404)
        self.assertEqual(Script.hits, 1)

    def test_cut_off_reply_is_retried(self):
        self.assertEqual(self.run_plan([(200, b'{"cut'), (200, json.dumps({"ok": 2}).encode())]), {"ok": 2})
        self.assertEqual(Script.hits, 2)

    def test_gives_up_after_four_tries(self):
        with self.assertRaises(H.HttpError):
            self.run_plan([(500, b"{}")] * 4)
        self.assertEqual(Script.hits, 4)


if __name__ == "__main__":
    unittest.main()
