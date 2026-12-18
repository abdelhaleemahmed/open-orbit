"""HTTP for every tracker: GET and POST of JSON, with retries and a timeout.

Its own file because all three adapters share it, and because the retry rule is a
decision worth reading in one place: trackers sometimes answer with a server error
(5xx) or cut a reply off mid-way, and both are worth a few more tries; anything else
(401, 403, 404, a JSON body that parses) is an answer and is returned or raised at once.
"""
import http.client
import json
import socket
import time
import urllib.error
import urllib.request

USER_AGENT = "open-orbit (+https://github.com/abdelhaleemahmed/open-orbit)"
TIMEOUT = 30          # seconds for one request
TRIES = 4             # one try plus three retries
BACKOFF = 2.0         # seconds; the n-th retry waits n * BACKOFF


class HttpError(Exception):
    """A request that failed for good. `status` is the HTTP status, or None."""

    def __init__(self, message, status=None):
        super().__init__(message)
        self.status = status


def _once(request):
    """One request; returns the parsed JSON, or raises (retryable, error)."""
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT) as res:
            body = res.read()
    except urllib.error.HTTPError as e:
        e.close()   # the error reply holds the connection open until closed
        retryable = e.code >= 500
        raise _Failure(retryable, HttpError(f"HTTP {e.code} from {request.full_url}", e.code))
    except (urllib.error.URLError, socket.timeout, http.client.IncompleteRead,
            http.client.RemoteDisconnected, ConnectionError) as e:
        raise _Failure(True, HttpError(f"{type(e).__name__}: {e} ({request.full_url})"))
    try:
        return json.loads(body)
    except ValueError:
        raise _Failure(True, HttpError(f"reply was cut off or not JSON ({request.full_url})"))


class _Failure(Exception):
    def __init__(self, retryable, error):
        super().__init__(str(error))
        self.retryable, self.error = retryable, error


def request_json(url, data=None, headers=None, sleep=time.sleep):
    """GET (or POST, when `data` is given) and return the JSON reply, retrying 5xx and cut-offs."""
    h = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    h.update(headers or {})
    body = None
    if data is not None:
        body = json.dumps(data).encode()
        h["Content-Type"] = "application/json"
    for attempt in range(1, TRIES + 1):
        req = urllib.request.Request(url, data=body, headers=h, method="POST" if body else "GET")
        try:
            return _once(req)
        except _Failure as f:
            if not f.retryable or attempt == TRIES:
                raise f.error from None
            sleep(BACKOFF * attempt)


def _text_once(request):
    """One GET; returns (content type, text), or raises _Failure like _once."""
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT) as res:
            kind = res.headers.get("Content-Type", "")
            body = res.read()
    except urllib.error.HTTPError as e:
        e.close()
        raise _Failure(e.code >= 500, HttpError(f"HTTP {e.code} from {request.full_url}", e.code))
    except (urllib.error.URLError, socket.timeout, http.client.IncompleteRead,
            http.client.RemoteDisconnected, ConnectionError) as e:
        raise _Failure(True, HttpError(f"{type(e).__name__}: {e} ({request.full_url})"))
    return kind, body.decode("utf-8", "replace")


def request_text(url, headers=None, sleep=time.sleep):
    """GET a page and return (content type, text), with the same retries as request_json.

    For the published-work crawl, which reads HTML pages rather than tracker JSON.
    """
    h = {"User-Agent": USER_AGENT, "Accept": "text/html,*/*;q=0.5"}
    h.update(headers or {})
    for attempt in range(1, TRIES + 1):
        try:
            return _text_once(urllib.request.Request(url, headers=h))
        except _Failure as f:
            if not f.retryable or attempt == TRIES:
                raise f.error from None
            sleep(BACKOFF * attempt)
