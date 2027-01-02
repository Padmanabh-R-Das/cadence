// Where a road will not get the student there, said plainly, with what would. Each rule reads the student's own data, or a fact
// checked against the page named beside it; nothing is changed until the student taps the fix.

import { CATALOG_INDEX } from '../../content/catalog-index';
import type { Catalog } from '../../content/catalog';
import { addDays, gap, isDate, shortDate } from '../dates';
import type { World } from '../../model/types';
import { areaName, domainOf } from './domains';
import { forecast, oneDecimal, stepsOf } from './pace';
import { worked } from './log';
import { act, nothing, readKey, type Act } from './shared';
import type { Star } from './stars';
import type { Goal, Parts } from './types';

export interface Src { t: string; url: string; org: string; checked: string }
export interface Fix {
  label: string;
  kind: 'path' | 'move' | 'link';
  area?: string;
  path?: string;
  step?: string;
  to?: string;
  /** path: its steps end before this day */
  before?: string;
  /** path: the last step that belongs before that day; later ones are not offered */
  last?: string;
}
export interface Verdict {
  /** "rule|goalId" */
  id: string;
  goal: string | null;
  level: 'off' | 'risk';
  say: string;
  /** the same in one short line, for the card over the map; `say` and the reasons are behind "Explain" */
  claim: string;
  why: string;
  lead: string;
  src: Src | null;
  /** further sources that the lead or the why rests on */
  more?: Src[];
  /** the catalog path whose sources stand behind it, as "areaId/pathId" */
  from?: string;
  fix: Fix | null;
}
interface Ctx {
  w: World;
  parts: Parts;
  stars: Star[];
  today: string;
  catalog?: Catalog;
}
type Rule = (g: Goal, steps: Star[], c: Ctx) => Verdict | null;

const day = (d: string) => `${shortDate(d)} ${d.slice(0, 4)}`;
const areaOfStep = (s: Star, c: Ctx) =>
  domainOf(s, c.parts.goals.find((g) => g.id === s.g)?.n || c.parts.ladders.find((l) => l.id === s.g)?.n || '');
const byDate = (a: Star, b: Star) => (a.by || '9').localeCompare(b.by || '9') || a.id.localeCompare(b.id);
const nextOpen = (steps: Star[]) => steps.filter((s) => s.is !== 'done').sort(byDate)[0];
const pathFix = (area: string, path: string): Fix => {
  const p = CATALOG_INDEX.find((a) => a.id === area)?.paths.find((x) => x.id === path);
  return { label: `Add the “${p?.n || areaName(area)}” road`, kind: 'path', area, path };
};

/** 1. A step dated after the goal it leads to. */
export const stepAfterGoal: Rule = (g, steps, { today }) => {
  const by = isDate(g.by) ? g.by : null,
    late = by ? steps.filter((s) => s.is !== 'done' && s.by && s.by > by).sort(byDate) : [];
  if (!late.length) return null;
  const s = late[0],
    to = addDays(by!, -1);
  return {
    id: `after|${g.id}`,
    goal: g.id,
    level: 'off',
    say: `This won't get you to “${g.n}” in time, because “${s.n}” is dated after it.`,
    claim: `“${g.n}”: a step is dated after it`,
    why: `The goal's date is ${day(by!)}; this step's is ${day(s.by!)}${late.length > 1 ? `, and other steps stand after it too` : ''}.`,
    lead: to > today ? `“${s.n}” has to be done by ${day(to)}, or the goal needs a later date.` : 'Give the goal a later date, or let the step go.',
    src: null,
    fix: to > today ? { label: `Move it to ${day(to)}`, kind: 'move', step: s.id, to } : null,
  };
};

/** 2. The pace so far arrives more than two weeks late. */
export const tooSlow: Rule = (g, _steps, { stars, today }) => {
  const f = forecast(g, stars, today);
  if (!f.rate || f.late <= 14) return null;
  const rate = oneDecimal(f.rate);
  return {
    id: `slow|${g.id}`,
    goal: g.id,
    level: 'risk',
    say: `At your pace you won't reach “${g.n}” by ${day(g.by!)}.`,
    claim: `“${g.n}”: too slow at this pace`,
    why: `From your own last six weeks: ${f.basis}`,
    lead: `Cut or merge steps, or give this goal more time each week: at ${rate} ${rate === 1 ? 'step' : 'steps'} a week you need ${Math.ceil(f.late / 7)} more weeks.`,
    src: null,
    fix: null,
  };
};

/** 3. Steps whose day has passed, two or more under one goal. */
export const pilingUp: Rule = (g, steps, { today }) => {
  const missed = steps.filter((s) => s.is !== 'done' && (s.is === 'missed' || (!!s.by && s.by < today))).sort(byDate);
  if (missed.length < 2) return null;
  return {
    id: `missed|${g.id}`,
    goal: g.id,
    level: 'risk',
    say: `This won't get you to “${g.n}” while steps keep passing their date.`,
    claim: `“${g.n}”: steps keep passing their date`,
    why: `${missed.length} steps on this road are past their date. From your own plan.`,
    lead: `Give each a new day or let it go, starting with “${missed[0].n}”.`,
    src: null,
    fix: null,
  };
};

/** Minutes of the last four weeks by area. Only work that can belong to a road: semester course subjects are degree work. */
export function minutesByArea(c: Ctx): Map<string, number> {
  const since = addDays(c.today, -27),
    out = new Map<string, number>();
  for (const x of worked(c.w)) {
    if (x.d < since || x.d > c.today || !(x.m > 0)) continue;
    const k = readKey(x.key);
    let area = '';
    if (k.kind === 'code' || k.kind === 'again') area = 'algo';
    else if (k.kind === 'task') {
      const t = c.w.tasks.find((y) => y.id === k.ids[0]),
        on = t?.way ? c.stars.find((s) => s.id === t.way) : undefined,
        sub = c.w.subs.find((s) => s.id === (t?.s ?? x.s));
      if (on) area = areaOfStep(on, c);
      else if (!sub || sub.kd === 'side') area = domainOf({ n: `${t?.n || x.n} ${sub?.n || ''}` });
    }
    if (area && area !== 'other') out.set(area, (out.get(area) || 0) + x.m);
  }
  return out;
}
/** 4. The hours go to areas that no goal needs. */
export const timeElsewhere: Rule = (g, steps, c) => {
  const areas = (l: Star[]) => new Set(l.map((s) => areaOfStep(s, c)).filter((a) => a !== 'other')),
    mine = areas(steps),
    next = nextOpen(steps);
  if (!mine.size || !next) return null;
  const used = areas(c.parts.goals.filter((x) => !x.done).flatMap((x) => stepsOf(x, c.stars))),
    m = [...minutesByArea(c)].sort((a, b) => b[1] - a[1]),
    sum = (l: [string, number][]) => l.reduce((n, x) => n + x[1], 0),
    total = sum(m),
    idle = m.filter(([a]) => !used.has(a));
  if (total < 600 || sum(m.filter(([a]) => mine.has(a))) >= 0.2 * total || sum(idle) < 0.6 * total) return null;
  return {
    id: `elsewhere|${g.id}`,
    goal: g.id,
    level: 'off',
    say: `Most of your time (${areaName(idle[0][0])}) is going to areas none of your goals need. It won't move “${g.n}”.`,
    claim: `“${g.n}”: your time goes elsewhere`,
    why: `From the minutes you logged in the last four weeks. Less than a fifth went to ${[...mine].map(areaName).join(', ')}.`,
    lead: `The next step of this road: “${next.n}”.`,
    src: null,
    fix: null,
  };
};

/** The catalog path whose words fit the goal best, in the goal's own area. */
export function bestPath(goal: string): { area: string; path: string } | null {
  const a = CATALOG_INDEX.find((x) => x.id === domainOf({ n: goal }));
  if (!a) return null;
  const words = (t: string) => new Set((t.toLowerCase().match(/[a-z]{3,}/g) || []).map((w) => w.replace(/s$/, ''))),
    mine = words(goal),
    score = (p: { n: string; for: string }) => [...words(`${p.n} ${p.for}`)].filter((w) => mine.has(w)).length,
    best = [...a.paths].sort((x, y) => score(y) - score(x))[0];
  return best ? { area: a.id, path: best.id } : null;
}
/** 5. A goal that nothing leads to. */
export const noSteps: Rule = (g, steps) => {
  if (steps.length) return null;
  const p = bestPath(g.n);
  return {
    id: `empty|${g.id}`,
    goal: g.id,
    level: 'off',
    say: `This won't get you to “${g.n}”, because no step leads to it yet.`,
    claim: `“${g.n}”: no step leads to it yet`,
    why: 'A goal is reached by steps with dates, and this one has none.',
    lead: p ? `Start from a ready path in ${areaName(p.area)} and untick what you don't need.` : 'Pick a path from all areas, or add your own steps.',
    src: null,
    fix: p ? pathFix(p.area, p.path) : { label: 'Look through all areas', kind: 'path' },
  };
};

// ── checks for one kind of goal, each with its source (checked against the official pages on 1 January 2027) ──
const GSOC: Src = { t: 'GSoC 2027 timeline', url: 'https://developers.google.com/open-source/gsoc/timeline', org: 'Google', checked: '2027-01-01' };
/** 6a. GSoC: nothing that builds contributions or a proposal before applications close. */
export const gsoc: Rule = (g, steps, { today }) => {
  if (!/gsoc|google summer of code/i.test(g.n)) return null;
  const by = isDate(g.by) ? g.by : null,
    said = Number(g.n.match(/\b20\d\d\b/)?.[0]),
    year = said || (by ? Number(by.slice(0, 4)) : Number(today.slice(0, 4)) + (today.slice(5) > '03-15' ? 1 : 0)),
    close = `${year}-03-15`;
  // a year whose applications have closed can no longer be helped
  if (year < 2027 || today > `${year}-03-30`) return null;
  if (steps.some((s) => /contribut|pull request|\bpr\b|patch|merged|proposal/i.test(s.n) && (s.is === 'done' || (!!s.by && s.by <= close)))) return null;
  return {
    id: `gsoc|${g.id}`,
    goal: g.id,
    level: 'off',
    say: "This won't get you into GSoC: the application closes on 15–30 March and nothing on this road builds contributions or a proposal before then.",
    claim: 'GSoC: this road won’t get you in yet',
    why: `GSoC 2027 contributor applications run 15–30 March 2027 (18:00 UTC); organisations are announced 18 February.${year > 2027 ? ` These dates are from the 2027 timeline and may change for ${year}.` : ''}`,
    lead: 'Contribute to one organisation before February (GSoC advises talking to an organisation before sending pull requests) and write the proposal in early March.',
    src: GSOC,
    from: 'oss/gsoc',
    fix: { ...pathFix('oss', 'gsoc'), ...(today < close ? { before: close, last: 'Write the proposal' } : {}) },
  };
};

/** The pay a goal names, in lakh a year. Null when it names none, or does not say for how long. */
export function readIncome(name: string): { lakh: number; monthly: boolean } | null {
  const n = name.toLowerCase().replace(/(\d),(?=\d)/g, '$1');
  if (!/₹|\brs\.?\s?\d|lakh|\blac|lpa|salary|in hand|per month|a month|ctc/.test(n)) return null;
  const unit = '(lakhs?|lacs?|lpa|crores?|cr\\b|k\\b|l\\b)',
    m = n.match(new RegExp(`(?:₹|\\brs\\.?|\\binr)\\s*(\\d+(?:\\.\\d+)?)\\s*${unit}?`)) ||
      n.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${unit}`)) ||
      n.match(/(\d{4,})()\s*(?=a month|per month|monthly|\/ ?month|in hand|ctc|salary|a year|per year)/);
  if (!m) return null;
  const u = m[2] || '',
    times = /^c/.test(u) ? 1e7 : u === 'k' ? 1e3 : u ? 1e5 : 1,
    rupees = Number(m[1]) * times,
    // "₹5,000 in a month" is a time to do it in, not a salary
    monthly = u !== 'lpa' && /(?<!\b(in|within) )\ba month\b|per month|monthly|\/ ?month|\bp\.?m\b/.test(n),
    yearly = u === 'lpa' || /a year|per year|per annum|yearly|annual|ctc|salary|package/.test(n);
  if (!(rupees > 0) || (!monthly && !(yearly && rupees >= 1e5))) return null;
  return { lakh: Math.round((rupees * (monthly ? 12 : 1)) / 1e3) / 100, monthly };
}
/** NIRF 2026 filings: median CTC in lakh a year, 4-year UG, class of 2024-25, all branches together. */
const MEDIANS: [string, number, string][] = [
  ['IIIT Hyderabad', 34.4, ''], ['IIT Bombay', 20.2, ''], ['IIT Madras', 17.8, ''], ['IIT Dharwad', 13.25, ''], ['IIIT Dharwad', 9.34, ' (166 placed of 254)'],
]; // prettier-ignore
const NIRF: Src = { t: 'NIRF 2026 data, IIIT Dharwad (engineering)', url: 'https://assets.iiitdwd.ac.in/docs/ENGINEERING_INDIAN_INSTITUTE_OF_INFORMATION_TECHNOLOGY__DHARWAD20260428_Engineering.pdf', org: 'IIIT Dharwad / NIRF', checked: '2027-01-01' };
const OPTIVER: Src = { t: 'Optiver Software Engineer Internship (2027 Start), Amsterdam', url: 'https://www.optiver.com/join-us/jobs/technology/amsterdam/software-engineer-internship-2027-start/', org: 'Optiver', checked: '2027-01-01' };
const GOLDMAN: Src = { t: 'Goldman Sachs India 2027 Summer Analyst Program', url: 'https://www.goldmansachs.com/careers/students/programs-and-internships/india/summer-analyst-program', org: 'Goldman Sachs', checked: '2027-01-01' };
/** 6b. A pay that most institutes' median does not reach. */
export const income: Rule = (g, steps, c) => {
  const x = readIncome(g.n);
  // a road with quant steps no longer rests on a usual placement alone
  if (!x || steps.some((s) => areaOfStep(s, c) === 'quant')) return null;
  const above = MEDIANS.filter((m) => m[1] >= x.lakh);
  if (above.length >= MEDIANS.length / 2) return null;
  return {
    id: `income|${g.id}`,
    goal: g.id,
    level: 'risk',
    say: `A usual placement alone is unlikely to reach this: ₹${x.lakh} lakh a year is above the median of every institute listed${above.length ? ` except ${above.map((m) => m[0]).join(' and ')}` : ''}.`,
    claim: `₹${x.lakh} lakh: a usual placement may fall short`,
    why: `${x.monthly ? `In hand is lower than CTC, so this needs a CTC of more than ₹${x.lakh} lakh a year. ` : ''}Median CTC a year, all branches, class of 2024-25, from each institute's own NIRF 2026 filing: ${MEDIANS.map(([n, v, note]) => `${n} ₹${v} lakh${note}`).join('; ')}.`,
    lead: "Roads with documented entry routes to higher-paying roles: quant firms (Optiver takes India-based students through the July–August placement-office internship season) and the Goldman Sachs India Summer Analyst programme (applications opened 1 July 2026). Cadence has no source on which road pays most, so it doesn't claim one.",
    src: NIRF,
    more: [OPTIVER, GOLDMAN],
    from: 'career/placement',
    fix: pathFix('quant', 'dev'),
  };
};

/** 6c. An internship or job without the part that interviews test. */
export const interviews: Rule = (g, steps, c) => {
  if (!/\b(interns?|internships?|placements?|placed|jobs?|sde|software engineer)\b/i.test(g.n) || steps.some((s) => areaOfStep(s, c) === 'algo')) return null;
  const first = CATALOG_INDEX.find((a) => a.id === 'algo')?.paths.find((p) => p.id === 'dsa')?.first || [];
  return {
    id: `dsa|${g.id}`,
    goal: g.id,
    level: 'off',
    say: 'Coding interviews for internships test data structures and algorithms, and nothing on this road prepares for them.',
    claim: `“${g.n}”: no interview practice yet`,
    why: `No step under “${g.n}” is in data structures and algorithms.`,
    lead: `The “DSA for interviews” road, which begins: ${first.map((x) => x[0].toLowerCase()).join('; ')}.`,
    src: c.catalog?.areas.find((a) => a.id === 'algo')?.paths.find((p) => p.id === 'dsa')?.now?.sources[0] || null,
    from: 'algo/dsa',
    fix: pathFix('algo', 'dsa'),
  };
};

// in the order in which they matter: what is most certainly wrong first
const RULES = [gsoc, stepAfterGoal, interviews, noSteps, timeElsewhere, tooSlow, pilingUp, income];
const QUIET = 14;
const quiet = (g: Goal, id: string, today: string) =>
  (g.vz || []).some((x) => x.startsWith(`${id}|`) && gap(x.slice(id.length + 1), today) < QUIET);

export function verdicts(w: World, parts: Parts, stars: Star[], today: string, catalog?: Catalog): Verdict[] {
  const c: Ctx = { w, parts, stars, today, catalog },
    out: Verdict[] = [];
  for (const g of parts.goals) {
    if (g.done) continue;
    const steps = stepsOf(g, stars),
      mine: Verdict[] = [];
    for (const rule of RULES) {
      // a check made for this kind of goal already says that steps are missing, and says more
      if (rule === noSteps && mine.length) continue;
      if (rule === noSteps && (gsoc(g, steps, c) || interviews(g, steps, c) || income(g, steps, c))) continue;
      const v = rule(g, steps, c);
      if (v) mine.push(v);
    }
    out.push(...mine.filter((v) => !quiet(g, v.id, today)));
  }
  // "off" before "risk"; the sort is stable, so goals keep their order
  return out.sort((a, b) => +(a.level === 'risk') - +(b.level === 'risk'));
}
/** "Not now": quiet for two weeks, then back if it is still true. */
export function notNow(v: Verdict, parts: Parts, today: string): Act {
  const g = parts.goals.find((x) => x.id === v.goal);
  if (!g) return nothing;
  const rest = (g.vz || []).filter((x) => !x.startsWith(`${v.id}|`));
  return act([{ b: 'setup', id: g.id, f: { vz: [...rest, `${v.id}|${today}`] } }], `Hidden for two weeks: a check on ${g.n}`);
}
