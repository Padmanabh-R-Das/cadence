# Cadence

The day planner for CSE, AI and IT students in college: semester subjects, coding practice, projects, internships and GATE, fitted into the hours you really have. Open it at https://padmanabh-r-das.github.io/cadence/

- **Set up in about two minutes.** It asks your branch and year, your subjects, your hours, your goals and what usually gets in the way, and builds the plan from that.
- **Works with any AI.** There are no API keys. When the planner needs an AI, it writes the question; you paste it into Gemini, ChatGPT, Claude or any other, and bring the answer back.
- **Private.** No account, no server and no tracking. Everything you type stays in your browser. Save a backup file once a week from Settings.
- **Works offline** and installs as an app on Android, iPhone, Windows, Mac and Linux: press Install the app, or use the browser menu.

Plain HTML and JavaScript with no build step: serve the folder as it is. `data/contests.json` is a public calendar of programming contests, refreshed every 6 hours by `scripts/fetch-contests.mjs`.

React is included under the MIT License (`vendor/LICENSE`). Inter, JetBrains Mono and Fraunces are under the SIL Open Font License (`fonts/OFL.txt`).
