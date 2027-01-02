"""Settings and where things are kept: ~/.cadence/companion (or CADENCE_HOME). Only this computer reads them."""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULTS = {
    "port": 47616,
    "origins": ["https://cadence-today.web.app"],
    "sampleSeconds": 5,
    "idleSeconds": 180,
    "startAfterSeconds": 45,
    "nudgeAfterSeconds": 180,
    "stopAfterSeconds": 300,
    "holdMinutes": 15,
    "quiet": [],              # [["18:15", "19:15"]] or ["18:15-19:15"]: no message and no automatic start
    "folders": [],            # saved files here are evidence
    "repos": [],              # git repositories whose commits are evidence
    "codeforces": "",
    "leetcode": "",
    "phone": {"enabled": False, "adbPath": ""},
    "sense": {"enabled": True},
    "block": {"enabled": True, "inLockOnly": True, "graceSeconds": 60, "allowMinutes": 20,
              "hardDomains": ["instagram.com", "facebook.com", "x.com", "twitter.com", "reddit.com", "snapchat.com",
                              "netflix.com", "primevideo.com", "hotstar.com"],
              "hardUrls": ["youtube.com/shorts/"]},
}


def home() -> Path:
    p = Path(os.environ.get("CADENCE_HOME") or Path.home() / ".cadence" / "companion")
    p.mkdir(parents=True, exist_ok=True)
    return p


def load_config(data: Path | None = None) -> dict:
    cfg = json.loads(json.dumps(DEFAULTS))
    try:
        own = json.loads(((data or home()) / "config.json").read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return cfg
    for k, v in own.items():
        cfg[k] = {**cfg[k], **v} if isinstance(v, dict) and isinstance(cfg.get(k), dict) else v
    cfg["quiet"] = quiet_of(cfg["quiet"])
    return cfg


def hm_text(windows: list) -> list[str]:
    return [f"{a}-{b}" for a, b in windows]


def windows_of(text: list) -> list[list[str]]:
    """["18:15-19:15"] as [["18:15","19:15"]]; anything else is left out."""
    ok = re.compile(r"^([01]?\d|2[0-3]):[0-5]\d$")
    out = []
    for s in text[:12]:
        a, _, b = str(s).partition("-")
        if ok.match(a.strip()) and ok.match(b.strip()):
            out.append([a.strip(), b.strip()])
    return out


def quiet_of(q) -> list[list[str]]:
    """Quiet times as config.json may hold them: pairs, "18:15-19:15" texts, or what Windows PowerShell 5.1 can make of
    a list of pairs ({"value": [...], "Count": n})."""
    def flat(x):
        return x.get("value") if isinstance(x, dict) else x

    q = flat(q)
    if not isinstance(q, list):
        return []
    text = []
    for w in map(flat, q):
        if isinstance(w, str):
            text.append(w)
        elif isinstance(w, list) and len(w) == 2:
            text.append(f"{w[0]}-{w[1]}")
    return windows_of(text)


def rules_file(data: Path) -> Path:
    own = data / "rules.json"
    return own if own.exists() else HERE / "rules.default.json"


def _hm(s: str) -> tuple[int, int]:
    h, m = s.split(":")
    return int(h), int(m)


def planner_day(ts: float, flip: str = "03:00") -> str:
    """The day a moment belongs to, as Cadence counts it: 1 am is still the evening before."""
    h, m = _hm(flip)
    return (dt.datetime.fromtimestamp(ts) - dt.timedelta(hours=h, minutes=m)).date().isoformat()


def in_quiet(ts: float, windows: list) -> bool:
    now = time.localtime(ts)
    cur = (now.tm_hour, now.tm_min)
    return any((_hm(a) <= cur < _hm(b)) if _hm(a) <= _hm(b) else (cur >= _hm(a) or cur < _hm(b)) for a, b in windows)
