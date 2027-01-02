"""When a session starts, when the student is nudged and when it stops. No clock, files or windows of its own:
everything comes in through tick(), so it can be tested minute by minute.

Cadence's clock (in the plan it sends) is the truth about what runs. The engine only asks.
"""
from __future__ import annotations

import time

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
        self.paused_until = 0.0
        self.quiet_until = 0.0       # "quiet for 1 h", asked for in the panel
        self.told: set = set()        # "next" and "time is up", each said once

    def heads_up(self, now: float, plan: dict, quiet: bool) -> list[tuple]:
        """Two minutes before a planned block, and when the running one's time is over."""
        if quiet or now < self.paused_until:
            return []
        out: list[tuple] = []
        lt = time.localtime(now)
        flip = int(str(plan.get("flip") or "03:00").split(":")[0])
        minute = (lt.tm_hour + (24 if lt.tm_hour < flip else 0)) * 60 + lt.tm_min
        clock, locked = plan.get("clock"), set(plan.get("lockSubjects") or [])
        for r in plan.get("rows", []):
            key = (plan.get("today"), r["key"], r.get("a"))
            if r.get("done") or key in self.told or not 0 < r.get("a", 0) - minute <= 2:
                continue
            if (clock and clock["key"] == r["key"]) or (locked and r.get("subject") and r["subject"] not in locked):
                continue
            self.told.add(key)
            out.append(("next", r["key"], r["a"]))
        if clock and clock.get("planned"):
            over = now - (clock["since"] / 1000 + clock["planned"] * 60)
            key = ("over", clock["since"])
            if 0 <= over < 300 and key not in self.told:
                self.told.add(key)
                out.append(("timeup", clock["key"]))
        return out

    def declare(self, now: float, text: str, minutes: int, plan: dict, key: str | None = None) -> list[tuple]:
        """"I am switching to something else on purpose" (Ctrl+Alt+F, the panel). `key` is the row meant, when it is
        already known ("" for none of them); otherwise the words are matched against today's tasks."""
        minutes = max(5, min(600, int(minutes or 30)))
        said = words(text)
        row = next((r for r in plan.get("rows", []) if not r.get("done") and (r["key"] == key if key is not None else said
                    and len(said & words(r["title"])) >= min(2, len(words(r["title"])) or 2))), None)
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
        quiet = in_quiet(now, self.quiet) or now < self.quiet_until
        clock = plan.get("clock")
        rows = {r["key"]: r for r in plan.get("rows", [])}
        said = self.heads_up(now, plan, quiet)
        if now < self.paused_until:
            # paused: no message, no start and no stop
            self.candidate, self.away_since, self.nudged = None, None, False
            self.clock = dict(clock) if clock else None
            return []
        return said + self._judge_tick(now, plan, sample, kind, matched, gap, last, quiet, clock, rows)

    def _judge_tick(self, now, plan, sample, kind, matched, gap, last, quiet, clock, rows) -> list[tuple]:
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
                return [("nudge", row.get("title", "your session"), max(1, round((self.stop_after - away) / 60)), clock["key"])]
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
