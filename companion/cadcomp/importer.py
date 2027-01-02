"""The old tracker's history (focus.db), once, into the Log. The original is copied and only the copy is opened."""
from __future__ import annotations

import shutil
import sqlite3
import tempfile
from pathlib import Path

from .store import summarise

VERDICT = {"drift": "drift", "other-work": "off"}


def read_days(db: Path | str) -> list[dict]:
    db = Path(db)
    if not db.is_file():
        raise FileNotFoundError(db)
    with tempfile.TemporaryDirectory() as tmp:
        copy = Path(tmp) / db.name
        # the write-ahead file holds the newest rows, so it goes with it
        for suffix in ("", "-wal"):
            src = Path(str(db) + suffix)
            if src.exists():
                shutil.copyfile(src, str(copy) + suffix)
        con = sqlite3.connect(str(copy))
        try:
            have = {r[1] for r in con.execute("PRAGMA table_info(spans)")}
            if not {"day", "active", "cat"} <= have:
                raise ValueError("this is not the old tracker's database")
            cols = [c for c in ("day", "start", "end", "active", "app", "title", "url", "domain", "cat", "subject", "verdict")
                    if c in have]
            days: dict[str, list[dict]] = {}
            for row in con.execute(f"SELECT {','.join(cols)} FROM spans ORDER BY day, start"):
                s = dict(zip(cols, row))
                s["verdict"] = VERDICT.get(s.get("verdict"))
                days.setdefault(s["day"], []).append(s)
        finally:
            con.close()
    return [x for x in (summarise(v, d) for d, v in sorted(days.items()) if d) if x["minutes"] >= 1]
