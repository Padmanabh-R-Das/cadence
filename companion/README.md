# Cadence companion

A small program on the student's own computer (Windows first; Python 3.10+, standard library only). No AI, no account
and no server of anyone's.

- Starts a Cadence session when the planned work has been in front for 45 s; nudges after 3 min away; stops after 5
  (the minutes up to leaving are kept). Quiet times and the lock screen are respected. Ctrl+Alt+F declares a switch.
- Marks a task's steps as done from evidence (a saved file, a commit, an accepted Codeforces or LeetCode answer, a video
  watched to the end) only when the step names the thing; otherwise Cadence asks with one tap.
- Keeps time by task, kind, app, site and file, and puts the day's totals into Cadence's Log.
- The Chrome extension (`extension/`) reports the tab in front and closes what a lock blocks.

## Install (Windows)
1. `powershell -ExecutionPolicy Bypass -File install.ps1` (optional: `-Folders`, `-Repos`, `-Codeforces`, `-LeetCode`).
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
`server.py` (the link), `win32.py` (the only Windows code; `window.py` is its shape), `importer.py` (old focus.db).
Data: `%USERPROFILE%\.cadence\companion` (config.json, rules.json, time.db). Tests: `python -m unittest discover -s tests`.
