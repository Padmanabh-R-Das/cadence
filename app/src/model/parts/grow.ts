// A goal in the student's own words becomes a small star map: dated steps, each with what has to come before it. Nothing here is certain about
// the student's life, so every step is a plain yes or a number, and each can be renamed, moved or removed afterwards.

import { addDays, gap, isDate } from '../dates';
import type { Change } from '../types';
import { act, nothing, words, type Act } from './shared';

export interface Step {
  n: string;
  /** when, as a share of the time until the goal */
  at: number;
  /** what comes first, as places in the list. Nothing: the step before it. */
  needs?: number[];
  /** a rating to reach */
  to?: number;
  un?: string;
}
export interface Grown {
  n: string;
  by: string;
  /** a ready road that fits these words better than a small one would */
  aim: string | null;
  steps: Step[];
}
const AIM: [RegExp, string][] = [
  [/\bintern(ship)?s?\b/i, 'internship'],
  [/\b(placements?|placed|a job|sde|software engineer|lpa|package)\b/i, 'placement'],
  [/\bgate\b/i, 'gate'],
  [/\b(masters?|m\.?s\.? (in|abroad)|gre|higher stud(y|ies)|mtech|m\.tech|phd)\b/i, 'higher'],
  [/\b(research|publish|paper)\b/i, 'research'],
  [/\b(gsoc|open.?source|hacktoberfest)\b/i, 'open'],
  [/\b(start.?up|saas|my own (product|app|company))\b/i, 'product'],
];
const s = (n: string, at: number, needs?: number[]): Step => ({ n, at, ...(needs ? { needs } : {}) });
const KINDS: [RegExp, (thing: string) => Step[]][] = [
  [
    /\b(cgpa|sgpa|gpa|marks|percent|topper|rank)\b|%/i,
    () => [
      s('Every exam of this semester has its date in Cadence', 0.06),
      s('Each subject studied up to today’s class', 0.25),
      s('Mid-sem papers solved again where marks were lost', 0.5),
      s('One old paper in each subject, by the clock', 0.75, [1]),
      s('Weak topics from those papers studied again', 0.9, [2, 3]),
    ],
  ],
  [
    /\b(exam|test|cat|gmat|ielts|toefl|upsc|ssc|olympiad|certificat\w*|entrance|quiz)\b/i,
    () => [
      s('The date, the syllabus and the pattern written down', 0.05),
      s('Every topic seen once', 0.45),
      s('First full paper, by the clock', 0.5, [0]),
      s('Weak topics from that paper studied again', 0.72, [1, 2]),
      s('Three more full papers', 0.93),
    ],
  ],
  [
    /\b(earn\w*|income|money|freelanc\w*|client|paid|₹|rupees?|lakh|salary)\b|₹/i,
    () => [
      s('One thing I can do for others, in one sentence', 0.06),
      s('A sample of it that anyone can open', 0.3),
      s('Ten people asked who may need it', 0.4, [0]),
      s('First work done for someone, with their word on it', 0.65, [1, 2]),
      s('First payment received', 0.85),
    ],
  ],
  [
    /\b(build|make|create|write|launch|ship|website|app|project|portfolio|game|book|blog)\b/i,
    () => [
      s('One page: what it does, and for whom', 0.07),
      s('The smallest version that works', 0.35),
      s('Used by three other people', 0.55),
      s('What they said is put right', 0.75),
      s('Online, with a link and a short text', 0.92),
    ],
  ],
  [
    /\b(learn|master|study|understand|fluent|good at|speak|know)\b/i,
    (x) => [
      s('One course or book chosen, and its first part done', 0.1),
      s(`Half of it done, with its exercises`, 0.45),
      s(`One small thing made with ${x || 'it'}`, 0.6),
      s('The course done to its end', 0.85, [1]),
      s(`${x ? x[0].toUpperCase() + x.slice(1) : 'It'} explained to someone without notes`, 0.95, [2, 3]),
    ],
  ],
];
const PLAIN = [
  s('What “done” means, in one sentence', 0.04),
  s('One person asked who has done it', 0.12, []),
  s('The first small part finished', 0.35, [0, 1]),
  s('Half of it done, and looked at again', 0.6),
  s('The last part finished', 0.92),
];
const MONTH = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const p2 = (n: number) => String(n).padStart(2, '0');
/** "by June 2027", "by 30 April", "in 6 months", "2027-06-01". What it was written with is taken out of the name. */
export function whenOf(text: string, today: string): { by: string | null; rest: string } {
  const cut = (m: RegExpMatchArray, by: string) =>
    isDate(by) && by > today
      ? { by, rest: (text.slice(0, m.index) + ' ' + text.slice(m.index! + m[0].length)).replace(/\s+/g, ' ').trim() }
      : null;
  let m = text.match(/\b(?:by|before|until|on)?\s*(20\d\d-\d\d-\d\d)\b/i);
  if (m) return cut(m, m[1]) || { by: null, rest: text };
  m = text.match(/\b(?:with)?in\s+(\d{1,3}|a|one|two|three|six)\s+(day|week|month|year)s?\b/i);
  if (m) {
    const n = { a: 1, one: 1, two: 2, three: 3, six: 6 }[m[1].toLowerCase()] ?? Number(m[1]),
      d = { day: 1, week: 7, month: 30, year: 365 }[m[2].toLowerCase() as 'day']!;
    return cut(m, addDays(today, n * d)) || { by: null, rest: text };
  }
  m = text.match(/\b(?:by|before|until|in)\s+(?:the end of\s+)?(?:(\d{1,2})(?:st|nd|rd|th)?\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+(20\d\d))?\b/i); // prettier-ignore
  if (m) {
    const mo = MONTH.indexOf(m[2].toLowerCase()) + 1,
      day = m[1] ? Number(m[1]) : new Date(2027, mo, 0).getDate(),
      y0 = Number(today.slice(0, 4)),
      of = (y: number) => `${y}-${p2(mo)}-${p2(day)}`;
    return cut(m, m[3] ? of(Number(m[3])) : of(y0) > today ? of(y0) : of(y0 + 1)) || { by: null, rest: text };
  }
  m = text.match(/\b(?:by|in|before)\s+(20\d\d)\b/i);
  if (m) return cut(m, `${m[1]}-12-31`) || { by: null, rest: text };
  return { by: null, rest: text };
}
export function grow(text: string, today: string, day?: string | null): Grown | null {
  const w = whenOf(words(text, 140), today),
    n = words(w.rest.replace(/^(i want to|i will|i'd like to|my goal is( to)?|goal:|to)\s+/i, ''), 90);
  if (n.replace(/[^\p{L}\p{N}]/gu, '').length < 3) return null;
  const by = day && isDate(day) && day > today ? day : w.by || addDays(today, 150),
    name = n[0].toUpperCase() + n.slice(1);
  const rate = n.match(/\b(codeforces|leetcode|codechef|atcoder)\b[^\d]*(\d{3,4})\b/i);
  if (rate) {
    const to = Number(rate[2]),
      gapUp = to > 1500 ? 150 : 100,
      site = rate[1][0].toUpperCase() + rate[1].slice(1).toLowerCase();
    const at = (k: number, when: number, needs: number[]): Step => ({ n: `${site} ${to - k * gapUp}`, at: when, needs, to: to - k * gapUp, un: `${site} rating` }); // prettier-ignore
    return {
      n: name,
      by,
      aim: null,
      steps: [
        s(`Three ${site} rounds, each to its end`, 0.12),
        s('After each round, the first missed problem solved alone', 0.3),
        at(3, 0.4, [0]),
        at(2, 0.62, [1, 2]),
        at(1, 0.84, [3]),
      ],
    };
  }
  const aim = AIM.find(([re]) => re.test(n))?.[1] || null,
    thing = n.match(/\b(?:learn|master|study|understand|speak|know|good at)\s+(.{2,40}?)(?:\s+(?:well|deeply|properly|from|for|and)\b.*)?$/i)?.[1] || '', // prettier-ignore
    kind = KINDS.find(([re]) => re.test(n));
  return { n: name, by, aim, steps: kind ? kind[1](thing) : PLAIN };
}
/** Writes the goal and its steps, joined. "id" gives a new id each time. */
export function plant(g: Grown, id: (p: string) => string, today: string, order: number): Act & { goal: string } {
  const goal = id('g'),
    ids = g.steps.map(() => id('m')),
    all = Math.max(1, gap(today, g.by));
  if (!g.n) return { ...nothing, goal };
  const changes: Change[] = [
    { b: 'setup', id: goal, f: { k: 'goal', n: g.n, by: g.by, o: order } },
    ...g.steps.map((x, i): Change => ({
      b: 'setup',
      id: ids[i],
      f: {
        k: 'mile',
        n: words(x.n, 90),
        g: goal,
        src: x.to ? 'typed' : 'yes',
        to: x.to || 1,
        un: x.un || null,
        from: today,
        by: addDays(today, Math.max(1, Math.min(all, Math.round(all * x.at)))),
        pq: (x.needs || (i ? [i - 1] : [])).filter((q) => q >= 0 && q < g.steps.length && q !== i).map((q) => ids[q]),
      },
    })),
  ];
  return { ...act(changes, `${g.n}: a road of ${g.steps.length} steps`), goal };
}
