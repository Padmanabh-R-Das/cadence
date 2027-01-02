# The four scheduled jobs

Each file is the whole prompt of one job. They read with `cadence_ai.py read` and change with `cadence_ai.py write`:
no browser tab, no link and no Apply. Before installing them:

1. Put `cadence_ai.py` and `AI.md` in the folder the jobs work in ("Cadence jobs"), beside RULES.md and FACTS.md.
2. Save the key there: `python cadence_ai.py --key-file .cadence-key login`.
3. The job's computer must reach `firestore.googleapis.com` (add it to the allowed addresses if there is such a list).
4. In RULES.md, replace "READ THE PLAN" and "CHANGE THE PLAN" with the shared part below (the prompts carry it too).
   Outboxes and the single "#ai=" link are no longer used.

The plan the jobs read is a sealed copy (see AI.md). If Cadence says the script still reads the old one, replace
`cadence_ai.py` in this folder and in `$HOME/Cadence/companion/` at the same time: the first new one to read removes the
old copy.
