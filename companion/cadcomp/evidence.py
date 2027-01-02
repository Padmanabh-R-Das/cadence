"""Which steps of today's tasks were really done, from what is on this computer and on public judges.

A finding is "sure" only when the step names the very thing that happened. Everything weaker is a question for the
student (one tap in Cadence), and most things are no finding at all.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import subprocess
import time
import urllib.parse
import urllib.request
from pathlib import Path

from .match import _same_page, words

WATCH = re.compile(r"^(watch|see)\b", re.I)
CODE = re.compile(r"\b(code|program|solve|write|implement|function|script)\b", re.I)
COMMIT = re.compile(r"\b(commit|push)\b", re.I)
SOLVE = re.compile(r"^(solve|submit|code)\b|\baccepted\b", re.I)
SKIP_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", "dist", "build", ".ipynb_checkpoints"}


def judge_steps(rows: list[dict], events: list[dict]) -> list[dict]:
    """[{row, step, sure, why}] for the steps that are still open."""
    out = []
    for row in rows:
        if row.get("done"):
            continue
        open_steps = [s for s in row.get("steps", []) if not s["done"]]
        for s in open_steps:
            best = None
            for e in events:
                found = _judge(row, s, e)
                if found and (best is None or (found[0] and not best[0])):
                    best = found
            if best:
                out.append({"row": row["key"], "step": s["id"], "name": s["n"], "sure": best[0], "why": best[1]})
    return out


def _judge(row: dict, step: dict, e: dict) -> tuple[bool, str] | None:
    text, kind = step["n"], e["kind"]
    said = words(text)
    task = words(row.get("title", "")) | words(row.get("subject", ""))
    if kind == "video":
        title = words(e.get("title", ""))
        if not WATCH.search(text):
            return None
        if title and len(title) >= 2 and title <= said:
            return True, f"You watched “{e['title'][:70]}” to the end"
        link = row.get("url") or str(row.get("source") or "").partition("|")[2]
        linked = bool(link) and _same_page(link, e.get("url", ""))
        if linked or len(title & (said | task)) >= 2:
            return False, f"You watched “{e.get('title', '')[:70]}” to the end"
    elif kind == "solved":
        name = words(e.get("title", "")) or words(e.get("problem", "").split("-", 1)[-1])
        own = str(row.get("key", "")).split(":", 1)[-1] == e.get("problem")
        named = bool(name) and name <= said
        if named or (own and SOLVE.search(text)):
            return True, f"Accepted: {e.get('title') or e.get('problem')}"
    elif kind == "file":
        name = e["name"].lower()
        if re.search(r"(?<![a-z0-9_])" + re.escape(name) + r"(?![a-z0-9_])", text.lower()):
            return True, f"{e['name']} was saved"
        if CODE.search(text) and len(words(Path(name).stem) & (said | task)) >= 2:
            return False, f"{e['name']} was saved"
    elif kind == "commit":
        about = words(e.get("message", "")) | words(e.get("repo", ""))
        if COMMIT.search(text):
            return len(about & (said | task)) >= 2, f"Commit in {e['repo']}: {e.get('message', '')[:60]}"
        if CODE.search(text) and len(about & said) >= 2:
            return False, f"Commit in {e['repo']}: {e.get('message', '')[:60]}"
    return None


# ── gathering ────────────────────────────────────────────────────────────
def saved_files(folders: list[str], since: float, limit: int = 4000) -> list[dict]:
    out, seen = [], 0
    for root in folders:
        for at, dirs, files in os.walk(os.path.expanduser(root)):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS and not d.startswith(".")]
            for f in files:
                seen += 1
                if seen > limit:
                    return out
                try:
                    st = os.stat(os.path.join(at, f))
                except OSError:
                    continue
                if st.st_mtime > since and st.st_size > 20:
                    out.append({"kind": "file", "name": f, "ts": st.st_mtime})
    return out


def commits(repos: list[str], since: float) -> list[dict]:
    out = []
    for repo in repos:
        path = os.path.expanduser(repo)
        try:
            r = subprocess.run(["git", "-C", path, "log", f"--since={dt.datetime.fromtimestamp(max(since, 86400)).astimezone().isoformat()}", "--format=%H%x09%ct%x09%s"],
                               capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=20)
        except (OSError, subprocess.TimeoutExpired):
            continue
        for line in r.stdout.splitlines():
            h, ts, msg = (line.split("\t", 2) + ["", ""])[:3]
            out.append({"kind": "commit", "id": h, "ts": float(ts or 0), "message": msg, "repo": Path(path).name})
    return out


def _get(url: str, data: bytes | None = None, headers: dict | None = None) -> dict:
    req = urllib.request.Request(url, data=data, headers={"User-Agent": "cadence-companion", **(headers or {})})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)


def codeforces_ac(handle: str, since: float, get=_get) -> list[dict]:
    j = get(f"https://codeforces.com/api/user.status?handle={urllib.parse.quote(handle)}&from=1&count=30")
    return [{"kind": "solved", "problem": f"cf-{p['contestId']}{p['index'].upper()}", "title": p.get("name", ""),
             "ts": s["creationTimeSeconds"]}
            for s in j.get("result", []) if s.get("verdict") == "OK" and s["creationTimeSeconds"] > since
            for p in [s["problem"]] if p.get("contestId")]


def leetcode_ac(user: str, since: float, get=_get) -> list[dict]:
    query = "query($u:String!){recentAcSubmissionList(username:$u,limit:15){title titleSlug timestamp}}"
    j = get("https://leetcode.com/graphql", json.dumps({"query": query, "variables": {"u": user}}).encode(),
            {"Content-Type": "application/json", "Referer": "https://leetcode.com"})
    return [{"kind": "solved", "problem": "lc-" + s["titleSlug"], "title": s["title"], "ts": int(s["timestamp"])}
            for s in (j.get("data") or {}).get("recentAcSubmissionList") or [] if int(s["timestamp"]) > since]


def gather(cfg: dict, since: float, log=lambda m: None) -> list[dict]:
    out = saved_files(cfg.get("folders", []), since) + commits(cfg.get("repos", []), since)
    for name, fn in (("codeforces", codeforces_ac), ("leetcode", leetcode_ac)):
        if cfg.get(name):
            try:
                out += fn(cfg[name], since)
            except Exception as e:  # noqa: BLE001  a judge that is down never stops the tracker
                log(f"{name} not read: {type(e).__name__}")
    return out


def now() -> float:
    return time.time()
