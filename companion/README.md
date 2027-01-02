# Cadence companion

A small program on the student's own computer (Windows first; Python 3.10+, standard library only). No AI, no account
and no server of anyone's.

- Starts a Cadence session when the planned work has been in front for 45 s; nudges after 3 min away; stops after 5
  (the minutes up to leaving are kept). Quiet times and the lock screen are respected. Ctrl+Alt+F declares a switch.
- Marks a task's steps as done from evidence (a saved file, a commit, an accepted Codeforces or LeetCode answer, a video
  watched to the end) only when the step names the thing; otherwise Cadence asks with one tap.
- Keeps time by task, kind, app, site and file, and puts the day's totals into Cadence's Log.
- The Chrome extension (`extension/`) reports the tab in front and closes what a lock blocks.

## What it does with the plan (1.1)
- **Which task is this window?** In order: the student's own answer to "What is this?", the rules (their `rules.json`
  first, the built-in ones behind), the block planned for this minute, any task of today (its link, its problem, its
  words), the subjects and topics, the repositories and folders, the file open in the editor, then the kind of window.
  Without the extension, a browser's tab title says which site it is.
- **Messages** (never in a quiet time or a pause, none about another subject during a lock): "Next: task, time" two
  minutes before a block; "Still on …?" with Back to it and Switch; "Stopped: …, n min kept"; "Time is up" with
  Finished, +10 min and Stop here. Clicking a message opens the panel.
- **The Laptop view** in Cadence (Today, "Where your time went", or Settings): now, the day, seven days, "What is
  this?", steps to confirm, settings. Answers, quiet times, nudge and stop times and pauses travel with the plan; folders,
  repositories and judge names stay in the laptop's `config.json`.
- **Version:** `VERSION`. Cadence is built with it and says when a laptop runs an older one.

## Talking to it (1.2)
**Open it** with Ctrl+Alt+Space, the Start menu's "Cadence companion", "Open the companion" in the Laptop view, or a
click on any of its messages. It is a small window of Chrome or Edge at Cadence's `#companion`. It needs the browser
profile in which Cadence was connected; another one shows "Connect this computer".

It shows what is on now, buttons (Start next, Stop, Switch to, Pause, Break, Done with step), and today's messages.
A message and its notification are one: answering either answers both.

**Tell me** reads short English, with no AI. Names of tasks and steps are matched loosely.

| Say | What happens |
| --- | --- |
| `start`, `start segment tree` | the next block, or the task you mean |
| `switch to lab record`, `switch to lunch for 45 min` | another task; or something else, and no nudges for that long |
| `done`, `done with the test cases` | ticks a step as your own word |
| `break 10` | stops the clock, and calls you back |
| `pause 30`, `resume`, `stop` | no messages and no automatic clock; back on; stop the clock |
| `quiet till 7`, `quiet for 1 h` | no messages |
| `what's next`, `how much today`, `where did my time go` | tells you |
| `I'm on youtube for DSA` | remembers what that site is |
| `help` | this list, in short |

**It also speaks first**, at most once an hour and never in a quiet time or a pause: a first line for the day, free time
when a block ends with nothing for two hours, three lines at the day's end, and "What is …?" for a site it can't place.

**Ask the coach (AI)** appears only when the `claude` command is on this computer. It opens a terminal with
`/coach` and what you typed, in your first code folder. Quote marks and shell signs are removed first.

Messages are kept in `time.db` on this computer. A companion older than 1.2.0 can't do this; Cadence says to update.

## Upgrade (Windows)
`git pull`, then `powershell -ExecutionPolicy Bypass -File companion\install.ps1`, then reload the extension in
`chrome://extensions`. Settings, rules, history and the pairing stay; a copy of the data is kept first.

## Install (Windows)
1. `powershell -ExecutionPolicy Bypass -File install.ps1` (optional: `-Folders`, `-Repos`, `-Codeforces`, `-LeetCode`; without
   the first two it looks for your code folders and git repositories itself, and prints what it took).
2. Chrome: `chrome://extensions`, Developer mode, Load unpacked: `%USERPROFILE%\Cadence\companion\extension`.
3. Open Cadence, Settings, Laptop companion, Connect. Allow the browser's local network question, then answer Yes on
   the laptop if the code matches.
`uninstall.ps1` stops it (`-RestoreOld` brings back the earlier tracker and coach). Settings, history and backups stay.

## How Cadence and the companion talk
`http://127.0.0.1:47616`, this computer only. Host and Origin are checked; everything after pairing needs the token.
Cadence sends today's plan and holds one request open, in which the companion answers with what to do. Cadence reaches
for the companion only after the student pressed Connect. Only today's plan is ever acted on.

## Files
`cadcomp/engine.py` (start, nudge, stop), `match.py` (is this the task?), `evidence.py` (steps), `store.py` (time),
`talk.py` (what is typed), `buddy.py` (the conversation), `panel.py` (its window),
`server.py` (the link), `win32.py` (the only Windows code; `window.py` is its shape), `importer.py` (old focus.db).
Data: `%USERPROFILE%\.cadence\companion` (config.json, rules.json, time.db). Tests: `python -m unittest discover -s tests`.

## Kept and dropped

**From the old focus tracker.** Kept: time by app, site, file and kind, its rules, reading a Claude chat's or Samsung
Notes' title, the phone over adb, blocking in locks, Ctrl+Alt+F, the coach's notifications, and its history (imported).
Dropped:
- the dashboard on 47615, the cards and popups (`mind.py`), the pages and `mcsync`: Cadence is the screen now
- time boxes by item and difficulty (`work.py`), progress and ticking by time: Cadence plans the time, and time
  never closes a task
- the reader of Claude Code sessions, and keeping YouTube subscriptions open: not re-made

**From the old `/coach` skill.** Kept: hints only, the budgets, checkpoints, check table, hint ladder, solution study,
learn and done steps, the journal, `profile.md` and blind re-attempts. Dropped:
- reading Mission Control's plan and filing ticks in its inbox: `cadence_ai.py` reads and writes Cadence
- its own notifier tie-in with the tracker's time boxes: the companion runs the nudges
- ticking solved problems and asking about time spent: Cadence and the companion do it
- the long instructions for fetching a statement through a browser: one line now, to keep tokens low

It was re-made from a backup of the skill dated 8 December. Anything added to the skill after that is not in it; the
installer backs the current one up first.
