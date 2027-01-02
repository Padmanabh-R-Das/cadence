import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import cadence_ai  # noqa: E402
from cadcomp import VERSION, evidence, link, match  # noqa: E402
from cadcomp.find import find  # noqa: E402
from cadcomp.app import Companion, load_rules  # noqa: E402
from cadcomp.classify import Classifier, file_of, problem_key, url_from_title  # noqa: E402
from cadcomp.config import DEFAULTS, in_quiet, load_config, planner_day  # noqa: E402
from cadcomp.engine import Engine  # noqa: E402
from cadcomp.importer import read_days  # noqa: E402
from cadcomp.server import Hub, serve  # noqa: E402
from cadcomp.store import summarise  # noqa: E402
from cadcomp.window import Desktop, toast_xml  # noqa: E402

NOON = time.mktime((2027, 1, 2, 12, 0, 0, 0, 0, -1))
ROW = {"key": "task:k1", "title": "Segment tree practice", "subject": "DSA", "a": 720, "minutes": 60, "done": False,
       "steps": [{"id": "s1", "n": "Write the code in segtree.py", "done": False}]}
CLS = Classifier(json.loads((ROOT / "cadcomp" / "rules.default.json").read_text(encoding="utf-8")))


def plan(clock=None, rows=(ROW,)):
    return {"v": 1, "today": "2027-01-02", "flip": "03:00", "clock": clock, "rows": list(rows), "practice": [], "locks": []}


def sample(app="code.exe", title="segtree.py - DSA - Visual Studio Code", url="", idle=0, **kw):
    return {"app": app, "title": title, "url": url, "idle": idle, **kw}


WORK = sample()
FUN = sample("chrome.exe", "Funny clips - YouTube - Google Chrome", "https://www.youtube.com/watch?v=x")


class Classify(unittest.TestCase):
    def test_kinds(self):
        self.assertEqual(CLS.classify("chrome.exe", FUN["title"], FUN["url"])["cat"], "fun")
        self.assertEqual(CLS.classify("chrome.exe", "Calculus lecture 3 - YouTube", "https://youtube.com/watch?v=y")["cat"], "study")
        self.assertEqual(CLS.classify("chrome.exe", "Cadence", "https://cadence-today.web.app/")["cat"], "tool")
        self.assertTrue(CLS.classify("chrome.exe", "My netbanking", "https://example.com")["private"])

    def test_keys_and_files(self):
        self.assertEqual(problem_key("https://leetcode.com/problems/two-sum/"), "lc-two-sum")
        self.assertEqual(problem_key("https://codeforces.com/contest/1850/problem/b"), "cf-1850B")
        self.assertEqual(file_of("● segtree.py - practice - Visual Studio Code"), "segtree.py")

    def test_old_rules_keep_the_tool_rules_first(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "rules.json").write_text(json.dumps(
                {"subjects": {"PSP": ["python"]}, "rules": [{"cat": "build", "domain": ["cadence-today.web.app"]}]}))
            c = Classifier(load_rules(Path(d)))
            self.assertEqual(c.classify("chrome.exe", "Cadence", "https://cadence-today.web.app/")["cat"], "tool")


class Matching(unittest.TestCase):
    def kind(self, s):
        return CLS.classify(s["app"], s["title"], s["url"])

    def test_by_link_problem_and_words(self):
        linked = {**ROW, "key": "task:k2", "title": "Watch it", "url": "https://www.youtube.com/watch?v=abc"}
        s = sample("chrome.exe", "Anything", "https://www.youtube.com/watch?v=abc&t=5")
        self.assertEqual(match.score(linked, s, self.kind(s)), 100)
        s = sample("chrome.exe", "Two Sum - LeetCode", "https://leetcode.com/problems/two-sum/")
        self.assertEqual(match.score({"key": "code:lc-two-sum", "title": "Two Sum"}, s, self.kind(s)), 100)
        s = sample(title="segment_tree.py - x - Visual Studio Code")
        self.assertGreater(match.score(ROW, s, self.kind(s)), 0)
        self.assertEqual(match.score(ROW, FUN, self.kind(FUN)), 0)

    def test_a_bare_site_is_not_the_task(self):
        row = {"key": "task:k3", "title": "Fill the form", "url": "https://example.org"}
        s = sample("chrome.exe", "News", "https://example.org/news")
        self.assertEqual(match.score(row, s, self.kind(s)), 0)


class Session(unittest.TestCase):
    """The state machine, second by second, with Cadence's clock played by the test."""

    def setUp(self):
        self.cfg = {**DEFAULTS}
        self.e = Engine(self.cfg)
        self.t = NOON
        self.clock = None

    def run_for(self, seconds, s=WORK, matched=("task:k1",), step=5):
        out = []
        for _ in range(int(seconds // step)):
            self.t += step
            kind = CLS.classify(s["app"], s["title"], s["url"])
            got = self.e.tick(self.t, plan(self.clock), s, kind, list(matched) if s is WORK else [])
            out += [(round(self.t - NOON), *a) for a in got]
        return out

    def running(self):
        self.clock = {"key": "task:k1", "since": int(self.t * 1000), "planned": 60}

    def test_starts_after_the_work_has_been_in_front(self):
        self.assertEqual(self.run_for(40), [])
        got = self.run_for(15)
        self.assertEqual([a[1:] for a in got], [("start", "task:k1")])

    def test_nudge_at_three_minutes_and_stop_at_five(self):
        self.running()
        self.run_for(600)
        left = self.t
        got = self.run_for(400, FUN)
        self.assertEqual([a[1] for a in got], ["nudge", "stop"])
        self.assertAlmostEqual(got[0][0] - (left - NOON), 185, delta=5)
        self.assertAlmostEqual(got[1][0] - (left - NOON), 305, delta=5)
        self.assertAlmostEqual(got[1][4] - left, 5, delta=1)          # minutes are kept up to leaving

    def test_a_short_look_away_starts_the_count_again(self):
        self.running()
        self.run_for(60)
        self.assertEqual(self.run_for(170, FUN), [])
        self.run_for(30)
        self.assertEqual(self.run_for(170, FUN), [])

    def test_idle_and_lock_count_as_away_but_not_a_video_playing(self):
        self.running()
        got = self.run_for(400, sample(idle=600))
        self.assertIn("stop", [a[1] for a in got])
        self.setUp()
        self.running()
        self.assertEqual(self.run_for(400, sample(idle=600, audible=True)), [])
        got = self.run_for(400, sample(locked=True))
        self.assertIn("stop", [a[1] for a in got])

    def test_sleep_of_the_computer_stops_at_the_moment_it_slept(self):
        self.running()
        self.run_for(300)
        slept = self.t
        self.t += 3600
        got = self.run_for(5)
        self.assertEqual(got[0][1], "stop")
        self.assertAlmostEqual(got[0][4], slept, delta=1)

    def test_a_manual_stop_is_respected(self):
        self.running()
        self.run_for(30)
        self.clock = None
        self.assertEqual(self.run_for(600), [])
        self.assertEqual([a[1] for a in self.run_for(600)][:1], ["start"])

    def test_quiet_times_start_nothing_and_say_nothing(self):
        self.e = Engine({**self.cfg, "quiet": [["11:00", "13:00"]]})
        self.assertEqual(self.run_for(600), [])
        self.running()
        self.run_for(10)
        self.assertEqual([a[1] for a in self.run_for(400, FUN)], ["stop"])

    def test_quiet_window_across_midnight(self):
        late = time.mktime((2027, 1, 2, 23, 30, 0, 0, 0, -1))
        self.assertTrue(in_quiet(late, [["23:00", "03:30"]]))
        self.assertFalse(in_quiet(NOON, [["23:00", "03:30"]]))
        self.assertEqual(planner_day(time.mktime((2027, 1, 3, 1, 0, 0, 0, 0, -1))), "2027-01-02")

    def test_declared_switch(self):
        self.running()
        self.run_for(10)
        self.assertEqual(self.e.declare(self.t, "working on paper", 30, plan(self.clock)), [])
        self.assertEqual(self.run_for(900, FUN), [])
        self.assertEqual([a[0] for a in self.e.declare(self.t, "a break", 15, plan(self.clock))], ["stop"])


class Steps(unittest.TestCase):
    def judge(self, steps, event, **row):
        r = {**ROW, **row, "steps": [{"id": f"s{i}", "n": n, "done": False} for i, n in enumerate(steps)]}
        return evidence.judge_steps([r], [event])

    def test_sure_only_when_the_step_names_it(self):
        f = {"kind": "file", "name": "segtree.py"}
        self.assertTrue(self.judge(["Write the code in segtree.py"], f)[0]["sure"])
        self.assertFalse(self.judge(["Write the segment tree code"], {"kind": "file", "name": "segment_tree.py"})[0]["sure"])
        self.assertEqual(self.judge(["Read the chapter"], f), [])

    def test_accepted(self):
        e = {"kind": "solved", "problem": "lc-two-sum", "title": "Two Sum"}
        self.assertTrue(self.judge(["Solve Two Sum alone"], e)[0]["sure"])
        self.assertEqual(self.judge(["Say the idea aloud"], e, key="code:lc-two-sum"), [])

    def test_video_and_commit(self):
        v = {"kind": "video", "title": "Segment Trees explained", "url": "https://youtube.com/watch?v=q"}
        self.assertTrue(self.judge(["Watch Segment Trees explained"], v)[0]["sure"])
        self.assertFalse(self.judge(["Watch the segment lecture in the playlist"], v)[0]["sure"])
        c = {"kind": "commit", "message": "segment tree with lazy updates", "repo": "practice", "id": "a"}
        self.assertTrue(self.judge(["Push your solution"], c)[0]["sure"])
        self.assertFalse(self.judge(["Push your solution"], {**c, "message": "typo"})[0]["sure"])

    def test_files_and_commits_are_found(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "a.py").write_text("print('a long enough line')\n")
            self.assertEqual([x["name"] for x in evidence.saved_files([d], 0)], ["a.py"])
            git = ["git", "-C", d, "-c", "user.name=t", "-c", "user.email=t@example.com"]
            subprocess.run(["git", "init", "-q", d], check=True)
            subprocess.run([*git, "add", "a.py"], check=True)
            subprocess.run([*git, "commit", "-qm", "first"], check=True)
            self.assertEqual([x["message"] for x in evidence.commits([d], 0)], ["first"])

    def test_judges(self):
        cf = evidence.codeforces_ac("x", 0, lambda *a: {"result": [
            {"verdict": "OK", "creationTimeSeconds": 5, "problem": {"contestId": 1, "index": "a", "name": "N"}},
            {"verdict": "WRONG_ANSWER", "creationTimeSeconds": 6, "problem": {"contestId": 2, "index": "B"}}]})
        self.assertEqual([x["problem"] for x in cf], ["cf-1A"])
        lc = evidence.leetcode_ac("x", 0, lambda *a: {"data": {"recentAcSubmissionList": [
            {"title": "Two Sum", "titleSlug": "two-sum", "timestamp": "9"}]}})
        self.assertEqual(lc[0]["problem"], "lc-two-sum")


class Importer(unittest.TestCase):
    def test_days_from_the_old_database_which_is_not_touched(self):
        with tempfile.TemporaryDirectory() as d:
            db = Path(d) / "focus.db"
            con = sqlite3.connect(db)
            con.execute("PRAGMA journal_mode=WAL")
            con.execute("CREATE TABLE spans(id INTEGER PRIMARY KEY, day TEXT, start REAL, end REAL, active REAL, app TEXT,"
                        " title TEXT, url TEXT, domain TEXT, cat TEXT, subject TEXT, verdict TEXT)")
            rows = [("2026-12-20", 100, 700, 600, "code.exe", "a.py - x - Visual Studio Code", "", "", "dsa", "DSA", "on"),
                    ("2026-12-20", 700, 1900, 1200, "chrome.exe", "v", "u", "youtube.com", "fun", None, "drift"),
                    ("2026-12-21", 90000, 90600, 600, "(away)", "", "", "", "away", None, "away")]
            con.executemany("INSERT INTO spans(day,start,end,active,app,title,url,domain,cat,subject,verdict) "
                            "VALUES (?,?,?,?,?,?,?,?,?,?,?)", rows)
            con.commit()
            before = db.read_bytes()
            days = read_days(db)          # the newest rows are still in the write-ahead file
            self.assertEqual(db.read_bytes(), before)
            con.close()
        self.assertEqual(len(days), 1)
        x = days[0]
        self.assertEqual((x["date"], x["minutes"], x["drift"]), ("2026-12-20", 30, 20))
        self.assertEqual(x["by_kind"], {"Problems": 10, "Fun": 20})
        self.assertEqual(x["by_file"], {"a.py": 10})

    def test_not_that_database(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "x.db"
            sqlite3.connect(p).execute("CREATE TABLE t(a)").connection.close()
            with self.assertRaises(ValueError):
                read_days(p)


class Fake(Desktop):
    def __init__(self):
        self.said, self.now, self.answer = [], WORK, True

    def sample(self):
        return dict(self.now)

    def notify(self, title, body, link="", buttons=()):
        self.said.append(title)
        self.notes = getattr(self, "notes", []) + [(title, body, link, buttons)]

    def confirm(self, code):
        return self.answer


def req(port, path, body=None, headers=None, method=None):
    r = urllib.request.Request(f"http://127.0.0.1:{port}{path}", method=method,
                               data=None if body is None else json.dumps(body).encode(), headers=headers or {})
    try:
        with urllib.request.urlopen(r, timeout=30) as x:
            return x.status, dict(x.headers), json.loads(x.read() or b"null")
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), None


ORIGIN = "https://cadence-today.web.app"


class Link(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.fake = Fake()
        self.t = NOON
        self.c = Companion(self.fake, Path(self.dir.name), clock=lambda: self.t)
        self.srv = serve(self.c.hub, [ORIGIN], 0, self.c.extension, self.c.cadence, self.c.act)
        self.port = self.srv.server_address[1]

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        self.c.store.db.close()
        self.dir.cleanup()

    def pair(self):
        _, _, p = req(self.port, "/cadence/pair/start", {}, {"Origin": ORIGIN})
        self.assertRegex(p["code"], r"^\d{6}$")
        for _ in range(100):
            _, _, s = req(self.port, f"/cadence/pair/status?id={p['id']}", headers={"Origin": ORIGIN})
            if s["state"] != "waiting":
                return s
            time.sleep(0.02)

    def auth(self):
        return {"Origin": ORIGIN, "Authorization": "Bearer " + self.pair()["token"]}

    def test_act_and_view(self):
        h = self.auth()
        self.assertEqual(req(self.port, "/cadence/view", {}, {"Origin": ORIGIN})[0], 401)
        self.assertEqual(req(self.port, "/cadence/view", {}, h)[2]["v"], VERSION)
        self.assertEqual(req(self.port, "/act?n=zz", headers={"Origin": ORIGIN})[0], 403)
        self.assertEqual(req(self.port, "/act?n=zz", headers={"Sec-Fetch-Site": "cross-site"})[0], 403)

    def test_preflight(self):
        code, h, _ = req(self.port, "/cadence/sync", headers={"Origin": ORIGIN}, method="OPTIONS")
        self.assertEqual((code, h["Access-Control-Allow-Origin"], h["Access-Control-Allow-Private-Network"]), (204, ORIGIN, "true"))
        self.assertEqual(req(self.port, "/cadence/sync", headers={"Origin": "https://evil.example"}, method="OPTIONS")[0], 403)

    def test_who_is_refused(self):
        self.assertEqual(req(self.port, "/cadence/sync", {}, {"Origin": ORIGIN})[0], 401)
        self.assertEqual(req(self.port, "/cadence/pair/start", {}, {"Origin": "https://evil.example"})[0], 403)
        self.assertEqual(req(self.port, "/cadence/pair/start", {}, {"Origin": ORIGIN, "Host": "evil.example"})[0], 403)
        self.assertEqual(req(self.port, "/switch", {"text": "x"}, {"Origin": ORIGIN, "X-Focus": "1"})[0], 403)
        self.assertEqual(req(self.port, "/state", headers={})[0], 403)

    def test_no_on_the_laptop_means_no(self):
        self.fake.answer = False
        self.assertEqual(self.pair(), {"state": "no"})
        self.assertEqual(req(self.port, "/cadence/pair/start", {}, {"Origin": ORIGIN})[0], 429)

    def test_plan_in_command_out_screen_time(self):
        h = self.auth()
        sync = lambda done=(): req(self.port, "/cadence/sync", {"plan": plan(), "done": list(done), "wait": 0}, h)[2]  # noqa: E731
        self.assertEqual(sync(), {"commands": [], "v": VERSION})
        for _ in range(20):
            self.t += 5
            self.c.tick()
        cmds = sync()["commands"]
        self.assertIn(("start", "task:k1"), [(c["type"], c.get("key")) for c in cmds])
        self.assertEqual(sync([c["id"] for c in cmds])["commands"], [])
        for _ in range(60):
            self.t += 5
            self.c.tick()
        screen = [c for c in sync()["commands"] if c["type"] == "screen"]
        self.assertTrue(screen and screen[0]["day"]["by_task"]["Segment tree practice"] >= 1)

    def test_a_start_that_waited_too_long_is_dropped(self):
        self.c.hub.push({"type": "start", "key": "task:k1"}, "start")
        self.c.hub.commands["start"]["born"] -= 200
        self.assertEqual(self.c.hub.wait(0), [])

    def test_yesterdays_plan_does_nothing(self):
        self.c.hub.set_plan({**plan(), "today": "2027-01-01"})
        for _ in range(30):
            self.t += 5
            self.c.tick()
        self.assertFalse([c for c in self.c.hub.commands.values() if c["type"] != "screen"])

    def test_evidence_once_and_lock_blocks(self):
        self.c.hub.set_plan({**plan(), "locks": ["Calculus exam"]})
        self.c.add_event({"kind": "file", "name": "segtree.py"})
        self.c.judge()
        self.assertEqual([c["type"] for c in self.c.hub.commands.values()], ["step"])
        v = self.c.verdict("https://www.instagram.com/x", "x", self.t)
        self.assertTrue(v["block"])
        self.c.extension("/allow", {"url": "https://www.instagram.com/x"})
        self.assertFalse(self.c.verdict("https://www.instagram.com/x", "x", self.t)["block"])
        self.c.hub.set_plan(plan())
        self.assertFalse(self.c.verdict("https://www.reddit.com/", "r", self.t)["block"])

def planned(a, minutes, key, title, subject=None, **kw):
    return {"key": key, "title": title, "subject": subject, "a": a, "minutes": minutes, "done": False, "steps": [], **kw}


DAY = {**plan(), "rows": [
    planned(720, 60, "code:cf-2074B", "Codeforces 2074B", None, url="https://codeforces.com/problemset/problem/2074/B"),
    planned(800, 45, "task:two", "Two Sum in C++", "Data Structures"),
    planned(900, 45, "learn:t1", "Pointers and memory", "Programming in C", source="NPTEL C course|https://nptel.ac.in/courses/106105171"),
    planned(1000, 60, "task:site", "Portfolio website", None)],
    "subjects": [{"n": "Data Structures", "sh": "DSA", "topics": ["Segment trees", "Binary search"]},
                 {"n": "Programming in C", "sh": "PIC", "topics": ["Pointers and memory"]},
                 {"n": "Calculus", "sh": "MA", "topics": ["Limits and continuity"]}]}
CHROME = " - Google Chrome"
# (program, window title, address the extension reports, minutes, what it should be): invented, but as a day goes
SET = [
    ("code.exe", "two_sum.cpp - Code", "", 40, "Study"),
    ("chrome.exe", "Problem - 2074B - Codeforces" + CHROME, "", 35, "Problems"),
    ("chrome.exe", "NPTEL :: Computer Science - Introduction to C" + CHROME, "", 45, "Study"),
    ("chrome.exe", "Segment Trees in one shot | Striver - YouTube" + CHROME, "", 40, "Study"),
    ("chrome.exe", "Limits and Continuity | Lecture 4 - YouTube" + CHROME, "https://www.youtube.com/watch?v=c", 30, "Study"),
    ("chrome.exe", "(3) WhatsApp" + CHROME, "", 20, "Messages"),
    ("chrome.exe", "Instagram" + CHROME, "", 25, "Fun"),
    ("chrome.exe", "Funny clips - YouTube" + CHROME, "", 20, "Fun"),
    ("chrome.exe", "someone/portfolio: my site" + CHROME, "", 15, "Building"),
    ("winword.exe", "Lab record.docx - Word", "", 30, "Study"),
    ("applicationframehost.exe", "Calculator", "", 5, "Other"),
    ("chrome.exe", "Some unknown page" + CHROME, "", 20, "Other"),
    ("chrome.exe", "IITM BS: Week 3" + CHROME, "", 35, "Study"),
    ("chrome.exe", "Claude" + CHROME, "", 25, "Claude and system"),
    ("searchhost.exe", "Search", "", 5, "Tools"),
]


def judged(app, title, url, learned=(), rows=DAY, minute=730, repos=("/x/portfolio",)):
    return link.judge(CLS, rows, {"app": app, "title": title, "url": url}, minute, list(learned), list(repos))


class TheDay(unittest.TestCase):
    def test_other_shrinks(self):
        from cadcomp.store import KIND
        got = {t: KIND.get(judged(a, t, u)[1]["cat"], "Other") for a, t, u, _, _ in SET}
        for a, t, u, _, want in SET:
            if want == "Claude and system":
                want = "Tools"
            self.assertEqual(got[t], want, t)
        other = sum(m for _, t, _, m, _ in SET if got[t] == "Other")
        self.assertLess(other / sum(x[3] for x in SET), 0.07)

    def test_order_now_then_today_then_subject(self):
        cpp = lambda minute: judged("code.exe", "two_sum.cpp - Code", "", minute=minute)[2]  # noqa: E731
        self.assertEqual(cpp(810)[0], "task:two")
        _, kind, found = judged("chrome.exe", "Problem - 2074B - Codeforces" + CHROME, "", minute=810)
        self.assertEqual((found[0], kind["cat"]), ("code:cf-2074B", "dsa"))
        _, kind, found = judged("chrome.exe", "Binary search - GeeksforGeeks" + CHROME, "")
        self.assertEqual(kind["subject"], "Data Structures")
        s, _, _ = judged("chrome.exe", "NPTEL :: C" + CHROME, "")
        self.assertEqual(s["url"], "https://nptel.ac.in/")
        self.assertEqual(url_from_title("code.exe", "NPTEL"), "")

    def test_the_open_file_is_found_in_the_folders(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "Calculus").mkdir()
            (Path(d) / "Calculus" / "hw.py").write_text("x = 1\n")
            _, kind, _ = link.judge(CLS, DAY, {"app": "code.exe", "title": "hw.py - Code", "url": ""}, 0, [], [],
                                    link.Files([d]))
            self.assertEqual(kind["subject"], "Calculus")

    def test_an_answer_becomes_a_rule(self):
        rule = {"m": "site", "v": "hackerrank.com", "as": "study", "subject": "Data Structures"}
        _, kind, _ = judged("chrome.exe", "x", "https://www.hackerrank.com/x", [rule])
        self.assertEqual((kind["cat"], kind["subject"]), ("study", "Data Structures"))
        _, kind, found = judged("game.exe", "Game", "", [{"m": "app", "v": "game.exe", "as": "task", "task": "Portfolio website"}])
        self.assertEqual(found, ["task:site"])
        self.assertTrue(judged("x.exe", "y", "", [{"m": "app", "v": "x.exe", "as": "private"}])[1]["private"])

    def test_every_kind_can_be_taught(self):
        for said, cat in (("problems", "dsa"), ("research", "research"), ("side", "side"), ("system", "system"),
                          ("building", "build"), ("messages", "comms")):
            _, kind, _ = judged("chrome.exe", "x", "https://kinds.example/x", [{"m": "site", "v": "kinds.example", "as": said}])
            self.assertEqual(kind["cat"], cat, said)

    def test_timeline_and_unknown(self):
        spans = [{"start": NOON, "end": NOON + 600, "active": 600, "cat": "study", "task": "T", "verdict": "on"},
                 {"start": NOON + 600, "end": NOON + 900, "active": 300, "cat": "other", "domain": "a.example", "verdict": "off"},
                 {"start": NOON + 900, "end": NOON + 960, "active": 60, "cat": "ignore"}]
        x = summarise(spans, "2027-01-02")
        self.assertEqual(x["timeline"], ["720|10|Study|0|T", "730|5|Other|1|"])
        self.assertEqual((x["unknown"], x["minutes"], x["drift"]), ({"site:a.example": 5}, 15, 5))


class Finding(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.home = Path(self.dir.name)

    def tearDown(self):
        self.dir.cleanup()

    def make(self, *paths):
        for p in paths:
            (self.home / p).mkdir(parents=True, exist_ok=True)

    def bare(self, p):
        self.make(p + "/objects")
        (self.home / p / "HEAD").write_text("ref: refs/heads/main")

    def got(self, kind, **kw):
        return {Path(p).relative_to(self.home).as_posix() for p in find(self.home, **kw)[kind]}

    def test_code_folders_and_repositories(self):
        self.make("Documents/Code/app/.git", "PycharmProjects", "thing/.git", "OneDrive/Documents/notes/.git",
                  "Documents/a/b/c/.git", "Documents/a/b/c2/d/e/.git", "AppData/x/.git", "w/node_modules/m/.git",
                  ".hidden/y/.git", "w/.venv/z/.git")
        self.bare("Documents/.code-sync/proj.git")
        self.bare("Documents/backup.git")
        self.make("Documents/fake.git")
        self.assertEqual(self.got("folders"), {"Documents/Code", "PycharmProjects", "thing", "OneDrive/Documents/notes"})
        # three below home, Documents or OneDrive\Documents; nothing hidden, installed or bare only in name
        self.assertEqual(self.got("repos"), {"Documents/Code/app", "thing", "OneDrive/Documents/notes", "Documents/a/b/c",
                                             "Documents/.code-sync/proj.git", "Documents/backup.git"})

    def test_capped(self):
        self.make(*[f"r{i}/.git" for i in range(25)])
        self.assertEqual((len(self.got("repos")), len(self.got("folders"))), (20, 20))
        self.assertEqual(self.got("repos", seconds=-1), set())

    def test_the_view_offers_them_while_the_lists_are_empty(self):
        self.make("home/Projects", "data")
        c = Companion(Fake(), self.home / "data", clock=lambda: NOON)
        c.user_home = self.home / "home"
        self.assertEqual(c.view()["settings"]["found"]["folders"], [str(self.home / "home" / "Projects")])
        c.save_settings({"folders": [str(self.home)], "repos": [str(self.home)]})
        self.assertNotIn("found", c.view()["settings"])
        c.store.db.close()

    def test_quiet_times_in_every_shape(self):
        want = [["18:15", "19:15"], ["23:00", "03:30"]]
        for q in (want, ["18:15-19:15", "23:00-03:30"], {"value": want, "Count": 2},
                  [{"value": want[0], "Count": 2}, "23:00-03:30", "nonsense", ["x"]]):
            (self.home / "config.json").write_text(json.dumps({"quiet": q}), encoding="utf-8-sig")
            self.assertEqual(load_config(self.home)["quiet"], want, q)


class Proactive(unittest.TestCase):
    setUp, tearDown = None, None

    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.fake, self.t = Fake(), NOON
        self.c = Companion(self.fake, Path(self.dir.name), clock=lambda: self.t)
        self.fake.now = sample("applicationframehost.exe", "Calculator")
        self.c.buddy.state["greeted"] = "2027-01-02"        # the first words of the day are tested in test_talk.py

    def tearDown(self):
        self.c.store.db.close()
        self.dir.cleanup()

    def run_for(self, seconds):
        for _ in range(seconds // 5):
            self.t += 5
            self.c.tick()

    def row(self, **kw):
        return planned(730, 30, "task:n", "Read chapter 2", "DSA", url="https://example.org/ch2", **kw)

    def test_next_two_minutes_before_and_once(self):
        self.c.hub.set_plan(plan(rows=[self.row()]))
        self.run_for(470)
        self.assertEqual(self.fake.said, [])
        self.run_for(400)
        self.assertEqual(self.fake.said, ["Next: Read chapter 2, 12:10 PM"])
        self.assertEqual(self.fake.notes[0][2], "https://cadence-today.web.app/#companion")
        self.assertEqual([b[0] for b in self.fake.notes[0][3]], ["Start", "Not now"])

    def test_not_in_quiet_or_another_subjects_lock_or_pause(self):
        for prefs, extra in (({"quiet": ["12:00-13:00"]}, {}), ({}, {"lockSubjects": ["Calculus"]}),
                             ({"pauseUntil": (NOON + 3600) * 1000}, {})):
            self.tearDown()
            self.setUp()
            self.c.hub.set_plan({**plan(rows=[self.row()]), "prefs": {"rules": [], **prefs}, **extra})
            self.run_for(900)
            self.assertEqual(self.fake.said, [], (prefs, extra))

    def test_nudge_names_the_task_and_switch_declares(self):
        row = {**ROW, "url": "https://example.org/seg"}
        self.c.hub.set_plan(plan({"key": "task:k1", "since": int(self.t * 1000), "planned": 60}, [row]))
        self.run_for(400)
        (title, body, url, buttons), stop = self.fake.notes[0], self.fake.notes[1]
        self.assertEqual((title, url, [b[0] for b in buttons]),
                         ("Still on Segment tree practice?", "https://cadence-today.web.app/#companion", ["Back to it", "Switch"]))
        self.assertEqual(stop[:2], ("Stopped: Segment tree practice", "0 min kept."))
        nonce = buttons[1][1].split("n=")[1]
        self.assertIn("Switched on purpose", self.c.act(nonce)[1])
        self.assertIsNotNone(self.c.engine.switch)
        self.assertIn("already used", self.c.act(nonce)[1])

    def test_time_up_is_answered_in_the_panel(self):
        self.fake.now = WORK
        self.c.hub.set_plan(plan({"key": "task:k1", "since": int((self.t - 59 * 60) * 1000), "planned": 60}))
        self.run_for(180)
        self.assertEqual(self.fake.said, ["Time is up: Segment tree practice"])
        self.assertTrue(self.fake.notes[0][2].endswith("#companion"))
        self.assertEqual([b[0] for b in self.fake.notes[0][3]], ["Finished", "+10 min", "Stop here"])

    def test_settings_from_cadence_and_restart(self):
        self.c.hub.set_plan({**plan(), "prefs": {"rules": [{"m": "app", "v": "applicationframehost.exe", "as": "fun"}],
                                                 "nudge": 4, "stop": 8, "quiet": ["18:15-19:15"]}})
        self.run_for(10)
        again = Companion(self.fake, Path(self.dir.name), clock=lambda: self.t)
        self.assertEqual((again.cfg["nudgeAfterSeconds"], again.cfg["stopAfterSeconds"], again.cfg["quiet"]),
                         (240, 480, [["18:15", "19:15"]]))
        self.assertEqual(again.learned[0]["as"], "fun")
        again.store.db.close()
        self.assertEqual(self.c.save_settings({"folders": [self.dir.name, "/no/such"], "codeforces": "a b<"}),
                         {"ok": False, "missing": ["/no/such"]})
        self.assertEqual((self.c.cfg["folders"], self.c.cfg["codeforces"]), ([self.dir.name], "ab"))

    def test_an_answer_corrects_the_days_before_it(self):
        self.c.hub.set_plan(plan())
        self.run_for(300)
        self.assertIn("app:applicationframehost.exe", self.c.view()["day"]["unknown"])
        self.c.hub.set_plan({**plan(), "prefs": {"rules": [{"m": "app", "v": "applicationframehost.exe", "as": "tools"}]}})
        self.c.apply_prefs(self.t)
        day = self.c.view()["day"]
        self.assertEqual((day["unknown"], list(day["by_kind"])), ({}, ["Tools"]))

    def test_notification_xml_opens_web_addresses_only(self):
        x = toast_xml('A <b> "t"', "b", "javascript:x", (("Go", "http://127.0.0.1:1/act?n=1&x"), ("No", "file:///c")))
        import xml.dom.minidom
        d = xml.dom.minidom.parseString(x)
        self.assertEqual(len(d.getElementsByTagName("action")), 1)
        self.assertFalse(d.documentElement.getAttribute("launch"))


class Helper(unittest.TestCase):
    SNAP = {"today": "2027-01-02", "tasks": [{"id": "k1", "title": "T", "minutes": 30, "steps": ["a", "b"], "steps_done": ["a"]}],
            "plan": [{"date": "2027-01-02", "sessions": [{"at": "19:00", "minutes": 45, "title": "T"}]}]}

    def test_validate(self):
        v = cadence_ai.validate
        self.assertEqual(v([{"do": "done_task", "id": "k1"}], self.SNAP), [])
        self.assertTrue(v([{"do": "done_task", "id": "zz"}], self.SNAP))
        self.assertTrue(v([{"do": "add_task"}]))
        self.assertTrue(v([{"do": "add_task", "title": "x", "due": "2027-02-30"}]))
        self.assertTrue(v([{"do": "drop_database"}]))
        self.assertTrue(v([{"do": "message", "text": "x", "evil": 1}]))
        self.assertTrue(v([{"do": "profile"}]))
        self.assertTrue(v([]))
        self.assertTrue(v([{"do": "message", "text": "x"}] * 61))

    def test_compact_is_short_and_says_what_is_done(self):
        text = cadence_ai.compact({"snap": self.SNAP, "at": "2027-01-02T10:00:00Z", "write": True})
        self.assertIn("k1 · T · 30m [x a | b]", text)
        self.assertLess(len(text), 600)

    def test_key_is_saved_private_and_only_this_computer_may_be_another_address(self):
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, "k")
            key = "A" * 43
            cadence_ai.save_key(f'curl -s "https://x/bridge/{key}"', f)
            self.assertEqual(cadence_ai.load_key(f), key)
            if os.name == "posix":
                self.assertEqual(os.stat(f).st_mode & 0o777, 0o600)
        os.environ["CADENCE_REST"] = "https://evil.example/v1/x"
        try:
            with self.assertRaises(cadence_ai.Trouble):
                cadence_ai.rest_base()
        finally:
            del os.environ["CADENCE_REST"]

    def test_write_takes_a_free_slot(self):
        calls = []

        def fake(method, url, body=None):
            calls.append(body)
            return (409, {}) if len(calls) == 1 else (200, {})
        old, cadence_ai.http = cadence_ai.http, fake
        try:
            cadence_ai.send("A" * 43, [{"do": "message", "text": "hi"}])
        finally:
            cadence_ai.http = old
        self.assertEqual(len(calls), 2)
        self.assertFalse(calls[1]["writes"][0]["currentDocument"]["exists"])


if __name__ == "__main__":
    unittest.main()
