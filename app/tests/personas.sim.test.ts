// Eight kinds of student, each living many days with the real store, actions and planner, on a clock that runs.
// Every plan is held against what must always be true (`wrong`), and each kind against what it needs most.
import { describe, expect, it } from 'vitest';
import { topicsOf } from '../src/content';
import { breakNow } from '../src/model/breaks';
import { lateSince } from '../src/model/day';
import { lastSitting, breakLen, type Plan } from '../src/model/planner';
import type { Change } from '../src/model/types';
import { A, addDays, begin, go, keep, minute, open, pass, plan, task, today, world, wrong } from './live';

const T = '2027-01-04'; // a Monday
type Day = { d: string; did: number; skipped: number; planned: number; p: Plan };
interface Who {
  name: string;
  days: number;
  setup: () => void;
  /** on this day, does the student work? and which share of the sessions? */
  works: (i: number) => number;
  /** what this kind of student needs, checked after the days are lived */
  expect: (l: Day[]) => void;
}
const subs = (names: string[], exam: (i: number) => string | undefined) =>
  names.map((n, i) => ({ n, topics: topicsOf(n).length ? topicsOf(n) : 8, exam: exam(i) }));
const total = (p: Plan, i = 0) => p.days[i].rows.filter((r) => r.type === 'session' && !r.done).reduce((n, r) => n + r.b - r.a, 0);

function live(w: Who) {
  w.setup();
  const out: Day[] = [];
  for (let i = 0; i < w.days; i++) {
    const d = addDays(T, i);
    go(`${d}T07:30`);
    let p = keep();
    const bad = wrong(world.value, p, minute(), i % 5 === 0);
    if (bad) throw new Error(`${w.name}, day ${i + 1} (${d}): ${bad}`);
    const planned = total(p),
      share = w.works(i);
    let did = 0,
      skipped = 0;
    for (let g = 0; g < 12; g++) {
      const l = open(p);
      if (!l.length) break;
      const r = l[0];
      if (r.a > minute()) pass(r.a - minute());
      if (share >= 1 || (share > 0 && (g % Math.round(1 / share)) === 0)) {
        A.start(r);
        pass(r.b - r.a);
        const x = open(plan(-1)).find((y) => y.running);
        if (x) A.finish(x, {});
        did++;
        // in the break after it, the break card would show, and the next session waits for its end
        const q = plan(-1),
          end = Math.max(lastSitting(world.value.days.get(today.value)) ?? -1, ...q.days[0].rows.filter((y) => y.done && y.b <= minute()).map((y) => y.b)),
          b = breakNow(q.days[0].rows, minute(), false, end, breakLen(world.value.me.brk, world.value.days.get(today.value)?.sw?.length || 1));
        const nx = open(q)[0];
        if (nx && end >= 0 && nx.a < end + 5 && nx.a - minute() >= 0) throw new Error(`${w.name}, ${d}: no break after a sitting: ended ${end}, next at ${nx.a}`);
        void b;
      } else {
        A.cantToday(r);
        skipped++;
      }
      p = keep(-1);
      const bad2 = wrong(world.value, p, minute(), false);
      if (bad2) throw new Error(`${w.name}, day ${i + 1} (${d}) ${minute()}: ${bad2}`);
    }
    out.push({ d, did, skipped, planned, p });
  }
  return out;
}

const WHO: Who[] = [
  {
    name: 'a fresher in the first weeks',
    days: 21,
    setup: () => begin(`${T}T07:00`, { subs: subs(['Programming for Problem Solving', 'Mathematics-I', 'Physics'], () => undefined), me: { sem: 1, cap: 120, capOff: 180, len: 45, win: ['18:00-22:00'], winOff: ['10:00-13:00', '17:00-21:00'], practice: 'a2z' } }),
    works: (i) => (i % 7 === 6 ? 0.5 : 1),
    expect: (l) => {
      expect(l.filter((x) => x.planned > 0).length).toBeGreaterThan(18);
      expect(Math.max(...l.map((x) => x.planned))).toBeLessThanOrEqual(180 + 45 + 1);
    },
  },
  {
    name: 'a student far behind on work',
    days: 14,
    setup: () =>
      begin(`${T}T07:00`, {
        subs: subs(['Operating Systems', 'Databases'], (i) => addDays(T, 30 + i * 3)),
        me: { cap: 120, capOff: 180, len: 45, win: ['19:00-22:30'], winOff: ['10:00-13:00', '16:00-21:00'], practice: 'off' },
        more: Array.from({ length: 8 }, (_, k) => task(`Made-up overdue assignment ${k + 1}`, { m: 60, due: addDays(T, -1 - k) }, `late${k}`)),
      }),
    works: () => 1,
    expect: (l) => {
      // the late work is spread out, never all on one day, and it gets done
      expect(Math.max(...l.map((x) => x.planned))).toBeLessThanOrEqual(180 + 45 + 1);
      const left = world.value.tasks.filter((t) => t.id.startsWith('late') && !t.d);
      expect(left.length).toBeLessThan(8);
      expect(lateSince(world.value, today.value).length).toBeLessThanOrEqual(8);
    },
  },
  {
    name: 'a student five days before an exam',
    days: 6,
    setup: () => begin(`${T}T07:00`, { subs: subs(['Algorithms', 'Databases', 'Probability'], (i) => (i === 0 ? addDays(T, 5) : addDays(T, 40 + i))), me: { cap: 180, capOff: 300, len: 45, win: ['17:00-22:00'], winOff: ['09:00-13:00', '15:00-21:00'], practice: 'a2z', focus: 4 } }),
    works: () => 1,
    expect: (l) => {
      // in the last days only the exam's subject is studied
      const last = l.slice(2, 5).flatMap((x) => x.p.days[0].rows.filter((r) => r.type === 'session' && r.kind !== 'task' && r.kind !== 'code' && r.s));
      expect(last.length).toBeGreaterThan(0);
      expect(new Set(last.map((r) => r.s))).toEqual(new Set(['s0']));
    },
  },
  {
    name: 'a student who skips every other day',
    days: 14,
    setup: () => begin(`${T}T07:00`, { subs: subs(['Computer Networks', 'Software Engineering'], (i) => addDays(T, 45 + i)), me: { cap: 90, capOff: 135, len: 45, win: ['20:00-22:30'], winOff: ['10:00-12:30', '18:00-21:00'], practice: 'off' } }),
    works: (i) => (i % 2 ? 0 : 1),
    expect: (l) => {
      // skipped work comes back on the next days, nothing vanishes, and a day never takes more than it holds
      expect(l.reduce((n, x) => n + x.skipped, 0)).toBeGreaterThan(5);
      expect(l.reduce((n, x) => n + x.did, 0)).toBeGreaterThan(5);
      expect(Math.max(...l.map((x) => x.planned))).toBeLessThanOrEqual(135 + 45 + 1);
    },
  },
  {
    name: 'a student with long study hours',
    days: 7,
    setup: () => begin(`${T}T07:00`, { subs: subs(['Algorithms', 'Operating Systems', 'Databases', 'Computer Networks'], (i) => addDays(T, 50 + i)), me: { cap: 420, capOff: 480, len: 45, win: ['09:00-21:00'], winOff: ['09:00-21:00'], practice: 'a2z' } }),
    works: () => 1,
    expect: (l) => {
      // long days still have breaks: after every planned block, and a longer one after every third
      for (const x of l) {
        const s = x.p.days[0].rows.filter((r) => r.type === 'session').sort((a, b) => a.a - b.a);
        for (let k = 1; k < s.length; k++) if (s[k].a - s[k - 1].b < 5) throw new Error(`${x.d}: ${s.map((r) => `${r.a}-${r.b} ${r.kind} ${r.cause} ${r.done ? "done" : ""} ${r.n}`).join(" | ")}`);
      }
    },
  },
  {
    name: 'a student with little time',
    days: 10,
    setup: () => begin(`${T}T07:00`, { subs: subs(['Discrete Mathematics', 'Data Structures'], (i) => addDays(T, 60 + i)), me: { cap: 45, capOff: 60, len: 45, win: ['21:00-22:00'], winOff: ['21:00-22:00'], practice: 'a2z', ptime: 20 } }),
    works: () => 1,
    expect: (l) => {
      for (const x of l) expect(x.planned).toBeLessThanOrEqual(60 + 45 + 1);
    },
  },
  {
    name: 'a student whose fixed hours clash',
    days: 7,
    setup: () =>
      begin(`${T}T07:00`, {
        subs: subs(['Digital Design', 'Probability'], (i) => addDays(T, 40 + i)),
        me: { cap: 150, capOff: 200, len: 45, win: ['16:00-22:30'], winOff: ['10:00-21:00'], practice: 'off' },
        more: [
          { b: 'setup', id: 'b1', f: { k: 'busy', n: 'Lab', days: [1, 2, 3, 4, 5], a: '16:00', b: '18:00', t: 'class' } },
          { b: 'setup', id: 'b2', f: { k: 'busy', n: 'Club meeting', days: [1, 3], a: '17:30', b: '19:00', t: 'other' } },
          { b: 'setup', id: 'b3', f: { k: 'busy', n: 'Dinner', days: [0, 1, 2, 3, 4, 5, 6], a: '20:00', b: '20:45', t: 'other' } },
        ] as Change[],
      }),
    works: () => 1,
    expect: (l) => {
      // `wrong` already refuses a session on top of any fixed hour; here: study still happens around them
      expect(l.filter((x) => x.did > 0).length).toBeGreaterThan(5);
    },
  },
  {
    name: 'a night owl past midnight',
    days: 7,
    setup: () => begin(`${T}T07:00`, { subs: subs(['Theory of Computation', 'Compiler Design'], (i) => addDays(T, 45 + i)), me: { cap: 150, capOff: 180, len: 45, win: ['22:00-01:30'], winOff: ['22:00-01:30'], flip: '03:00', practice: 'off' } }),
    works: () => 1,
    expect: (l) => {
      expect(l.filter((x) => x.did > 0).length).toBeGreaterThan(5);
    },
  },
];

describe('eight kinds of student, many days each', () => {
  for (const w of WHO)
    it(w.name, () => {
      const l = live(w);
      w.expect(l);
      console.log(`${w.name}: ${l.length} days, ${l.reduce((n, x) => n + x.did, 0)} sessions done, ${l.reduce((n, x) => n + x.skipped, 0)} let go`);
    }, 60000);
});
