"""Phone time: reads Android's own usage log over USB (adb) whenever the phone is plugged in.

Needs USB debugging on the phone, this laptop allowed once on the phone's prompt, and a cable.
It reads only which app was in front and when (package names and times): no messages, no
content, nothing installed on the phone, nothing sent anywhere. Rows go to the `phone` table.

Two sources, both from `dumpsys usagestats`:
  * the last 24 hours of events (every sync), with "user=N" headers for each profile
    (user 999 is ColorOS App Clone);
  * the phone's daily files, about 10 days back (`file <user> daily`), read on the first sync
    after the phone is plugged in and every few hours after that.
Time is counted the way Android counts it: an app is open from ACTIVITY_RESUMED until every
one of its activities is paused or stopped. What is "in front" is the app resumed last that is
still open, so a notification shade or system dialog over an app hands the time back to it.
"""
import datetime as dt
import os
import re
import subprocess
import time
import traceback
from pathlib import Path

from .config import planner_day

ADB_DEFAULT = Path(os.environ.get("USERPROFILE", "")) / "MissionControl" / "platform-tools" / "adb.exe"
EVENT = re.compile(r'time=(?:"(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})(?:\.\d+)?"|(\d{12,14}))\s+type=(\w+)'
                   r'(?:\s+package=(\S+))?(?:\s+class=(\S+))?(?:\s+instanceId=(\d+))?')
USER = re.compile(r"^user=(\d+)", re.M)
OPEN = {"ACTIVITY_RESUMED", "MOVE_TO_FOREGROUND", "CONTINUE_PREVIOUS_DAY"}
CLOSE = {"ACTIVITY_PAUSED", "ACTIVITY_STOPPED", "MOVE_TO_BACKGROUND", "ACTIVITY_DESTROYED"}
CLOSE_PKG = {"END_OF_DAY"}
RESET = {"DEVICE_SHUTDOWN", "DEVICE_STARTUP"}
SCREEN_OFF = "SCREEN_NON_INTERACTIVE"
HOME = re.compile(r"launcher|systemui|inputmethod|keyguard|\.ime\b|permissioncontroller|packageinstaller|"
                  r"com\.oplus\.screenshot|com\.android\.intentresolver", re.I)
MAX_SPAN = 3 * 3600   # an app "open" longer than this without a close event is cut here
MERGE_GAP = 5         # seconds: activity changes inside one app join into one stretch
HISTORY_EVERY = 6 * 3600
NO_WINDOW = 0x08000000


def parse_events(raw, user=0, seen=None, out=None):
    """(ts, type, package, user, activity) for every usage event line, de-duplicated across dumps.

    Times are whole seconds (the 24-hour dump prints seconds, the daily files milliseconds), so the
    same event read from both sources is kept once."""
    seen = set() if seen is None else seen
    out = [] if out is None else out
    heads = [(m.start(), int(m.group(1))) for m in USER.finditer(raw)]
    h = 0
    for m in EVENT.finditer(raw):
        while h < len(heads) and heads[h][0] < m.start():
            user = heads[h][1]
            h += 1
        pretty, ms, typ, pkg, cls, inst = m.groups()
        if ms:
            ts = int(ms) // 1000
        else:
            ts = int(dt.datetime.strptime(pretty, "%Y-%m-%d %H:%M:%S").timestamp())
        act = inst or cls or pkg
        key = (ts, typ, pkg, user, act)
        if key in seen:
            continue
        seen.add(key)
        out.append((ts, typ, pkg, user, act))
    return out


def intervals(events, now):
    """Turns events into [package, start, end] stretches of an app being in front."""
    events = sorted(events, key=lambda e: e[0])
    acts = {}      # (user, pkg) -> open activities
    stack = []     # open (user, pkg), last resumed on top
    out = []
    front, since = None, None

    def settle(t):
        nonlocal front, since
        top = stack[-1] if stack else None
        if top == front:
            return
        if front and since is not None and not HOME.search(front[1]):
            end = min(t, since + MAX_SPAN)
            if end - since >= 2:
                out.append([front[1], since, end])
        front, since = top, t

    def drop(key):
        acts.pop(key, None)
        if key in stack:
            stack.remove(key)

    for ts, typ, pkg, user, act in events:
        key = (user, pkg)
        if typ in OPEN and pkg:
            acts.setdefault(key, set()).add(act)
            if key in stack:
                stack.remove(key)
            stack.append(key)
        elif typ in CLOSE and pkg:
            open_ = acts.get(key)
            if open_ is not None:
                open_.discard(act)
                if not open_ or typ == "MOVE_TO_BACKGROUND":
                    drop(key)
        elif typ in CLOSE_PKG and pkg:
            drop(key)
        elif typ in RESET:
            acts.clear()
            stack.clear()
        elif typ == SCREEN_OFF and len(stack) > 1:
            # only what is on top can still be in use with the screen off (a call); the rest is buried
            for k in stack[:-1]:
                acts.pop(k, None)
            del stack[:-1]
        settle(ts)
    if stack:
        stack.clear()
        settle(now)
    merged = []
    for pkg, s, e in out:
        if merged and merged[-1][0] == pkg and s - merged[-1][2] <= MERGE_GAP:
            merged[-1][2] = max(merged[-1][2], e)
        else:
            merged.append([pkg, s, e])
    return merged


class Phone:
    def __init__(self, store, cfg, data, log):
        self.store, self.data, self.log = store, data, log
        self.adb = Path(cfg.get("adbPath") or ADB_DEFAULT)
        self.every = int(cfg.get("pullEverySeconds", 600))
        self.history_every = int(cfg.get("historyEverySeconds", HISTORY_EVERY))
        self.last_pull = 0.0
        self.last_history = 0.0
        self.serial = None
        self.status = {"state": "starting"}

    def _adb(self, *args, serial=None, timeout=30):
        cmd = [str(self.adb)] + (["-s", serial] if serial else []) + list(args)
        r = subprocess.run(cmd, capture_output=True, timeout=timeout, creationflags=NO_WINDOW)
        return r.stdout.decode("utf-8", "replace")

    def loop(self):
        while True:
            try:
                self.check()
            except Exception:
                self.log("phone check failed\n" + traceback.format_exc())
                self.status = {**self.status, "state": "error"}
            time.sleep(60)

    def check(self, force=False):
        if not self.adb.exists():
            self.status = {"state": "no-adb", "lastSync": self.status.get("lastSync")}
            return self.status
        devices = []
        for line in self._adb("devices", "-l", timeout=20).splitlines()[1:]:
            parts = line.split()
            if len(parts) >= 2:
                devices.append((parts[0], parts[1]))
        ready = [d for d in devices if d[1] == "device"]
        if not ready:
            state = devices[0][1] if devices else "not-connected"   # unauthorized / offline / not-connected
            self.status = {**self.status, "state": state}
            self.serial = None
            return self.status
        serial = ready[0][0]
        if force or serial != self.serial or time.time() - self.last_pull >= self.every:
            self.pull(serial, first=serial != self.serial)
        return self.status

    def pull(self, serial, first=False):
        now = time.time()
        recent = self._adb("shell", "dumpsys", "usagestats", serial=serial, timeout=90)
        users = sorted({int(u) for u in USER.findall(recent)}) or [0]
        seen, events = set(), []
        history = first or now - self.last_history >= self.history_every
        if history:
            for u in users:   # daily files first: they carry milliseconds, kept over the 24-hour copy
                parse_events(self._adb("shell", "dumpsys", "usagestats", "file", str(u), "daily",
                                       serial=serial, timeout=180), u, seen, events)
        parse_events(recent, 0, seen, events)
        if not events:
            self.status = {**self.status, "state": "ok", "lastSync": now, "events": 0}
            return self.status
        events.sort(key=lambda e: e[0])
        spans = intervals(events, now)
        since = events[0][0]
        self.store.replace_phone(since, [(planner_day(s), s, e, p) for p, s, e in spans])
        folder = self.data / "phone"
        folder.mkdir(exist_ok=True)
        stale = folder / "last-dump.txt"   # older versions kept the raw dump; it held more than package names
        if stale.exists():
            stale.unlink()
        with open(folder / "last-events.tsv", "w", encoding="utf-8") as f:   # what was parsed, for checking
            f.write("time\tuser\ttype\tpackage\n")
            for ts, typ, pkg, user, _ in events:
                if typ in OPEN | CLOSE | CLOSE_PKG | RESET or typ.startswith(("SCREEN_", "KEYGUARD_")):
                    f.write(f"{dt.datetime.fromtimestamp(ts):%Y-%m-%d %H:%M:%S}\t{user}\t{typ}\t{pkg or ''}\n")
        model = self._adb("shell", "getprop", "ro.product.model", serial=serial).strip()
        if history:
            self.last_history = now
        self.serial, self.last_pull = serial, now
        self.status = {"state": "ok", "model": model, "lastSync": now, "events": len(events),
                       "stretches": len(spans), "from": since, "profiles": users}
        if first:
            self.store.event("phone-sync", {"model": model, "events": len(events), "stretches": len(spans),
                                            "from": since})
            self.log(f"phone synced: {model}, {len(events)} events, {len(spans)} stretches, "
                f"from {dt.datetime.fromtimestamp(since):%Y-%m-%d}")
        return self.status
