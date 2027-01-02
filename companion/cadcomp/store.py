"""Every stretch in front of the screen, kept in a local database, and what a day comes to. Titles and addresses
never leave this computer: only the totals do."""
from __future__ import annotations

import sqlite3
import threading
import time
from pathlib import Path

from .classify import PRODUCTIVE, file_of

SCHEMA = """
CREATE TABLE IF NOT EXISTS spans(
  id INTEGER PRIMARY KEY, day TEXT, start REAL, end REAL, active REAL DEFAULT 0,
  app TEXT, title TEXT, url TEXT, domain TEXT, cat TEXT, subject TEXT, task TEXT, verdict TEXT);
CREATE INDEX IF NOT EXISTS spans_day ON spans(day);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, ts REAL, day TEXT, kind TEXT, data TEXT);
CREATE TABLE IF NOT EXISTS talk(
  id INTEGER PRIMARY KEY, uid TEXT UNIQUE, day TEXT, ts REAL, who TEXT, kind TEXT, text TEXT, choices TEXT, data TEXT,
  url TEXT, until REAL, answered TEXT);
CREATE TABLE IF NOT EXISTS phone(id INTEGER PRIMARY KEY, day TEXT, start REAL, end REAL, pkg TEXT, UNIQUE(pkg, start));
"""
KIND = {"study": "Study", "gyan": "Study", "dsa": "Problems", "research": "Research", "build": "Building",
        "side": "Side work", "system": "Claude and system", "tinkering": "Claude and system", "tool": "Tools",
        "fun": "Fun", "comms": "Messages", "private": "Private"}
SHELL = {"chrome.exe", "msedge.exe", "brave.exe", "firefox.exe", ""}
APPS = {"claude.exe": "Claude", "code.exe": "VS Code", "chrome.exe": "Chrome", "msedge.exe": "Edge",
        "explorer.exe": "File Explorer", "windowsterminal.exe": "Terminal", "pycharm64.exe": "PyCharm"}


def app_name(exe: str) -> str:
    return APPS.get(exe, (exe or "").removesuffix(".exe").capitalize())


def timeline(spans: list[dict], flip: str = "03:00", most: int = 60) -> list[str]:
    """The day as stretches: "minute|minutes|kind|off plan|task or subject". No title and no address."""
    first = int(flip.split(":")[0])
    parts: list[dict] = []
    for s in sorted(spans, key=lambda x: x.get("start") or 0):
        sec, cat = s.get("active") or 0, s.get("cat")
        if sec <= 0 or cat in ("away", "automation", "ignore"):
            continue
        kind = KIND.get(cat, "Other")
        label = "" if cat == "private" else (s.get("task") or s.get("subject") or "")
        off = 1 if s.get("verdict") in ("off", "drift") else 0
        p = parts[-1] if parts else None
        if p and (p["kind"], p["label"], p["off"]) == (kind, label, off) and s["start"] - p["end"] <= 180:
            p["sec"] += sec
            p["end"] = s["end"]
        else:
            parts.append({"start": s["start"], "end": s["end"], "sec": sec, "kind": kind, "label": label, "off": off})
    parts = [p for p in parts if p["sec"] >= 45]
    if len(parts) > most:
        keep = {id(p) for p in sorted(parts, key=lambda p: -p["sec"])[:most]}
        parts = [p for p in parts if id(p) in keep]
    out = []
    for p in parts:
        t = time.localtime(p["start"])
        minute = (t.tm_hour + (24 if t.tm_hour < first else 0)) * 60 + t.tm_min
        label = p["label"].replace("|", " ")[:60]
        out.append(f"{minute}|{max(1, round(p['sec'] / 60))}|{p['kind']}|{p['off']}|{label}")
    return out


def summarise(spans: list[dict], day: str, flip: str = "03:00") -> dict:
    """The day in the shape Cadence's Log keeps: minutes by kind, subject, site, task, app and file."""
    kinds, subjects, sites, tasks, apps, files, unknown = ({} for _ in range(7))
    total = drift = best = stretch = 0.0
    hops, prev, prev_end = 0, None, None

    def add(m, k, v):
        if k:
            m[k] = m.get(k, 0) + v

    for s in sorted(spans, key=lambda x: x.get("start") or 0):
        sec, cat = s.get("active") or 0, s.get("cat")
        if sec <= 0 or cat in ("away", "automation", "ignore"):
            continue
        total += sec
        add(kinds, KIND.get(cat, "Other"), sec)
        if cat in PRODUCTIVE:
            add(subjects, s.get("subject"), sec)
        if cat != "private":
            add(sites, s.get("domain"), sec)
            add(apps, app_name(s.get("app")), sec)
            add(files, file_of(s.get("title") or ""), sec)
            add(tasks, s.get("task"), sec)
        if cat == "other":       # what "What is this?" asks about: a site, or a program that is not a browser
            if s.get("domain"):
                add(unknown, "site:" + s["domain"], sec)
            elif (s.get("app") or "") not in SHELL:
                add(unknown, "app:" + s["app"], sec)
        if s.get("verdict") in ("off", "drift"):
            drift += sec
        group = KIND.get(cat, "Other")
        broken = prev_end is not None and (s.get("start") or 0) - prev_end > 180
        if group == prev and not broken:
            stretch += sec
        else:
            if prev is not None:
                hops += 1
            stretch = sec
        best, prev, prev_end = max(best, stretch), group, s.get("end")
    mins = lambda m: {k: round(v / 60) for k, v in m.items() if v >= 30}  # noqa: E731
    top = max(tasks.items(), key=lambda x: x[1], default=None)
    noticed = []
    if top and top[1] >= 600:
        noticed.append(f"Most of the planned work went to {top[0]}: {round(top[1] / 60)} min.")
    if drift >= 900:
        noticed.append(f"{round(drift / 60)} min away from what was planned.")
    return {"date": day, "minutes": round(total / 60), "by_kind": mins(kinds), "by_subject": mins(subjects),
            "by_site": mins(sites), "by_task": mins(tasks), "by_app": mins(apps), "by_file": mins(files),
            "drift": round(drift / 60), "best": round(best / 60),
            "hops": round(hops / (total / 3600)) if total >= 3600 else 0, "noticed": noticed,
            "unknown": dict(sorted(mins(unknown).items(), key=lambda x: -x[1])[:8]), "timeline": timeline(spans, flip)}


class Store:
    def __init__(self, path: Path | str):
        self.db = sqlite3.connect(str(path), check_same_thread=False, isolation_level=None, timeout=10)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.executescript(SCHEMA)
        self.mu = threading.Lock()
        self.span = None

    def q(self, sql, args=()):
        with self.mu:
            return self.db.execute(sql, args).fetchall()

    def x(self, sql, args=()):
        with self.mu:
            return self.db.execute(sql, args).lastrowid

    def add(self, day, now, step, fields: dict):
        """One sample: it lengthens the stretch before it when nothing changed."""
        key = (day, *fields.values())
        sp = self.span
        if sp and sp["key"] == key and now - sp["end"] <= step * 3:
            sp["active"] += step
            sp["end"] = now
            self.x("UPDATE spans SET end=?, active=? WHERE id=?", (now, sp["active"], sp["id"]))
            return
        cols = ["day", "start", "end", "active", *fields]
        rid = self.x(f"INSERT INTO spans({','.join(cols)}) VALUES ({','.join('?' * len(cols))})",
                     (day, now - step, now, step, *fields.values()))
        self.span = {"key": key, "id": rid, "end": now, "active": step}

    def spans(self, day: str) -> list[dict]:
        cols = ["start", "end", "active", "app", "title", "url", "domain", "cat", "subject", "task", "verdict"]
        return [dict(zip(cols, r)) for r in self.q(f"SELECT {','.join(cols)} FROM spans WHERE day=? ORDER BY start", (day,))]

    def teach(self, match: str, value: str, cat: str, subject, task, since_day: str):
        """An answer to "What is this?" also corrects the last days."""
        col = "domain" if match == "site" else "app"
        where = f"day>=? AND {col}=?" + (" AND domain=''" if col == "app" else "")
        if cat == "private":
            self.x(f"UPDATE spans SET cat='private', app='', title='', url='', domain='', subject=NULL, task=NULL "
                   f"WHERE {where}", (since_day, value))
        else:
            self.x(f"UPDATE spans SET cat=?, subject=COALESCE(?, subject), task=COALESCE(?, task) WHERE {where}",
                   (cat, subject, task, since_day, value))
        self.span = None

    def summary(self, day: str, flip: str = "03:00") -> dict:
        s = summarise(self.spans(day), day, flip)
        phone = self.q("SELECT COALESCE(SUM(end-start),0) FROM phone WHERE day=?", (day,))[0][0]
        if phone >= 60:
            s["noticed"].append(f"Phone: {round(phone / 60)} min, not counted above.")
        return s

    # used by phone.py
    def event(self, kind, data, ts=None):
        import json
        from .config import planner_day
        ts = ts or time.time()
        self.x("INSERT INTO events(ts, day, kind, data) VALUES (?,?,?,?)", (ts, planner_day(ts), kind, json.dumps(data)))

    def replace_phone(self, since, rows):
        with self.mu:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                self.db.execute("DELETE FROM phone WHERE start >= ?", (since,))
                self.db.executemany("INSERT OR REPLACE INTO phone(day, start, end, pkg) VALUES (?,?,?,?)", rows)
                self.db.execute("COMMIT")
            except Exception:
                self.db.execute("ROLLBACK")
                raise
