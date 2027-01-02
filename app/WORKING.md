# Working on Cadence together

More than one session edits this app, sometimes in the same hour. The app that students get is the sum of all of it, so nobody's work may replace anybody else's. Read this before the first edit.

1. `git pull --rebase` before you start and right before you push. Never force-push, never copy a whole older file over a newer one. If two edits touch one line, keep what both of them do.
2. A new part of the app gets files of its own and is hooked into the shared ones (`src/ui/app.tsx`, `src/ui/parts.tsx`, `src/styles.css`) with as few lines as possible. Commit small.
3. `npx tsc --noEmit && npx vitest run && npx vite build` before every push. Pushing to `main` publishes the app.
4. This repository is public: no names, addresses, account emails, keys or private plans, in code, tests or commit messages.

| Place                            | What it holds                                                                                                                                                  |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/model/`                     | All rules, as pure functions without a screen: the planner, reading typed lines, steps, quizzes, the running hour. `parts/` holds the rules of single sections |
| `src/data/`                      | What is stored, merged, undone and sent; `session.ts` and `parts.ts` are the doors the screens use                                                             |
| `src/content/`, `public/checks/` | Syllabi, practice tracks, questions                                                                                                                            |
| `src/ui/`                        | The screens. `wheel`, `stage`, `hour`, `mini`, `book` and `parts` are Today; `round`, `dials`, `kit` are shared                                                |

What must stay, whatever is redrawn: one student action is one change with an undo; steps can be added, renamed, moved and removed, and count; time never closes a task, only what was shown or the student's own word, and the two are never mixed up; nothing is said that the data doesn't hold; everything works offline and without an account; light and dark, laptop and phone, are equally finished.

## How it should look and feel

Decided by Prince on 26 December 2026, after he put it beside his old Cadence: calm, professional, with depth, and nothing of a game. The colours take the first Cadence as their reference, not as a copy: greys with only a breath of warmth, and the warmth in the amber alone (the note above `:root` in `styles.css` says what was changed and why).

- On Today the wheel has no frame. It rises out of the page, its arms run under the column and under the day, and its foot fades into the ground.
- The wheel is the only round thing: on Today, in the running clock and on the first page. Everything else is a row, a bar or a timeline. `dials.tsx` takes a place in degrees and draws it on a straight line, so a part still describes itself once.
- Three layers, always told apart: the ground, the column and the panels on it, and what is raised on a panel (`--ground`, `--frame`, `--card`, `--raise`, with `--line`, `--sheen` and `--lift`). On a laptop (`DESK`, 1120 px) the column on the left never moves; it folds while the large clock runs.
- A row says what it is, what it belongs to, and why it stands there.
- Sizes come from `--t1` to `--t9` and weights from 400, 500, 600, 700 (`tests/type.test.ts`). Fraunces is for titles and large numbers, Inter for everything else, and nothing is set in capitals. Amber is the only accent: what is now, and what can be tapped. The other colours belong to subjects and to what is known.
- Scrolling belongs to the page. The wheel turns by dragging it, by its arrows and by the keys, never by a plain vertical scroll; a sideways touchpad swipe, or Shift + scroll with a mouse, turns it.
- The first page (`welcome.tsx`, also at `#about`) promises nothing that isn't there, and names no price before one is decided.

## The star map and the timeline (Roadmap)

The star map and the timeline are one page (`StarMap` in `ui/roadmap-map.tsx`): the same filters, areas, checks, panel (laptop) and list (phone); only the drawing in the middle differs. A change to what stands around it belongs there, not in a drawing. The areas of the map and their paths come from `content/catalog.json`, which is loaded late; after changing it run `npm run catalog`, which writes the small `content/catalog-index.ts`. A new area also needs its words in `model/parts/domains.ts`.

`model/parts/stars.ts` joins goals, milestones and ladder steps by what has to come first. The student's own choice lives in `pq` (a list of ids) on that item; without it the order is worked out. A ladder step that is also a milestone is one star. The star map is a night sky in both looks: `model/parts/sky.ts` gives every road its own constellation, with no name over another (tests hold this), and `ui/roadmap-sky.tsx` draws it, with pan and zoom from `ui/roadmap-zoom.ts`. The timeline is a lane per road along a month axis on a wide screen and a list by month on a phone (`model/parts/timeline.ts`, `ui/roadmap-time.tsx`). One hover card (`ui/roadmap-card.tsx`) serves both; a tap shows the whole of it (`About`). `scripts/roadmap-wrap.py` checks very long names in a browser.

Tasks are placed by `sorting()` in `model/parts/sort.ts`. A sure one is placed without asking and **nothing is written**: every screen of the Roadmap reads `roadWorld` from `data/road.ts`, not `world`. The student's `way` or `nw` always wins, only unsure ones are asked ("N to check"), and only the student's tick (`fin`) lets a task finish a step.

"Explain this step" and "Where this comes from" are in `model/parts/explain.ts` and `ui/roadmap-explain.tsx`: they say only what the catalog and its sources hold, a new ready road needs its paths in `AIM_PATHS` or it says "No source yet", and an AI's explanation is kept in `ex` and changes nothing else.

A map for somebody new comes from three places: their exams, the seven ready roads worked out with their own dates (`seeds` in `data/road.ts`, dashed, stored nowhere until taken), and `model/parts/grow.ts`, which turns a goal in plain words into five joined steps without any AI. A connected AI can draw a better one with the `road` change in `model/ops.ts`.

Where a road will not get the student there, `model/parts/verdicts.ts` says so (pace in `pace.ts`), on the map and in one line of the Briefing. A fact in a check carries its source and the day it was checked; a check without one says it is the student's own data, and no fix happens without a tap.

## The phone

A phone (below 760 px) is not the laptop page made narrow. `ui/phone.tsx` and `ui/phone.css` hold what is different:

- One thumb zone. Idle, there is no dock: only on Today, once the wheel's Start has scrolled away, a slim strip with the next step and Start. While a session runs, one row (time and name, Done, Stop, Park) sits on the tabs on every page, and the tabs keep to their signs. On a phone the clock page has no Done or Stop of its own: the dock's are the only ones. It does all that the small clock of a wider screen does; whatever is added to one belongs in the other.
- One part at a time. `PageSwitch` stands under the title and stays there; each page lists its parts (`partOf`, `showPart`). A laptop shows the same parts beside each other.
- The page's title is in the bar. The bar has no slab, slides away as a page is read on and returns as it is scrolled back (`model/bars.ts`, `ui/phonebars.ts`, body classes `head-away` and `read-on`; `--tabs-h` says how tall the tabs stand). A second tap on the open tab leads to its beginning. Each tab is found where it was left. Pages change at once: a cross-fade of two pages reads as a fault on a small screen.
- A tap may close a sheet and open a page. `closeSheet` steps back in the history only when nothing else was opened, so pages may be opened right after it. Test such taps with real taps, not by setting the address.
- A part of Today or a page of the Roadmap that is open has the whole phone, and the phone's back button closes it (`innerPage`).
- The wheel does not turn into the clock here. It goes, and the clock comes.
- Columns of dates and numbers do not grow with the phone's letters; text to be read does. Check every change at 320, 360 and 412 px, and with letters at 130 %.
- Every rule in `phone.css` begins with `.app.ph`, because pages load their own styles later.

## Why a task moved

The planner returns reasons as data, never prose: `Row.cause` and `Row.slot`, and `model/movedwhy.ts` turns them, with the plan, into ids such as `busy`, `full`, `next-in`. The words are made in `ui/moved.tsx`. A rule the student sets on a task or topic is one string in `rl` (`model/taskrules.ts`: `after:`, `on:`, `before:`, `with:`, `not:`), so it syncs like any field, and the planner obeys it on every replanning. A new kind of rule needs its reading, its check in the planner, its reason and its words, and a case in `tests/movedwhy.test.ts`.

## Practice results

A result is asked once, in Today: when a problem's session ends (Done or Stop) or when its row is ticked. `mark` (`data/practice.ts`) and `end` (`data/session.ts`) are the only writers outside the AI bridge, and `model/parts/answers.ts` reads the answer the same way for every screen. Practice and the Log show it; they don't ask again. Practice's own answers are for "Change" and for work done outside Cadence, behind that label. Minutes come only from a clock or from what the student types.

## The student's own AI

- An AI proposes and the student applies. The way without a key comes first: the address `#text` shows the plan, `#ai=` with percent-encoded JSON opens the proposed changes for review (`ui/address.ts`, `openProposal`). Never apply anything from an address by itself.
- The key (`bridge`) is only for programs a student runs. No text of the app may ask to paste it into a chat.
- An AI's answer to a doubt is kept in `h`, never in `a`, and doesn't settle it.
- `moved` in `data/plan.ts` is live. What was told, and read, is kept on the device (`told`).
- `LESSONS.md` gets a short lesson for each change worth learning from.

## The laptop companion and the direct AI path

`companion/` (beside `app/`) holds the program for the student's own computer, the `/coach` skill, the prompts of the scheduled jobs and `cadence_ai.py`. `companion/AI.md` describes the direct path: ops go into the same inbox and through the same `readOps`, and show with Undo. A new op goes into `model/ops.ts` and into `OPS` in `cadence_ai.py`; `tests/companion.test.ts` fails if the names differ. The app's side of the local link is `data/companion.ts` (words in `model/companion.ts`); the app never waits for it and reaches for it only after the student pressed Connect. The public sources of the Briefing are `model/sources.ts` and `data/sources.ts`; a new host also needs its line in `connect-src` (`vite.config.ts`). Python tests: `cd companion && python3 -m unittest discover -s tests`. They don't run in CI.

A new answer to "What is this?" goes into `ANSWERS` (`model/companion.ts`) and `AS` (`cadcomp/link.py`); if an older companion would drop it, it also goes into the version gate beside it. `cadcomp/find.py` looks for code folders and repositories; what it finds stays between that computer's `config.json` and the page opened on it.

The script's copy of the plan is sealed (lesson 100): `data/bridge.ts` holds the derivation, the seal and the move from the old plain copy, and `data/cloud.ts` only gives it Firestore. The seal is written twice (`bridge.ts` and `cadence_ai.py`); `companion/tests/seal_vectors.json`, made with Node's WebCrypto, is read by both test suites. The old copy is removed only by the student's button (`removeOld`), never on the script's signal; the rules' `plain()` can be dropped once no student has one.

## The living sky

Under `:root[data-look='living']` the page has no ground of its own: `ui/sky.tsx` draws the hour's sky (rules and colours in `model/sky.ts`, never animated on its own) and large surfaces are glass: a see-through fill and a bright edge. Plain (`me.look`, `model/look.ts`) is the look without it, so anything new must read well both ways. Only the strips that the page scrolls under (tabs, bar, switches) get `backdrop-filter`: over the sky alone a blur shows nothing and costs the most. A device with four cores or 4 GB or less has none (`data-lite`, set in `public/theme.js`). While the wheel is away from now the sky shows the hour under the needle (`preview` in `wheel.tsx`); what moves with the wheel draws itself from `eachFrame`, with `transform` and `opacity` only. Frame times are in `PERF.md`. Ink on a filled mark is `var(--paper)`, not `var(--card)`. A colour for words that may stand on the sky goes through `tests/sky.test.ts`. A new animation needs an opacity-only twin in the reduced-motion block at the end of `styles.css`, and a new movement by script has to check for it.

On a laptop the wheel's middle lists all the task's steps. Beside the day panel (`.desk`) it measures its fixed column and, if they don't fit, keeps the rest behind an "N more" button; opened, the column takes its own height and the stage grows (lesson 102).

On a phone the wheel's middle holds the current task and two buttons; its steps are a card under the wheel, "Steps · N", with two shown (one up to 700 px high) and "Show all". When nothing is left, the middle of the wheel holds the day's close (`model/close.ts`): two rings, tomorrow's first block, one button, and no score. A line that explains is said for a few days and then waits behind "?" (`ui/hint.tsx`). Introductions come one at a time and never over a running countdown; every section and action is there from the first day.

## The dark look

Night ink, not warm black, and one palette for plain and the living sky. Depth is lightness: a nearer surface is lighter, with a faint top edge instead of a shadow. Don't tint a dark surface with amber (it turns brown); a highlight is `--now-low` or `--tint`, both cool. A new colour gets its dark value in the token blocks of `styles.css`, not in a section's file. `--veil` keeps a two-digit alpha (`tests/sky.test.ts` reads it).

## Standing design rule: scrollbars

Every scrollbar in Cadence looks the same: thin, in the theme's ink (`--rim`, `--edge` on hover), with no arrows and no grey track. One rule in `src/styles.css` does this for the whole app. Areas you pan by dragging show their bar only while the pointer is on them. Never add `scrollbar-width` or `scrollbar-color` in a section's own CSS; if an area needs its bar hidden, add it to the pan-area list in `styles.css`. Check every new screen in a real Chrome, where headless runs hide scrollbars.

## The companion's panel

`#companion` (`ui/buddy.tsx`) stands without the app's bar or column, and its `document.title` must stay exactly "Cadence companion": the laptop finds its open window by it. What the companion says and hears is in `companion/cadcomp/buddy.py`; the app only draws it (`say` in `data/companion.ts`) and hides it for a companion older than 1.2.0 (`talks`).
