"""Talking to the companion: what is understood, what follows, who may ask, and when it speaks first."""
import json
import tempfile
import time
import unittest
from pathlib import Path

from test_companion import CHROME, NOON, ORIGIN, ROW, WORK, Fake, plan, planned, req, sample

from cadcomp import panel, talk
from cadcomp.app import Companion
from cadcomp.server import serve

AT = lambda h, m=0: time.mktime((2027, 1, 2, h, m, 0, 0, 0, -1))  # noqa: E731


class Words(unittest.TestCase):
    def test_what_is_understood(self):
        p = lambda t: talk.parse(t, NOON)  # noqa: E731
        self.assertEqual(p("Start segment tree"), {"do": "start", "what": "segment tree"})
        self.assertEqual(p("start next"), {"do": "start", "what": ""})
        self.assertEqual(p("switch to lab record for 45 min"), {"do": "switch", "what": "lab record", "minutes": 45})
        self.assertEqual(p("switch to lunch"), {"do": "switch", "what": "lunch", "minutes": None})
        self.assertEqual(p("done"), {"do": "done", "what": ""})
        self.assertEqual(p("Done with the code."), {"do": "done", "what": "the code"})
        self.assertEqual(p("break 10"), {"do": "break", "minutes": 10})
        self.assertEqual(p("pause"), {"do": "pause", "minutes": 30})
        self.assertEqual(p("pause for 1 h"), {"do": "pause", "minutes": 60})
        for t, do in (("resume", "resume"), ("stop", "stop"), ("What’s next?", "next"), ("how much today", "today"),
                      ("where did my time go?", "today"), ("help", "help"), ("make me a sandwich", "unknown")):
            self.assertEqual(p(t)["do"], do, t)
        self.assertEqual(p("I'm on youtube for DSA"), {"do": "teach", "site": "youtube", "as": "dsa"})
        self.assertEqual(p("quiet for 1 h"), {"do": "quiet", "until": NOON + 3600})
        self.assertEqual(p("quiet till 7"), {"do": "quiet", "until": AT(19)})
        self.assertEqual(p("quiet till 7 am")["until"], AT(7) + 86400)
        self.assertEqual(p("quiet until 13:15")["until"], AT(13, 15))
        self.assertEqual(p("quiet till 99"), {"do": "unknown"})

    def test_names_are_matched_loosely(self):
        names = ["Segment tree practice", "Lab record", "Read chapter 2"]
        self.assertEqual(talk.best("seg tree", names), 0)
        self.assertEqual(talk.best("lab", names), 1)
        self.assertEqual(talk.best("chapter 2", names), 2)
        self.assertIsNone(talk.best("dinner", names))
        self.assertEqual(talk.site_of("https://www.Hacker-Rank.com/x"), "hacker-rank.com")
        self.assertEqual(talk.site_of("youtube"), "youtube.com")


ROWS = [{**ROW, "steps": [{"id": "s1", "n": "Write the code", "done": False}, {"id": "s2", "n": "Test on samples", "done": False}]},
        planned(1020, 45, "task:lab", "Lab record", "Physics")]


class Base(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.fake, self.t = Fake(), NOON
        self.fake.opened, self.fake.ran = [], []
        self.fake.open_panel = lambda url, agent="": self.fake.opened.append(url)
        self.fake.terminal = lambda *a: self.fake.ran.append(a)
        self.fake.now = sample("applicationframehost.exe", "Calculator")
        self.c = Companion(self.fake, Path(self.dir.name), clock=lambda: self.t)
        self.c.buddy.which = lambda name: None
        self.c.buddy.state["greeted"] = "2027-01-02"

    def tearDown(self):
        self.c.store.db.close()
        self.dir.cleanup()

    def run_for(self, seconds):
        for _ in range(int(seconds) // 5):
            self.t += 5
            self.c.tick()

    def say(self, text):
        self.c.buddy.say(text)
        return self.c.buddy.bubbles(self.t)[-1]["text"]

    def sent(self, kind):
        return [x for x in self.c.hub.commands.values() if x["type"] == kind]

    def running(self, minutes=20, rows=ROWS):
        rows = json.loads(json.dumps(rows))
        self.clock = {"key": "task:k1", "since": int((self.t - minutes * 60) * 1000), "planned": 60}
        self.c.hub.set_plan(plan(self.clock, rows))


class Said(Base):
    def test_start_and_switch_use_the_engine(self):
        self.running()
        self.assertEqual(self.say("switch to lab"), "Starting Lab record.")
        self.assertEqual([x["type"] for x in self.c.hub.commands.values()], ["stop", "start"])
        self.assertEqual(self.sent("start")[0]["key"], "task:lab")
        self.assertEqual(self.c.engine.asked_stop, self.clock["since"])

    def test_start_next_and_unfound(self):
        self.c.hub.set_plan(plan(rows=ROWS))
        self.assertEqual(self.say("start"), "Starting Segment tree practice.")
        self.assertIn("I can't find “dinner”", self.say("start dinner"))

    def test_switch_to_something_else(self):
        self.running()
        self.assertIn("Noted: lunch, for 30 min", self.say("switch to lunch"))
        self.assertEqual(self.c.engine.switch["text"], "lunch")
        self.assertTrue(self.sent("stop"))

    def test_done_ticks_one_step_after_another_as_the_students_word(self):
        self.running()
        self.assertEqual(self.say("done"), "Ticked: Write the code.")
        self.assertEqual(self.say("done"), "Ticked: Test on samples.")
        self.assertTrue(all(x["word"] for x in self.sent("step")))
        self.assertIn("No step is open", self.say("done"))

    def test_done_with_words(self):
        self.running()
        self.assertEqual(self.say("done with test samples"), "Ticked: Test on samples.")
        self.assertIn("can't find", self.say("done with painting"))

    def test_stop_keeps_minutes_and_holds(self):
        self.running(20)
        self.assertEqual(self.say("stop"), "Stopped Segment tree practice. 20 min kept.")
        self.assertEqual(self.sent("stop")[0]["why"], "asked")
        self.assertGreater(self.c.engine.hold["task:k1"], self.t)

    def test_pause_resume_and_cadences_newer_word(self):
        self.c.hub.set_plan(plan(rows=ROWS))
        self.say("pause 30")
        self.assertEqual(self.c.engine.paused_until, self.t + 1800)
        self.assertEqual(self.sent("pause")[0]["until"], int((self.t + 1800) * 1000))
        self.c.apply_prefs(self.t)          # the plan has not changed, so it stays
        self.assertEqual(self.c.engine.paused_until, self.t + 1800)
        self.say("resume")
        self.assertEqual(self.c.engine.paused_until, 0)
        self.c.hub.set_plan({**plan(rows=ROWS), "prefs": {"rules": [], "pauseUntil": (self.t + 600) * 1000}})
        self.c.apply_prefs(self.t)
        self.assertEqual(self.c.engine.paused_until, self.t + 600)

    def test_break_stops_and_calls_back(self):
        self.running()
        self.assertIn("Break until 12:10 PM. 20 min kept.", self.say("break 10"))
        self.c.hub.set_plan(plan(rows=ROWS))
        self.run_for(590)
        self.assertEqual(self.fake.said, [])
        self.run_for(30)
        self.assertEqual(self.fake.said, ["Break over."])
        self.assertEqual(self.c.buddy.bubbles(self.t)[-1]["text"], "Break over. Back to Segment tree practice?")

    def test_quiet_for_an_hour(self):
        self.c.hub.set_plan(plan(rows=[planned(730, 30, "task:n", "Read")]))
        self.assertEqual(self.say("quiet for 1 h"), "Quiet until 1:00 PM.")
        self.run_for(900)
        self.assertEqual(self.fake.said, [])

    def test_next_today_and_help(self):
        self.c.hub.set_plan(plan(rows=ROWS))
        self.assertEqual(self.say("what's next"), "Next: Segment tree practice at 12:00 PM, 60 min.")
        self.assertIn("Nothing measured", self.say("how much today"))
        self.assertIn("I didn't catch that", self.say("sing"))
        self.fake.now = WORK
        self.run_for(600)
        self.assertIn("at the screen today", self.say("where did my time go"))

    def test_a_site_is_taught_and_stays_until_cadence_has_it(self):
        self.c.hub.set_plan({**plan(rows=ROWS), "subjects": [{"n": "Data Structures", "sh": "DSA", "topics": []}]})
        self.assertEqual(self.say("I'm on hackerrank.com for DSA"), "Noted: hackerrank.com is Data Structures.")
        rule = self.sent("teach")[0]["rule"]
        self.assertEqual(rule, {"m": "site", "v": "hackerrank.com", "as": "study", "subject": "Data Structures"})
        self.fake.now = sample("chrome.exe", "x" + CHROME, "")
        self.c.apply_prefs(self.t)
        self.assertEqual(self.c.buddy.state["rules"], [rule])
        self.c.hub.set_plan({**plan(rows=ROWS), "prefs": {"rules": [rule]}})
        self.c.apply_prefs(self.t)
        self.assertEqual((self.c.buddy.state["rules"], self.c.learned), ([], [rule]))


class Replies(Base):
    def test_a_toast_button_shows_answered_in_the_panel_and_once(self):
        self.running()
        self.c._do([("nudge", "Segment tree practice", 2, "task:k1")], self.t)
        bubble = self.c.buddy.bubbles(self.t)[-1]
        self.assertEqual([c["id"] for c in bubble["choices"]], ["back", "switch"])
        where, _ = self.c.act(self.fake.notes[0][3][0][1].split("n=")[1])
        self.assertTrue(where.startswith("http"))
        self.assertEqual(self.c.buddy.bubbles(self.t)[-1]["answered"], "back")
        self.assertIsNone(self.c.buddy.answer(bubble["id"], "switch"))
        self.assertIn("already used", self.c.act(self.fake.notes[0][3][1][1].split("n=")[1])[1])

    def test_time_up(self):
        self.running(60)
        self.c._do([("timeup", "task:k1")], self.t)
        bubble = self.c.buddy.bubbles(self.t)[-1]
        self.assertTrue(self.c.buddy.talk({"reply": {"id": bubble["id"], "choice": "more"}})["ok"])
        self.assertEqual((self.sent("end")[0]["how"], self.sent("end")[0]["since"]), ("more", self.clock["since"]))
        self.assertFalse(self.c.buddy.talk({"reply": {"id": bubble["id"], "choice": "done"}})["ok"])

    def test_an_old_question_offers_nothing(self):
        self.running()
        self.c._do([("nudge", "x", 2, "task:k1")], self.t)
        self.t += 3600
        self.assertEqual(self.c.buddy.bubbles(self.t)[-1]["choices"], [])

    def test_a_step_question(self):
        self.running()
        self.c.buddy.confirm_step({"row": "task:k1", "step": "s1", "name": "Write the code", "why": "a file was saved"})
        bubble = self.c.buddy.bubbles(self.t)[-1]
        self.c.buddy.answer(bubble["id"], "yes")
        self.assertEqual([x["type"] for x in self.c.hub.commands.values()], ["step", "answered"])
        self.assertIsNone(self.c.buddy.answer("nothing", "yes"))


class Door(Base):
    def setUp(self):
        super().setUp()
        self.srv = serve(self.c.hub, [ORIGIN], 0, self.c.extension, self.c.cadence, self.c.act)
        self.port = self.srv.server_address[1]

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        super().tearDown()

    def test_auth_host_and_origin(self):
        _, _, p = req(self.port, "/cadence/pair/start", {}, {"Origin": ORIGIN})
        for _ in range(100):
            _, _, s = req(self.port, f"/cadence/pair/status?id={p['id']}", headers={"Origin": ORIGIN})
            if s["state"] != "waiting":
                break
            time.sleep(0.02)
        h = {"Origin": ORIGIN, "Authorization": "Bearer " + s["token"]}
        for body in (None, {"say": "help"}):
            self.assertEqual(req(self.port, "/cadence/talk", body, {"Origin": ORIGIN})[0], 401)
            self.assertEqual(req(self.port, "/cadence/talk", body, {**h, "Origin": "https://evil.example"})[0], 403)
            self.assertEqual(req(self.port, "/cadence/talk", body, {**h, "Host": "evil.example"})[0], 403)
        self.assertEqual(req(self.port, "/cadence/view", None, h)[0], 404)      # reading is only for the messages
        code, _, got = req(self.port, "/cadence/talk", {"say": "help"}, h)
        self.assertEqual((code, [b["who"] for b in got["bubbles"]], got["ai"]), (200, ["me", "buddy"], False))
        self.assertEqual(req(self.port, "/cadence/talk", None, h)[2]["bubbles"], got["bubbles"])
        req(self.port, "/cadence/talk", {"open": True}, h)
        self.assertEqual(self.fake.opened, [ORIGIN + "/#companion"])


class Coach(Base):
    def test_only_with_claude_and_the_words_stay_words(self):
        self.assertFalse(self.c.buddy.talk({"ask": "why"})["ok"])
        self.c.buddy.which = lambda name: "C:/bin/claude.cmd"
        got = self.c.buddy.talk({"ask": 'why is "this" slow? & del *; %PATH%'})
        self.assertTrue(got["ok"] and got["ai"])
        _, text, _ = self.fake.ran[0]
        self.assertTrue(text.startswith("/coach why is this slow? del *"))
        self.assertFalse(set('"&;%|<>^!`$') & set(text))


class First(Base):
    """What it says first, and when."""

    def setUp(self):
        super().setUp()
        del self.c.buddy.state["greeted"]
        self.t = AT(9)

    def test_good_morning_once_with_a_near_date(self):
        self.c.hub.set_plan({**plan(rows=ROWS), "due": [{"n": "Physics quiz", "d": "2027-01-05"}, {"n": "Far", "d": "2027-02-01"}]})
        self.run_for(1200)
        self.assertEqual(self.fake.said, ["Good morning."])
        self.assertEqual(self.fake.notes[0][1], "First: Segment tree practice at 12:00 PM. Physics quiz in 3 days.")

    def test_not_while_away_quiet_or_paused(self):
        self.c.hub.set_plan(plan(rows=ROWS))
        self.fake.now = {**self.fake.now, "idle": 999}
        self.run_for(60)
        self.fake.now = {**self.fake.now, "idle": 0}
        self.c.buddy.say("pause 30")
        self.run_for(60)
        self.assertEqual(self.fake.said, [])

    def test_free_time_and_one_an_hour(self):
        self.c.buddy.state["greeted"] = "2027-01-02"
        rows = [planned(720, 30, "task:a", "Reading", done=True), planned(750, 30, "task:b", "Notes", done=True),
                planned(1020, 45, "task:c", "Lab record")]
        self.c.hub.set_plan(plan(rows=rows))
        self.t = AT(12, 30)
        self.run_for(60)
        self.assertEqual(self.fake.said, ["Free till 5:00 PM."])
        self.assertEqual(self.fake.notes[0][1], "Want to start Lab record?")
        self.t = AT(13)
        self.run_for(60)
        self.assertEqual(len(self.fake.said), 1)

    def test_the_close_counts_minutes_never_tasks(self):
        self.c.buddy.state["greeted"] = "2027-01-02"
        self.c.hub.set_plan({**plan(rows=[planned(1080, 60, "task:k1", "Segment tree practice", "DSA")]), "tomorrow": "Calculus"})
        self.fake.now = WORK
        self.t = AT(18)
        self.run_for(1800)
        self.fake.said.clear()
        self.t = AT(19, 1)
        self.run_for(30)
        self.assertEqual(self.fake.said, ["That's the day."])
        body = self.fake.notes[-1][1]
        self.assertRegex(body, r"^Today: 30 min on plan, the evening went to \w+.* Tomorrow first: Calculus\.$")
        self.assertNotRegex(body.lower(), r"task|sleep|bed")
        self.run_for(30)
        self.assertEqual(len(self.fake.said), 1)

    def test_an_unplaced_site_is_asked_about_once(self):
        self.c.buddy.state["greeted"] = "2027-01-02"
        self.c.hub.set_plan(plan(rows=[planned(1200, 30, "task:z", "Later")]))
        self.fake.now = sample("chrome.exe", "x" + CHROME, "https://odd.example/x")
        self.c.tab = None
        self.c.store.x("INSERT INTO spans(day,start,end,active,app,title,url,domain,cat,verdict) VALUES (?,?,?,?,?,?,?,?,?,?)",
                       ("2027-01-02", self.t - 900, self.t, 900, "chrome.exe", "x", "https://odd.example/x", "odd.example", "other", ""))
        self.run_for(30)
        self.assertEqual(self.fake.said, ["What is odd.example?"])
        bubble = self.c.buddy.bubbles(self.t)[-1]
        self.c.buddy.answer(bubble["id"], "fun")
        self.assertEqual(self.sent("teach")[0]["rule"]["as"], "fun")
        self.t += 7200
        self.run_for(30)
        self.assertEqual(len(self.fake.said), 1)


class Window(unittest.TestCase):
    def test_chrome_or_edge_and_the_corner(self):
        env = {"ProgramFiles": r"C:\Program Files", "ProgramFiles(x86)": r"C:\Program Files (x86)"}
        have = {r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"}
        self.assertTrue(panel.find_browser(env, have.__contains__).endswith("chrome.exe"))
        self.assertTrue(panel.find_browser(env, have.__contains__, agent="Mozilla Edg/130").endswith("msedge.exe"))
        self.assertEqual(panel.find_browser(env, lambda p: p == r"D:\c.exe", lambda exe: r'"D:\c.exe"'), r"D:\c.exe")
        self.assertEqual(panel.find_browser(env, lambda p: False), "")
        cmd = panel.command("b.exe", "https://x/#companion", (0, 0, 1920, 1040))
        self.assertEqual(cmd[1:], ["--app=https://x/#companion", "--window-size=420,660", "--window-position=1488,368"])


if __name__ == "__main__":
    unittest.main()
