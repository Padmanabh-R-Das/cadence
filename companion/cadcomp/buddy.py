"""The companion as someone to talk to: what it says (the same words on a notification and in the panel), what the
student answers, and the few things it says first. Messages are kept on this computer only."""
from __future__ import annotations

import json
import secrets
import shutil
import time

from . import match, talk
from .classify import domain_of
from .config import planner_day
from .store import KIND

PROACTIVE_EVERY = 3600
CHOICE = {"start": "Start", "skip": "Not now", "back": "Back to it", "switch": "Switch", "done": "Finished",
          "more": "10 more minutes", "stop": "Stop here", "yes": "Yes", "no": "No", "study": "Study",
          "problems": "Practice problems", "building": "Building", "fun": "Fun", "tools": "Tools", "private": "Private"}
UNSAFE = set('"\'`&|<>^%!;\\$\r\n\t')


def hm(minute: int) -> str:
    """As Cadence writes a time."""
    h = (minute // 60) % 24
    return f"{h % 12 or 12}:{minute % 60:02d} {'AM' if h < 12 else 'PM'}"


def at_time(ts: float) -> str:
    t = time.localtime(ts)
    return hm(t.tm_hour * 60 + t.tm_min)


def span(minutes: int) -> str:
    h, m = divmod(max(0, int(minutes)), 60)
    return f"{h} h {m} min" if h and m else f"{h} h" if h else f"{m} min"


class Buddy:
    def __init__(self, companion):
        self.c = companion
        self.which = shutil.which
        self.state: dict = companion._json("buddy.json", {})

    def save(self):
        try:
            (self.c.data / "buddy.json").write_text(json.dumps(self.state), encoding="utf-8")
        except OSError:
            pass

    # -- quiet and pause that were asked for here (Cadence's own settings travel in the plan)
    def quiet_until(self) -> float:
        return float(self.state.get("quietUntil") or 0)

    def panel_url(self) -> str:
        from .app import CADENCE
        o = self.c.cfg["origins"]
        return (o[0].rstrip("/") + "/" if o else CADENCE) + "#companion"

    def open(self):
        try:
            self.c.desktop.open_panel(self.panel_url(), self.c.hub.agent)
        except Exception as e:  # noqa: BLE001  a window that won't open never ends the tracking
            self.c.log(f"panel not opened: {type(e).__name__}")

    # -- the messages
    def day(self, now: float) -> str:
        return planner_day(now, self.c.plan(now)["flip"])

    def post(self, kind: str, text: str, choices=(), who="buddy", uid: str | None = None, url: str = "",
             data: dict | None = None, ttl: float = 1800) -> str:
        now = self.c.clock()
        uid = uid or f"{kind}-{secrets.token_hex(6)}"
        self.c.store.x("INSERT OR IGNORE INTO talk(uid, day, ts, who, kind, text, choices, data, url, until) "
                       "VALUES (?,?,?,?,?,?,?,?,?,?)",
                       (uid, self.day(now), now, who, kind, text, json.dumps(list(choices)), json.dumps(data or {}),
                        url if url.startswith(("http://", "https://")) else "", now + ttl))
        return uid

    def tell(self, kind: str, title: str, body: str, choices=(), url: str = "", data: dict | None = None,
             uid: str | None = None, ttl: float = 1800, buttons: tuple = ()) -> str:
        """One message, as a notification and in the panel. Its buttons answer it for both."""
        sep = " " if title.endswith((".", "?", "!")) else ". "
        uid = self.post(kind, (title + sep + body).strip(), choices, uid=uid, url=url, data=data, ttl=ttl)
        acts = tuple((CHOICE[k] if k != "more" else "+10 min", self.c.act_url(k, uid)) for k in buttons or choices[:3])
        self.c.desktop.notify(title, body, self.panel_url(), acts)
        return uid

    def notice(self, title: str, body: str, link: str = "", buttons: tuple = ()):
        """A message written elsewhere (the coach's budgets and checkpoints): shown and kept like the others."""
        sep = " " if title.endswith((".", "?", "!")) else ". "
        self.post("coach", (title + sep + body).strip(), url=link)
        self.c.desktop.notify(title, body, link or self.panel_url(), buttons)

    def bubbles(self, now: float) -> list[dict]:
        rows = self.c.store.q("SELECT uid, ts, who, kind, text, choices, answered, url, until FROM talk WHERE day=? "
                              "ORDER BY ts, id", (self.day(now),))
        return [{"id": u, "at": int(ts * 1000), "who": who, "kind": kind, "text": text, "url": url or "",
                 "answered": answered, "choices": [] if now > until and answered is None else
                 [{"id": k, "label": CHOICE[k]} for k in json.loads(ch)]}
                for u, ts, who, kind, text, ch, answered, url, until in rows][-80:]

    def answer(self, uid: str, choice: str) -> dict | None:
        """One answer to one message, once. None when it was answered already or never offered."""
        now = self.c.clock()
        got = self.c.store.q("SELECT kind, choices, answered, data, url, until FROM talk WHERE uid=?", (uid,))
        if not got:
            return None
        kind, choices, answered, data, url, until = got[0]
        if answered is not None or now > until or choice not in json.loads(choices):
            return None
        self.c.store.x("UPDATE talk SET answered=? WHERE uid=?", (choice, uid))
        data = json.loads(data)
        with self.c.mu:
            said = self._chosen(now, kind, choice, data)
        if said:
            self.post("reply", said)
        return {"choice": choice, "url": url if choice in ("back", "start") else ""}

    def _chosen(self, now: float, kind: str, choice: str, data: dict) -> str:
        plan = self.c.plan(now)
        if choice == "start":
            row = next((r for r in plan["rows"] if r["key"] == data.get("key") and not r.get("done")), None)
            return self._begin(now, plan, row) if row else "That one is no longer open today."
        if choice == "back":
            return ""
        if choice == "switch":
            self.c._do(self.c.engine.declare(now, "Something else", 30, plan), now)
            self.c.store.event("switch", {"from": "message", "minutes": 30}, now)
            return "Switched on purpose. Nothing nudges you for 30 minutes."
        if choice in ("done", "more", "stop"):
            clock = plan.get("clock")
            if not clock or clock["since"] != data.get("since"):
                return "That session has already ended."
            if choice != "more":
                self._own_stop(clock)
            self.c.hub.push({"type": "end", "key": clock["key"], "since": clock["since"], "how": choice}, "end")
            return {"done": "Well done. I've closed it.", "more": "10 more minutes.", "stop": "Stopped. Your minutes are kept."}[choice]
        if kind == "step":
            if choice == "yes":
                self.c.hub.push({"type": "step", "key": data["key"], "step": data["step"], "name": data["name"]},
                                f"step-{data['key']}-{data['step']}")
            self.c.hub.push({"type": "answered", "key": data["key"], "step": data["step"]},
                            f"answered-{data['key']}-{data['step']}")
            return "Ticked." if choice == "yes" else "Left as it is."
        if kind == "whatis" and choice != "skip":
            return self._teach({"m": data["m"], "v": data["v"], "as": choice})
        return "All right."

    # -- the same paths as the notifications and Ctrl+Alt+F
    def _begin(self, now, plan, row) -> str:
        clock = plan.get("clock")
        if clock and clock["key"] == row["key"]:
            return f"{row['title']} is already running."
        self.c._do(self.c.engine.declare(now, row["title"], 30, plan, key=row["key"]), now)
        return f"Starting {row['title']}."

    def _own_stop(self, clock):
        """The student ended it: no second "Stopped", and it is not started again by itself for a while."""
        e = self.c.engine
        e.asked_stop = clock["since"]
        e.hold[clock["key"]] = self.c.clock() + e.hold_for

    def _stop(self, now, clock) -> int:
        self._own_stop(clock)
        self.c.hub.push({"type": "stop", "key": clock["key"], "since": clock["since"], "until": int(now * 1000),
                         "why": "asked"}, "stop")
        return max(0, int((now - clock["since"] / 1000) // 60))

    def _pause(self, until_ms: int):
        self.state["pause"] = until_ms
        self.save()
        self.c._settle()
        self.c.hub.push({"type": "pause", "until": until_ms}, "pause")     # Cadence keeps it in the plan

    def _teach(self, rule: dict) -> str:
        """Kept here at once, and sent to Cadence so that it is in the plan and reaches every device."""
        mine = [r for r in self.state.get("rules", []) if (r["m"], r["v"]) != (rule["m"], rule["v"])]
        self.state["rules"] = (mine + [rule])[-50:]
        self.save()
        cat = match_as(rule["as"])
        self.c.store.teach(rule["m"], rule["v"], cat, rule.get("subject"), rule.get("task"),
                           planner_day(self.c.clock() - 7 * 86400))
        self.c.hub.push({"type": "teach", "rule": rule}, f"teach-{rule['m']}-{rule['v']}")
        name = rule.get("subject") or rule.get("task") or CHOICE.get(rule["as"], rule["as"])
        return f"Noted: {rule['v'].removesuffix('.exe')} is {name}."

    # -- what is typed
    def say(self, text: str):
        text = " ".join(str(text or "").split())[:200]
        if not text:
            return
        self.post("said", text, who="me")
        now = self.c.clock()
        with self.c.mu:
            reply = self._do_said(now, talk.parse(text, now))
        self.post("reply", reply)

    def _do_said(self, now: float, got: dict) -> str:
        do = got["do"]
        plan = self.c.plan(now)
        rows, clock = plan["rows"], plan.get("clock")
        running = next((r for r in rows if clock and r["key"] == clock["key"]), None)
        minute = self.minute(now, plan)
        todo = sorted((r for r in rows if not r.get("done")), key=lambda r: r["a"])
        ahead = [r for r in todo if r["a"] + r.get("minutes", 0) > minute and not (clock and r["key"] == clock["key"])]
        nothing = "I don't have today's plan yet. Open Cadence once on this computer."
        if do == "help":
            return talk.MORE
        if do == "unknown":
            return "I didn't catch that. " + talk.HELP
        if do == "next":
            r = (ahead or [None])[0]
            if not rows:
                return nothing
            return f"Next: {r['title']} at {hm(r['a'])}, {r.get('minutes', 0)} min." if r else "Nothing more is planned today."
        if do == "today":
            return self._today(now, plan)
        if do in ("start", "switch"):
            names = [r["title"] for r in todo]
            if do == "start" and not got["what"]:
                r = next(iter(ahead or [r for r in todo if not clock or r["key"] != clock["key"]]), None)
                return self._begin(now, plan, r) if r else ("Nothing left to start today." if rows else nothing)
            i = talk.best(got["what"], names)
            if i is not None:
                return self._begin(now, plan, todo[i])
            if do == "start":
                some = ", ".join(names[:3])
                return f"I can't find “{got['what']}” in today's plan." + (f" Open today: {some}." if some else "")
            minutes = got["minutes"] or 30
            self.c._do(self.c.engine.declare(now, got["what"], minutes, plan, key=""), now)
            self.c.store.event("switch", {"from": "panel", "minutes": minutes}, now)
            return f"Noted: {got['what']}, for {span(minutes)}. Nothing nudges you."
        if do == "done":
            return self._done(got["what"], running, todo, minute)
        if do == "stop":
            if not clock:
                return "Nothing is running."
            kept = self._stop(now, clock)
            return f"Stopped {running['title'] if running else 'the clock'}. {span(kept)} kept."
        if do in ("break", "pause"):
            mins = got["minutes"]
            until = now + mins * 60
            if do == "break":
                kept = ""
                if clock:
                    kept = f" {span(self._stop(now, clock))} kept."
                self.state.update(backAt=until, backKey=clock["key"] if clock else "")
                self._pause(int(until * 1000))
                return f"Break until {at_time(until)}.{kept} I'll call you back."
            self.state.pop("backAt", None)
            self._pause(int(until * 1000))
            return f"Paused for {span(mins)}: no messages and no automatic clock."
        if do == "resume":
            self.state.pop("backAt", None)
            self.state.pop("quietUntil", None)
            self._pause(0)
            return "Back on. I'm watching the clock with you again."
        if do == "quiet":
            self.state["quietUntil"] = got["until"]
            self.save()
            self.c._settle()
            return f"Quiet until {at_time(got['until'])}."
        # "I'm on <site> for <kind or subject>"
        site, said = talk.site_of(got["site"]), got["as"]
        if not site:
            return "I didn't catch the site. " + talk.HELP
        rule = {"m": "site", "v": site}
        if said in talk.KINDS:
            return self._teach({**rule, "as": talk.KINDS[said]})
        subjects = plan.get("subjects") or []
        sub = next((s["n"] for s in subjects if said in (str(s.get("n", "")).lower(), str(s.get("sh", "")).lower())), None)
        if not sub:
            i = talk.best(said, [str(s.get("n", "")) for s in subjects])
            sub = subjects[i]["n"] if i is not None else None
        if sub:
            return self._teach({**rule, "as": "study", "subject": sub})
        i = talk.best(said, [r["title"] for r in todo])
        if i is not None:
            return self._teach({**rule, "as": "task", "task": todo[i]["title"]})
        return f"I don't know “{said}”. Say a subject of yours, or study, problems, building, research, fun or tools."

    def _done(self, what: str, running, todo, minute) -> str:
        row = running or next((r for r in todo if r["a"] <= minute < r["a"] + r.get("minutes", 0)), None)
        open_ = [(r, s) for r in ([row] if row else todo) for s in r.get("steps") or [] if not s.get("done")]
        if what:
            i = talk.best(what, [s["n"] for _, s in open_])
            if i is None:      # a step of another task of today
                open_ = [(r, s) for r in todo for s in r.get("steps") or [] if not s.get("done")]
                i = talk.best(what, [s["n"] for _, s in open_])
            if i is None:
                return f"I can't find an open step like “{what}”."
        elif row and open_:
            i = 0
        else:
            return "No step is open. Press Done in Cadence to close a task." if row else "Nothing is running. Say which step."
        r, s = open_[i]
        s["done"] = True        # until Cadence sends the plan again, so that the next "done" means the next step
        self.c.hub.push({"type": "step", "key": r["key"], "step": s["id"], "name": s["n"], "word": True},
                        f"step-{r['key']}-{s['id']}")
        return f"Ticked: {s['n']}."

    def _today(self, now, plan) -> str:
        s = self.c.store.summary(planner_day(now, plan["flip"]), plan["flip"])
        if not s["minutes"]:
            return "Nothing measured on this laptop yet today."
        kinds = ", ".join(f"{k} {span(v)}" for k, v in sorted(s["by_kind"].items(), key=lambda x: -x[1])[:3])
        top = max(s["by_task"].items(), key=lambda x: x[1], default=None)
        return (f"{span(s['minutes'])} at the screen today: {kinds}."
                + (f" Most planned work: {top[0]}, {span(top[1])}." if top else ""))

    # -- what it says first
    def minute(self, now: float, plan: dict) -> int:
        lt = time.localtime(now)
        flip = int(str(plan.get("flip") or "03:00").split(":")[0])
        return (lt.tm_hour + (24 if lt.tm_hour < flip else 0)) * 60 + lt.tm_min

    def tick(self, now: float, sample: dict):
        """Called with every sample, under the companion's lock."""
        plan = self.c.plan(now)
        used = not sample.get("locked") and sample.get("idle", 0) < self.c.cfg["idleSeconds"]
        if not used or self.c.muted(now):
            return
        st, minute, day = self.state, self.minute(now, plan), planner_day(now, plan["flip"])
        rows = sorted(plan["rows"], key=lambda r: r["a"])
        clock = plan.get("clock")
        if st.get("backAt") and now >= st["backAt"]:
            key = st.pop("backKey", "")
            st.pop("backAt")
            self.save()
            row = next((r for r in rows if r["key"] == key and not r.get("done")), None)
            if now < self.quiet_until() or clock:
                return
            self.tell("break", "Break over.", f"Back to {row['title']}?" if row else "Ready to go on?",
                      ("start", "skip") if row else (), data={"key": key})
            return
        if not rows or now - float(st.get("proactiveAt") or 0) < PROACTIVE_EVERY:
            return
        if st.get("greeted") != day:
            st["greeted"] = day
            self._morning(now, plan, rows, minute)
        elif not clock and self._close(now, plan, rows, minute, day):
            pass
        elif not clock and self._free(now, rows, minute, day):
            pass
        elif not self._what(now, plan, day):
            return
        st["proactiveAt"] = now
        self.save()

    def _morning(self, now, plan, rows, minute):
        hour = time.localtime(now).tm_hour
        hello = "Good morning." if 3 <= hour < 12 else "Good afternoon." if 12 <= hour < 17 else "Good evening."
        first = next((r for r in rows if not r.get("done") and r["a"] + r.get("minutes", 0) > minute), None)
        body = f"First: {first['title']} at {hm(first['a'])}." if first else "Nothing is planned for the rest of today."
        today = time.mktime(time.strptime(plan["today"], "%Y-%m-%d")) + 43200
        soon = []
        for d in plan.get("due") or []:
            try:
                days = round((time.mktime(time.strptime(d["d"], "%Y-%m-%d")) + 43200 - today) / 86400)
            except (KeyError, ValueError, TypeError):
                continue
            if 0 <= days <= 4:
                soon.append((days, str(d.get("n", ""))[:60]))
        if soon:
            days, name = min(soon)
            body += f" {name} " + ("is today." if days == 0 else "is tomorrow." if days == 1 else f"in {days} days.")
        self.tell("morning", hello, body, ("start",) if first else (), data={"key": first["key"]} if first else None,
                  ttl=4 * 3600)

    def _free(self, now, rows, minute, day) -> bool:
        ended = [r["a"] + r.get("minutes", 0) for r in rows if 0 <= minute - (r["a"] + r.get("minutes", 0)) <= 10]
        todo = [r for r in rows if not r.get("done")]
        if not ended or any(r["a"] < minute + 120 and r["a"] + r.get("minutes", 0) > minute for r in todo):
            return False
        later = next((r for r in todo if r["a"] >= minute + 120), None)
        if not later or self.state.get("freeAt") == [day, max(ended)]:
            return False
        self.state["freeAt"] = [day, max(ended)]
        self.tell("free", f"Free till {hm(later['a'])}.", f"Want to start {todo[0]['title']}?", ("start", "skip"),
                  data={"key": todo[0]["key"]})
        return True

    def _close(self, now, plan, rows, minute, day) -> bool:
        last = max(r["a"] + r.get("minutes", 0) for r in rows)
        if self.state.get("closed") == day or not last <= minute < last + 120:
            return False
        self.state["closed"] = day
        on, evening = 0.0, {}
        for s in self.c.store.spans(day):
            sec, cat = s.get("active") or 0, s.get("cat")
            if sec <= 0 or cat in ("away", "automation", "ignore", "private"):
                continue
            if s.get("verdict") == "on" or (s.get("task") and s.get("verdict") not in ("off", "drift")):
                on += sec
            h = time.localtime(s["start"]).tm_hour
            if h >= 17 or h < 3:
                k = KIND.get(cat, "Other")
                evening[k] = evening.get(k, 0) + sec
        parts = [f"{span(round(on / 60))} on plan"] if on >= 60 else []
        if evening:
            parts.append(f"the evening went to {max(evening, key=evening.get)}")
        body = f"Today: {', '.join(parts)}." if parts else "The plan for today is over."
        nxt = str(plan.get("tomorrow") or "")[:80]
        if nxt:
            body += f" Tomorrow first: {nxt}."
        self.tell("close", "That's the day.", body, ttl=4 * 3600)
        return True

    def _what(self, now, plan, day) -> bool:
        asked = self.state.get("asked") or {}
        seen = asked.get(day, [])
        known = [*self.c.learned, *self.state.get("rules", [])]
        for key, mins in self.c.store.summary(day, plan["flip"])["unknown"].items():
            m, _, v = key.partition(":")
            if m != "site" or mins < 10 or key in seen or any(r.get("m") == m and r.get("v") == v for r in known):
                continue
            self.state["asked"] = {day: [*seen, key]}
            name = v.removesuffix(".exe")
            self.tell("whatis", f"What is {name}?", f"{span(mins)} there today.",
                      ("study", "problems", "building", "fun", "tools", "private"), data={"m": m, "v": v},
                      uid=f"what-{day}-{key}", ttl=12 * 3600, buttons=("study", "fun", "tools"))
            return True
        return False

    def confirm_step(self, f: dict):
        """"Did you do this step?", asked in the panel and in Cadence."""
        self.post("step", f"Did you do this step? {f['name']} ({f['why']})", ("yes", "no"),
                  uid=f"step-{f['row']}-{f['step']}", data={"key": f["row"], "step": f["step"], "name": f["name"]},
                  ttl=12 * 3600)

    # -- the coach, only where Claude Code is installed
    def ask(self, text: str) -> bool:
        claude = self.which("claude")
        # what a shell or a terminal could read as its own is taken out, so the words stay words
        clean = " ".join("".join(" " if ch in UNSAFE else ch for ch in str(text or "")).split())[:300]
        if not claude or not clean:
            return False
        from pathlib import Path
        folder = next((f for f in self.c.cfg["folders"] if Path(f).expanduser().is_dir()), None)
        self.c.desktop.terminal(claude, f"/coach {clean}", str(Path(folder).expanduser() if folder else self.c.user_home))
        self.post("said", clean, who="me")
        self.post("reply", "Opening the coach in a terminal.")
        return True

    # -- the panel's door
    def talk(self, body: dict) -> dict:
        now = self.c.clock()
        ok, url = True, ""
        if isinstance(body.get("say"), str):
            self.say(body["say"])
        elif isinstance(body.get("did"), str):          # a button in the panel, done by Cadence itself
            self.post("said", " ".join(body["did"].split())[:120], who="me")
        elif isinstance(body.get("reply"), dict):
            got = self.answer(str(body["reply"].get("id")), str(body["reply"].get("choice")))
            ok, url = bool(got), (got or {}).get("url", "")
        elif isinstance(body.get("ask"), str):
            ok = self.ask(body["ask"])
        elif body.get("open"):
            self.open()
        return {"v": self.c.version, "ok": ok, "url": url, "ai": bool(self.which("claude")),
                "paused": int(self.c.engine.paused_until * 1000) if now < self.c.engine.paused_until else 0,
                "bubbles": self.bubbles(now)}


def match_as(said: str) -> str:
    from .link import AS
    return AS.get(said, "other")
