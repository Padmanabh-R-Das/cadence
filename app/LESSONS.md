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

## 6. Work planned for a day that had gone by fell behind what came after it

- **What was wrong:** "first half" was set for Monday 10:00 and "second half" for Tuesday 10:00. Monday went by. On Tuesday the first half had lost its hour, because an hour only counted on its own day, so it waited for a gap in the study window. There was none until Saturday, and the second half was done before it. The walk also sorted work with no due date by its id, which is just a random name.
- **Where:** `src/model/planner.ts`, search for `const hourOf` and for `two at the same hour`.
- **Why the fix works:** the hour a student chose is the best evidence of when they are free, so a slipped task keeps that hour on the next day. When two tasks want the same hour, the one planned for the earlier day goes first (`by` holds that day), and the rest move after it. So the order the student planned in is kept.
- **The idea to keep:** when you sort, ask what the order *means*. Sorting by id gives an order, but not one that means anything.
- **Try it:** in `tests/slipped-plan.test.ts`, swap the days of `first` and `second`. Say what will happen before you run `npx vitest run tests/slipped-plan.test.ts`.

## 7. A task that could not make its date stayed quiet

- **What was wrong:** five hours were due the next day, and only one hour fitted. The planner knew (`short`), but said it only in "How Today decides". Today just said "due tomorrow, with 5 h of work left", which sounds fine.
- **Where:** `sayTight` in `src/model/planner.ts`, used in `src/data/plan.ts`. The plan as text now has a "Can't be finished by its date" part and a "When I study" part, in `src/model/parts/plantext.ts`.
- **Why it is added afterwards:** a plan for today alone can't know about the days after it. A test (`tests/semester.test.ts`, "today depends on how far is looked ahead") broke when the warning was put inside `makePlan`, because today's words then depended on how far ahead it looked. So `makePlan` stays the same, and the warning is added to the finished plan.
- **The idea to keep:** a fact that is true but only shown where nobody looks is the same as a fact that is missing. And a function should give the same answer to the same question.
- **Try it:** in `tests/slipped-plan.test.ts`, make `big` 60 minutes. Will the warning still show? Why?

## 8. The same work came in twice under two names

- **What was wrong:** an AI added "C++ bridge 1: Reverse Integer · GCD" next to "C++: Reverse Integer, GCD". Cadence only caught exactly the same name.
- **Where:** `likeOf` and `wordsOf` in `src/model/ops.ts`, with `tests/same-work.test.ts`.
- **Why the fix works:** each name becomes a set of meaningful words (no numbers, signs or small words like "part"). If almost all the words of the shorter name are in the other one, Cadence says so before the change is applied. It only warns and never refuses, because the student knows best.
- **The idea to keep:** a set makes "how much do two things share" one line of code. Dividing by the *smaller* set lets a short name match a long one.
- **Try it:** what does `likeOf('Two Sum', …)` return when the plan has "Two Sum, Second Highest Occurring Element"? Count the words, then check in the test file.

## 9. An AI could set how long you study, but not when

- **What was wrong:** `study_time` changed only the minutes. The hours (`win` for class days, `winOff` for days off and vacation days) could only be set by hand, so an AI could see why a day didn't fit but couldn't fix it.
- **Where:** `spans` and the `study_time` change in `src/model/ops.ts`.
- **Why the fix works:** every list of hours from outside is checked before it is used: the right shape, real times, start before end, sorted, no overlaps. If one is wrong, the whole list is refused, so a plan is never left with half of an AI's idea.
- **The idea to keep:** check what comes from outside at the door, then trust it inside.
- **Try it:** in `tests/same-work.test.ts`, what happens with `['13:00-14:00', '09:00-13:00']`, where one span ends exactly when the next begins? Decide, then run it.

## 10. "Stop for now" kept the minutes, but the Log never showed them

- **What was wrong:** stopping a session stored its minutes in the day's record (`sp`), so only the rest of the work was planned. But the Log, the week bars and the report count only finished work (`did`). Work stopped after 45 minutes looked like zero until it was finished.
- **Where:** `worked` in `src/model/parts/log.ts`; `stop` in `src/model/run.ts` now also keeps the time it stopped (`sa`). Test: `tests/stopped-log.test.ts`.
- **Why the fix works:** the Log reads one list made of both. The stored figures add up from one sitting to the next (30 minutes, then 50), so each day counts only what is new on that day, and a finished record replaces the stopped one, so nothing is counted twice.
- **The idea to keep:** when the same fact is stored in two places, every reader must look at both, or the fact is "true" only for some screens.
- **Try it:** in the second test, take out the `continue` line in `worked`. Say what `x.minutes` will be before you run `npx vitest run tests/stopped-log.test.ts`.
- **Added later the same day:** work that went on after "Stop for now" can get its minutes in the Log ("Add time" under a stopped line). `addTime` in `src/model/run.ts` raises the stored figure, so the Log and the plan both see it, and it refuses finished work, which has its own record. Try it: why does it also change the session's `m`? (Look at what `before` reads in `clockOf`.)

## 11. The small map on a phone looked alive but did nothing

- **What was wrong:** on a phone the star map drew its picture with `pick={() => {}}` and `aria-hidden`, so a tap on a star did nothing. Only the rails under it answered, and the picture read as broken.
- **Where:** `Tree` and `pickMap` in `src/ui/roadmap-map.tsx`.
- **Why the fix works:** the tap and the keys are now given to every star, on a phone too; only the hover and the tooltips stay laptop-only, since a finger has no hover. A star opens its sheet, and a goal without a star of its own scrolls to its rail.
- **The idea to keep:** split "what every device can do" (tap, keys) from "what only a mouse can do" (hover) instead of switching everything off with one `!small`.
- **Try it:** why is the invisible hit circle drawn larger than the dot itself? Measure a small star on a 360 px phone and compare it with a fingertip.

## 12. Steps that fit the task, and progress you can see

- **What was wrong:** "Open source: LlamaIndex README and CONTRIBUTING, install uv in WSL" got the steps of writing a report, because the word "README" matched the rule for reports. And after "Stop for now", Today and the wheel showed only a shorter row, never how much was done, and the next day forgot it.
- **Where:** `partsOf` in `src/model/taskparts.ts` (a task that names its parts gets one step for each), the `opensource` steps in `src/model/steps.ts`, `openSpent` and the row's `sp` in `src/model/planner.ts`, the `task_steps` change in `src/model/ops.ts` (your AI can write the real steps).
- **Why the fix works:** what the student wrote is better evidence than any guess from keywords, so the parts of the name come first, and steps written for the task win over the ones kept when it began. `partsOf` sits in its own file because both `steps.ts` and `show.ts` need it, and `steps.ts` already imports `show.ts`: two files that import each other is a circle.
- **The idea to keep:** a keyword rule is a guess. Look for what the user already told you before guessing.
- **Try it:** what does `partsOf('read chapter 3 and solve the exercises')` give, and why does `partsOf('salt and pepper')` give nothing? Find the line that decides it.

## 13. The wheel shows time where it was spent

- **What was wrong:** a student worked almost two hours on a task, stopped it for now, and Today counted the time, but the wheel drew nothing there: it drew only the plan, and the plan holds just what is left of open work, at the hour it is planned for. Work finished in two sittings was drawn as one block, as if it had all happened right before it was marked done.
- **Where:** `sittingsOn` in `src/model/parts/log.ts`, the new `sw` record written by `stop` in `src/model/run.ts`, and `all` in `src/ui/wheel.tsx`.
- **Why the fix works:** every stop now keeps its sitting with its own hours ("key|began|stopped"). The wheel adds those sittings to today, faded like finished work, and a finished row with known sittings is split into them. Minutes without hours (told afterwards, or kept before this change) still show, ending where the work last stopped, so older records are drawn too.
- **The idea to keep:** a total ("114 minutes") can't be drawn on a clock; keep the events (each start and stop) and the totals can always be worked out from them, not the other way round.
- **Try it:** start a task at 8:00, stop at 8:40, start again at 9:00, stop at 10:14. Which two entries stand in that day's `sw`, and what does `sp` say?

- Add time without the clock now asks which work the minutes go on. A button under one row looked like it belonged to the day, so 107 minutes landed on the wrong task. A task ticked off with no record of its own (by hand or by an AI) gets a finished record from those minutes, so Today shows it again.

## 14. "Not yet" leaves a way back to the work

- **What was wrong:** a task stopped with "Not yet" was kept as unfinished, but the plan gives a task with no due date one share a day, so its rest went to tomorrow. Today showed only the finished-looking row, the message said just "The rest is planned", and its sheet even said "Finished." There was no way to go on with it.
- **Where:** `restOf` and `goOn` in `src/ui/live.ts` (and `close`, which now says where the rest went), `Finished` in `src/ui/today.tsx`, the centre of the wheel in `src/ui/stage.tsx`.
- **Why the fix works:** the open task is found from the row's key, since a finished row has no `ref`. Its rest is looked up in the plan, and "Go on with the rest now" starts its clock at once: on the row the plan has for it today, or else on a row made for it right there. A first version put the task on today with `moveTo` and waited for the plan to place it, but on a full evening the plan found no hour for it, so nothing started. A running clock always gets its place in the plan, so starting it is what works whether or not the day has room.
- **The idea to keep:** every state the user can put something in needs a visible way out of it. Here, "kept, not finished" needed a "go on".
- **Try it:** why does `restOf` refuse a task with `rep` (one that repeats each week)? Find what `closeSession` in `src/model/show.ts` does with those.

## 15. A panel's title was a darker band in the dark look

- **What was wrong:** panels (`.sheet`) had a faint sheen gradient over the card colour, but their sticky title was painted with the flat card colour, so in the dark look the title sat on the panel as a darker strip (5 points darker per colour channel).
- **Where:** `.sheet` in `src/styles.css`, and the phone's open part page in `src/ui/phone.css` (its sticky `.part-nav` sat on a sheen too).
- **Why the fix works:** a surface with a sticky header is now flat, so header and body are the same colour; cards without a sticky header keep the sheen.
- **The idea to keep:** anything that stays put while its surface scrolls must be painted exactly like that surface, or it shows as a block.
- **Try it:** sample one pixel just above and one just below a panel title's bottom edge in the dark look. Why did the phone never show the band?

## 16. The wheel jumped when the side column folded

- **What was wrong:** the page's left edge slides for 0.3 s, but the wheel's size was worked out from the final width at once, so it grew 220 px in the first frame and then slid.
- **Where:** `sideW` and `along` in `src/ui/size.ts`.
- **Why the fix works:** the width the column takes up now slides frame by frame on the same curve as the CSS (`cubic-bezier(.3, .7, .2, 1)`), and the wheel is drawn from it.
- **The idea to keep:** when CSS animates one thing and code measures another, both must follow the same clock and the same curve.
- **Try it:** what does `along(0.5)` return, and why is it far more than 0.5?

## 17. A sideways swipe turns the wheel; up and down still scroll

- **What was wrong:** a touchpad swipe did nothing to the wheel.
- **Where:** `sideways` in `src/ui/sideways.ts`, used by the `wheel` listener in `src/ui/wheel.tsx`.
- **Why the fix works:** only a swipe that is clearly sideways (more than 1.5 times its up-down part), in pixels (`deltaMode` 0, so not a mouse wheel) and not a pinch, is taken; everything else passes to the page.
- **The idea to keep:** take only the gesture you are sure about, and leave the rest to the browser.
- **Try it:** why does a mouse wheel's `deltaMode` differ from a touchpad's?

## 18. The opening picture

- **What it does:** the C comes in from the left and the amber dot from the right, over the app, which is already drawn and takes taps at once. Any tap or key ends it; it is gone by about 0.9 s; with reduced motion it only fades.
- **Where:** `#wait` in `index.html` (it must exist before any script runs), and its ending in `src/main.tsx`.
- **The idea to keep:** a splash must never stand between the student and the first tap: draw the app first, and let the picture fade over it.

## 19. An AI could move a task to a day, but not to an hour; and it couldn't fix goals or findings

- **What was wrong:** to give a task a new hour, an AI had to remove it and add it again, which lost its id, its steps and the time already worked on it. Goals and findings could only be corrected by hand. And a task ticked off by an AI kept no finished record, so it vanished from Today and the Log.
- **Where:** `move_task` (now with `at`), `rename_goal`, `remove_finding` and `doneRecord` in `src/model/ops.ts`; goal and finding ids in `src/model/parts/plantext.ts`.
- **Why the fix works:** each is a change to the same item, so nothing else about it is lost, and each is one change with an Undo. An hour needs a day, so a task without one is fixed to today.
- **The idea to keep:** change the thing itself; never delete and re-create what has a history.
- **Try it:** move a task that was stopped after 20 minutes to 16:30 with an `#ai=` link. Does its row still say how much was done?

## 20. Rows showed above a panel's fixed title

- **What was wrong:** in History, Menu and every other panel, text that scrolled up showed in a strip above the fixed title (14 px on a laptop, 8 px on a phone). And every `header` inside a panel was sticky, not only the title.
- **Where:** `.sheet > .in-sheet` and `.sheet > .in-sheet > header` in `src/styles.css`.
- **Why the fix works:** a sticky element sticks at the top of the scrolling box's content area, below its top padding, so whatever scrolls passes through that padding above it. The box now has no top padding; the title holds that space as its own padding, so it starts at the very top and covers everything under it. Only the title is sticky now.
- **The idea to keep:** a sticky header must start at the very edge of its scrolling box, or the box's padding becomes a window above it.
- **Try it:** give `.in-sheet` a top padding of 20 px again and scroll History. Where does the text appear?

## 21. A tour card on a phone pointed at something nobody could see

- **What was wrong:** on a phone the first-steps card "Add one real thing" was passed over without being shown, and most part tours (Week, Subjects, Practice, Star map) showed no cards at all. A tall target, like the whole Star map, left the card no place to sit except on top of it.
- **Where:** `src/ui/tour.tsx` and the new `src/ui/pick.ts`.
- **Why the fix works:** `document.querySelector` returns the first match in the page, even one with no size: on a phone that is the hidden sidebar's Add, or a part of the page the phone is not showing. `pick()` tries each selector in the order written and takes the first one on screen. A stop can now name the phone part it needs (`page`, `part`), and a stop that waits for the student looks again for a few seconds, because the clock is still drawing just after Start. A target taller than half the screen is pointed at by its top only.
- **The idea to keep:** "it exists in the page" and "the student can see it" are different questions. Ask the second.
- **Try it:** in `pick()`, drop the size check and open the app at 360 px wide. Which card goes missing first?

## 22. A guess said as a fact

- **What was wrong:** set-up asks for one exam date and Cadence guesses the others. Week said "4 exam dates are guesses", but Today said "Your Programming exam is in about 58 days", and "about" doesn't tell a student the date itself was invented.
- **Where:** `dateSaid` and `guessMark` in `src/model/dates.ts`, used by the planner's reasons, the Dates part and the Briefing.
- **Why the fix works:** every sentence that names a date now goes through one helper that knows whether the date was set or guessed, so one place decides the wording and no screen can forget it.
- **The idea to keep:** when data can be a guess, carry "guessed" with it all the way to the words, and let one function write those words.
- **Try it:** find another place that prints an exam date. Does it say whether the date is a guess?

## 23. Steps that changed under the reader's eyes

- **What was wrong:** about two seconds after Today opened, its steps switched from plain ones to better ones.
- **Where:** `subjects()` in `src/content/checks.ts`, and the short wait before the first draw in `src/main.tsx`.
- **Why the fix works:** the better steps come from question files kept on the device, but the list of those files was always asked from the network first, so every visit waited on it. Now the copy on the device is used at once and the network's copy replaces it in the background, and the app waits up to 450 ms (under the opening picture) for today's files before it draws.
- **The idea to keep:** "fresh from the network first" costs the student a wait on every visit. Show what you kept, and refresh quietly.
- **Try it:** in the browser's DevTools, slow the network to "Slow 3G" and reload. When do the steps appear, and do they change?

## 24. One piece of work, two done rows

- **What was wrong:** a task stopped twice with "Not yet" showed as two rows on Today, each with the green done tick next to "not finished yet".
- **Where:** `oneRowEach` and `doneState` in `src/model/todaylist.ts`, used by Today's list.
- **Why the fix works:** each sitting is kept under its own key ("task:k:0", then "task:k:20" for the rest), so the list showed one row per sitting. The list now joins rows of the same work and adds up the minutes ("2 min in 2 sittings"). Work stopped with a rest still planned gets its own outlined mark, never the done tick. The wheel still gets every sitting where it happened.
- **The idea to keep:** the record can keep events, but the list should show things. What the student did and what they only said are never shown with the same mark.
- **Try it:** stop the same task three times. What do Today's row and the wheel each show?

## 25. Work that comes in order

- **What was wrong:** "C++ Basics whiteboard" was planned after the STL videos that build on it. Nothing told the planner that one comes first.
- **Where:** `needsOf` in `src/model/series.ts`, `waitsFor` and the same-day swap in `src/model/planner.ts`, and `needs` on `add_task` and `move_task` in `src/model/ops.ts`.
- **Why the fix works:** a task can say which tasks it needs (`nd`), and in a series sharing a first word, the one that says basics or an introduction comes first. A task waits until what it needs has begun (unless it is due now), and on one day the needed one takes the earlier hour.
- **The idea to keep:** order is data. When the plan can't see why one thing comes first, it will guess, so give it a way to be told.
- **Try it:** add "Python basics" after "Python projects". Which one does Today put first, and what happens if "Python projects" is due today?

## 26. One college's first semester shown as everyone's second

- **What was wrong:** for AI and Data Science, semester 2, set-up ticked Probability, Digital Design and Communication Skills, and put Programming, Calculus and Linear Algebra under "maybe also". It had cut the first year in half and guessed which half was which.
- **Where:** `subjectsFor` and `USUAL_SOURCE` in `src/content/index.ts`.
- **Why the fix works:** the AICTE model curriculum puts Programming in semester 2 and Data Structures in semester 3, while IIT Jodhpur teaches Programming in semester 1. With no college chosen, the honest offer is the whole first year, with the next year's first subjects under "maybe also" for semester 2, and a line saying where the list comes from. An MTech's thesis year also got an empty list. It now offers the thesis and the seminar.
- **The idea to keep:** when sources disagree, show the choice and its source, not one guess dressed as a fact.
- **Try it:** pick a college Cadence knows for semester 2. Which list wins, and why?

## 27. Locking a plan without losing it

- **What it is:** Lock my plan (Your data) seals each item of a signed-in student's plan on their own device (AES-GCM, with a key made from a code only they keep), so the database and whoever runs it hold only sealed text.
- **Where:** `src/data/lock.ts` (the sealing, testable on its own), `lockPlan`, `unlockPlan`, `removeLock` and the sealed path of `send` and `got` in `src/data/cloud.ts`, the Lock part of `src/ui/menu/data.tsx`.
- **Why it is safe:** before locking, everything is brought to the server and a full copy is kept on the device. Each part is then written sealed, read back from the server, and opened with a key made fresh from the code; the lock stays only if every item comes back exactly. If not, the copy is written back and that too is read back and compared. A sealed item is always written whole, because the server can't merge fields it can't read. A locked part is version 2, so an older app can't write plain text into it.
- **The idea to keep:** a change you can't easily undo needs three things first: a copy, a check that reads back what was written, and a tested way back. Test the way back on purpose (here, a switch that makes the check fail).
- **Try it:** lock a test plan, open it on a second browser with a wrong code, then the right one. What does the database show for one task before and after?

## 28. Reminders without a paid server

- **What it is:** two kinds of reminder. "Ring on this device" (Phone reminders) rings when a planned session starts and when the clock runs out, from the page itself, while Cadence is open or installed. "A nudge every morning" reaches a closed app: the browser makes a push address for the device, and a GitHub Action (`.github/workflows/nudge.yml`, `scripts/nudge.mjs`) sends to the addresses due every half hour.
- **Where:** `src/model/remind.ts` (what rings next, which nudges are due; no imports, so the job uses the same file), `src/data/ping.ts`, `src/ui/menu/remind.tsx`, the `push` and `notificationclick` handlers in the service worker (`vite.config.ts`), `match /push/{uid}` in `firestore.rules`.
- **The bug the browser test found:** a session the student hasn't started slides later with the clock, so a ring set for its start time never came. The fix rings a session once, by its key, even after its start time has passed by a few minutes.
- **The idea to keep:** a time-based feature needs a test with a fake clock that runs through every minute (`page.clock.runFor`), not one that jumps; jumps hide races between timers.
- **Try it:** why does the nudge's text say nothing from the plan? What would leak if it said the first session's name, for a student whose plan is locked?

## 29. A date that may move, and one that may not

- **What it is:** a task's due date can be "My own target" (task sheet, or `"own": true` from an AI). If such a task doesn't fit before its date, Cadence moves it and says where to ("Your own target Tue doesn't fit, so it moved to Thu"), and it never jumps the queue as overdue. A real deadline still never moves: it is flagged with what to change.
- **Where:** `own` in `Task` (`src/model/types.ts`); `fresh`, `eased` and `sayTight` in `src/model/planner.ts`; the chips in `src/ui/forms.tsx`; Week, "How Today decides" and the plan as text show the moved ones.
- **The idea to keep:** the planner moves the *plan*, not the stored date. The date the student typed stays as they typed it, so nothing changes without their tap, and the plan can still say honestly where the work now lands.
- **Also:** "Copy for my AI" (Change the plan with AI, then "My AI should know how to do this by itself") puts the instructions and the whole plan, with ids and the time it was copied, in one paste.
- **Try it:** give a 10-hour task a real deadline two days away, then make it your own target. What changes in Week, and what stays the same in the task itself?

## 30. Free time in a break, and a break after real work

- **What it is:** during a planned break, Today shows "A break, until 8:00 PM" with at most three things: one for the body (away from the screen), one that teaches from the student's own lists (an answer from their AI to read, a finding they kept, a doubt to think over, a slip to look at again), and one thought from the inbox if there is time. It goes away when the break ends, so it can't become a feed.
- **Where:** `src/model/breaks.ts` (`breakNow`, `breakPicks`), `BreakCard` in `src/ui/today.tsx`.
- **The bug it found:** after the student stopped a sitting with the clock, the next session was planned to start at once, with no break, because the planner only put breaks between blocks it planned itself. Now the last sitting the clock kept (`sw` on the day) earns the same break (`lastSitting` and `gapAfter` in `src/model/planner.ts`).
- **The idea to keep:** an unstarted session slides later with the clock, so anything timed off "the next session's start" keeps moving. Tie it to a fixed point instead: here the end of the last sitting plus the chosen break.
- **Try it:** why is the body pick always first, and why do the other picks come only from the student's own lists, never from the internet?

## 31. Contests and code notes for every student (the B6 audit)

- **What was already the same for everyone:** the contest list (a GitHub job fetches Codeforces, LeetCode, CodeChef, AtCoder and HackerRank rounds every six hours; HackerRank is left out on screen), the warm-up problems before a round (from the student's own practice track), and the code check (each student names their own public repository). Nothing in them is tied to one person.
- **What was missing:** a student who uses only CodeChef saw every site's rounds, and nothing reminded anyone before a round.
- **Change:** "Sites you use" chips on Contests (`me.sites`; none picked means every site, and rounds the student added stay), and, with "Ring on this device" on, a ring 30 minutes before a contest that is in today's plan: "It starts in 30 minutes. Register now if the site asks for it" (`contestPing` in `src/model/remind.ts`).
- **The idea to keep:** audit before building. Most of B6 turned out to be already general; the real gap was small and specific.
- **Try it:** pick only CodeChef, then add a CodeChef round. What does Today show 30 minutes before it, with the ring on?

## 32. Areas on the star map (C2, phase 1)

- **What it is:** above the star map, "Areas" chips (DSA and contests, AI and data, Building software, Systems, Maths, Career, Other), each with stars lit and in all. Tapping one fades every star outside it, on the laptop map and the phone map, and the phone's rails list only its stops. Tapping it again shows everything.
- **Where:** `src/model/parts/domains.ts` (`domainOf`, `layers`), the `keep` set in `StarMap` and `Tree` in `src/ui/roadmap-map.tsx`.
- **How a star gets its area:** from the words of its own name first, then its line, then its goal. A star whose words match nothing is "Other"; nothing is guessed.
- **Later phases:** built on 1 Jan 2027, see lesson 37.
- **Try it:** why does "35 problems solved" count as DSA even though its goal is an internship?

## 33. The apostrophe that cut a link (D13)

- **What was wrong:** a change link from an AI (`#ai=…`) with "It's" in a task title or a step opened nothing. `encodeURIComponent` leaves an apostrophe as it is, and the pattern that finds the link stopped at the first apostrophe. The D list said this was fixed on 29 Dec; the regression check showed it wasn't.
- **Where:** `LINK` and `fromLink` in `src/model/ops.ts`; the instructions for the AI now also ask for `'` as `%27`.
- **The idea to keep:** a check list of old fixes is only worth something if each line is an automatic test. This one now is (`withai.test.ts`, "an apostrophe in a title or a step").

## 34. Eight kinds of student, many days each

- **What it is:** `tests/personas.sim.test.ts` lets eight invented students live 6 to 21 days each with the real store, actions and planner on a running clock: a fresher, one far behind (8 overdue tasks), one five days before an exam, one who skips every other day, one with 7 hours a day, one with 45 minutes, one whose fixed hours clash, and a night owl past midnight. Every plan, after every session, is checked against what must always be true (`wrong` in `tests/live.ts`), and each student against what they need most.
- **The bug it found:** after a session finished with Done, the next one was planned to start at once, with no break, on every day of every student. (Lesson 30 fixed this only for "Stop for now".) The planner now takes the end of the last work today from both the clock's sittings and the finished sessions.
- **The idea to keep:** a simulation is worth most when it checks a rule on every step, not only at the end: the break rule failed for 7 of 8 students before the fix.

## 35. Shift + scroll turns the wheel

- **What it is:** with a mouse, holding Shift and scrolling over the wheel turns it half an hour a notch, either way. Plain scrolling still moves the page, and a sideways touchpad swipe works as before. The hint under the wheel says so on a laptop.
- **Where:** `sideways` in `src/ui/sideways.ts`, called from the wheel's listener in `src/ui/wheel.tsx`.
- **Why Shift:** it is the usual way to scroll sideways, so it costs the page nothing. Some browsers already turn Shift + wheel into a sideways delta and others don't, so both are read; Firefox counts in lines, which always means a mouse.

## 36. The break default you first asked for

- **What changed:** the default break is now 5 min after each block, and 15 once two hours of work have gone by since the last long break (S10's first option). The old default, 10 min and 30 after every third block, stays as a choice ("10 min, 30 every 2 h"); "None" stays. Anyone who chose "None" or the old 5-and-15 keeps a working choice.
- **Where:** `breakAfter`, `gapAfter` and `breakLen` in `src/model/planner.ts`; the chips in `src/ui/menu/times.tsx`.
- **Why count minutes, not blocks:** "every two hours" is about time worked. With 40-min blocks it falls after the third; with 60-min blocks after the second.

## 37. The star map's areas, phases 2 to 5

- **Phase 2, the ring:** beside the Areas chips, a small ring with one slice per area, sized by its share of stars and filled as far as it is lit. A tap on a slice shows only that area, like its chip. Each chip carries the dot of its slice.
- **Phase 3, first steps:** areas that matter for the student's branch but have no star yet appear as dashed "+ AI and data" chips. One opens three common first steps, all ticked; "Put them on my map" adds the ticked ones as dated steps in that area, in order, with an Undo.
- **Phase 4, more branches:** a new area, Electronics and hardware (circuits, VLSI, Verilog, embedded, IoT, robotics, digital design), and security words under Systems. `areasFor(branch)` orders the areas for ECE-like, AI and data, and IT or security branches.
- **Phase 5, by hand or by AI:** a star's panel has an Area row; picking one sets it ("Set by you"), and "Let Cadence read it" gives it back to its words. An AI can send `star_area`, or an `area` on a road's step; the plan it reads lists the star map's steps with their areas.
- **Where:** `src/model/parts/domains.ts` (`areaOk`, `areasFor`, `sectors`, `first` steps), `starsOf` in `stars.ts` (reads `area`), `AreaOf`, `FirstSteps` and `AreaRing` in `src/ui/roadmap-map.tsx`, `star_area` in `src/model/ops.ts`.
- **A bug found on the way:** on a phone the chips wrapped their names onto three lines and the row grew wider than the screen, because a grid child's minimum width is its content. `min-width: 0` on the row and `flex: none` on each chip fixed it.

## 38. "My own target" was only in the task's own sheet

- **What was wrong:** the live check of B4 on the test account found that the Add box, where most tasks are born, never asked what kind of date it was. Only the sheet of an existing task had the chips, so a student had to add a task and then open it again.
- **Fix:** the Add box shows "What kind of date" (A real deadline / My own target) once a task has a due date, with the same line on what each means. The toast says "aimed for" a target and "due" a deadline. `own` travels in `Parsed` to `addParsed`. Dates ahead on Week says "your own target" for such a task, not "due".
- **Why the tests missed it:** the B4 tests checked the planner and the task sheet, not the way a student first adds a task. Check the first path a person takes, not only the one the code was written for.

## 39. Set-up asks for the branch only

- **What changed (Prince's answer to S7, 1 Jan 2027):** set-up no longer asks "Is yours one of these?" for a college. It asks the branch and the semester, and offers the usual subjects with their source. A college Cadence knows can still give its own list later, in Subjects, From my college, and set-up says so in one line.
- **Where:** `Branch` and the subject page in `src/ui/first.tsx`. The code that loads a college's list stays, for Subjects.

## 40. Free videos under each topic

- **What it is:** 391 free videos for the topics of 18 common subjects (Programming, C, Python, Data Structures, Algorithms, OOP, Databases, Calculus, Linear Algebra, Discrete Maths, Probability, Statistics, Digital Logic, Operating Systems, Networks, Computer Organisation, Theory of Computation, Machine Learning), chosen by hand from trusted channels, each with where in the video the topic starts and why it was picked. A topic's sheet shows them under "Free videos", and so does the running clock; each opens YouTube at the topic's start. 61 topics say what the list still lacks.
- **How a topic finds its videos:** `videosFor` in `src/content/videos.ts`. First a topic of the same name. Otherwise the closest topic by its words, only from lists of the same or a close subject, leaving out the words the subject's name already says; a topic like "Probability axioms and counting" may take two topics of the list, one for each part. It says which topic the videos were chosen for, so a near match never poses as an exact one. Nothing is stored in the student's plan.
- **Why it loads late:** the list (93 KB) is its own file, fetched the first time a topic asks, so the first page stays fast; the service worker keeps it for offline use after that.
- **Try it:** why do the words "operating" and "system" not count when matching a topic of Operating Systems?

## 41. Every chip of the star map can be taken back

- **What was wrong:** a goal chip set the filter but a second tap did not clear it; only "Mine" led back, and it was hidden in some cases. A goal and an area could stack into an empty map with no word of why, and on a phone the goal chips were hidden altogether.
- **What changed:** the filters live in `src/ui/roadmap-filter.ts`: `tap` toggles a chip and keeps the filter before it, `undoFilter` goes back one step (Escape on a laptop, the back button on a phone through `innerPage`), and `resetAll` is the "Whole map" chip, which stands first in the goal row on every screen. A filter whose goal or area is no longer drawn (a goal removed, Ideas turned off) is forgotten, so "Whole map" never lies. A goal and an area with nothing in common say so and offer the whole map. On a phone the goal and area rows scroll sideways.
- **Try it:** why does `undoFilter` keep a list of earlier filters instead of only clearing the last chip?

## 42. The areas come from a curated catalog

- **What changed:** the star map's areas were seven guesses from keywords; "model" counted as AI and "pr" as building software. Now they come from a catalog of computer science built on the ACM/IEEE CS2023 curriculum, with the tracks students in India need added (competitive programming, open source, quant, placements and earning, agentic AI). Each area has paths, each path has ordered steps with what, why, how and a checkable "done", free videos, and its sources with the day they were checked. What has happened in past years, what holds now and what is forecast are kept apart, and a layer with no source is left empty rather than guessed.
- **Where:** the full catalog (`src/content/catalog.json`) loads late through `loadCatalog()` in `src/content/catalog.ts`, like the videos. A small index (`src/content/catalog-index.ts`) is generated from it by `npm run catalog` and loads with the page, so the chips never wait. `domains.ts` reads the areas from the index; the words that show an area stay in code (`KW`), narrow areas asked before broad ones. Stars saved with old ids (`dsa`, `sys`) are read as `algo` and `systems`.
- **On the map:** "All areas" opens every area and path; a path can be put on the map with its steps dated from today, and a step already there is shown, not added twice.
- **Try it:** why is the index generated from the catalog by a script, instead of written by hand beside it?

## 43. Tasks move the road, and the student says which

- **What changed:** a task can be part of a milestone or a ladder step (`way`). One marked "Finishing this completes it" (`fin`) reaches a yes-or-no step when it is done; the others fill it part of the way. Cadence proposes where each unsorted task belongs, with its reason, in "Sort your tasks" above the star map; only a tap links it, and "Not part of a road" (`nw`) ends the asking. A task planned after its step's date is flagged, with a button to move either one. A number (typed, practice, marks, pushes) is still reached by its numbers only.
- **Why the reach is worked out and not written:** if the tick were saved on the milestone, taking back the task's tick would have to find and take back that too, on every device. Read from the task each time, there is nothing to get out of step.
- **Where:** `finishers` in `src/model/parts/roadmap.ts`, the guessing in `src/model/parts/sort.ts`, the card and a step's task list in `src/ui/roadmap-sort.tsx`.
- **Try it:** add a task with words from one of your milestones, say yes on the Roadmap, and finish it. Then undo the Done and look at the star again.


## 44. Every step can be explained, and every road says where it comes from

- **What it is:** "Explain this step" on a star and on a milestone's page: what, why, how with a checkable "done", the usual time, free videos and the sources. A step added from the catalog remembers which one it is (`cat`); any other is matched by name only inside its own area, and says that it was. A step the catalog does not know gets a message for the student's own AI, and the answer can be kept beside it (`ex`). "Where this comes from" stands under each catalog path and ready road, with past years, now and forecast kept apart, and a source not checked for 180 days says so. A road with no source says "No source yet", and its tip is called Cadence's advice.
- **Where:** rules in `src/model/parts/explain.ts`, screens in `src/ui/roadmap-explain.tsx`.
- **Also found:** the steps without a goal are a branch with the id `""`, which matched "nothing picked": with three such steps, "Whole map" showed only them. Check what an empty id or name equals.
- **Try it:** why does the matching ask for two shared words and 60 % of them, and not just one?

## 45. A road that won't get there is said so, with what would

- **What changed:** each goal has a forecast from the steps reached in the last six weeks (none is said with fewer than two), and "Check on your roads" says where a road will not get there: a step dated after its goal, a pace that arrives late, missed steps piling up, hours going to areas no goal needs, a goal with no steps, and three checks for one kind of goal (GSoC, a pay, an internship) that name the page they rest on. One line of it stands in the Briefing. Each fix is one tap with an undo; "Not now" is quiet for 14 days.
- **Where:** `src/model/parts/pace.ts` and `verdicts.ts`, screens in `src/ui/roadmap-checks.tsx`.
- **Why the facts are dated:** deadlines and medians change each year. They carry the day they were checked, and a later GSoC year says that its dates are from the 2027 timeline.
- **Try it:** why does the pay check stay quiet for "Earn my first ₹5,000"?

## 46. The opening picture moves on its own layers

- **What was wrong:** the C and its dot slid in as parts inside one SVG. The browser moves such parts on the page's main thread, and while Cadence starts (reading the stored copy, drawing the first page) that thread is busy: on a phone the picture stood still for about a third of a second and then jumped.
- **What changed:** in `index.html` the tile, the C and the dot are three SVGs laid over each other, and each moving one is its own layer (`will-change: transform`), so the browser moves it even while the page is busy. The C now starts at the left edge of the screen and the dot at the right edge (`calc(±50vw ± 36px)`), and the colours are the theme's own (`--card`, `--text`, `--sun-mark`), the same as the logo in the app, so the C can be seen on a light screen too. `main.tsx` waits 790 ms instead of 640 ms before the fade, for the longer way.
- **The sweep (2 Jan):** the C and the dot start at 3.2 times their size beyond the edges of the screen and shrink as they fly in, on a long soft ease (`cubic-bezier(.16, 1, .3, 1)`, 0.95 s); the tile grows in behind them with a small overshoot, the dot sends out one amber ring as it lands, and on the way out the logo swells a little (`#wait.out`) as it fades. A ring that waits with `animation-fill-mode: both` shows its first keyframe while it waits, so its first keyframe is invisible.
- **With motion turned off:** nothing travels. The tile, the C and the dot appear in place one after another and the dot glows once, in about 0.7 s. These rules carry `!important`, because the app's own rule for reduced motion (`styles.css`) cuts every animation to nothing, which left only a blank flash.
- **Try it:** why does a `transform` on an element inside an SVG stop when the page is busy, while the same `transform` on the `<svg>` itself keeps going?

## 47. The sky behind the pages, and what frosted glass breaks

- **What changed:** Cadence draws the sky of the hour behind every page: four colours for each part of the day, a warm foot, stars at night and the sun or moon. Cards, panels, sheets, the column and the bars are frosted glass over it. "Look: Living sky or Plain" (`me.look`, read through `model/look.ts` so that more looks can be added) and "During a session: Full or Quiet sky" (`me.quiet`) are synced like the theme; high contrast or less transparency gets the plain page. The rules are in `src/model/sky.ts`, the layer in `src/ui/sky.tsx`, the glass at the end of `styles.css`, and `public/theme.js` paints the same sky behind the opening picture (a test holds the two copies together).
- **Glass changes more than colour.** `--card` was also the ink on filled marks: translucent, a tick on green nearly vanished, so ink now uses `--paper`, which stays solid. A `backdrop-filter` makes an element the box that `position: fixed` children are placed in: on the phone's bar it would have taken the tabs along, so the bar's glass is its `::before`. And one page rule with `body:has()` beat the sheet's, and left a sheet with no ground.
- **Words on a sky:** text scrolls to any height, so each text colour is tested against every height of the sky at all 96 quarter hours. The dark look's foot is held halfway to the low colour to pass.
- **Dots in a pattern read as lines.** Stars placed by a fixed step stood in dotted rows; they come from a small hash now.
- **Try it:** why is the layer `100vw` wide and `100lvh` tall, instead of `inset: 0`?

## 48. Motion turned off is a design, not a switch

- **What was wrong:** one rule cut every animation and transition to nothing, so sheets, toasts and panels snapped.
- **What changed:** inside `prefers-reduced-motion` the same keyframe names are declared again with opacity only (a later `@keyframes` of one name wins), transitions of `transform` and `width` are dropped while colour and opacity still ease, and views cross-fade. Scripts jump to where they would end, and `smooth()` in `kit.tsx` decides how to scroll.
- **Try it:** why would `transition-property: opacity` on `*` have changed far more than the reduced-motion case asks for?

## 49. A translucent page shows what lies under it

- **What changed:** the back of a turned leaf is a veil of 93 % over the sky, so the page underneath printed through its text. The left page is inert while a page is open, so it now waits out the turn and fades (`.book.open > .left`), and the open page on the right stays as it was. The sheet header takes the sheet's own colour (96 %) instead of plain white, so it no longer reads as a box. The roadmap check card sits on the veil, and the wheel's hour labels use the soft ink; both are tested at every quarter hour of the sky.
- **Where:** `app/src/styles.css` (the `.book.open > .left` rule, `--sheet-top`, `.check-card`), `app/src/ui/roadmap-checks.tsx`, `app/src/ui/wheel.tsx`, and the two new cases in `app/tests/sky.test.ts`.
- **Try it:** why does the fade apply to `.left` and not to `.right`, when both sit under the same leaf? Open a roadmap page and look at which of the two is the page you are reading.

## 50. A redesign can lose words, so count them

- **What was wrong:** to fit the sky on a phone, Today had cut each step at two lines, shown two of them, pushed "work has moved" below the day list, and the clock's four first cards had become two, which then stood over Go on.
- **What changed:** three steps are said in full, and the day list still begins on the first screen. While the notice is unanswered, the day's header carries "3 moved · See". The two lost sentences are lines under the fields they speak of, for the first week (`ui/hint.tsx`, the rule in `model/hints.ts`). The cards after a first session stand under Go on and let taps through.
- **Where:** `app/src/ui/today.tsx` (`MovedChip`), `app/src/ui/stage.tsx`, `app/src/ui/tour.tsx` (`under`), `app/src/ui/hour.tsx`, `app/src/ui/phone.css`.
- **Try it:** the card's overlay covers the whole screen. Which two CSS lines let a tap reach the button under it, and keep the card's own buttons working?

## 51. Fit a small phone by staging, and measure it

- **What was wrong:** at 320 × 640 the day list began under the tab bar, the line "Next, tomorrow …" crossed the wheel's hour numbers, and the phone showed only about three hours to each side.
- **What changed:** up to 700 px of height the crown is trimmed, the numbers sit close under the rim, step 1 is said in full and the next ones are 44 px numbered buttons that open in place. The line of another day is shorter ("Tomorrow, 10:00–10:45 AM"), and a number that would stand under the words fades while its tick stays. A phone's wheel turns 9° for an hour instead of 15°, with half-hour ticks.
- **Where:** `app/src/ui/wheel.tsx` (`minsPerDeg`, `clearWords`), `app/src/ui/stage.tsx` (`Centre`), the end of `app/src/ui/phone.css`.
- **Try it:** `clearWords` works out where each number is from its angle instead of asking the page for it. Why does that matter while the wheel is being dragged?

## 52. The thumb dock: one bar for the live action

- **What was wrong:** on a phone Done and Stop stood in the middle of the screen, Park was 1.7 screens down, and on other pages the small clock covered the lists.
- **What changed:** a phone has one bar over the tabs (`ui/thumb.tsx`). Nothing running: the next task's name with a small "Start". On the phone's clock page the dock holds the only Done and Stop. A clock running: the time (a tap leads to the clock), Done, Stop and Park, whose field opens above the keyboard. Away from the clock it also names the task. It steps aside for sheets, introductions, the keyboard of another field, and Today's own Start button while that is in sight. A wider screen keeps the small clock in the corner.
- **Where:** `app/src/ui/thumb.tsx`, `app/src/ui/phone.css`, `park` in `app/src/ui/hour.tsx`.
- **Try it:** the Park field is un-hidden and focused inside the tap, before any state changes. What would a phone do if the focus came one render later?

## 53. Lead with the thing to do

- **What was wrong:** several screens said a lot before the thing to do: seven blocks of heading and paragraph on This week, four equal buttons under an explanation in Practice, two essays over the star map.
- **What changed:** on a phone a block of This week leads with its number or control, and the explanation waits behind "?" (`Sec` with `lead` and `why`). Practice leads with the problem, then Open, then how it went. A road check is one line; the rest is behind Explain. The next day is named under a day's list and beside the laptop's wheel. Rare controls of a topic are behind "Edit topic", and a drag along the Log's bars picks the day.
- **Where:** `app/src/ui/tune.tsx`, `week.tsx`, `practice-today.tsx`, `sort.css`, `roadmap-map.tsx` (`AreaOf`), `today.tsx` (`NextRows`), `log-rays.tsx`, `topics.tsx`.
- **Try it:** `touch-action: pan-y` is set on the bars. What would stop working without it, and what with `touch-action: none`?

## 54. A hint that retires, and a sign that says what it opens

- **What was wrong:** "Swipe the wheel", the two rings and "Tap a step" were said on every visit for ever. The header's ≡ and the tab bar's ⋯ both read as "more", and opened different things.
- **What changed:** the swipe hint is said for 3 days (or until the wheel was turned), the rings and the step lines for 7; then a 44 px "?" stands there and says them again. Live numbers ("0 of 4 shown") stay. The first day is kept on the device (`model/hints.ts`, tested in `tests/hints.test.ts`). The header button is a gear, or your initial, called "Settings", and More ends with "Settings and your data".
- **Where:** `app/src/model/hints.ts`, `app/src/ui/hint.tsx`, `stage.tsx`, `hour.tsx`, `app.tsx`, `side.tsx`.
- **Try it:** `firstSeen` takes a function that returns the storage, not the storage itself. Which browser setting makes that difference matter?

## 55. The wheel moves the sky

- **What changed:** while the wheel is held, the sky shows the hour under the needle and that hour's row in the day list lights up; on letting go the sky is the present again. With motion turned off nothing follows the hand: the change cross-fades in on letting go and stays while the wheel is away from now.
- **Where:** `preview` in `app/src/ui/wheel.tsx`, `sky.tsx`, `DayPanel` in `today.tsx`, numbers in `PERF.md`.
- **Why a class, not a redraw:** the day list is many components. Switching one class from an `effect` costs almost nothing per step.
- **Try it:** the preview is rounded to ten minutes. What does that save, and would you see the difference at five?

## 56. The day's close

- **What changed:** once the last block is over, or at night with nothing left, the middle of the wheel shows the day as the two rings of the clock (time worked, and one piece for each step of the work), what tomorrow opens with, and one button that turns the wheel there. Nothing is marked or scored. Turn the wheel and the middle reads it again.
- **Where:** the rule in `app/src/model/close.ts` (tested in `tests/close.test.ts`), the screen in `app/src/ui/dayclose.tsx`, which reuses `Face` from `hour.tsx`.
- **Why reuse the face:** the student already knows what the two rings mean from the hour, so the day needs no new explanation.
- **Try it:** why does `dayClose` return nothing at noon on a day with no work and no blocks, but something at 10 in the evening?

## 57. Saying when a new version is ready

- **What changed:** an installed Cadence used to swap to a new version quietly, and only while nobody was looking, so a student could keep seeing the old one and think nothing had changed. Now it says "A new version of Cadence is ready" with a "Show it" button, and an app left open checks for a new version each time it comes back into view (at most every five minutes, before once an hour).
- **Where:** `newest()` in `app/src/main.tsx`; the toast's new `act` in `app/src/data/store.ts` and `Toast` in `app/src/ui/kit.tsx`.
- **Why not reload at once:** a reload in the middle of typing or an open sheet loses what the student was doing. The button leaves that choice to them.
- **Try it:** open the service worker panel in the browser's developer tools, tick "Update on reload", and see what happens to `controllerchange`.

## 58. Less transparency keeps the sky

- **What changed:** when a device asks for less transparency (Windows: Settings → Personalisation → Colours → Transparency effects off), Cadence used to switch to the plain look and drop the sky, whatever the student had chosen. Now the sky stays, and only the cards on it turn solid, with no blur. High contrast (forced colours) still gets the plain look, because there the system draws its own colours.
- **Where:** `public/theme.js` (before the first paint), `App` in `app/src/ui/app.tsx` (the `data-solid` attribute), and the solid colours under `:root[data-look='living'][data-solid]` in `app/src/styles.css`.
- **Why:** "less transparency" asks for surfaces you can't see through, not for a different picture. Keeping what the student chose is part of respecting the setting.
- **Try it:** in Chrome's developer tools, Rendering → "Emulate CSS media feature prefers-reduced-transparency", then compare the Today card with it on and off.

## 59. Columns that hold their width, and one sticky column

- **What changed:** (1) In Week, a task with a long word and no spaces ("Sharpe/turnover/fitness") made its day's column wider than its share, so it ran into the next day. Each day now has one column of `minmax(0, 1fr)`, and long words wrap. (2) In Subjects on a laptop, each group of subjects (yours, Finished, Papers written) was sticky on its own, so the groups piled on top of each other while scrolling. Now the whole left column is sticky as one.
- **Where:** `.wk-cols > section` in `app/src/ui/week.css`, the guard in `app/src/styles.css`, and `.sj-two > :first-child` in `app/src/ui/subjects.css`.
- **Why `minmax(0, 1fr)`:** a grid track left as `auto` is never narrower than its longest unbreakable word. `minmax(0, …)` and `overflow-wrap: anywhere` together let it stay the size it was given.
- **Try it:** add a task called "a/b/c/d/e/f/g/h/i/j/k" and watch a day in Week, then remove `overflow-wrap` in the developer tools.

## 60. The sky goes by where the wheel stands

- **What changed:** letting go of the turned wheel sent the sky back to the present while the wheel stayed on the later hour. Now the sky, the sun or moon and the lit row follow the wheel's position, and return when it does.
- **Where:** `shownMinute` in `app/src/model/sky.ts` (tested in `tests/preview.test.ts`), `preview` in `app/src/ui/wheel.tsx`.
- **Why:** "is a finger down?" was the wrong question. State that two parts show should come from one source, here the wheel's angle.
- **Try it:** with "reduce motion" on, `shownMinute` returns `undefined` while the wheel is held. How is that different from `null`?

## 61. Moving things without painting them

- **What changed:** the sun and moon are moved with `transform` on every frame of the wheel, the sky's colour is two layers faded with `opacity`, and the stars are made once.
- **Where:** `app/src/ui/sky.tsx`, `orbs` in `app/src/model/sky.ts`, `.skyl` in `styles.css`.
- **Why:** the compositor can slide and fade a layer it already has. Changing `left`, `top` or a gradient makes the browser lay out or paint again. The stops of the sky stand on whole hours, so fading one hour's sky over the other gives the exact colour in between.
- **Try it:** in the developer tools, Rendering → "Paint flashing", turn the wheel, and see what flashes.

## 62. Finding what is slow before changing it

- **What changed:** most of the jitter was not the animation. Question lists were compared again on every change of the plan; large cards blurred a sky that was already smooth; view transitions photographed the whole page.
- **Where:** `bankSubjects` in `app/src/content/checks.ts`, the glass rules in `styles.css` (`data-lite` for weak devices), `slideTo` in `ui/size.ts`, numbers in `PERF.md`.
- **Why:** a frame has 16.7 ms. A function that takes 100 ms on a laptop takes most of a second on a cheap phone, however smooth the CSS is.
- **Try it:** record Start in the Performance panel with the CPU slowed 6×. Which is the longest task, and what is at the bottom of it?

## 63. Frosted without the blur

- **What changed:** after the blur came off the large cards to keep frames smooth, at night the stars and the wheel's lines showed faintly through the day panel and the side column. Those surfaces are now a little denser in the dark, so they read as frosted glass again, and a tick lands with a small pop (transform and opacity only; a plain fade with motion turned off).
- **Where:** the dark `--card` and `--glass-side` in `app/src/styles.css`, `.day-panel` in the light look, and `@keyframes tick-in`.
- **Why density, not blur:** blur recomputes everything behind a surface on every frame the page moves; a denser colour costs nothing, and over a smooth sky the eye can't tell them apart.
- **Try it:** in the developer tools, set `--card` back to `.62` at night and look at the "Settling in" card.

## 64. The gap between the two halves of Subjects

- **What changed:** on a laptop, the list of subjects had a grey scrollbar pressed against its cards, which cut their right edge and shadows. The list now has room around its cards, the scrollbar shows only while the pointer is on the list (or a key is inside it), and a soft fade at its top and foot says there is more. The gap between the list and the open subject grew from 20 to 28 px.
- **Where:** `.sj-two` and `.sj-two > :first-child` in `app/src/ui/subjects.css`.
- **Why padding with a matching negative margin:** the padding gives the shadows room inside the scrolling box, and the negative margin keeps the cards where they were on the page.
- **Try it:** take out the `mask-image` and scroll the list: what does the top edge look like now?

## 65. Ask once, at the moment it is known

- **What changed:** how a practice problem went is asked where the work happens: at Done, at Stop, or at the tick in Today. That one answer writes the list's progress, "comes back", the day's line, the Log and the notebook's line. Practice shows it and offers "Change"; its own answer buttons wait behind "Solved outside Cadence?".
- **Where:** `app/src/model/parts/answers.ts`, `mark` in `data/practice.ts`, `ui/record.tsx`, `ui/after.tsx`, the row in `ui/today.tsx`.
- **Why:** two screens that ask the same thing will sooner or later hold two answers. One of them has to own the question, and the others only read.
- **Try it:** tick a practice row in Today, then open Practice and the Log. How many times were you asked?

## 66. A button's words are part of the data

- **What changed:** "Not yet" was read as "I haven't done it yet" and kept as a failed try. The answers now say "Solved alone", "Solved with help" and "Tried, not solved", and "Haven't done it" records nothing.
- **Where:** `HOWS` in `app/src/ui/record.tsx`, `needsCheck` in `model/parts/answers.ts`.
- **Why:** nothing later can tell a wrong tap from a true one. The words and one question before an unusual write are where it can be stopped.
- **Try it:** read each label as somebody who did nothing today. Which could they press by mistake?

## 67. Never make up a number

- **What changed:** an answer without a clock used to log the planned minutes. It now logs the problem with no time, and "not started" takes back the lines no clock ran for.
- **Where:** `endRun` in `app/src/model/run.ts`, `withdrawn` in `model/parts/answers.ts`.
- **Why:** a planned time and a worked time are different facts. A Log that mixes them can't be trusted for either.
- **Try it:** in `tests/answers.test.ts`, which test would fail if `endRun` went back to `planned`?

## 68. A phone's bars are one budget

- **What changed:** the title bar, the page switch, the week strip, the dock and the tabs each looked small and together left little room. The title bar lost its slab and slides away, the idle dock became a strip that shows only when Start is out of sight, and under a running session the tabs keep to their signs.
- **Where:** `app/src/ui/phone.css`, `app/src/model/bars.ts` (tested in `tests/bars.test.ts`), `app/src/ui/thumb.tsx`.
- **Why:** no one bar is too tall. Only the sum, measured on a real height, shows it.
- **Try it:** at 390 × 844, add up the heights of every fixed and sticky bar and divide by 844.

## 69. Reasons are data, words are the screen's

- **What changed:** "found a new place" now says where each task was, where it is, and why. The planner hands over ids (`busy`, `full`, `next-in`) and the screen writes the sentences. A student's rule is stored on the task and obeyed at every replanning.
- **Where:** `app/src/model/movedwhy.ts`, `model/taskrules.ts`, `model/planner.ts`, `ui/moved.tsx`, `tests/movedwhy.test.ts`.
- **Why ids:** a test can ask for `busy` without caring how it is worded, and a change of wording can't change the logic.
- **Try it:** add a fifth kind of rule. How many files must know about it, and which test fails first?

## 70. The picture first, its warnings on it

- **What was wrong:** checks and a sorting list stood above the star map, and the map itself was dots whose names came only by tapping.
- **What changed:** the map is a metro map with every name written, roads that branch and merge, progress as rings, and each check as a mark on the station it concerns. The lists are behind "Checks · N" and "N to check".
- **Where:** `app/src/model/parts/metro.ts`, `app/src/ui/roadmap-metro.tsx`, `tests/roadmap-layout.test.ts`.
- **Why positions are pure:** "no name covers another, no line crosses a name" can then be a test, not a hope. One station to a cell makes it true by construction.
- **Try it:** in `metro.ts`, route a merge straight from dot to dot. Which test fails?

## 71. Work out the obvious, ask about the rest

- **What changed:** a task whose words clearly match one step is placed there by `sorting()`; only the unsure ones are asked, once for all tasks of one name.
- **Why nothing is written:** every device works out the same place from the same plan, so there is nothing to send, to undo or to disagree about. A write happens only when the student says something.
- **Where:** `app/src/model/parts/sort.ts`, `data/road.ts` (`roadWorld`).
- **Try it:** why does a placed task never get `fin`?

## 72. A link is only as good as what it points at

- **What was wrong:** a confirmed place seemed not to sync. The write was fine. Signing in joined a plan made without an account, kept the account's milestone of the same name, and left the task pointing at the dropped copy. A removed step did the same, and hid the task from sorting for ever.
- **What changed:** `joinGuest` moves `way`, `g`, `l` and `pq` to the item that stays; a link to nothing counts as no link.
- **Where:** `app/src/data/merge.ts`, `tests/roadmap-sorting.test.ts`.
- **Try it:** name another field that holds an id of an item. Does `joinGuest` move it?

## 73. Zoom by transform, lay out once

- **What changed:** while two fingers move, only a `transform` changes (with `will-change` for that time); the layout is made anew when they let go. On a phone slowed six times, 95 frames in 100 stayed within 17 ms.
- **Where:** `app/src/ui/roadmap-zoom.ts`.
- **Try it:** remove `will-change` and measure a pinch again.

## 74. A web page may not reach into your computer unasked

- **What changed:** Cadence talks to a small program on the student's laptop at `127.0.0.1`, but only after they press Connect. A code shown on both screens pairs the two, and a token is needed for everything after.
- **Where:** `app/src/data/companion.ts`, `companion/cadcomp/server.py`.
- **Why:** any website can try `127.0.0.1`, and any program can listen there. So the server checks `Host` and `Origin`, and the person checks the code. Chrome also asks before a public page may reach the local network, so a silent probe would be a puzzling question on a stranger's screen.
- **Try it:** remove the `Host` check. What can a page now do if its own domain name is made to point at 127.0.0.1?

## 75. A command that arrives late is a different command

- **What changed:** the laptop's "stop" names the clock it means (its row and when it started), and a "start" that has waited more than 90 seconds is thrown away.
- **Where:** `obey` in `app/src/data/companion.ts`, `STALE_START` in `companion/cadcomp/server.py`.
- **Why:** between sending and doing, the student may have stopped that clock and started another, or shut the lid for the night. Each side checks that the world is still the one the command was written for.
- **Try it:** which of `start`, `stop`, `step` and `screen` are safe to receive twice, and why?

## 76. Free sources are the ones that say yes to your page

- **What changed:** Briefing reads contests, judge results, GitHub activity and feeds straight from the browser, with no server and no AI, and says when each was last read.
- **Where:** `app/src/model/sources.ts`, `data/sources.ts`, `ui/sources.tsx`, `connect-src` in `app/vite.config.ts`.
- **Why:** a browser hands a page another site's answer only if that site allows it (CORS), and our own policy (CSP) names who may be asked. LeetCode, CodeChef and YouTube feeds send no such permission, so they are left out rather than routed through somebody's proxy.
- **Try it:** open a blocked feed in a tab, then `fetch` it from Cadence's console. Why does one work and not the other?
## 77. Equal tokens can still give unequal screens

- **What changed:** every shared element had the same colours on both widths, and the phone still looked different. The differences were between elements that do one job under two names: the tabs and the column, the view switch and the segmented control, the week's rows and its cards, the sticky bars and the sky. Those now take one rule or one token (`--nav`, `--head`). The bar's height had also taken the name `--bar`, which was the toast's colour.
- **Where:** `app/src/styles.css` (`--nav`, `--head`, `[data-at]`), `app/src/ui/phone.css`, `app/src/ui/sky.tsx` (`--sky-low`), `tests/sky.test.ts`.
- **Why:** comparing class by class finds nothing when the two screens build a role out of different classes. Match by what it does, and look at the pictures.
- **Try it:** list the ways this app shows "this one is chosen". Which token does each use?

## 78. One scrollbar for the whole app

- **What changed:** the star map and the timeline showed Chrome's plain grey scrollbar with arrows, because setting `scrollbar-width` on them made Chrome ignore Cadence's own `::-webkit-scrollbar` look. Now every scrolling area uses the standard `scrollbar-width: thin` and `scrollbar-color` in the theme's own ink, with no arrows and no grey track. The areas you pan by dragging (the star map, the timeline, the Subjects list) show their bar only while the pointer is on them.
- **Where:** the scrollbar rules near the top of `app/src/styles.css`; the old per-area rules came out of `roadmap-metro.css`, `roadmap-time.css` and `subjects.css`.
- **Rule for every new screen:** never style a scrollbar in a section's own file. The one rule in `styles.css` covers it.
- **Try it:** in the developer tools, add `scrollbar-width: thin` to an element with no `scrollbar-color` and see the look change.

## 79. One tab talks to the laptop; every tab knows how it stands

- **What changed:** with Cadence open in two tabs, only one may talk to the laptop companion (a Web Lock makes sure of that). The other tabs waited on that lock and showed "Laptop companion · looking…" for ever, with Connect greyed out. Now the tab that holds the link tells the others how it stands over a `BroadcastChannel`, a tab that opens asks, and when the holding tab closes another takes over. The first question to the laptop also comes back at once (`wait: 0`), so "connected" shows in a moment instead of after up to 25 seconds.
- **Where:** `run()`, `talk()` and the `tabs` channel in `app/src/data/companion.ts`.
- **Try it:** open Cadence in two tabs, open Settings → Laptop companion in the second, and close the first.

## 80. "Other" is a question about the plan, not about the window

- **What was wrong:** most of a day at the laptop was "Other". A browser whose address the extension had not sent matched no site rule, a student's own rules file replaced the built-in one whole, and a window was compared with task titles only.
- **What changed:** a window is judged in an order: the student's own answer, the rules (theirs first, the built-in ones behind), the block planned for this minute, any task of today, the subjects and their topics, the repositories and the file open in the editor. Without an address, the tab's title says which site it is.
- **Where:** `companion/cadcomp/link.py`, `match.py`, `url_from_title` in `classify.py`; `TheDay` in the Python tests holds the share of "Other".
- **Try it:** add a window to `SET` that lands in "Other". Which step of the order should have caught it?

## 81. A setting travels with the plan, a path stays at home

- **What changed:** answers to "What is this?", quiet times, nudge and stop times and a pause are items of the plan, so they can be set on a phone and reach the laptop with the next sync. Folders and repositories are sent straight to the laptop and live only there.
- **Where:** `laptopPrefs` in `app/src/model/companion.ts`, `apply_prefs` in `companion/cadcomp/app.py`.
- **Why:** a path names the computer and often its owner, and means nothing on another device.
- **Try it:** set a quiet time on a phone while the laptop is off. Where does it wait?

## 82. A button in a notification is a link anyone could try

- **What changed:** a Windows notification can only open an address. "Switch" opens the companion with a random word that works once and expires, and the server refuses it when a web page is the one asking.
- **Where:** `act_url` in `app.py`, `_act` in `server.py`, `toast_xml` in `window.py`.
- **Why:** a plain `/switch` link could be loaded by any page in the background.
- **Try it:** open the same button's address twice. What does the second answer say, and why must it?

## 83. A step can point to more than videos

- **What changed:** a roadmap step may carry `reads`, free courses and sheets with their publisher, shown under the videos as "Free courses and sheets". The competitive programming path now follows one fixed stack: USACO Guide Bronze, Silver and Gold for the topics, a new "Rating ladder" step on the CP-31 sheet, CSES with its handbook, and Codeforces EDU for segment trees and disjoint sets.
- **Where:** `CatalogStep` in `app/src/content/catalog.ts`, the cp path in `app/src/content/catalog.json`, `Explain` in `app/src/ui/roadmap-explain.tsx`.
- **Why:** the best CP material is text courses and problem sheets, and a field called `videos` would have mislabelled them.
- **Try it:** the new step went in second. Why is that safe for a star saved earlier, when stars remember steps by name?

## 84. Offer every answer the other side can tell apart

- **What changed:** "What is this?" now has a chip for each of the twelve kinds the companion measures, a field for a subject that is not in the plan, and each answer can be changed by tapping it. The four new ones are faded until the laptop app is 1.1.1 or newer. Folders and repositories are found by the companion and offered with check boxes, and the installer fills them when none were given.
- **Where:** `ANSWERS` and `understands` in `app/src/model/companion.ts`, `Pick` in `app/src/ui/laptop.tsx`, `AS` in `companion/cadcomp/link.py`, `companion/cadcomp/find.py`, `quiet_of` in `config.py`.
- **Why:** a setting that starts empty and needs a typed path stays empty. Quiet times are now written as texts, because Windows PowerShell 5.1 does not reliably write a list inside a list back.
- **Try it:** an old companion is sent a rule with "research". What does `apply_prefs` do with it, and why is the chip faded?

## 85. Name a document by a hash of the secret, not by the secret

- **What changed:** the copy of the plan for your own script is sealed. Its name in the database and its sealing key are two different SHA-256 hashes of your key, and the plan and every message are AES-256-GCM boxes. The database never sees the key.
- **Where:** `app/src/data/bridge.ts`, `match /bridge/{key}` in `app/firestore.rules`, `gcm_seal` and `derive` in `companion/cadence_ai.py`.
- **Why:** when the id is the key and the text is plain, one wrong rule or one look at the database gives away both.
- **Try it:** the two hashes start with different words (`cadence-bridge-id|`, `cadence-bridge-seal|`). What could someone who sees the id do if they were the same?

## 86. Change a format while old programs still run

- **What changed:** a key made before sealing gets its sealed copy when Cadence opens, and both are written. When a new script says "sealed", Settings offers "Remove the unsealed copy", and it goes only when the student says so.
- **Where:** `refresh` and `retire` in `app/src/data/bridge.ts`, `fetch` in `companion/cadence_ai.py`.
- **Why:** there can be several copies of a script in several folders. One of them answering says nothing about the others, so only the person who has them can say when the old copy may go.
- **Try it:** `refresh` makes a sealed copy only while the server still has the old one. Which revoked key would come back without that check?


## 87. A fixed box hides what overflows it from `offsetHeight`

- **What changed:** on a laptop the wheel's middle lists every step, the done ones ticked. Only when the fixed column can't hold them all does "N more" appear, and it is a button that opens the rest in place.
- **Where:** `Centre` in `app/src/ui/stage.tsx`, `.desk .mids:has(> .centre.open)` in `app/src/styles.css`.
- **Why:** "1 more" that can't be tapped names something and then hides it.
- **Try it:** the column was clamped to its box, so `offsetHeight` said it fitted. Which property tells the truth? Why did the opened column need padding and not a margin?

## 88. Change the one thing that was asked

- **What was wrong:** "switch the drawing" was read as "redesign the page". The zoom choice, the key, the checks card and the panel moved or went with it.
- **Where:** `StarMap` in `src/ui/roadmap-map.tsx` is now the page around both forms; `Sky` and `TimeLine` are only drawings with the same properties (`DrawingProps`).
- **Why:** when two views share one shell, they cannot drift apart.
- **Try it:** tap an area chip, then switch to Timeline. Which line of code carries the choice across?

## 89. A picture people already know needs no explaining

- **What changed:** the metro map became a night sky: a constellation per road, lines in the order of what comes first, a bright star for the goal.
- **Where:** `src/model/parts/sky.ts`, `src/ui/roadmap-sky.tsx`.
- **Why:** "star map" already means something to everyone. Dots that are lit, pulsing or faint say done, next and later.
- **Try it:** `inOrder` keeps a chain together by using a pile, not a queue. Change `pop` to `shift` and look at the lines.

## 90. Make overlap impossible instead of repairing it

- **What changed:** every star has a column of its own width, and a row is as tall as its longest name (two lines at most). On the timeline a lane has three rows at most; the rest is gathered into a "+N".
- **Where:** `sky` in `src/model/parts/sky.ts`; `pack` and `chips` in `timeline.ts` do the same for marks that are close in time.
- **Why:** a rule that holds by construction needs no search for a free place, and a test can check it at every width.
- **Try it:** make the name width `sx - 4` and run `npx vitest run tests/roadmap-layout.test.ts`.

## 91. A night sky that costs nothing while it stands still

- **What changed:** the stars behind are CSS gradients, painted once. Only the ring of a next star moves, by `transform` and `opacity`.
- **Where:** `src/ui/roadmap-sky.css`.
- **Why:** those two can be moved without laying out or painting the page again. With reduced motion or `data-lite` the ring stands still.
- **Try it:** in the browser's Performance panel, record five idle seconds on the star map. Which kinds of work appear?

## 92. A short class name is already somebody's

- **What was wrong:** the map's box was called `sk`, which the living sky behind the page already used.
- **Where:** it is `skm` now (`roadmap-sky.css`).
- **Why:** CSS names are shared by the whole app, whichever file they are written in.
- **Try it:** search the built CSS for a class of two letters. How many files could have claimed it?

## 93. In the dark, depth is light

- **What changed:** the dark look has one palette of night ink, plain and under the living sky. Each step nearer is lighter: ground, card, control, floating panel. Cards stand forward from the night, the warm brown patches are gone, chosen items are clearly lit, and the setting sun is a soft glow. The light look is unchanged, pixel for pixel.
- **Where:** the `data-theme='dark'` blocks in `app/src/styles.css`, the timetable's study time in `app/src/ui/week.css`.
- **Why:** on a dark page a shadow hardly shows, so a card darker than its sky looks like a hole. And a little amber mixed into navy makes brown: on dark, a highlight is a lighter surface, and amber stays for the rail, the words and the button.
- **Try it:** set `--card` in the living dark block to `rgb(18 20 32 / .8)`, the old value, and open Briefing. Then run `npx vitest run tests/sky.test.ts` after making `--card` much lighter. Which test would have to guard it?

## 94. A message and its notification are one thing

- **What changed:** the companion keeps each thing it says as a row with an id, its choices and its answer. A notification's button and a chip in the new panel (`#companion`) answer that row, once, so one shows what the other did.
- **Where:** `companion/cadcomp/buddy.py` (`tell`, `answer`), the `talk` table in `store.py`, `Bubbles` in `app/src/ui/buddy.tsx`.
- **Why:** two copies of a question can be answered twice, or differently.
- **Try it:** answer "Time is up" in the panel, then press the button on the old notification. What does it say?

## 95. A small grammar can be enough

- **What changed:** "Tell me" reads short English with a handful of patterns and matches task names loosely ("seg tree" finds "Segment tree practice"). No AI, so it works for everyone, offline, and says the same thing every time.
- **Where:** `companion/cadcomp/talk.py` (`parse`, `best`), `companion/tests/test_talk.py`.
- **Why:** a wrong guess that stops a clock is worse than "I didn't catch that".
- **Try it:** add "how long till the break" to `parse`, and write its test first.

## 96. Say first, but rarely

- **What changed:** the companion may speak first: the day's first line, free time, the day's close, an unplaced site. One an hour at most, never in a quiet time or a pause, and the close counts minutes, never tasks.
- **Where:** `tick` in `buddy.py`; `due` and `tomorrow` in `wirePlan` (`app/src/model/companion.ts`).
- **Why:** a helper that talks often is switched off.
- **Try it:** which of these messages would you miss if it went? Check with the tests what stops it repeating.

## 97. Words from a text box never reach a shell as they are

- **What changed:** "Ask the coach (AI)" puts the typed words into a terminal command. Everything a shell could read as its own (quotes, `&`, `|`, `%`, `;`) is taken out first.
- **Where:** `UNSAFE` and `ask` in `buddy.py`, `terminal` in `win32.py`.
- **Why:** Windows reads a command line twice when the program is a `.cmd` file, so quoting alone is not enough.
- **Try it:** what would `a" & calc & "` have done without this?

## 98. A narrow window is not a phone

- **What changed:** the panel is 420 px wide on a laptop, narrower than the phone limit. It decides "this is only a look at the laptop" by the finger (`pointer: coarse`) and no pairing, not by width.
- **Where:** `away` in `app/src/ui/buddy.tsx`.
- **Why:** the screenshot at the window's real size showed the phone's read-only card on the laptop.
- **Try it:** what else in Cadence asks "is it narrow?" when it means "is it a phone?"

## 99. Two tracks that teach the same idea should say so

- **What changed:** each A2Z step in Practice now says where the same idea is used in contests ("In contests: USACO Guide Silver: binary search, then CSES Sorting and Searching"). Linked lists and tries have no such line, since contests rarely need them. The CP path's steps also list the CPI video classes, the NPTEL Getting Started with Competitive Programming course and cp-algorithms, and the Codeforces track points to CP-31 as the full ladder.
- **Where:** `USE` in `app/src/content/tracks.ts`, `use` on `TrackStep` and `StepView` in `app/src/model/parts/practice.ts`, the step card in `app/src/ui/practice-track.tsx`.
- **Why:** DSA and CP were two lists that never met. Learning a topic once and then using it at once in both is what makes them one package.
- **Try it:** `USE` is matched to the steps by position. What breaks if takeUforward adds a step in the middle, and how could the match be made by name instead?

## 100. The strip under a phone's tabs belongs to Chrome
- **What changed:** the manifest's `theme_color` is now the dark of the night tabs (Prince chose it: a dark strip by day is better than a light one at night), and `color_scheme_dark` adds a dark `background_color` for phones in dark mode. The light splash stays for light phones.
- **Where:** `app/public/manifest.webmanifest`.
- **Why:** in an installed web app on Android, Chrome paints the system bar under the page from the manifest's one `theme_color`, which was the light paper colour, so a dark Cadence had a light strip under its tabs. A page can't reach that bar at run time (the `theme-color` meta tag only colours the top bar). `color_scheme_dark` (in the manifest standard since April 2026) lets a browser that supports it use the dark colour when the phone is in dark mode.
- **Try it:** put the phone in dark mode, open the installed Cadence a day later (Chrome updates an installed app's manifest on its own schedule) and look under the tabs.

## 101. The map comes before the notes about it
- **What changed:** "Check on your roads" now stands under the star map and the timeline instead of above them.
- **Where:** `StarMap` in `app/src/ui/roadmap-map.tsx`.
- **Why:** with two or three checks the card pushed the sky below the fold, so the first look at the Roadmap was a list of warnings, not the map. Everything in the card is the same, only lower.
- **Try it:** open the Roadmap on a laptop with three goals. What is the first thing you see, and is it the thing the page is named for?
