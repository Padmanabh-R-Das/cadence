"""When a session starts, when the student is nudged and when it stops. No clock, files or windows of its own:
everything comes in through tick(), so it can be tested minute by minute.

Cadence's clock (in the plan it sends) is the truth about what runs. The engine only asks.
"""
from __future__ import annotations

from .config import in_quiet
from .match import still_on, words

OFFLINE = {"paper", "offline", "book", "notebook", "class", "whiteboard", "phone"}
LOST = 60          # seconds without a tick: the computer slept


class Engine:
    def __init__(self, cfg: dict):
        self.start_after = cfg["startAfterSeconds"]
        self.nudge_after = cfg["nudgeAfterSeconds"]
        self.stop_after = cfg["stopAfterSeconds"]
        self.idle_after = cfg["idleSeconds"]
        self.hold_for = cfg["holdMinutes"] * 60
        self.quiet = cfg["quiet"]
        self.candidate: tuple[str, float] | None = None
        self.away_since: float | None = None
        self.nudged = False
        self.hold: dict[str, float] = {}
        self.last: float | None = None
        self.clock: dict | None = None
        self.asked_stop = None        # since of the clock we asked to stop
        self.asked_start = 0.0
        self.switch: dict | None = None

    def declare(self, now: float, text: str, minutes: int, plan: dict) -> list[tuple]:
        """"I am switching to something else on purpose" (Ctrl+Alt+F)."""
        minutes = max(5, min(600, int(minutes or 30)))
        said = words(text)
        row = next((r for r in plan.get("rows", []) if not r.get("done") and said and
                    len(said & words(r["title"])) >= min(2, len(words(r["title"])) or 2)), None)
        clock = plan.get("clock")
        out: list[tuple] = []
        self.away_since, self.nudged = None, False
        if row:
            self.switch = None
            self.hold.pop(row["key"], None)
            if clock and clock["key"] != row["key"]:
                out.append(("stop", clock["key"], clock["since"], now))
                self.asked_stop = clock["since"]
            if not clock or clock["key"] != row["key"]:
                out.append(("start", row["key"]))
                self.asked_start = now
            return out
        offline = bool(OFFLINE & {w for w in text.lower().split()})
        self.switch = {"text": text, "until": now + minutes * 60, "offline": offline}
        if clock and not offline:
            out.append(("stop", clock["key"], clock["since"], now))
            self.asked_stop = clock["since"]
        return out

    def tick(self, now: float, plan: dict, sample: dict, kind: dict, matched: list[str]) -> list[tuple]:
        gap = now - self.last if self.last is not None else 0
        last, self.last = self.last, now
        quiet = in_quiet(now, self.quiet)
        clock = plan.get("clock")
        rows = {r["key"]: r for r in plan.get("rows", [])}
        if self.switch and now >= self.switch["until"]:
            self.switch = None
        # a session that went without our asking was stopped by the student: leave that work alone for a while
        if self.clock and (not clock or clock["since"] != self.clock["since"]):
            if self.asked_stop != self.clock["since"] and (not clock or clock["key"] != self.clock["key"]):
                self.hold[self.clock["key"]] = now + self.hold_for
            self.away_since, self.nudged = None, False
        self.clock = dict(clock) if clock else None
        idle = sample.get("idle", 0) if not sample.get("audible") else 0
        gone = sample.get("locked") or idle >= self.idle_after

        if clock:
            self.candidate = None
            row = rows.get(clock["key"]) or {"key": clock["key"]}
            on = not gone and still_on(row, sample, kind, matched)
            if self.switch and self.switch["offline"]:
                on = True
            since = None
            if gap > LOST:
                since = last
            elif not on:
                since = now - idle if gone and not sample.get("locked") else now
            if since is None:
                self.away_since, self.nudged = None, False
                return []
            since = max(since, clock["since"] / 1000)
            self.away_since = since if self.away_since is None else min(self.away_since, since)
            away = now - self.away_since
            if away >= self.stop_after:
                if self.asked_stop == clock["since"]:
                    return []
                self.asked_stop = clock["since"]
                return [("stop", clock["key"], clock["since"], self.away_since)]
            if away >= self.nudge_after and not self.nudged and not quiet:
                self.nudged = True
                return [("nudge", row.get("title", "your session"), round((self.stop_after - away) / 60))]
            return []

        # nothing runs: start once the work of a planned row has been in front for a while
        key = next((k for k in matched if self.hold.get(k, 0) <= now and not rows.get(k, {}).get("done")), None)
        if quiet or gone or not key or gap > LOST:
            self.candidate = None
            return []
        if not self.candidate or self.candidate[0] != key:
            self.candidate = (key, now)
            return []
        if now - self.candidate[1] >= self.start_after and now - self.asked_start >= 60:
            self.asked_start = now
            return [("start", key)]
        return []
