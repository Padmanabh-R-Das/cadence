"""The loop: look at the window in front, judge it, ask Cadence to start or stop, keep the time, find evidence."""
from __future__ import annotations

import json
import secrets
import sys
import threading
import time
import traceback
from pathlib import Path

from . import VERSION, evidence, find, link, match
from .buddy import Buddy, hm
from .classify import BROWSERS, PRODUCTIVE, Classifier, domain_of, problem_key
from .config import HERE, hm_text, in_quiet, load_config, planner_day, rules_file, windows_of
from .engine import Engine
from .server import Hub, serve
from .store import KIND, Store

CADENCE = "https://cadence-today.web.app/"
EVIDENCE_EVERY, SCREEN_EVERY = 60, 300


def load_rules(data: Path) -> dict:
    """The student's own rules, if any, behind the ones for the tools that go with every kind of work."""
    raw = json.loads(rules_file(data).read_text(encoding="utf-8-sig"))
    base = json.loads((HERE / "rules.default.json").read_text(encoding="utf-8"))
    if rules_file(data).parent == data:
        tools = [r for r in base["rules"] if r["cat"] == "tool"]
        own = [r for r in raw.get("rules", []) if isinstance(r, dict) and "cat" in r]
        # the built-in rules stand behind the student's own, so that a site they never listed is not "Other"
        raw["rules"] = tools + own + [r for r in base["rules"] if r["cat"] != "tool"]
        raw["private"] = sorted(set(raw.get("private", [])) | set(base.get("private", [])))
    return raw


def small_page(title: str, body: str, home: str) -> str:
    from html import escape
    return (f'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
            f'<title>{escape(title)}</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;'
            f'font:16px/1.5 Segoe UI,system-ui,sans-serif;color:#1c1c1a;background:linear-gradient(#a9c8ee,#f6e7cf)">'
            f'<main style="background:rgba(255,255,255,.7);border-radius:16px;padding:26px 30px;max-width:420px">'
            f'<h1 style="font:600 24px Georgia,serif;margin:0 0 8px">{escape(title)}</h1><p>{escape(body)}</p>'
            f'<a href="{escape(home)}" style="color:#84530c;font-weight:600">Open Cadence</a></main>')


class Companion:
    def __init__(self, desktop, data: Path, clock=time.time):
        self.desktop, self.data, self.clock = desktop, data, clock
        self.cfg = load_config(data)
        self.cls = Classifier(load_rules(data))
        self.store = Store(data / "time.db")
        self.hub = Hub(data, desktop.confirm, clock)
        self.engine = Engine(self.cfg)
        self.mu = threading.RLock()
        self.tab: dict | None = None
        self.allow: dict[str, float] = {}
        self.fun_seen: dict[str, float] = {}
        self.events: list[dict] = []          # today's evidence so far
        self.asked: set = set()               # steps already marked or asked about
        self.last = None
        self.day = None
        self.evidence_at = self.screen_at = 0.0
        self.now_label = ""
        self.sense = self.phone = self.coach = None
        self.coach_at, self.coach_state = 0.0, self._coach_state()
        self.files = link.Files(self.cfg["folders"] + self.cfg["repos"])
        self.learned: list = self._json("learned.json", [])
        self.prefs: dict = self._json("prefs.json", {})
        self.acts: dict = {}                  # one-time words of notification buttons
        self.ext_at = 0.0
        self.now_view: dict = {}
        self.user_home = Path.home()
        self.found_at, self.found = 0.0, {}
        self.port = self.cfg["port"]
        self.version = VERSION
        self.buddy = Buddy(self)
        self._settle()

    def _json(self, name, other):
        try:
            return json.loads((self.data / name).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return other

    # -- what was set in Cadence stands over config.json
    def _settle(self):
        cfg, p = load_config(self.data), self.prefs
        if isinstance(p.get("quiet"), list):
            cfg["quiet"] = windows_of(p["quiet"])
        if p.get("nudge"):
            cfg["nudgeAfterSeconds"] = max(60, min(3600, int(p["nudge"]) * 60))
        if p.get("stop"):
            cfg["stopAfterSeconds"] = max(120, min(7200, int(p["stop"]) * 60))
        cfg["stopAfterSeconds"] = max(cfg["stopAfterSeconds"], cfg["nudgeAfterSeconds"] + 60)
        self.cfg = cfg
        e = self.engine
        e.quiet, e.nudge_after, e.stop_after = cfg["quiet"], cfg["nudgeAfterSeconds"], cfg["stopAfterSeconds"]
        said = self.buddy.state
        e.paused_until = float(said["pause"] if "pause" in said else p.get("pauseUntil") or 0) / 1000
        e.quiet_until = self.buddy.quiet_until()

    def muted(self, now: float) -> bool:
        """A quiet time or a pause: nothing is said first."""
        return in_quiet(now, self.cfg["quiet"]) or now < self.engine.quiet_until or now < self.engine.paused_until

    def apply_prefs(self, now: float):
        got = (self.hub.plan or {}).get("prefs")
        if not isinstance(got, dict):
            return
        rules = [r for r in got.get("rules") or [] if isinstance(r, dict) and r.get("m") in ("site", "app")
                 and r.get("as") in link.AS and r.get("v")][:200]
        prefs = {k: got[k] for k in ("quiet", "nudge", "stop", "pauseUntil") if k in got}
        with self.mu:
            if prefs != self.prefs:
                if prefs.get("pauseUntil") != self.prefs.get("pauseUntil") and "pause" in self.buddy.state:
                    del self.buddy.state["pause"]          # Cadence's newer word on the pause stands
                    self.buddy.save()
                self.prefs = prefs
                (self.data / "prefs.json").write_text(json.dumps(prefs), encoding="utf-8")
                self._settle()
            mine = self.buddy.state.get("rules") or []
            left = [m for m in mine if not any((r["m"], r["v"]) == (m["m"], m["v"]) for r in rules)]
            if left != mine:                               # Cadence has them now
                self.buddy.state["rules"] = left
                self.buddy.save()
            if rules != self.learned:
                new = [r for r in rules if r not in self.learned]
                self.learned = rules
                (self.data / "learned.json").write_text(json.dumps(rules, ensure_ascii=False), encoding="utf-8")
                since = planner_day(now - 7 * 86400)
                for r in new:
                    cat = link.AS[r["as"]]
                    self.store.teach(r["m"], str(r["v"]).lower(), cat, r.get("subject"), r.get("task"), since)
                    self.log(f"learned: a {r['m']} is {r['as']}")
                if new:
                    for back in range(8):
                        self.send_screen(planner_day(now - back * 86400))

    # -- the plan: only today's counts. Yesterday's never nudges and never starts anything.
    def plan(self, now: float) -> dict:
        p = self.hub.plan
        if not p or p.get("today") != planner_day(now, p.get("flip") or "03:00"):
            return {"rows": [], "clock": None, "flip": (p or {}).get("flip") or "03:00", "locks": []}
        return p

    def log(self, msg: str):
        try:
            with open(self.data / "companion.log", "a", encoding="utf-8") as f:
                f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + msg + "\n")
        except OSError:
            pass

    # -- one sample
    def tick(self):
        now = self.clock()
        s = self.desktop.sample()
        self.apply_prefs(now)
        with self.mu:
            app, title = (s.get("app") or "").lower(), s.get("title") or ""
            url, audible = "", bool(s.get("audible"))
            t = self.tab
            if app in BROWSERS and t and now - t["at"] < 900 and t.get("focused", True) and (t["title"][:50] in title):
                url, audible = t["url"], t["audible"]
            if self.sense:
                title = self.sense.look(s.get("hwnd"), app, title)[0]
            s = {**s, "app": app, "title": title, "url": url, "audible": audible}
            raw_title = title
            plan = self.plan(now)
            lt = time.localtime(now)
            flip_h = int(plan["flip"].split(":")[0])
            minute = (lt.tm_hour + (24 if lt.tm_hour < flip_h else 0)) * 60 + lt.tm_min
            known = [*self.buddy.state.get("rules", []), *self.learned]
            s, kind, matched = link.judge(self.cls, plan, s, minute, known, self.cfg["repos"], self.files)
            s["title"] = raw_title
            if not (in_quiet(now, self.cfg["quiet"]) or now < self.engine.quiet_until) or plan.get("clock"):
                self._do(self.engine.tick(now, plan, s, kind, matched), now)
            else:
                self.engine.last = now
            self._keep(now, s, kind, plan, matched)
            try:
                self.buddy.tick(now, s)
            except Exception:  # noqa: BLE001  a word it could not say never ends the tracking
                self.log("message error\n" + traceback.format_exc())
        if now - self.evidence_at >= EVIDENCE_EVERY:
            self.evidence_at = now
            self.look_for_evidence(now)
        if self.coach and now - self.coach_at >= 30:
            self.coach_at = now
            self.coach_tick(now, s)
        if now - self.screen_at >= SCREEN_EVERY:
            self.screen_at = now
            self.send_screen(planner_day(now, plan["flip"]))

    def _keep(self, now, s, kind, plan, matched):
        step = self.cfg["sampleSeconds"]
        if self.last is not None:
            step = min(max(0.0, now - self.last), step * 3)
        self.last = now
        day = planner_day(now, plan["flip"])
        if self.day and day != self.day:
            self.send_screen(self.day)
            self.events, self.asked = [], set()
            self.hub.drop("start", "step", "confirm", "solved")
        self.day = day
        idle = 0 if s.get("audible") else s.get("idle", 0)
        clock = plan.get("clock")
        row = next((r for r in plan["rows"] if clock and r["key"] == clock["key"]), None)
        here = (int(time.localtime(now).tm_hour) * 60 + time.localtime(now).tm_min)
        here += 1440 if here < int(plan["flip"].split(":")[0]) * 60 else 0
        due = row or next((r for r in plan["rows"] if not r.get("done") and r["a"] <= here < r["a"] + r.get("minutes", 0)), None)
        if s.get("locked") or idle >= self.cfg["idleSeconds"]:
            self.now_view = {"kind": "Away", "what": "", "where": "", "match": "away", "since": now,
                             "planned": due["title"] if due else ""}
            return
        top = next((r for r in plan["rows"] if matched and r["key"] == matched[0]), None)
        private = kind.get("private")
        cat = kind["cat"]
        if row:
            on = match.still_on(row, s, kind, matched)
            verdict = "on" if on else "off"
        else:
            verdict = "drift" if cat == "fun" else ""
        if now < self.engine.paused_until or cat == "ignore":
            verdict = ""
        # the task it is work for; while a session runs, the tools around it count to that session
        task = top or (row if row and verdict == "on" else None)
        on_task = None if private or not task else task["title"]
        subject = kind.get("subject") or (task.get("subject") if on_task and cat in PRODUCTIVE else None)
        self.now_label = "a private window" if private else (s["title"] or s["app"])[:80]
        domain = "" if private else domain_of(s["url"])
        name = KIND.get(cat, "Other")
        what = on_task or (subject if cat in PRODUCTIVE else "") or ""
        if not due:
            fit = "free"
        else:
            fit = "on" if (task and task["key"] == due["key"]) or (row and verdict == "on") else "off"
        before = self.now_view
        same = (before.get("kind"), before.get("what")) == (name, what)
        self.now_view = {"kind": name, "what": what, "where": domain or ("" if private or s["app"] in BROWSERS else s["app"].removesuffix(".exe")),
                         "match": "private" if private else fit, "planned": due["title"] if due else "",
                         "since": before.get("since", now) if same else now}
        self.store.add(day, now, step, {
            "app": "" if private else s["app"], "title": "" if private else s["title"][:200],
            "url": "" if private else s["url"][:500], "domain": domain,
            "cat": cat, "subject": subject, "task": on_task, "verdict": verdict})

    # -- messages: short and plain, and never in a quiet time
    def home_url(self) -> str:
        return self.cfg["origins"][0].rstrip("/") + "/#today" if self.cfg["origins"] else CADENCE

    def task_url(self, row: dict | None) -> str:
        """Where "Back to it" goes: the task's own link, else what the subject is studied from, else Cadence."""
        for u in (str((row or {}).get("url") or ""), str((row or {}).get("source") or "").partition("|")[2].strip()):
            if u.startswith(("http://", "https://")):
                return u
        return self.home_url()

    def act_url(self, do: str, key: str = "") -> str:
        """A notification's button: one word, for one message, once."""
        now = self.clock()
        self.acts = {n: a for n, a in self.acts.items() if a[2] > now}
        n = secrets.token_urlsafe(18)
        self.acts[n] = (do, key, now + 1800)
        return f"http://127.0.0.1:{self.port}/act?n={n}"

    def act(self, nonce: str) -> tuple[str, str]:
        """A click on a notification's button, once. The panel shows it answered."""
        now = self.clock()
        with self.mu:
            do, uid, until = self.acts.pop(nonce, ("", "", 0))
            got = self.buddy.answer(uid, do) if do and until >= now else None
        if not got:
            return "", small_page("This button was already used", "Nothing changed.", self.home_url())
        if do == "switch":
            return "", small_page("Switched on purpose", "Nothing nudges you for 30 minutes.", self.home_url())
        if got["url"]:
            return got["url"], ""
        return "", small_page("Done", "Your answer is in the companion.", self.buddy.panel_url())

    def _do(self, actions, now):
        quiet = in_quiet(now, self.cfg["quiet"]) or now < self.engine.quiet_until
        plan = self.plan(now)
        rows = {r["key"]: r for r in plan.get("rows", [])}
        tell = self.buddy.tell
        for a in actions:
            if a[0] == "start":
                self.hub.push({"type": "start", "key": a[1]}, "start")
            elif a[0] == "stop":
                self.hub.push({"type": "stop", "key": a[1], "since": a[2], "until": int(a[3] * 1000)}, "stop")
                if not quiet:
                    kept = max(0, int((a[3] - a[2] / 1000) // 60))
                    title = rows.get(a[1], {}).get("title", "your session")
                    tell("stopped", f"Stopped: {title}", f"{kept} min kept.", ("back",), self.task_url(rows.get(a[1])))
            elif quiet:
                continue
            elif a[0] == "nudge":
                tell("nudge", f"Still on {a[1]}?", f"It stops in {a[2]} min.", ("back", "switch"),
                     self.task_url(rows.get(a[3])))
            elif a[0] == "next":
                r = rows.get(a[1], {})
                tell("next", f"Next: {r.get('title', '')}, {hm(a[2])}", f"{r.get('minutes', 0)} min", ("start", "skip"),
                     self.task_url(r), {"key": a[1]})
            elif a[0] == "timeup":
                clock = plan.get("clock") or {}
                tell("timeup", f"Time is up: {rows.get(a[1], {}).get('title', 'your session')}", "How did it go?",
                     ("done", "more", "stop"), data={"since": clock.get("since")}, ttl=7200)

    def switch(self, text: str, minutes: int = 30) -> dict:
        now = self.clock()
        with self.mu:
            self._do(self.engine.declare(now, text, minutes, self.plan(now)), now)
        return {"ok": True}

    # -- the coach's own nudges (budget and checkpoints it wrote for a question)
    def _coach_state(self) -> dict:
        try:
            return json.loads((self.data / "coach_state.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}

    def load_coach(self, scripts: Path):
        if not (scripts / "nudges.py").is_file():
            return
        try:
            sys.path.insert(0, str(scripts))
            import nudges
            self.coach = nudges
        except Exception as e:  # noqa: BLE001
            self.log(f"coach nudges not loaded: {type(e).__name__}")

    def coach_tick(self, now, sample):
        if self.muted(now) or sample.get("locked") or sample.get("idle", 0) >= self.cfg["idleSeconds"]:
            return
        try:
            self.coach.check(self.coach_state, self.buddy.notice)
            (self.data / "coach_state.json").write_text(json.dumps(self.coach_state), encoding="utf-8")
        except (Exception, SystemExit) as e:  # noqa: BLE001  no repository yet, or no history
            self.log(f"coach nudges: {type(e).__name__}")

    # -- evidence
    def look_for_evidence(self, now):
        plan = self.plan(now)
        if not plan["rows"]:
            return
        today_start = time.mktime(time.strptime(plan["today"], "%Y-%m-%d")) + 3600 * int(plan["flip"].split(":")[0])
        for e in evidence.gather(self.cfg, today_start, self.log):
            self.add_event(e, judge=False)
        self.judge()

    def add_event(self, e: dict, judge=True):
        with self.mu:
            key = (e["kind"], e.get("id") or e.get("problem") or e.get("name") or e.get("url"))
            if any((x["kind"], x.get("id") or x.get("problem") or x.get("name") or x.get("url")) == key for x in self.events):
                return
            self.events.append(e)
            if e["kind"] == "solved":
                self._solved(e)
        if judge:
            self.judge()

    def _solved(self, e):
        plan = self.plan(self.clock())
        wanted = {p["id"] for p in plan.get("practice", [])} | {r["key"].split(":", 1)[1] for r in plan["rows"]
                                                               if r["key"].startswith(("code:", "again:"))}
        if e["problem"] not in wanted:
            return
        # a solution page or video for it, seen before, means it was solved with help
        looked = self.store.q("SELECT COALESCE(SUM(active),0) FROM spans WHERE start>? AND (url LIKE ? OR url LIKE ?)",
                              (self.clock() - 7 * 86400, f"%{e['problem'].split('-', 1)[1]}/solutions%",
                               f"%{e['problem'].split('-', 1)[1]}/editorial%"))[0][0]
        self.hub.push({"type": "solved", "problem": e["problem"], "title": e.get("title") or e["problem"],
                       "alone": looked < 60}, "solved-" + e["problem"])

    def judge(self):
        with self.mu:
            for f in evidence.judge_steps(self.plan(self.clock())["rows"], self.events):
                key = (f["row"], f["step"], f["sure"])
                if key in self.asked or (f["row"], f["step"], True) in self.asked:
                    continue
                self.asked.add(key)
                c = {"type": "step" if f["sure"] else "confirm", "key": f["row"], "step": f["step"], "name": f["name"]}
                if not f["sure"]:
                    c["evidence"] = f["why"]
                    self.buddy.confirm_step(f)
                self.hub.push(c, f"step-{f['row']}-{f['step']}")

    # -- screen time
    def send_screen(self, day: str):
        s = self.store.summary(day, self.plan(self.clock())["flip"])
        if s["minutes"] >= 1:
            self.hub.push({"type": "screen", "day": s}, "screen-" + day)

    def import_history(self, db) -> int:
        from .importer import read_days
        days = read_days(db)
        today = planner_day(self.clock())
        have = {r[0] for r in self.store.q("SELECT DISTINCT day FROM spans")}
        n = 0
        for d in days:
            # a day this companion has tracked itself keeps its own numbers
            if d["date"] < today and d["date"] not in have:
                self.hub.push({"type": "screen", "day": d}, "screen-" + d["date"])
                n += 1
        return n

    # -- the Chrome extension and the command line
    def extension(self, path: str, body: dict) -> dict | None:
        now = self.clock()
        if path == "/tab":
            self.ext_at = now
            url, title = str(body.get("url", ""))[:2000], str(body.get("title", ""))[:500]
            with self.mu:
                if body.get("automation"):
                    return {"block": False}
                self.tab = {"url": url, "title": title, "audible": bool(body.get("audible")),
                            "focused": bool(body.get("focused", True)), "at": now}
                return self.verdict(url, title, now)
        if path == "/page":
            url = str(body.get("url", ""))[:2000]
            if body.get("ended") and url:
                self.add_event({"kind": "video", "url": url, "title": str(body.get("title", ""))[:200].removesuffix(" - YouTube")})
            if body.get("accepted"):
                pk = problem_key(str(body.get("problemUrl") or url))
                if pk:
                    self.add_event({"kind": "solved", "problem": pk, "title": str(body.get("title") or "")[:120]})
            return {"ok": True}
        if path == "/allow":
            url = str(body.get("url", ""))
            if url.startswith("http"):
                self.allow[url] = now + self.cfg["block"]["allowMinutes"] * 60
                self.fun_seen.pop(url, None)
                if body.get("reason") == "need":           # a switch declared on purpose, and kept as one
                    self.store.event("switch", {"from": "block page", "site": domain_of(url),
                                                "minutes": self.cfg["block"]["allowMinutes"]}, now)
                    self.log("declared: a page was needed during a lock")
            return {"ok": url.startswith("http")}
        if path == "/switch":
            text = str(body.get("text") or "").strip()[:200]
            return self.switch(text, body.get("minutes") or 30) if text else {"ok": False}
        if path == "/import":
            try:
                return {"ok": True, "days": self.import_history(str(body.get("db") or ""))}
            except (OSError, ValueError) as e:
                return {"ok": False, "why": str(e)[:200]}
        if path == "/state":
            return self.state(now)
        return None

    def verdict(self, url: str, title: str, now: float) -> dict:
        """Whether the extension closes this page: only during a lock (Cadence's last days before an exam)."""
        b = self.cfg["block"]
        plan = self.plan(now)
        locks = plan.get("locks") or []
        no = {"block": False}
        if not b["enabled"] or not url.startswith("http") or (b["inLockOnly"] and not locks) \
                or self.allow.get(url, 0) > now or (self.engine.switch and not self.engine.switch["offline"]):
            return no
        d = domain_of(url)
        _, c, found = link.judge(self.cls, plan, {"app": "chrome.exe", "title": title, "url": url}, 0,
                                 self.learned, self.cfg["repos"])
        why = None
        if any(d == h or d.endswith("." + h) for h in b["hardDomains"]) or any(h in url.lower() for h in b["hardUrls"]):
            why = f"{d} stays closed during the lock."
        elif c["cat"] == "fun" and not found:
            if now - self.fun_seen.setdefault(url, now) >= b["graceSeconds"]:
                why = "Not study, and the lock is on."
        else:
            self.fun_seen.pop(url, None)
        if not why:
            return no
        clock = plan.get("clock")
        lt = time.localtime(now)
        minute = lt.tm_hour * 60 + lt.tm_min
        minute += 1440 if minute < int(plan["flip"].split(":")[0]) * 60 else 0
        todo = [r for r in plan["rows"] if not r.get("done")]
        row = next((r for r in todo if clock and r["key"] == clock["key"]), None) \
            or next((r for r in todo if r["a"] + r.get("minutes", 0) > minute), todo[0] if todo else None)
        return {"block": True, "why": why, "now": "Back to the plan", "locks": locks,
                "until": max((str(x.get("d") or "") for x in plan.get("lockInfo") or []), default=""),
                "task": row["title"] if row else "", "back": self.task_url(row), "allowMinutes": b["allowMinutes"]}

    def state(self, now=None) -> dict:
        now = now or self.clock()
        plan = self.plan(now)
        day = planner_day(now, plan["flip"])
        c = plan.get("clock")
        row = next((r for r in plan["rows"] if c and r["key"] == c["key"]), None)
        return {"version": VERSION, "day": day, "linked": now - self.hub.plan_at < 120,
                "plan": "today" if plan["rows"] else "none for today",
                "session": {"title": row["title"] if row else c["key"], "minutes": round((now - c["since"] / 1000) / 60)} if c else None,
                "front": self.now_label, "screen": self.store.summary(day), "waiting": len(self.hub.commands)}

    # -- the Laptop view in Cadence
    def view(self, now=None) -> dict:
        now = now or self.clock()
        self.apply_prefs(now)
        plan = self.plan(now)
        day = planner_day(now, plan["flip"])
        with self.mu:
            n = dict(self.now_view)
        n["min"] = int((now - n.pop("since", now)) // 60)
        cfg = self.cfg
        # with a list still empty, offer what is on this computer, so that no path has to be typed
        extra = {} if cfg["folders"] and cfg["repos"] else {"found": self.look_for_code(now)}
        return {"v": VERSION, "now": n, "day": self.store.summary(day, plan["flip"]),
                "extension": now - self.ext_at < 300, "paused": int(self.engine.paused_until * 1000) if now < self.engine.paused_until else 0,
                "settings": {"folders": cfg["folders"], "repos": cfg["repos"], "codeforces": cfg["codeforces"],
                             "leetcode": cfg["leetcode"], "quiet": hm_text(cfg["quiet"]),
                             "nudge": round(cfg["nudgeAfterSeconds"] / 60), "stop": round(cfg["stopAfterSeconds"] / 60),
                             **extra}}

    def look_for_code(self, now) -> dict:
        if not self.found or now - self.found_at >= 600:
            self.found_at, self.found = now, find.find(self.user_home)
        return self.found

    def save_settings(self, body: dict) -> dict:
        """Folders, repositories and judge names: paths of this computer, so they stay in its own config.json."""
        own = self._json("config.json", {}) if (self.data / "config.json").exists() else {}
        try:
            own = json.loads((self.data / "config.json").read_text(encoding="utf-8-sig"))
        except (OSError, ValueError):
            pass
        missing = []
        for k in ("folders", "repos"):
            if isinstance(body.get(k), list):
                paths = [str(p).strip().strip('"')[:400] for p in body[k] if str(p).strip()][:20]
                missing += [p for p in paths if not Path(p).expanduser().is_dir()]
                own[k] = [p for p in paths if p not in missing]
        for k in ("codeforces", "leetcode"):
            if isinstance(body.get(k), str):
                own[k] = "".join(c for c in body[k] if c.isalnum() or c in "_-.")[:40]
        with self.mu:
            (self.data / "config.json").write_text(json.dumps(own, ensure_ascii=False), encoding="utf-8")
            self._settle()
            self.files = link.Files(self.cfg["folders"] + self.cfg["repos"])
        return {"ok": not missing, "missing": missing}

    def cadence(self, path: str, body: dict) -> dict | None:
        if path == "talk":
            self.apply_prefs(self.clock())
            return self.buddy.talk(body)
        if path == "view":
            return self.view()
        if path == "settings":
            return self.save_settings(body)
        return None

    # -- running
    def start_server(self):
        server = serve(self.hub, self.cfg["origins"], self.cfg["port"], self.extension, self.cadence, self.act)
        self.port = server.server_address[1]
        return server

    def run(self):
        try:
            server = self.start_server()
        except OSError:
            self.log("the port is taken: another companion is running")
            return
        self.desktop.hotkey(self.switch, self.buddy.open)
        self.load_coach(Path.home() / ".claude" / "skills" / "coach" / "scripts")
        if self.cfg["sense"].get("enabled"):
            try:
                from .sense import Sense
                self.sense = Sense(self.data, self.log)
            except Exception as e:  # noqa: BLE001
                self.log(f"sense not started: {e}")
        if self.cfg["phone"].get("enabled"):
            from .phone import Phone
            self.phone = Phone(self.store, self.cfg["phone"], self.data, self.log)
            threading.Thread(target=self.phone.loop, daemon=True, name="phone").start()
        self.log("started")
        try:
            while True:
                t0 = time.time()
                try:
                    self.tick()
                except Exception:  # noqa: BLE001  one bad sample never ends the tracking
                    self.log("tick error\n" + traceback.format_exc())
                time.sleep(max(0.5, self.cfg["sampleSeconds"] - (time.time() - t0)))
        finally:
            server.shutdown()
