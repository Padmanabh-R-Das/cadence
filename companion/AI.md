# How an AI or a script reads and changes a Cadence plan

## The path
```
your program  --HTTPS-->  Firestore  bridge/<id>             (a sealed copy of the plan, written by Cadence)
                                     bridge/<id>/inbox/NN    (your changes, sealed)
Cadence, open and signed in on any device, takes each message once, opens it, checks every change (app/src/model/ops.ts),
applies the good ones, lists them under "What changed" as your AI's, each with Undo, and syncs them to every device.
```

## What is stored, and how it is sealed (version 2)
From the 43-character key, with SHA-256:

| made | from |
|---|---|
| `<id>`, the document's name | base64url of SHA-256(`cadence-bridge-id\|` + key), 43 characters |
| the 32-byte sealing key | SHA-256(`cadence-bridge-seal\|` + key) |

The snapshot and every message are sealed with AES-256-GCM: a random 12-byte nonce, `<id>` as associated data.
`bridge/<id>` holds `owner, at, exp, write, v: 2, c, n` and an inbox document holds `at, c, n` (`c` is the ciphertext with
its tag, `n` the nonce, both base64). The same is written twice: `app/src/data/bridge.ts` (WebCrypto) and
`cadence_ai.py` (its own AES and GCM, standard library only). `companion/tests/seal_vectors.json` holds them together.

Security:
- The key is 256 random bits. It is never sent to the database: whoever can read the database sees only sealed text.
- Holding the key allows two things only: reading that copy of the plan and leaving changes (if the student allowed
  writing). It is not a sign-in and gives no way into the account. The copy holds no name and no email.
- It expires within a year, and "Disconnect" in Cadence ends it at once.
- It stays in a local file (`~/.cadence/key`, or `--key-file`), readable by its owner. `cadence_ai.py` never prints it.
  Never paste it into a chat.
- The student's own plan item keeps the key (that is how each device seals the copy). If the plan is not locked, whoever
  can read the plan itself can read the key too, and the plan.

## Keys made before sealing (version 1)
Version 1 kept the plan as plain text in `bridge/<key>`. When Cadence opens with such a key it makes the sealed copy,
writes both and watches both inboxes, so a script that has not been updated keeps working. An updated `cadence_ai.py`
reads the sealed copy, and answers `{"do":"sealed"}` (in the inbox place named `sealed`, which a read-only key may fill
too). Cadence does not remove anything on that answer, because other copies of the script may still read the old one.
Settings, Change the plan with AI, then offers "Remove the unsealed copy"; pressing it (and confirming) removes
`bridge/<key>` and its inbox and stops writing it, on every device. Until the sealed copy exists, the new script reads the
old one and says: "Cadence hasn't sealed this copy yet; open Cadence once".

The database has seen an old key, so make a new one afterwards for full protection.

## Setting up
1. Cadence: Settings, Change the plan with AI, "I run my own script and want a key", "Let it read and change my plan",
   then "Copy only the key".
2. `python cadence_ai.py login` and paste it.
3. `python cadence_ai.py read`

## Commands
- `read` : the plan in few words. `read --section today|tasks|week|dates|subjects|practice|doubts|weekly|goals|done|screen|applied|profile`,
  `read --json` for everything.
- `write file.json` or `write -` : a JSON list (or `{"changes":[...]}`). `--dry-run` checks and sends nothing.
  Exit code 2: refused by the check, nothing sent. At most 60 changes and 40,000 characters a message.
- "as of" is the last time Cadence was open. A write waits until Cadence is open again.
- `read --section applied` shows what Cadence accepted and refused of the last messages.

## Ops
`*` is needed. Ids are from `read`. Dates are YYYY-MM-DD, times HH:MM.

| do | fields |
|---|---|
| add_task | title*, minutes, subject, due, own, on, at, repeat ["mon"], note, url, needs [ids] |
| done_task | id*, title, minutes |
| move_task | id*, on, at ("" clears), due, own, needs |
| remove_task | id* |
| task_steps | id*, steps* (2 to 8), done |
| add_exam / move_exam | title*, date*, subject, from, to, covers_up_to / id*, date* |
| add_event / remove_event | title*, date*, from, to, url / id* |
| add_subject / add_topics / topic_done | name*, topics, exam / subject*, topics* / topic*, subject |
| busy, day_off, vacation | date*, from*, to*, title / date*, until / date*, until* |
| study_time | class_day_minutes, free_day_minutes, class_day_hours ["19:00-22:00"], free_day_hours |
| profile | branch, semester, session_minutes, focus_days, days_without_classes |
| add_weekly / remove_weekly | title*, days*, from*, to*, kind / id* |
| add_goal / rename_goal | title*, by / id*, title* |
| solved | problem* ("lc-two-sum", "cf-1850B"), title, alone |
| road, star_area | goal*, by*, steps* / title*, area* |
| answer | id*, text* (a hint, never a solution) |
| finding, remove_finding, replace_finding | title*, text, action, effort, when, area, url, goal, sure / id* / id*, by* |
| page, brief, message | area*, title*, text* / text*, date / text* |
| screen_time | date*, minutes*, by_kind, by_subject, by_site, noticed |

## Examples
Evening briefing:
```json
[{"do":"brief","date":"2027-01-03","text":"- Modern C++ first\n- DBMS lab due Tuesday"},
 {"do":"move_task","id":"k-a1b2","on":"2027-01-04"}]
```
Code check:
```json
[{"do":"task_steps","id":"k-a1b2","steps":["Write the parser","Test it on the samples"],"done":["Write the parser"]},
 {"do":"solved","problem":"lc-two-sum","title":"Two Sum","alone":true}]
```
Contests:
```json
[{"do":"add_event","title":"Codeforces Round (Div. 2)","date":"2027-01-09","from":"20:05","to":"22:05","url":"https://codeforces.com/contests/1"}]
```
Weekly review:
```json
[{"do":"page","area":"Review","title":"Week of 2027-01-04","text":"## What moved\n- ..."},
 {"do":"remove_task","id":"k-old"}]
```
/coach:
```json
[{"do":"add_task","title":"Blind re-attempt: Two Sum","minutes":20,"on":"2027-01-05"},
 {"do":"profile","session_minutes":50},
 {"do":"add_weekly","title":"DBMS lab","days":["wed"],"from":"14:00","to":"16:00","kind":"class"}]
```
