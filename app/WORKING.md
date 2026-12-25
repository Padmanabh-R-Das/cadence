# Working on Cadence together

More than one session edits this app, sometimes in the same hour. The app that students get is the sum of all of it, so nobody's work may replace anybody else's. Read this before the first edit.

1. `git pull --rebase` before you start and right before you push. Never force-push, never copy a whole older file over a newer one. If two edits touch one line, keep what both of them do.
2. A new part of the app gets files of its own and is hooked into the shared ones (`src/ui/app.tsx`, `src/ui/parts.tsx`, `src/styles.css`) with as few lines as possible. Commit small.
3. `npx tsc --noEmit && npx vitest run && npx vite build` before every push. Pushing to `main` publishes the app.
4. This repository is public: no names, addresses, account emails, keys or private plans, in code, tests or commit messages.

| Place | What it holds |
| --- | --- |
| `src/model/` | All rules, as pure functions without a screen: the planner, reading typed lines, steps, quizzes, the running hour. `parts/` holds the rules of single sections |
| `src/data/` | What is stored, merged, undone and sent; `session.ts` and `parts.ts` are the doors the screens use |
| `src/content/`, `public/checks/` | Syllabi, practice tracks, questions |
| `src/ui/` | The screens. `wheel`, `stage`, `hour`, `mini`, `book` and `parts` are Today; `round`, `dials`, `kit` are shared |

What must stay, whatever is redrawn: one student action is one change with an undo; steps can be added, renamed, moved and removed, and count; time never closes a task, only what was shown or the student's own word, and the two are never mixed up; nothing is said that the data doesn't hold; everything works offline and without an account; light and dark, laptop and phone, are equally finished.
