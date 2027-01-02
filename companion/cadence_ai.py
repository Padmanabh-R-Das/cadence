#!/usr/bin/env python3
"""Read a Cadence plan and change it, from a program the student runs. Python standard library only.

    python cadence_ai.py login              save the key (asked without showing it)
    python cadence_ai.py read               the plan in few words
    python cadence_ai.py write changes.json check and send changes ('-' reads them from the input)
    python cadence_ai.py write --dry-run -  check only

The key comes from Cadence (Settings, Change the plan with AI, "My AI should know...", "I run my own script").
It lives in a local file, by default ~/.cadence/key, and is never printed. The copy of the plan it opens is sealed with
AES-256-GCM, and the key itself is never sent to the database. See AI.md.
"""
from __future__ import annotations

import argparse
import base64
import datetime as dt
import getpass
import hashlib
import hmac
import json
import os
import random
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

REST = "https://firestore.googleapis.com/v1/projects/cadence-today/databases/(default)/documents"
KEY_RX = re.compile(r"(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])")
MAX_CHANGES, MAX_CHARS = 60, 40000
DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


class Trouble(Exception):
    """Something to tell the student, in words that never hold the key."""


# ── the key and the address ──────────────────────────────────────────────
def key_path(given: str | None = None) -> Path:
    return Path(given or os.environ.get("CADENCE_KEY_FILE") or Path.home() / ".cadence" / "key")


def load_key(given: str | None = None) -> str:
    p = key_path(given)
    try:
        text = p.read_text(encoding="utf-8-sig").strip()
    except OSError:
        raise Trouble(f"No key at {p}. Run: python cadence_ai.py login") from None
    if not KEY_RX.fullmatch(text):
        raise Trouble(f"The file {p} does not hold a Cadence key. Run login again.")
    return text


def save_key(text: str, given: str | None = None) -> Path:
    # what is pasted may be the key alone or the whole instructions that hold it
    found = set(KEY_RX.findall(text))
    if len(found) != 1:
        raise Trouble("No single 43-character key in that text.")
    p = key_path(given)
    p.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(p, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(found.pop())
    return p


def rest_base() -> str:
    base = os.environ.get("CADENCE_REST")
    if not base:
        return REST
    # an old key is part of the address, so another address is only ever this computer (a test database)
    if urlparse(base).hostname not in ("127.0.0.1", "localhost"):
        raise Trouble("CADENCE_REST may only point at this computer.")
    return base.rstrip("/")


def http(method: str, url: str, body: dict | None = None) -> tuple[int, dict]:
    req = urllib.request.Request(url, method=method, data=None if body is None else json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, {}
    except (urllib.error.URLError, OSError, ValueError):
        raise Trouble("Cadence could not be reached. Check the connection.") from None


# ── the seal ─────────────────────────────────────────────────────────────
# The copy of the plan is sealed with AES-256-GCM (app/src/data/bridge.ts does the same in the browser). Written out here
# because this program must run where nothing can be installed. Both the document's name and the sealing key are made
# from the Cadence key with SHA-256, so the database never sees the key itself.
def derive(key: str) -> tuple[str, bytes]:
    """(the document's name, the 32-byte sealing key)"""
    name = hashlib.sha256(b"cadence-bridge-id|" + key.encode()).digest()
    return (base64.urlsafe_b64encode(name).decode().rstrip("=")[:43],
            hashlib.sha256(b"cadence-bridge-seal|" + key.encode()).digest())


def _xtime(a: int) -> int:
    return ((a << 1) ^ (0x1B if a & 0x80 else 0)) & 0xFF


def _tables() -> tuple[list[int], list[list[int]]]:
    """The AES S-box, and the four tables that do a whole round a byte at a time."""
    power, log = [1] * 255, [0] * 256
    for i in range(1, 255):
        power[i] = power[i - 1] ^ _xtime(power[i - 1])  # times 3
    for i, v in enumerate(power):
        log[v] = i
    box = []
    for x in range(256):
        v = power[(255 - log[x]) % 255] if x else 0
        r = v
        for n in range(1, 5):
            r ^= ((v << n) | (v >> (8 - n))) & 0xFF
        box.append(r ^ 0x63)
    first = [(_xtime(v) << 24) | (v << 16) | (v << 8) | (_xtime(v) ^ v) for v in box]
    return box, [[((w >> r) | (w << (32 - r))) & 0xFFFFFFFF for w in first] for r in (0, 8, 16, 24)]


_SBOX, _ROUND = _tables()


def _word(w: int) -> int:
    return (_SBOX[w >> 24] << 24) | (_SBOX[(w >> 16) & 255] << 16) | (_SBOX[(w >> 8) & 255] << 8) | _SBOX[w & 255]


def _schedule(key: bytes) -> list[int]:
    w = [int.from_bytes(key[i:i + 4], "big") for i in range(0, 32, 4)]
    rcon = 1
    for i in range(8, 60):
        t = w[i - 1]
        if i % 8 == 0:
            t = _word(((t << 8) | (t >> 24)) & 0xFFFFFFFF) ^ (rcon << 24)
            rcon = _xtime(rcon)
        elif i % 8 == 4:
            t = _word(t)
        w.append(w[i - 8] ^ t)
    return w


def _encrypt(w: list[int], block: int) -> int:
    """One block of AES-256, as a 128-bit number. GCM never needs the way back."""
    t0, t1, t2, t3 = _ROUND
    a, b, c, d = (((block >> s) & 0xFFFFFFFF) ^ w[i] for i, s in enumerate((96, 64, 32, 0)))
    for k in range(4, 56, 4):
        a, b, c, d = (t0[a >> 24] ^ t1[(b >> 16) & 255] ^ t2[(c >> 8) & 255] ^ t3[d & 255] ^ w[k],
                      t0[b >> 24] ^ t1[(c >> 16) & 255] ^ t2[(d >> 8) & 255] ^ t3[a & 255] ^ w[k + 1],
                      t0[c >> 24] ^ t1[(d >> 16) & 255] ^ t2[(a >> 8) & 255] ^ t3[b & 255] ^ w[k + 2],
                      t0[d >> 24] ^ t1[(a >> 16) & 255] ^ t2[(b >> 8) & 255] ^ t3[c & 255] ^ w[k + 3])
    out = 0
    for i, (x, y, z, v) in enumerate(((a, b, c, d), (b, c, d, a), (c, d, a, b), (d, a, b, c))):
        out = (out << 32) | (((_SBOX[x >> 24] << 24) | (_SBOX[(y >> 16) & 255] << 16)
                              | (_SBOX[(z >> 8) & 255] << 8) | _SBOX[v & 255]) ^ w[56 + i])
    return out


def _ghash_table(h: int) -> list[list[int]]:
    """h times every byte in every one of the 16 places, so that a block costs 16 look-ups."""
    bits = []
    for _ in range(128):
        bits.append(h)
        h = (h >> 1) ^ (0xE1 << 120 if h & 1 else 0)
    table = []
    for place in range(16):
        row = [0] * 256
        for n in range(1, 256):
            low = n & -n
            row[n] = row[n ^ low] ^ bits[place * 8 + 8 - low.bit_length()]
        table.append(row)
    return table


def _stream(w: list[int], nonce: bytes, data: bytes) -> bytes:
    start = (int.from_bytes(nonce, "big") << 32) | 1
    out = bytearray()
    for i in range(0, len(data), 16):
        part = data[i:i + 16]
        pad = _encrypt(w, start + 1 + i // 16).to_bytes(16, "big")[:len(part)]
        out += (int.from_bytes(part, "big") ^ int.from_bytes(pad, "big")).to_bytes(len(part), "big")
    return bytes(out)


def _tag(w: list[int], nonce: bytes, sealed: bytes, aad: bytes) -> bytes:
    table = _ghash_table(_encrypt(w, 0))
    y = 0
    lengths = (len(aad) * 8).to_bytes(8, "big") + (len(sealed) * 8).to_bytes(8, "big")
    for part in (aad, sealed, lengths):
        for i in range(0, len(part), 16):
            x = (y ^ int.from_bytes(part[i:i + 16].ljust(16, b"\0"), "big")).to_bytes(16, "big")
            y = 0
            for row, byte in zip(table, x):
                y ^= row[byte]
    return (y ^ _encrypt(w, (int.from_bytes(nonce, "big") << 32) | 1)).to_bytes(16, "big")


def gcm_seal(key: bytes, nonce: bytes, plain: bytes, aad: bytes = b"") -> bytes:
    """AES-256-GCM: the sealed bytes with the 16-byte tag after them, as WebCrypto lays them out."""
    if len(key) != 32 or len(nonce) != 12:
        raise ValueError("AES-256-GCM takes a 32-byte key and a 12-byte nonce")
    w = _schedule(key)
    sealed = _stream(w, nonce, plain)
    return sealed + _tag(w, nonce, sealed, aad)


def gcm_open(key: bytes, nonce: bytes, box: bytes, aad: bytes = b"") -> bytes:
    if len(key) != 32 or len(nonce) != 12 or len(box) < 16:
        raise ValueError("not a sealed text")
    w = _schedule(key)
    sealed, tag = box[:-16], box[-16:]
    if not hmac.compare_digest(tag, _tag(w, nonce, sealed, aad)):
        raise ValueError("the seal does not match")
    return _stream(w, nonce, sealed)


def seal_text(key: str, text: str) -> dict:
    name, k = derive(key)
    nonce = os.urandom(12)
    box = gcm_seal(k, nonce, text.encode(), name.encode())
    return {"c": base64.b64encode(box).decode(), "n": base64.b64encode(nonce).decode()}


def open_text(key: str, c: str, n: str) -> str:
    name, k = derive(key)
    return gcm_open(k, base64.b64decode(n), base64.b64decode(c), name.encode()).decode()


NOT_SEALED = "Cadence hasn't sealed this copy yet; open Cadence once"


def _get(path: str) -> tuple[int, dict]:
    return http("GET", f"{rest_base()}/{path}")


def fetch(key: str, signal: bool = True) -> dict:
    """The snapshot, with when it was made, whether changes are allowed and whether it was sealed."""
    sealed = True
    code, doc = _get(f"bridge/{derive(key)[0]}")
    if code == 404:  # a key from before sealing, which Cadence has not been opened with since
        sealed = False
        code, doc = _get(f"bridge/{key}")
    if code == 404:
        raise Trouble("This key is no longer known: it was revoked or replaced in Cadence.")
    if code == 403:
        raise Trouble("This key has expired or was revoked. Make a new one in Cadence.")
    if code != 200:
        raise Trouble(f"Cadence answered {code}.")
    if not sealed:
        print(NOT_SEALED, file=sys.stderr)
    f = doc.get("fields", {})
    text = lambda name: f.get(name, {}).get("stringValue") or ""
    try:
        snap = json.loads(open_text(key, text("c"), text("n")) if sealed else text("snap") or "{}")
    except ValueError:
        raise Trouble("The plan could not be read.") from None
    got = {"snap": snap, "at": f.get("at", {}).get("timestampValue", ""),
           "write": bool(f.get("write", {}).get("booleanValue")), "sealed": sealed}
    # Cadence notes in the sealed copy that the old, unsealed one still exists. Saying "sealed" lets it remove that one.
    if sealed and signal and snap.get("old_copy"):
        try:
            _put(key, "sealed", _message(key, [{"do": "sealed"}], True))
        except Trouble:
            pass  # reading worked: it is said again next time
    return got


def _message(key: str, ops: list, sealed: bool) -> dict:
    text = json.dumps(ops, ensure_ascii=False, separators=(",", ":"))
    parts = seal_text(key, text) if sealed else {"ops": text}
    return {k: {"stringValue": v} for k, v in parts.items()}


def _put(key: str, slot: str, fields: dict) -> int:
    """Makes one inbox document, only if that place is free. "ops" is the old copy's field."""
    base = rest_base()
    box = key if "ops" in fields else derive(key)[0]
    name = f"{base.split('/v1/', 1)[1]}/bridge/{box}/inbox/{slot}"
    return http("POST", f"{base}:commit", {"writes": [{
        "update": {"name": name, "fields": fields},
        "currentDocument": {"exists": False},
        "updateTransforms": [{"fieldPath": "at", "setToServerValue": "REQUEST_TIME"}],
    }]})[0]


def send(key: str, ops: list, sealed: bool = True) -> str:
    """Puts one message in the inbox. Returns its slot."""
    fields = _message(key, ops, sealed)
    for n in random.sample(range(50), 50):
        slot = f"{n:02d}"
        code = _put(key, slot, fields)
        if code == 200:
            return slot
        if code == 409:  # the slot is taken: try another
            continue
        if code == 403:
            raise Trouble("Writing was refused: the key may read only, or it has expired.")
        raise Trouble(f"Cadence answered {code}.")
    raise Trouble("50 messages are waiting already. Open Cadence so that it takes them.")


# ── the ops: the same list as COMMANDS in app/src/model/ops.ts (a test keeps them alike) ──
def S(n=140):
    return ("str", n)


def N(a, b):
    return ("num", a, b)


D, T, U, B = ("date",), ("time",), ("url",), ("bool",)
TASK, EVENT, DOUBT, WEEKLY, ID = ("ref", "tasks"), ("ref", "exams_and_events"), ("ref", "open_doubts"), \
    ("ref", "weekly_busy"), ("str", 60)
WEEKDAYS, TEXTS, IDS = ("weekdays",), ("list",), ("ids",)
# name: (required, optional)
OPS: dict[str, tuple[dict, dict]] = {
    "add_task": ({"title": S()}, {"minutes": N(5, 600), "subject": S(), "due": D, "own": B, "on": D, "at": T,
                                  "repeat": WEEKDAYS, "note": S(300), "url": U, "needs": IDS}),
    "done_task": ({"id": TASK}, {"title": S(), "minutes": N(1, 600)}),
    "move_task": ({"id": TASK}, {"on": D, "at": ("time_or_empty",), "due": D, "own": B, "needs": IDS}),
    "remove_task": ({"id": TASK}, {}),
    "task_steps": ({"id": TASK, "steps": TEXTS}, {"done": TEXTS}),
    "add_exam": ({"title": S(), "date": D}, {"subject": S(), "from": T, "to": T, "covers_up_to": S()}),
    "move_exam": ({"id": EVENT, "date": D}, {}),
    "add_event": ({"title": S(), "date": D}, {"from": T, "to": T, "url": U}),
    "remove_event": ({"id": EVENT}, {}),
    "add_subject": ({"name": S()}, {"topics": TEXTS, "exam": D}),
    "add_topics": ({"subject": S(), "topics": TEXTS}, {}),
    "topic_done": ({"topic": S()}, {"subject": S()}),
    "busy": ({"date": D, "from": T, "to": T}, {"title": S()}),
    "day_off": ({"date": D}, {"until": D}),
    "vacation": ({"date": D, "until": D}, {}),
    "study_time": ({}, {"class_day_minutes": N(15, 720), "free_day_minutes": N(15, 840),
                        "class_day_hours": TEXTS, "free_day_hours": TEXTS}),
    "solved": ({"problem": S(90)}, {"title": S(), "alone": B}),
    "road": ({"goal": S(90), "by": D, "steps": ("steps",)}, {}),
    "answer": ({"id": DOUBT, "text": S(5000)}, {}),
    "message": ({"text": S(400)}, {}),
    "brief": ({"text": S(8000)}, {"date": D}),
    "rename_goal": ({"id": ID, "title": S()}, {}),
    "star_area": ({"title": S(), "area": S(20)}, {}),
    "remove_finding": ({"id": ID}, {}),
    "replace_finding": ({"id": ID, "by": ID}, {}),
    "finding": ({"title": S()}, {"text": S(1500), "action": S(300), "effort": S(30), "when": S(40), "area": S(40),
                                 "url": U, "goal": S(80), "sure": S(20)}),
    "page": ({"area": S(40), "title": S(), "text": S(20000)}, {}),
    "profile": ({}, {"branch": S(60), "semester": N(1, 12), "session_minutes": N(20, 120), "focus_days": N(0, 14),
                     "days_without_classes": WEEKDAYS}),
    "add_weekly": ({"title": S(), "days": WEEKDAYS, "from": T, "to": T}, {"kind": S(8)}),
    "remove_weekly": ({"id": WEEKLY}, {}),
    "add_goal": ({"title": S()}, {"by": D}),
    "screen_time": ({"date": D, "minutes": N(1, 1440)}, {"by_kind": ("map",), "by_subject": ("map",),
                                                        "by_site": ("map",), "noticed": TEXTS}),
}


def _is_date(v) -> bool:
    try:
        return isinstance(v, str) and len(v) == 10 and bool(dt.date.fromisoformat(v))
    except ValueError:
        return False


def _is_time(v) -> bool:
    return isinstance(v, str) and bool(re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", v))


def _wrong(kind: tuple, v, snap: dict | None) -> str:
    """What is wrong with one value, or empty."""
    k = kind[0]
    if k == "str":
        return "" if isinstance(v, str) and v.strip() and len(v) <= kind[1] else f"words, at most {kind[1]} characters"
    if k == "num":
        return "" if type(v) in (int, float) and kind[1] <= v <= kind[2] else f"a number from {kind[1]} to {kind[2]}"
    if k == "date":
        return "" if _is_date(v) else "a real date, YYYY-MM-DD"
    if k == "time":
        return "" if _is_time(v) else "a time, HH:MM"
    if k == "time_or_empty":
        return "" if v == "" or _is_time(v) else "a time, HH:MM, or empty"
    if k == "url":
        return "" if isinstance(v, str) and re.fullmatch(r"https://[^\s\"'<>]+", v) else "an https address"
    if k == "bool":
        return "" if isinstance(v, bool) else "true or false"
    if k == "weekdays":
        ok = isinstance(v, list) and all(isinstance(x, str) and x[:3].lower() in DAYS for x in v)
        return "" if ok else "a list of weekdays"
    if k in ("list", "ids"):
        return "" if isinstance(v, list) and all(isinstance(x, str) for x in v) else "a list of words"
    if k == "map":
        ok = isinstance(v, dict) and all(type(x) in (int, float) for x in v.values())
        return "" if ok else "names with minutes"
    if k == "steps":
        ok = isinstance(v, list) and 1 <= len(v) <= 24 and all(
            isinstance(x, dict) and x.get("title") and _is_date(x.get("by")) for x in v)
        return "" if ok else "steps with a title and a day each"
    if k == "ref":
        if not isinstance(v, str) or not v:
            return "an id from the plan"
        if snap and kind[1] in snap and v not in {x.get("id") for x in snap[kind[1]]}:
            return "no such id in the plan"
        return ""
    return "unknown"


def validate(ops, snap: dict | None = None) -> list[str]:
    """Every reason these changes would be refused. An empty list means they may be sent."""
    if not isinstance(ops, list) or not ops:
        return ["the changes must be a list with at least one change"]
    bad = []
    if len(ops) > MAX_CHANGES:
        bad.append(f"at most {MAX_CHANGES} changes at once")
    for i, o in enumerate(ops, 1):
        if not isinstance(o, dict) or o.get("do") not in OPS:
            bad.append(f"{i}: unknown change {str(o.get('do') if isinstance(o, dict) else o)[:30]!r}")
            continue
        must, may = OPS[o["do"]]
        where = f"{i} {o['do']}"
        for f in must:
            if f not in o:
                bad.append(f"{where}: '{f}' is missing")
        for f, v in o.items():
            if f == "do":
                continue
            kind = must.get(f) or may.get(f)
            if not kind:
                bad.append(f"{where}: unknown field '{f}'")
                continue
            if v == "" and f in may and kind[0] != "str":
                continue
            why = _wrong(kind, v, snap)
            if why and not (v == "" and f in may):
                bad.append(f"{where}: '{f}' needs {why}")
        if o["do"] in ("profile", "study_time") and len(o) == 1:
            bad.append(f"{where}: it changes nothing")
        if o["do"] == "task_steps" and isinstance(o.get("steps"), list) and not 2 <= len(o["steps"]) <= 8:
            bad.append(f"{where}: 2 to 8 steps")
    if len(json.dumps(ops, ensure_ascii=False)) > MAX_CHARS:
        bad.append(f"the changes are longer than {MAX_CHARS} characters: send them in parts")
    return bad


def read_ops(text: str) -> list:
    """A list, or {"changes": [...]}, or one change."""
    try:
        j = json.loads(text)
    except ValueError as e:
        raise Trouble(f"That is not JSON: {e}") from None
    if isinstance(j, dict):
        j = j.get("changes", [j] if "do" in j else j)
    if not isinstance(j, list):
        raise Trouble("Give a JSON list of changes.")
    return j


# ── the plan in few words ────────────────────────────────────────────────
def _line(*parts) -> str:
    return " · ".join(str(p) for p in parts if p not in (None, "", [], {}))


def compact(got: dict, section: str | None = None) -> str:
    s = got["snap"]
    today = s.get("today", "")
    out: dict[str, list[str]] = {}
    day = dt.date.fromisoformat(today).strftime("%a") if _is_date(today) else ""
    head = _line(f"today {today} {day}", f"as of {got.get('at', '')[:16]}Z", "" if got.get("write", True) else "READ ONLY")
    p, st, sh = s.get("profile") or {}, s.get("study_minutes") or {}, s.get("study_hours") or {}
    out["profile"] = [_line(*(f"{k} {v}" for k, v in p.items() if v is not None),
                            f"study {st.get('class_day')}/{st.get('free_day')} min (class/free)",
                            f"class days {','.join(sh.get('class_day') or [])}", f"free {','.join(sh.get('free_day') or [])}",
                            f"no classes {','.join(s.get('days_without_classes') or [])}")]
    plan = s.get("plan") or []
    out["today"] = [_line(x["at"], f"{x['minutes']}m", x["title"], x.get("subject"))
                    for d in plan if d["date"] == today for x in d["sessions"]]
    out["week"] = [f"{d['date'][5:]}: " + "; ".join(x["title"] for x in d["sessions"])
                   for d in plan if d["date"] != today and d["sessions"]]
    tasks = sorted(s.get("tasks") or [], key=lambda t: (t.get("due") or "9", t.get("on") or "9"))
    rows = []
    for t in tasks:
        done = set(t.get("steps_done") or [])
        steps = " | ".join(("x " if x in done else "") + x for x in t.get("steps") or [])
        rows.append(_line(t["id"], t["title"], f"{t.get('minutes')}m", t.get("subject"),
                          t.get("due") and "due " + t["due"], t.get("on") and "on " + t["on"]) + (f" [{steps}]" if steps else ""))
    out["tasks"] = rows
    out["dates"] = [_line(e["id"], e["kind"], e["title"], e["date"], e.get("from"), e.get("subject"))
                    for e in (s.get("exams_and_events") or [])[:20]]
    out["fit"] = [f"{f['exam']}: left out {', '.join(f['left_out'])}" for f in s.get("does_it_fit") or [] if not f["fits"]]
    out["subjects"] = [_line(x["name"], f"{len(x.get('learnt') or [])} learnt",
                             "next " + "; ".join((x.get("to_learn") or [])[:3])) for x in s.get("subjects") or []]
    out["practice"] = [_line(x["id"], x["title"], "since " + x.get("since", "")) for x in s.get("practice_due") or []]
    out["doubts"] = [_line(x["id"], x["doubt"], x.get("subject"), "answered" if x.get("answered") else "")
                     for x in (s.get("open_doubts") or [])[:10]]
    out["weekly"] = [_line(x.get("id"), x["title"], ",".join(x["days"]), f"{x['from']}-{x['to']}")
                     for x in s.get("weekly_busy") or []]
    out["goals"] = [_line(g["title"], g.get("by")) for g in s.get("goals") or []]
    out["done"] = [_line(x["date"][5:], x["title"], f"{x['minutes']}m") for x in (s.get("done_last_7_days") or [])[-12:]]
    out["screen"] = [_line(x["date"], f"{x['minutes']}m", ", ".join(x.get("by_kind") or []), x.get("drift") and f"drift {x['drift']}m")
                     for x in s.get("screen_time") or []]
    out["applied"] = [_line(r.get("at"), "; ".join(r.get("ok") or []), r.get("bad") and "REFUSED: " + "; ".join(r["bad"]))
                      for r in s.get("last_changes") or []]
    if section:
        if section not in out:
            raise Trouble("Sections: " + ", ".join(out))
        return head + f"\n{section.upper()}\n" + "\n".join(out[section])
    return head + "".join(f"\n{k.upper()}\n" + "\n".join(v) for k, v in out.items() if v)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="cadence_ai", description="Read and change a Cadence plan.")
    ap.add_argument("--key-file")
    sub = ap.add_subparsers(dest="cmd", required=True)
    lg = sub.add_parser("login")
    lg.add_argument("--stdin", action="store_true", help="read the key from the input")
    rd = sub.add_parser("read")
    rd.add_argument("--section")
    rd.add_argument("--json", action="store_true")
    wr = sub.add_parser("write")
    wr.add_argument("file", help="a JSON file of changes, or - for the input")
    wr.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    for stream in (sys.stdin, sys.stdout):
        getattr(stream, "reconfigure", lambda **_: None)(encoding="utf-8")
    try:
        if a.cmd == "login":
            text = sys.stdin.read() if a.stdin else getpass.getpass("Paste the key (it is not shown): ")
            p = save_key(text, a.key_file)
            print(f"Key saved in {p}. Anyone with this file can read your plan and change it: keep it to yourself.")
        elif a.cmd == "read":
            got = fetch(load_key(a.key_file))
            print(json.dumps(got, ensure_ascii=False) if a.json else compact(got, a.section))
        else:
            ops = read_ops(sys.stdin.read() if a.file == "-" else Path(a.file).read_text(encoding="utf-8-sig"))
            if not ops:
                print("Nothing to change.")
                return 0
            try:
                key = load_key(a.key_file)
                got = fetch(key, signal=not a.dry_run)
                snap = got["snap"]
            except Trouble:
                if not a.dry_run:
                    raise
                key, snap = "", None
            bad = validate(ops, snap)
            if bad:
                print("Not sent:\n" + "\n".join(bad), file=sys.stderr)
                return 2
            if a.dry_run:
                print(f"OK, {len(ops)} change(s) would be sent:\n" + "\n".join(json.dumps(o, ensure_ascii=False) for o in ops))
            else:
                slot = send(key, ops, got["sealed"])
                print(f"Sent {len(ops)} change(s) (message {slot}). Cadence applies them when it is open, with Undo. "
                      "Check with: read --section applied")
    except Trouble as e:
        print(str(e), file=sys.stderr)
        return 1
    except OSError as e:
        print(f"Could not read the file: {e.strerror}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
