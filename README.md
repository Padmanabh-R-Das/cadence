# Cadence

**Open it: https://cadence-today.web.app**

A day planner for students of computer science, AI, data science and IT. It answers one question: what should I study now?

- **The day is a wheel** and you are always at its top. Turn it to look ahead.
- **A missed day costs nothing.** The work is placed again before your exams, and Cadence says early when something no longer fits.
- **Done means shown.** Three short questions after a topic, a repository that Cadence can read, or a problem solved alone. Topics come back before you would forget them.
- **Five questions to begin**, about two minutes. No account is needed.
- **Phone and laptop.** Open the address and choose Install. It works without a connection, and with a Google or GitHub sign-in the plan is the same everywhere.
- **No API key.** Your own AI can change the plan if you want it to, and you see every change first.

## What is where

| Folder | What it holds |
|---|---|
| `app/` | The app: TypeScript, Preact and Vite, with Firebase for accounts. `app/WORKING.md` tells how it is built and what must stay. |
| `companion/` | Optional: a program for your own computer (automatic sessions, steps, screen time), the direct path for your own AI, and the `/coach` skill. `companion/README.md`. |
| `data/contests.json` | A calendar of programming contests, refreshed by a robot every few hours. |
| the other files here | The first version, from before December 2026. `index.html` only sends people to the new address and takes their plan along. |

To run it: `cd app && npm ci && npm run dev`. The tests: `npm test`. Every push to `main` is tested and then published.

Figtree is used under the SIL Open Font License (`app/public/fonts/OFL.txt`).
