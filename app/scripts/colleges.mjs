// Turns the researched syllabi (one large JSON a college and branch) into the small files the app loads.
// Run: node scripts/colleges.mjs <folder with the researched files>. Files without any subject are left out.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const from = process.argv[2],
  to = new URL('../src/content/colleges/', import.meta.url).pathname;
/** What a student needs to know about each list, in plain words. `joined`: for whom it holds, by the year of joining, for each semester. */
const ABOUT = {
  vtu: { short: 'VTU', scheme: '2025 scheme', joined: { all: [2025, null] } },
  anna: { short: 'Anna University', scheme: 'Regulations 2025', joined: { all: [2025, null] } },
  jntuh: { short: 'JNTU Hyderabad', scheme: 'R25 regulations', joined: { all: [2025, null] } },
  makaut: {
    short: 'MAKAUT',
    scheme: 'first-year list of 2026, second-year list of 2023, later years from the 2018 list',
    joined: { 1: [2026, null], 2: [2026, null], 3: [2023, null], 4: [2023, null], all: [2018, null] },
  },
  iiitdwd: {
    short: 'IIIT Dharwad',
    scheme: 'curriculum of May 2023',
    joined: { all: [2023, 2023] },
    note: 'For students who joined from 2024 on, the college has newer rules but has not published a list for each semester.',
  },
};
/** Official papers that could only be read in part: their last units are missing. */
const HALF = ['CS25C13', 'CS25C14', 'PCC-CS402'];
const clean = (t) =>
  t
    .replace(/\s*\u2014\s*/g, ': ')
    .replace(/\s+/g, ' ')
    .trim();
const unit = (t) =>
  clean(t)
    .replace(/^(unit|module|chapter)\s*[-–]?\s*([ivx]+|\d+)\s*[-–:.]*\s*/i, '')
    .replace(/^[-–:.\s]+/, '');
const index = [];
for (const f of readdirSync(from)
  .filter((x) => x.endsWith('.json'))
  .sort()) {
  const j = JSON.parse(readFileSync(`${from}/${f}`, 'utf8'));
  const sems = Object.entries(j.sems || {}).filter(([, l]) => l.length);
  if (!sems.length) continue;
  const a = ABOUT[j.id];
  if (!a) throw new Error('Write what students need to know about ' + j.id);
  // a subject: name, code, credits, kind (first letter), the general list it matches, its units as [name, "topic|topic"], its choice group, and 1 when units are missing
  const out = {
    src: j.sources.map((s) => [s.title, s.url, s.read]),
    sems: Object.fromEntries(
      sems.map(([n, l]) => [
        n,
        l.map((s) => {
          const row = [
            clean(s.n),
            s.code || '',
            s.credits ?? 0,
            s.kind[0],
            s.match || '',
            s.units.filter((u) => u.topics.length).map((u) => [unit(u.n), u.topics.map(clean).join('|')]),
          ];
          if (s.group || HALF.includes(s.code)) row.push(s.group || '');
          if (HALF.includes(s.code)) row.push(1);
          return row;
        }),
      ]),
    ),
  };
  writeFileSync(`${to}college-${j.id}-${j.branch}.json`, JSON.stringify(out) + '\n');
  let c = index.find((x) => x.id === j.id);
  if (!c)
    index.push(
      (c = {
        id: j.id,
        n: j.name,
        short: a.short,
        also: j.also,
        scheme: a.scheme,
        joined: a.joined,
        ...(a.note ? { note: a.note } : {}),
        branches: {},
      }),
    );
  c.branches[j.branch] = {
    n: j.branch_name,
    sems: sems.map(([n]) => +n),
    topics: sems.filter(([, l]) => l.some((s) => s.units.some((u) => u.topics.length))).map(([n]) => +n),
  };
}
writeFileSync(`${to}list.json`, JSON.stringify(index, null, 1) + '\n');
