"""Coach engine: rebuilds the solving timeline of each question from the
auto-save git history, and keeps the coach's per-question journal.

Usage (python attempts.py <command> ...):
  status   [--file PATH] [--q KEY|TITLE] [--snapshots N]   attempt facts for the current (or named) question
  start    --why TEXT --goal GOAL [--difficulty D] [--topic T] [--url U] [--source S]
           [--budget MIN] [--hard MIN] [--file PATH] [--q ...]
  set      [--file PATH] [--q ...] key=value ...            update journal fields (status, checkpoint, statement, ...)
  log      --kind KIND --text TEXT [--file PATH] [--q ...]  append an event (hint, solution, reimpl, review, lesson, note)
  history  [--n N]                                          past questions: budget vs actual, hints, outcome (for calibration)
  due                                                       questions whose blind re-attempt is due today or earlier
"""
from __future__ import annotations

import argparse
import difflib
import json
import os
import subprocess
import sys
import time
import urllib.request
from datetime import date, datetime
from pathlib import Path


def _repo() -> Path:
    """The student's code folder: COACH_REPO, or "codeRepo" in the companion's settings, or Documents/Code."""
    given = os.environ.get("COACH_REPO")
    if not given:
        try:
            cfg = Path(os.environ.get("CADENCE_HOME") or Path.home() / ".cadence" / "companion") / "config.json"
            given = json.loads(cfg.read_text(encoding="utf-8-sig")).get("codeRepo")
        except (OSError, ValueError):
            given = None
    if given:
        return Path(given).expanduser()
    one = Path.home() / "OneDrive" / "Documents" / "Code"
    return one if one.exists() else Path.home() / "Documents" / "Code"


REPO = _repo()
DATA = REPO / "Notes" / "coach"
JOURNAL = DATA / "journal.json"
BREAK_GAP = 10 * 60          # a pause longer than this ends a working session
# any text file you work on counts (any language, any kind of task), except these
SKIP_EXT = {".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".ico", ".zip", ".exe", ".dll", ".bin",
            ".mp4", ".mp3", ".docx", ".xlsx", ".pptx", ".lock", ".log", ".tmp", ".class", ".o", ".pyc"}
EXCLUDE_PREFIX = ("Notes/", ".vscode/")
TIME_DB = Path(os.environ.get("CADENCE_HOME") or Path.home() / ".cadence" / "companion") / "time.db"
VIDEO_DOMAINS = ("youtube.com", "youtu.be")

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


# ---------------------------------------------------------------- git access
def git(*args: str, data: bytes | None = None) -> bytes:
    # CREATE_NO_WINDOW: run from the windowless tracker, git must not flash a console window
    r = subprocess.run(["git", *args], cwd=REPO, input=data, capture_output=True,
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if r.returncode != 0:
        raise RuntimeError(r.stderr.decode("utf-8", "replace").strip())
    return r.stdout


def current_file() -> str | None:
    """The code file most recently changed by an auto-save commit."""
    out = git("log", "-n", "60", "--format=", "--name-only").decode("utf-8", "replace")
    for line in out.splitlines():
        line = line.strip().strip('"')
        if line and not line.startswith(EXCLUDE_PREFIX) and Path(line).suffix.lower() not in SKIP_EXT:
            if (REPO / line).exists():
                return line
    return None


_blob_cache: dict[str, bytes | None] = {}


def versions(path: str) -> list[tuple[int, bytes | None]]:
    """[(unix_time, content)] for every commit touching path, oldest first."""
    log = git("log", "--format=%H %at", "--", path).decode().split("\n")
    commits = [l.split() for l in log if l.strip()][::-1]
    need = [h for h, _ in commits if f"{h}:{path}" not in _blob_cache]
    if need:
        req = "".join(f"{h}:{path}\n" for h in need).encode("utf-8")
        out = git("cat-file", "--batch", data=req)
        pos = 0
        for h in need:
            nl = out.index(b"\n", pos)
            header = out[pos:nl].split()
            pos = nl + 1
            if len(header) >= 2 and header[1] == b"missing":
                _blob_cache[f"{h}:{path}"] = None
                continue
            size = int(header[2])
            _blob_cache[f"{h}:{path}"] = out[pos:pos + size]
            pos += size + 1
    return [(int(t), _blob_cache[f"{h}:{path}"]) for h, t in commits]


# ---------------------------------------------------------------- questions inside a file
def _title_of(src: str) -> str | None:
    for line in src.splitlines():
        s = line.strip()
        if not s:
            continue
        if s.startswith("#"):
            t = s.lstrip("#").strip()
            return t or None
        return None
    return None


def units(path: str, content: bytes | None) -> dict[str, dict]:
    """Questions in one version of a file: {key: {title, src, errors}}."""
    if content is None:
        return {}
    text = content.decode("utf-8", "replace")
    if not path.lower().endswith(".ipynb"):
        return {"file": {"title": _title_of(text) or Path(path).stem, "src": text, "errors": []}}
    try:
        nb = json.loads(text)
    except json.JSONDecodeError:
        return {}
    res, md_title = {}, None
    for i, c in enumerate(nb.get("cells", [])):
        src = "".join(c.get("source", []))
        if c.get("cell_type") == "markdown":
            md_title = _title_of(src) or (src.strip().splitlines() or [None])[0]
            continue
        if c.get("cell_type") != "code":
            continue
        title = _title_of(src) or md_title
        md_title = None
        errs = [f"{o.get('ename')}: {o.get('evalue')}" for o in c.get("outputs", []) if o.get("output_type") == "error"]
        res[c.get("id") or f"cell{i}"] = {"title": title, "src": src, "errors": errs}
    return res


def timelines(path: str) -> dict[str, dict]:
    """Per question: title, and the list of (time, src, errors) whenever its code changed."""
    tl: dict[str, dict] = {}
    for t, content in versions(path):
        for key, u in units(path, content).items():
            e = tl.setdefault(key, {"title": u["title"], "changes": []})
            if u["title"]:
                e["title"] = u["title"]
            if not e["changes"] or e["changes"][-1][1] != u["src"]:
                if u["src"].strip() or e["changes"]:
                    e["changes"].append((t, u["src"], u["errors"]))
    return {k: v for k, v in tl.items() if v["changes"]}


def sim(a: str, b: str) -> float:
    return round(difflib.SequenceMatcher(None, a, b).ratio(), 2)


def stats(changes: list[tuple]) -> dict:
    times = [c[0] for c in changes]
    active, sessions = 0, 1
    for a, b in zip(times, times[1:]):
        if b - a <= BREAK_GAP:
            active += b - a
        else:
            sessions += 1
    active += 60 * sessions                      # count the first minute of each session
    # approach shifts: edits that rewrote a large part of the code
    shifts = [datetime.fromtimestamp(changes[i][0]).strftime("%d %b %H:%M")
              for i in range(1, len(changes)) if sim(changes[i - 1][1], changes[i][1]) < 0.6
              and len(changes[i][1].strip()) > 40]
    # how much the code moved in the last ~10 active minutes
    acc, ref = 0, changes[0][1]
    for i in range(len(changes) - 1, 0, -1):
        gap = changes[i][0] - changes[i - 1][0]
        acc += gap if gap <= BREAK_GAP else 0
        ref = changes[i - 1][1]
        if acc >= 600:
            break
    now = time.time()
    cur = changes[-1][1]
    return {
        "active_min": round(active / 60),
        "sessions": sessions,
        "edits": len(changes),
        "first_seen": datetime.fromtimestamp(times[0]).strftime("%Y-%m-%d %H:%M"),
        "last_edit_min_ago": round((now - times[-1]) / 60),
        "current_session_min": round(_current_session(times) / 60),
        "lines_now": len([l for l in cur.splitlines() if l.strip()]),
        "rewrites_at": shifts[-8:],
        "similarity_vs_10min_ago": sim(ref, cur),
        "errors_now": changes[-1][2],
    }


def _current_session(times: list[int]) -> int:
    start = times[-1]
    for a, b in zip(reversed(times[:-1]), reversed(times[1:])):
        if b - a > BREAK_GAP:
            break
        start = a
    return times[-1] - start + 60


def snapshots(changes: list[tuple], n: int) -> list[dict]:
    if n <= 0:
        return []
    idx = sorted({round(i * (len(changes) - 1) / max(n - 1, 1)) for i in range(n)}) if len(changes) > 1 else [0]
    out = []
    for i in idx[:-1]:                           # the current version is printed separately
        t, src, _ = changes[i]
        lines = src.splitlines()
        body = "\n".join(lines[:50]) + (f"\n... ({len(lines) - 50} more lines)" if len(lines) > 50 else "")
        out.append({"at": datetime.fromtimestamp(t).strftime("%d %b %H:%M"), "code": body})
    return out


# ---------------------------------------------------------------- the companion's record of the browser
_STOP = {"the", "a", "an", "in", "of", "to", "and", "or", "for", "on", "with", "is", "by", "from", "at", "ii", "iii"}


def _words(s: str) -> set[str]:
    import re
    return {w for w in re.findall(r"[a-z0-9]+", s.lower()) if w not in _STOP and len(w) > 1}


def tracker(title: str | None, since: float) -> dict | None:
    """What the companion saw in the browser for this question since it was started:
    the problem page (url, minutes on it) and videos whose title matches (likely solutions)."""
    if not title or not TIME_DB.exists():
        return None
    want = _words(title)
    if len(want) < 2:
        return None
    import sqlite3
    try:
        con = sqlite3.connect(f"file:{TIME_DB.as_posix()}?mode=ro", uri=True, timeout=3)
        rows = con.execute("SELECT start, active, title, url, domain FROM spans WHERE start >= ? AND app IN "
                           "('chrome.exe','msedge.exe','brave.exe') ORDER BY start", (since - 3 * 3600,)).fetchall()
        con.close()
    except sqlite3.Error as ex:
        return {"error": f"companion database unreadable: {ex}"}
    pages: dict[str, dict] = {}
    videos: dict[str, dict] = {}
    for start, active, t, url, domain in rows:
        if not t or len(want & _words(t)) < 0.8 * len(want):
            continue
        bucket = videos if any(d in (domain or "") for d in VIDEO_DOMAINS) else pages
        key = (t.split(" | ")[0].split(" - Google Chrome")[0]).strip().lower()
        e = bucket.setdefault(key, {"title": t[:100], "url": url, "minutes": 0.0, "first": start, "last": start})
        e["url"] = e["url"] or url
        e["minutes"] += (active or 0) / 60
        e["last"] = start
    fmt = lambda d: [{**v, "minutes": round(v["minutes"], 1),
                      "first": datetime.fromtimestamp(v["first"]).strftime("%d %b %H:%M"),
                      "last": datetime.fromtimestamp(v["last"]).strftime("%d %b %H:%M")} for v in d.values()]
    return {"problem_pages": fmt(pages), "matching_videos": fmt(videos)}


# ---------------------------------------------------------------- journal
def load_journal() -> dict:
    if JOURNAL.exists():
        return json.loads(JOURNAL.read_text(encoding="utf-8"))
    return {"questions": {}}


def save_journal(j: dict) -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    tmp = JOURNAL.with_suffix(".tmp")
    tmp.write_text(json.dumps(j, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, JOURNAL)


def resolve(file: str | None, q: str | None) -> tuple[str, str, dict, dict]:
    path = (file or current_file() or "").replace("\\", "/")
    if path and Path(path).is_absolute():
        path = Path(path).resolve().relative_to(REPO.resolve()).as_posix()
    if not path:
        sys.exit("No code file found in recent auto-save history. Pass --file.")
    tl = timelines(path)
    if not tl:
        sys.exit(f"No history for {path} yet (has it been saved since auto-sync started?).")
    if q:
        hit = [k for k in tl if k == q] or [k for k, v in tl.items() if v["title"] and q.lower() in v["title"].lower()]
        if not hit:
            sys.exit(f"No question matching {q!r} in {path}. Questions: " +
                     ", ".join(f"{k} ({v['title']})" for k, v in tl.items()))
        key = hit[0]
    else:
        key = max(tl, key=lambda k: tl[k]["changes"][-1][0])
    return path, key, tl[key], tl


def qid(path: str, key: str) -> str:
    return f"{path}::{key}"


def _fmt_entry(e: dict) -> str:
    keep = {k: v for k, v in e.items() if k != "events"}
    s = json.dumps(keep, indent=2, ensure_ascii=False)
    ev = e.get("events", [])
    if ev:
        s += "\nevents:\n" + "\n".join(f"  [{x['at']}] {x['kind']}: {x['text']}" for x in ev[-15:])
    return s


# ---------------------------------------------------------------- commands
def cmd_status(a) -> None:
    path, key, q, tl = resolve(a.file, a.q)
    st = stats(q["changes"])
    e = load_journal()["questions"].get(qid(path, key))
    print(f"FILE: {path}\nQUESTION: {q['title'] or '(untitled cell)'}   [key {key}]")
    print("ATTEMPT FACTS (from auto-save history):")
    print(json.dumps(st, indent=2, ensure_ascii=False))
    if e:
        budget = e.get("budget_min")
        if budget:
            print(f"BUDGET: {st['active_min']} of {budget} min used ({round(100 * st['active_min'] / budget)}%), hard stop {e.get('hard_stop_min')} min")
        print("JOURNAL ENTRY:\n" + _fmt_entry(e))
    else:
        print("JOURNAL ENTRY: none yet. Run the coach's start step (why, goal, budget).")
    tr = tracker(q["title"], q["changes"][0][0])
    if tr is not None:
        print("FROM THE COMPANION (browser time on this question):")
        print(json.dumps(tr, indent=2, ensure_ascii=False))
    others = [(v["title"] or k, stats(v["changes"])["active_min"]) for k, v in tl.items() if k != key]
    if others:
        print("OTHER QUESTIONS IN THIS FILE (active min): " + "; ".join(f"{t} {m}" for t, m in others))
    for s in snapshots(q["changes"], a.snapshots):
        print(f"\n--- SNAPSHOT {s['at']} ---\n{s['code']}")
    print(f"\n--- CURRENT CODE ---\n{q['changes'][-1][1]}")


def cmd_start(a) -> None:
    path, key, q, _ = resolve(a.file, a.q)
    j = load_journal()
    e = j["questions"].setdefault(qid(path, key), {})
    e.update({k: v for k, v in {
        "title": q["title"], "file": path, "why": a.why, "goal": a.goal, "difficulty": a.difficulty,
        "topic": a.topic, "url": a.url, "source": a.source, "budget_min": a.budget,
        "hard_stop_min": a.hard or (round(a.budget * 1.5) if a.budget else None),
    }.items() if v is not None})
    e.setdefault("status", "attempting")
    e.setdefault("started", datetime.now().strftime("%Y-%m-%d %H:%M"))
    e.setdefault("events", [])
    save_journal(j)
    print(f"Journal entry saved for {q['title']} ({qid(path, key)})")


def _parse_value(v: str):
    try:
        return json.loads(v)
    except json.JSONDecodeError:
        return v


def cmd_set(a) -> None:
    path, key, q, _ = resolve(a.file, a.q)
    j = load_journal()
    e = j["questions"].setdefault(qid(path, key), {"title": q["title"], "file": path, "events": []})
    for kv in a.pairs:
        k, _, v = kv.partition("=")
        e[k.strip()] = _parse_value(v)
    save_journal(j)
    print("Updated: " + ", ".join(p.partition("=")[0] for p in a.pairs))


def cmd_log(a) -> None:
    path, key, q, tl = resolve(a.file, a.q)
    j = load_journal()
    e = j["questions"].setdefault(qid(path, key), {"title": q["title"], "file": path, "events": []})
    e.setdefault("events", []).append({
        "at": datetime.now().strftime("%Y-%m-%d %H:%M"), "kind": a.kind, "text": a.text,
        "active_min": stats(q["changes"])["active_min"],
    })
    save_journal(j)
    print(f"Logged {a.kind} for {q['title']}")


def cmd_history(a) -> None:
    qs = list(load_journal()["questions"].values())
    qs.sort(key=lambda e: e.get("started", ""), reverse=True)
    for e in qs[: a.n]:
        hints = sum(1 for x in e.get("events", []) if x["kind"] == "hint")
        print(f"- {e.get('title')} | goal {e.get('goal')} | {e.get('difficulty')} | topic {e.get('topic')} | "
              f"budget {e.get('budget_min')} | actual {e.get('final_active_min', '?')} | hints {hints} | "
              f"status {e.get('status')} | lesson: {e.get('lesson', '-')}")
    if not qs:
        print("No questions coached yet.")


def cmd_due(a) -> None:
    today = date.today().isoformat()
    due = [(d, e) for e in load_journal()["questions"].values() for d in e.get("revisit", []) if d <= today]
    for d, e in sorted(due, key=lambda x: x[0]):
        print(f"- {d}: {e.get('title')} ({e.get('url') or e.get('file')}) | lesson: {e.get('lesson', '-')}")
    if not due:
        print("Nothing due.")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)

    def common(sp):
        sp.add_argument("--file")
        sp.add_argument("--q")

    s = sub.add_parser("status"); common(s); s.add_argument("--snapshots", type=int, default=5)
    s = sub.add_parser("start"); common(s)
    s.add_argument("--why", required=True); s.add_argument("--goal", required=True)
    for opt in ("difficulty", "topic", "url", "source"):
        s.add_argument(f"--{opt}")
    s.add_argument("--budget", type=int); s.add_argument("--hard", type=int)
    s = sub.add_parser("set"); common(s); s.add_argument("pairs", nargs="+")
    s = sub.add_parser("log"); common(s); s.add_argument("--kind", required=True); s.add_argument("--text", required=True)
    s = sub.add_parser("history"); s.add_argument("--n", type=int, default=15)
    sub.add_parser("due")
    a = p.parse_args()
    {"status": cmd_status, "start": cmd_start, "set": cmd_set, "log": cmd_log,
     "history": cmd_history, "due": cmd_due}[a.cmd](a)


if __name__ == "__main__":
    main()
