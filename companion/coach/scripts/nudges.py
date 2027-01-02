"""The coach's nudge rules. The Cadence companion runs them every 30 seconds,
so the companion stays the only thing that sends notifications.

check(state, notify) looks at the question you edited most recently and calls
notify(head, body) when it crosses a checkpoint the coach set for it (budget, hard stop,
custom checkpoints), when a new question has no plan yet, or when you keep making small
tweaks to the same code. It never judges the code itself: that is /coach's job.

Debug from a terminal:
  python nudges.py --dry    run the rules once and print what would be sent
"""
from __future__ import annotations

import json
import sys
import time
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import attempts as coach  # noqa: E402

STATE_FILE = Path(__file__).parent.parent / "state" / "nudges_state.json"


def load_state() -> dict:
    try:
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def save_state(s: dict) -> None:
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(s, indent=1), encoding="utf-8")


def edits_last(changes: list, seconds: int) -> int:
    now = time.time()
    return sum(1 for c in changes if now - c[0] <= seconds)


def check(state: dict, notify) -> None:
    path = coach.current_file()
    if not path:
        return
    path, key, q, _ = coach.resolve(path, None)
    st = coach.stats(q["changes"])
    if st["last_edit_min_ago"] > 5:              # not actively working on it right now
        return
    qid = coach.qid(path, key)
    e = coach.load_journal()["questions"].get(qid)
    fired = state.setdefault(qid, {})
    title = q["title"] or Path(path).name
    m = st["active_min"]

    def once(tag: str, head: str, body: str) -> None:
        if tag not in fired:
            fired[tag] = datetime.now().isoformat(timespec="minutes")
            notify(head, body)

    if not e:
        if m >= 8:
            once("noplan", f"Coach: {title}",
                 f"{m} min in with no plan. Run /coach so it knows why you're doing this and sets your time budget.")
        return
    if e.get("status", "attempting") != "attempting":
        return

    # thresholds crossed, least to most urgent; only the most urgent new one is sent
    crossed = []
    for cp in sorted(e.get("checkpoints", []), key=lambda c: int(c.get("at_min", 0))):
        if m >= int(cp.get("at_min", 10**9)):     # personalised checkpoints the coach wrote
            crossed.append((f"cp{cp['at_min']}", f"Coach: {title} at {m} min", cp.get("msg", "Checkpoint. Run /coach.")))
    b, h = e.get("budget_min"), e.get("hard_stop_min")
    if b and m >= b:
        crossed.append(("budget", f"Coach: {title} hit its {b}-min budget",
                        e.get("checkpoint") or "Time to check in. Run /coach: keep going, take a hint, or move on to the solution."))
    if h and m >= h:
        crossed.append(("hard", f"Coach: stop {title} ({m} min)",
                        "Hard stop reached. Study the solution now, then run /coach learn to lock in what you missed."))
    new = [c for c in crossed if c[0] not in fired]
    if new:
        for tag, _, _ in new[:-1]:
            fired[tag] = "skipped"
        once(*new[-1])

    # tweak loop: many small edits, code barely changing
    if m >= 15 and edits_last(q["changes"], 600) >= 8 and st["similarity_vs_10min_ago"] >= 0.9:
        if time.time() - fired.get("_tweak_at", 0) > 20 * 60:
            fired["_tweak_at"] = time.time()
            notify(f"Coach: {title}, small tweaks for 10 min",
                   "The code is barely changing. Hands off the keyboard: trace one input on paper, or run /coach for a nudge.")


if __name__ == "__main__":
    if "--dry" in sys.argv:
        check({}, lambda h, b: print(f"WOULD SEND: {h} | {b}"))
        print("done")
    else:
        print(__doc__)
