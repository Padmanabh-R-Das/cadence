# Lessons from building Cadence

What was changed, why it works, and one small thing to try. Read one when there is time. To see the exact change behind a lesson, open the file's History on GitHub.

## 1. A weekly task stayed at an hour that had gone by

- **What was wrong:** the planner promised "an hour that has gone by no longer holds a task". One-time tasks went through the function that keeps this promise (`hourOf`). Weekly tasks went around it and always took their set hour.
- **Where:** `src/model/planner.ts`, search for `past` and for `for (const t of habits)`.
- **Why the fix works:** the question "has it gone by?" is now one small function, `past`, and both kinds of task ask it.
- **The idea to keep:** a rule written in two places will one day be true in only one of them. Write it once.
- **Try it:** in `tests/weekly-hour.test.ts`, find "holds while its time is running" and change `+ 20` to `+ 40`. Say what will happen before you run `npx vitest run tests/weekly-hour.test.ts`. Then try `+ 41`. The task runs until 45, so why does it let go at 41? (Look for `up5` in `src/model/planner.ts`.)

## 2. The line about moved work never changed

- **What was wrong:** it was worked out once each morning and stored, so it was old by noon. The function for moves during the day (`movedToday`) existed and was tested, but no screen used it.
- **Where:** `src/data/plan.ts` (`moved`), `src/model/day.ts` (`movedNow`, `newsOf`, `tell`).
- **Why the fix works:** `signal` is a box that keeps what was put into it. `computed` is a formula, like a cell in a spreadsheet: when the plan changes, it changes. `moved` went from the first to the second.
- **The idea to keep:** don't store what can be worked out from something else. And a tested function helps nobody until something calls it.
- **Try it:** `SMALL` in `src/model/day.ts` says how many minutes of delay are worth telling. Make it 3, run `npx vitest run tests/told.test.ts`, and read which promise breaks.

## 3. An AI that works with the plan and holds no key

- **What was wrong:** the AI was given a secret key inside a chat. Chats are stored, so the secret was stored too. Assistants are right to refuse that.
- **Where:** `src/model/ops.ts` (`fromLink`, `guideFor`, `readOps`), `src/ui/address.ts`.
- **Why the fix works:** the AI only proposes. It writes its changes into a link, behind the `#`. A browser never sends that part to any server. Cadence checks each change, shows it, and waits for the student.
- **The idea to keep:** the safest secret is the one that isn't needed. Data from outside is never trusted: it is read, checked and shown first.
- **Try it:** open the browser's console (F12) and run `encodeURIComponent('{"a":"50% & more"}')`. Then `decodeURIComponent` on the result. Which signs changed, and why must they?

## 4. The plan as text

- **Where:** `src/model/parts/plantext.ts` makes the text, `src/ui/plan-text.tsx` shows it.
- **The idea to keep:** the first file knows nothing about buttons and the second nothing about exams. That is why the text can be tested without a browser.
- **Try it:** add the number of open tasks to the title "Open tasks". Which of the two files do you need?

## 5. Answers to parked doubts

- **Where:** the field `h` in `src/model/parts/types.ts`, the change `answer` in `src/model/ops.ts`, `Answer` in `src/ui/log-parts.tsx`.
- **The idea to keep:** the AI's words (`h`) and the student's words (`a`) are two fields. If one could overwrite the other, nobody could tell later who said it.
- **Try it:** find the line that makes sure an AI's answer never settles a doubt. There is none that forbids it. What keeps it true instead? (Look at which fields `answer` writes.)
