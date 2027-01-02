"""The door on this computer only (127.0.0.1): Cadence in the browser, and the Chrome extension.

Who gets in:
  * the Host must be this computer (so a web site can't reach it under another name);
  * Cadence: only its own address as Origin, and for everything but pairing a token that pairing gave;
  * pairing: a six-digit code shown here and in Cadence, and a Yes on this computer;
  * the extension: a chrome-extension Origin and its header.
"""
from __future__ import annotations

import hashlib
import json
import secrets
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from . import VERSION

RESEND = 30          # a command not acknowledged by then goes again
STALE_START = 90     # "start now" is worth nothing later: Cadence may open hours afterwards
PAIR_FOR = 120
MAX_BODY = 400_000


class Hub:
    """What the server and the tracking loop share: the plan Cadence sent, and what waits to be told to it."""

    def __init__(self, data: Path, confirm, clock=time.time):
        self.data, self.confirm, self.clock = data, confirm, clock
        self.cond = threading.Condition()
        self.commands: dict[str, dict] = {}
        self.sent: dict[str, float] = {}
        self.plan_at = 0.0
        self.pending: dict | None = None
        self.refused_at = 0.0
        self.agent = ""            # the browser Cadence talks from: the panel opens in the same one
        self.plan = self._read("plan.json", {})
        self.tokens = self._read("tokens.json", [])
        for c in self._read("outbox.json", []):       # history still to be handed over survives a restart
            self.commands[c["id"]] = c

    def _read(self, name, other):
        try:
            return json.loads((self.data / name).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return other

    def _write(self, name, value):
        tmp = self.data / (name + ".new")
        tmp.write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")
        tmp.replace(self.data / name)

    # -- plan
    def set_plan(self, plan: dict):
        if not isinstance(plan, dict) or plan.get("v") != 1 or not isinstance(plan.get("rows"), list):
            return
        self.plan, self.plan_at = plan, self.clock()
        self._write("plan.json", plan)

    # -- commands
    def push(self, command: dict, key: str | None = None):
        """`key` names what it is about: a newer one takes the place of an older one still waiting."""
        cid = key or secrets.token_hex(6)
        with self.cond:
            self.commands.pop(cid, None)      # a newer one goes to the end: a stop must stay before the start after it
            self.commands[cid] = {**command, "id": cid, "born": time.time()}
            self.sent.pop(cid, None)
            self._keep()
            self.cond.notify_all()

    def _keep(self):
        self._write("outbox.json", [c for c in self.commands.values() if c["type"] == "screen"])

    def ack(self, ids):
        with self.cond:
            if any(self.commands.pop(i, None) for i in ids if isinstance(i, str)):
                self._keep()

    def drop(self, *types):
        with self.cond:
            self.commands = {i: c for i, c in self.commands.items() if c["type"] not in types}
            self._keep()

    def _due(self):
        now = time.time()
        for i, c in list(self.commands.items()):
            if c["type"] == "start" and now - c.get("born", 0) > STALE_START:
                del self.commands[i]
        due = [c for i, c in self.commands.items() if now - self.sent.get(i, 0) >= RESEND][:40]
        for c in due:
            self.sent[c["id"]] = now
        return due

    def wait(self, seconds: float) -> list[dict]:
        end = time.time() + seconds
        with self.cond:
            while True:
                due = self._due()
                left = end - time.time()
                if due or left <= 0:
                    return due
                self.cond.wait(min(left, 5))

    # -- pairing
    def pair_start(self) -> dict | None:
        now = time.time()
        if (self.pending and self.pending["state"] == "waiting" and now - self.pending["at"] < PAIR_FOR) \
                or now - self.refused_at < 30:
            return None
        p = {"id": secrets.token_urlsafe(16), "code": f"{secrets.randbelow(10**6):06d}", "state": "waiting", "at": now}
        self.pending = p

        def ask():
            yes = False
            try:
                yes = bool(self.confirm(p["code"]))
            finally:
                if yes and time.time() - p["at"] < PAIR_FOR:
                    token = secrets.token_urlsafe(32)
                    self.tokens = (self.tokens + [hashlib.sha256(token.encode()).hexdigest()])[-5:]
                    self._write("tokens.json", self.tokens)
                    p.update(state="ok", token=token)
                else:
                    self.refused_at = time.time()
                    p["state"] = "no"

        threading.Thread(target=ask, daemon=True, name="pair").start()
        return {"id": p["id"], "code": p["code"]}

    def pair_status(self, pid: str) -> dict:
        p = self.pending
        if not p or not secrets.compare_digest(p["id"], pid or ""):
            return {"state": "no"}
        if p["state"] == "ok":
            self.pending = None            # the token is handed over once
            return {"state": "ok", "token": p["token"]}
        return {"state": "no" if time.time() - p["at"] >= PAIR_FOR else p["state"]}

    def authed(self, header: str) -> str | None:
        if not header.startswith("Bearer "):
            return None
        h = hashlib.sha256(header[7:].encode()).hexdigest()
        return h if any(secrets.compare_digest(h, t) for t in self.tokens) else None

    def unpair(self, h: str):
        self.tokens = [t for t in self.tokens if t != h]
        self._write("tokens.json", self.tokens)


class Server(ThreadingHTTPServer):
    allow_reuse_address = False
    daemon_threads = True

    def server_bind(self):
        import socket
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):       # Windows: a second copy must not share the port
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        else:
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        super().server_bind()


def serve(hub: Hub, origins: list[str], port: int, extension=None, cadence=None, act=None) -> Server:
    """`extension` answers the Chrome extension and the command line, `cadence` the paired app (both
    (path, body) -> dict or None), and `act` a button of a notification: act(nonce) -> (address, page)."""

    class Handler(BaseHTTPRequestHandler):
        server_version = "cadence-companion"

        def log_message(self, *_a):
            pass

        def _send(self, obj, code=200):
            body = json.dumps(obj, ensure_ascii=False).encode() if obj is not None else b""
            self.send_response(code)
            origin = self.headers.get("Origin", "")
            if origin in origins:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _host_ok(self):
            p = self.server.server_address[1]
            return self.headers.get("Host", "") in (f"127.0.0.1:{p}", f"localhost:{p}")

        def do_OPTIONS(self):
            origin = self.headers.get("Origin", "")
            if not self._host_ok() or origin not in origins:
                return self._send({"error": "forbidden"}, 403)
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST")
            self.send_header("Access-Control-Allow-Headers", "authorization, content-type")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Access-Control-Max-Age", "600")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_GET(self):
            self._route({})

        def do_POST(self):
            try:
                n = int(self.headers.get("Content-Length") or 0)
                if not 0 <= n <= MAX_BODY:
                    return self._send({"error": "size"}, 413)
                body = json.loads(self.rfile.read(n) or b"{}")
                assert isinstance(body, dict)
            except (ValueError, AssertionError):
                return self._send({"error": "json"}, 400)
            self._route(body)

        def _route(self, body):
            u = urlparse(self.path)
            origin = self.headers.get("Origin", "")
            if not self._host_ok():
                return self._send({"error": "host"}, 403)
            if u.path == "/act" and self.command == "GET":
                return self._act(u, origin)
            if u.path.startswith("/cadence/"):
                return self._cadence(u, origin, body)
            # the extension, and this computer's own command line (which sends no Origin)
            if origin and not origin.startswith("chrome-extension://"):
                return self._send({"error": "forbidden"}, 403)
            if self.headers.get("X-Focus") != "1":
                return self._send({"error": "forbidden"}, 403)
            got = extension(u.path, body) if extension else None
            return self._send(got, 200) if got is not None else self._send({"error": "not found"}, 404)

        def _act(self, u, origin):
            # a click in a notification opens this: no web page may send it, and its one-time word is the key
            if origin or self.headers.get("Sec-Fetch-Site", "none") not in ("none",) or not act:
                return self._send({"error": "forbidden"}, 403)
            where, page = act(parse_qs(u.query).get("n", [""])[0])
            data = page.encode()
            self.send_response(302 if where else 200)
            if where:
                self.send_header("Location", where)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)

        def _cadence(self, u, origin, body):
            path, post = u.path[9:], self.command == "POST"
            if path == "hello":
                return self._send({"app": "cadence-companion", "v": VERSION})
            if origin not in origins:
                return self._send({"error": "origin"}, 403)
            if path == "pair/start" and post:
                p = hub.pair_start()
                return self._send(p) if p else self._send({"error": "busy"}, 429)
            if path == "pair/status" and not post:
                return self._send(hub.pair_status(parse_qs(u.query).get("id", [""])[0]))
            who = hub.authed(self.headers.get("Authorization", ""))
            if not who:
                return self._send({"error": "token"}, 401)
            if not post and path != "talk":
                return self._send({"error": "not found"}, 404)
            if path == "sync":
                hub.agent = self.headers.get("User-Agent", "")[:300]
                hub.set_plan(body.get("plan"))
                hub.ack(body.get("done") or [])
                wait = body.get("wait")
                got = hub.wait(min(25, max(0, wait if isinstance(wait, (int, float)) else 0)))
                return self._send({"commands": got, "v": VERSION})
            if path == "plan":
                hub.set_plan(body.get("plan"))
                return self._send({"ok": True})
            if path == "unpair":
                hub.unpair(who)
                return self._send({"ok": True})
            got = cadence(path, body) if cadence else None
            return self._send(got) if got is not None else self._send({"error": "not found"}, 404)

    srv = Server(("127.0.0.1", port), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True, name="http").start()
    return srv
