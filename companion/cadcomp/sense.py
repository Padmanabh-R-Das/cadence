"""One step inside the app in front: which Claude chat is open, which Samsung Notes note is being written.

* Claude (desktop app): its window title is always "Claude", but the page inside it carries the chat's
  title. A long-lived PowerShell helper (uia.ps1) reads it through Windows UI Automation, in the
  background, so sampling never waits on it. Names only: no chat text is read.
* Samsung Notes: its window title is just "Samsung Notes". The note open in the editor comes from the
  app's own log (each note it opens is logged with its id), so reading and revising count as well as
  writing; the app's index (Storage.sqlite, opened read-only) gives its title and folder, and whether it
  was edited in the last few minutes (writing) or not (reading). The tracker never reads note content.
Both only add a better title; what is stored and how it is judged stays with the tracker.
"""
import json
import os
import queue
import re
import sqlite3
import subprocess
import threading
import time
from pathlib import Path


HERE = Path(__file__).resolve().parent
CFG_SENSE: dict = {}


def log(msg):
    pass

NO_WINDOW = 0x08000000
UIA_APPS = {a.lower() for a in CFG_SENSE.get("uiaApps", ["claude.exe"])}
REFRESH = float(CFG_SENSE.get("refreshSeconds", 8))      # re-read the chat title this often while in front
FRESH = 90.0                                              # a cached title older than this is not used
NOTE_WINDOW = float(CFG_SENSE.get("noteEditedWithinMinutes", 20)) * 60
GENERIC = {"", "claude", "new chat", "untitled"}


class UIA:
    """The uia.ps1 helper: started when first needed, stopped after 10 idle minutes, restarted if it dies."""

    def __init__(self):
        self.p = None
        self.lines = queue.Queue()
        self.retry_at = 0.0
        self.used = 0.0

    def _start(self):
        if self.p and self.p.poll() is None:
            return True
        if time.time() < self.retry_at:
            return False
        try:
            self.p = subprocess.Popen(
                ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
                 "-File", str(HERE / "uia.ps1")],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, creationflags=NO_WINDOW)
        except OSError as e:
            log(f"uia helper failed to start: {e}")
            self.retry_at = time.time() + 300
            return False
        self.lines = queue.Queue()
        threading.Thread(target=self._read, args=(self.p, self.lines), daemon=True, name="uia-read").start()
        try:
            first = self.lines.get(timeout=20)
        except queue.Empty:
            first = ""
        if '"ready"' not in first:
            log("uia helper did not start")
            self.stop()
            self.retry_at = time.time() + 300
            return False
        return True

    @staticmethod
    def _read(p, q):
        for raw in p.stdout:
            q.put(raw.decode("utf-8", "replace"))
        q.put("")

    def docs(self, hwnd, timeout=6.0):
        """Names of the documents inside a window, or None if the helper couldn't say."""
        if not self._start():
            return None
        self.used = time.time()
        while not self.lines.empty():
            self.lines.get_nowait()
        try:
            self.p.stdin.write(f"{int(hwnd)}\n".encode())
            self.p.stdin.flush()
        except OSError:
            self.stop()
            return None
        deadline = time.time() + timeout
        while time.time() < deadline:
            try:
                line = self.lines.get(timeout=max(0.05, deadline - time.time()))
            except queue.Empty:
                break
            if not line:
                break
            try:
                msg = json.loads(line)
            except ValueError:
                continue
            if str(msg.get("id")) == str(int(hwnd)):
                d = msg.get("docs") or []
                return [d] if isinstance(d, str) else list(d)
        log("uia helper timed out; restarting it")
        self.stop()
        self.retry_at = time.time() + 30
        return None

    def stop(self):
        if self.p:
            try:
                self.p.kill()
            except OSError:
                pass
        self.p = None

    def stop_if_idle(self, idle=600):
        if self.p and time.time() - self.used > idle:
            self.stop()


NOTE_COLS = ("SELECT n.UUID, n.Title, n.RecommendedTitle, n.LastModifiedAt, c.DisplayName FROM NoteDB n "
             "LEFT JOIN CategoryTreeDB c ON c.UUID = n.CategoryUUID WHERE n.DeletedStatus = 0 ")
# the editor opening a note: "... CTR() Start filePath: ...\wdoc\<uuid>, pageLoadSize: ..." (the thumbnail
# service opens notes too, but its lines have neither pageLoadSize nor pageMode)
# The editor logs an open in two forms (Dec 12): "..., pageLoadSize: ..." and "..., pageMode: ..." (SpenWNote
# .ctor line 208). Only the first was matched, so a note opened the second way was "note:open" or counted only
# while edited, and the coach's journal showed active_min 0 for real work on it.
OPEN_RX = re.compile(rb"^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)[^\n]*?CTR\(\) Start filePath: [^\n]*?\\wdoc\\"
                     rb"([0-9a-fA-F-]{36}), (?:pageLoadSize|pageMode)", re.M)
WRITING_WITHIN = 3 * 60      # edited this recently: writing; otherwise reading


class NotesDB:
    """Samsung Notes, read-only: the note open in the editor (from the app's log) or else the note edited
    last (from its index), with title, folder and whether it is being written or read."""

    def __init__(self, folder_subjects):
        base = Path(os.environ.get("LOCALAPPDATA", "")) / "Packages"
        found = sorted(base.glob("SAMSUNGELECTRONICSCoLtd.SamsungNotes_*/LocalState/Storage.sqlite"))
        self.path = found[0] if found else None
        self.logs = self.path.parent / "Logs" / "SamsungNotes_Logs" / "FileLog" if self.path else None
        self.map = {k.lower(): v for k, v in folder_subjects.items()}
        self.cache = (0.0, None)
        self.opened_cache = (None, None)      # (log file, size) -> (uuid, opened at)
        self.warned = False

    def opened(self):
        """(uuid, when) of the last note the editor opened, from the newest log file; (None, 0) if unknown."""
        try:
            files = sorted(self.logs.glob("SamsungNotes_log*.snl"), key=lambda p: p.stat().st_mtime)
            if not files:
                return None, 0.0
            f = files[-1]
            key = (str(f), f.stat().st_size)
            if self.opened_cache[0] == key:
                return self.opened_cache[1]
            hits = []
            for g in reversed(files[-2:]):       # a freshly rotated log may not have an open in it yet
                with open(g, "rb") as fh:
                    size = g.stat().st_size
                    fh.seek(max(0, size - 256 * 1024))
                    hits = OPEN_RX.findall(fh.read())
                if hits:
                    break
            res = (None, 0.0)
            if hits:
                when, uuid = hits[-1]
                res = (uuid.decode().lower(), time.mktime(time.strptime(when.decode(), "%Y-%m-%d %H:%M:%S")))
            self.opened_cache = (key, res)
            return res
        except (OSError, ValueError, AttributeError):
            return None, 0.0

    def _note(self, row, now, how):
        folder = (row[4] or "").strip()
        if folder.upper().startswith("UUID_"):
            folder = ""
        edited = (row[3] or 0) / 1000
        return {"uuid": row[0], "title": (row[1] or row[2] or "Untitled note").strip()[:80], "folder": folder,
                "subject": self.map.get(folder.lower()), "edited": edited, "how": how,
                "mode": "writing" if now - edited <= WRITING_WITHIN else "reading"}

    def current(self):
        now = time.time()
        if not self.path or now - self.cache[0] < 15:
            return self.cache[1]
        res = None
        try:
            con = sqlite3.connect(f"file:{self.path.as_posix()}?mode=ro", uri=True, timeout=1)
            try:
                last = con.execute(NOTE_COLS + "ORDER BY n.LastModifiedAt DESC LIMIT 1").fetchone()
                uuid, at = self.opened()
                row = con.execute(NOTE_COLS + "AND lower(n.UUID) = ?", (uuid,)).fetchone() if uuid else None
            finally:
                con.close()
            if row and (not last or at >= (last[3] or 0) / 1000 - 5 or last[0] == row[0]):
                res = self._note(row, now, "open")              # opened after the last edit elsewhere
            elif last and last[3] and now - last[3] / 1000 <= NOTE_WINDOW:
                res = self._note(last, now, "edited")
        except sqlite3.Error as e:
            if not self.warned:
                log(f"Samsung Notes index unreadable: {e}")
                self.warned = True
        self.cache = (now, res)
        return res


class Sense:
    def __init__(self, data=None, logger=None):
        global log
        if logger:
            log = logger
        self.on = True
        self.uia = UIA()
        self.notes = NotesDB({})
        self.cache = {}          # hwnd -> (chat title, when read)
        self.want = None
        self.wake = threading.Event()
        threading.Thread(target=self._loop, daemon=True, name="sense").start()

    def look(self, hwnd, exe, title):
        """(better title, hints) for the window in front. Never blocks."""
        if not self.on:
            return title, {}
        if exe in UIA_APPS and hwnd:
            if self.want != hwnd:
                self.want = hwnd
                self.wake.set()
            got = self.cache.get(hwnd)
            if got and got[0] and time.time() - got[1] < FRESH:
                return got[0], {"chat": True}
            return title, {"chat": True, "pending": True}
        self.want = None
        if exe == "samsungnotes.exe":
            n = self.notes.current()
            if n:
                where = f" [{n['folder']}]" if n["folder"] else ""
                how = " (reading)" if n["mode"] == "reading" else ""       # the coach counts reading vs writing
                return f"{n['title']}{where}{how} - Samsung Notes", {"note": n["uuid"], "subject": n["subject"],
                                                                     "mode": n["mode"]}
        return title, {}

    def _loop(self):
        while True:
            self.wake.wait(timeout=30)
            self.wake.clear()
            while self.want:
                hwnd = self.want
                try:
                    docs = self.uia.docs(hwnd)
                except Exception as e:   # never let the helper take the tracker down
                    log(f"uia read failed: {e}")
                    docs = None
                if docs is not None:
                    names = [d.strip() for d in docs if d and d.strip()]
                    # the chat's own page is named "<title> - Claude" (or "- Claude Code"); a side pane
                    # (a preview, an artifact) is another document in the same window: don't take its name
                    chats = [n for n in names if n.endswith((" - Claude", " - Claude Code")) or n.lower() == "claude"]
                    title = chats[-1] if chats else (names[-1] if names else "")
                    old = self.cache.get(hwnd, ("", 0))[0]
                    # the first read of a Chromium window can come back empty while its tree is built
                    self.cache[hwnd] = (title or old, time.time())
                if len(self.cache) > 20:
                    self.cache = dict(sorted(self.cache.items(), key=lambda kv: kv[1][1])[-10:])
                self.wake.wait(timeout=REFRESH if docs else 2)
                self.wake.clear()
            self.uia.stop_if_idle()


def chat_title(title):
    """The chat's own title from a Claude page or tab title, or '' for a generic one."""
    t = (title or "").strip()
    for tail in (" - Google Chrome", " - Microsoft Edge", " - Brave", " - Claude Code", " - Claude", " | Claude", " - ChatGPT",
                 " - Gemini", " - Perplexity"):
        if t.endswith(tail):
            t = t[: -len(tail)].strip()
    return "" if t.lower() in GENERIC else t
