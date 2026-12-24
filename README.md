# Cadence

Know what to study today. Miss a day, and Cadence re-plans the rest.

A study planner for students of computer science, AI, data science and IT, at **https://cadence-today.web.app**. It installs on a phone and a laptop, works without a connection, and keeps the same plan on every device once you sign in.

## How it is built

The app is in `app/`. The rest of this repository serves the first version's old address: a page that sends people to the new one with their plan, and the contest calendar, refreshed every six hours.

| Folder | What it holds |
| --- | --- |
| `app/src/model` | The planner and everything that can be worked out without a screen or a database. `planner.ts` is one pure function: the same facts always give the same plan. |
| `app/src/data` | The student's data. `store.ts` changes it, `local.ts` keeps it on the device, `cloud.ts` signs in and syncs. |
| `app/src/ui` | The screens. One file for each tab, one for each menu page in `menu/`. |
| `app/src/content` | Subjects, branches and the order of coding problems. |
| `app/firestore.rules` | Who may read and write what. This is what protects the data. |
| `app/tests` | The planner on 1,500 random students, the one-line reader, undo and merging, and the database rules. |

A plan is a set of small flat items in a few documents: `setup`, `study`, `tasks`, `events`, `practice` and one `log` for each month. Every change is applied on the device first and sent later, field by field, inside a transaction that looks at the server's version. Two devices can edit the same plan offline and both changes survive.

## Working on it

```
cd app
npm ci
npm run dev          # the app, against the real accounts
npm test             # planner, reader, store
npm run test:rules   # database rules, needs Java 21
npm run build
```

Set `VITE_EMULATOR=1` to run against a local copy of the accounts and the database (`npm run emulators`).

A push to `main` tests, builds and publishes everything, the database rules included.

## Known limits

- It runs on Firebase's free plan: 50,000 reads and 20,000 writes a day, and no server backups. Someone who wanted to could use up the reads for a day.
- Reminders go through the student's own calendar. Cadence can't ring a phone by itself yet.

## Credits

Typefaces: Anek Latin and Bitter, SIL Open Font License (`app/public/fonts`). The problem order follows Striver's public A2Z sheet; Cadence only links to the problems and is not connected to take U forward.

The code is public so that anyone can check what it does with their data. All rights reserved.
