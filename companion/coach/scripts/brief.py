"""One screen: where the student is now. The plan (cadence_ai.py), the companion, and re-attempts that are due.
Run once at the start of /coach:  python brief.py"""
from __future__ import annotations

import json
import os
import sys
from datetime import date
from pathlib import Path

HOME = Path(os.environ.get("CADENCE_APP") or Path.home() / "Cadence" / "companion")
for p in (HOME, Path(__file__).resolve().parents[2]):        # installed, or inside the repository
    if (p / "cadence_ai.py").is_file():
        sys.path.insert(0, str(p))
        break


def plan_lines(got: dict) -> list[str]:
    from cadence_ai import compact
    keep = {"PROFILE": 1, "TODAY": 8, "TASKS": 8, "DATES": 4, "FIT": 3, "PRACTICE": 4, "DOUBTS": 3, "APPLIED": 2}
    out, section, n = [], None, 0
    for line in compact(got).splitlines():
        if line in ("PROFILE", "TODAY", "WEEK", "TASKS", "DATES", "FIT", "SUBJECTS", "PRACTICE", "DOUBTS", "WEEKLY",
                    "GOALS", "DONE", "SCREEN", "APPLIED"):
            section, n = line, 0
            if section in keep:
                out.append(line)
        elif section is None:
            out.append(line)
        elif n < keep.get(section, 0):
            out.append("  " + line[:170])
            n += 1
        elif n == keep.get(section, 0) and section in keep:
            out.append(f"  ... more: cadence_ai.py read --section {section.lower()}")
            n += 1
    return out


def live_lines(s: dict) -> list[str]:
    ses = s.get("session")
    sc = s.get("screen") or {}
    kinds = ", ".join(f"{k} {v}" for k, v in sorted((sc.get("by_kind") or {}).items(), key=lambda x: -x[1])[:5])
    return ["LAPTOP" + ("" if s.get("linked") else " (Cadence is not connected: the plan here may be old)"),
            f"  session: {ses['title']}, {ses['minutes']} min" if ses else "  no session is running",
            f"  in front: {s.get('front') or '-'}",
            f"  screen today: {sc.get('minutes', 0)} min ({kinds or 'nothing yet'}), away from plan {sc.get('drift', 0)}"]


def due_lines() -> list[str]:
    try:
        import attempts
        j = attempts.load_journal()
    except Exception:  # noqa: BLE001  no code folder yet
        return []
    today = date.today().isoformat()
    due = [e for e in j["questions"].values() if any(d <= today for d in e.get("revisit", []))]
    return ["RE-ATTEMPTS DUE"] + [f"  {e.get('title')} ({e.get('url') or e.get('file')})" for e in due[:4]] if due else []


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    try:
        import cadence_ai
        print("\n".join(plan_lines(cadence_ai.fetch(cadence_ai.load_key()))))
    except ImportError:
        print("cadence_ai.py not found: run the companion's install.ps1.")
    except Exception as e:  # noqa: BLE001  Trouble already says it in plain words
        print(f"PLAN: {e}")
    try:
        from cadcomp.__main__ import call
        print("\n".join(live_lines(call("/state"))))
    except Exception:  # noqa: BLE001
        print("LAPTOP: the companion is not running.")
    for line in due_lines():
        print(line)


if __name__ == "__main__":
    main()
