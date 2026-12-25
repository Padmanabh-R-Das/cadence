// Invented students live through a whole semester with the real store, the real actions and the real planner.
// Each has other subjects, hours, exams, deadlines and zeal. What must be true of every plan is checked on every day.
import { afterAll, describe, expect, it } from 'vitest';
import { subjectsFor, topicsOf } from '../src/content';
import { floorOf, lateNews, lateSince, movedSince, movedToday, whyFirst } from '../src/model/day';
import type { Plan } from '../src/model/planner';
import type { Change } from '../src/model/types';
import { A, addDays, begin, go, keep, minute, now, open, pass, plan, task, today, world, wrong } from './live';

const T = '2027-01-04'; // a Monday
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const ZEAL = [1, 0.7, 0.4, -1]; // the last one is chaos
const WINDOWS = [
  ['19:00-22:00'],
  ['16:00-19:00', '20:00-22:30'],
  ['06:00-08:30', '20:00-22:00'],
  ['22:00-01:30'],
  ['17:30-20:15', '21:00-23:40'],
];
const seen: Record<string, number> = {};
const count = (k: string, n = 1) => (seen[k] = (seen[k] || 0) + n);

function student(seed: number) {
  const r = random(seed * 7919),
    R = (n: number) => Math.floor(r() * n),
    pick = <X>(l: X[]) => l[R(l.length)],
    zeal = ZEAL[seed % 4],
    who = `student ${seed} (${zeal < 0 ? 'chaos' : zeal})`;
  const weeks = 6 + R(6),
    b = pick(['cse', 'dsai', 'it', 'bca', 'ece']),
    pool = [...new Set([1, 2, 3, 4, 5, 6].flatMap((s) => subjectsFor(b, s).likely))].filter((n) => topicsOf(n).length),
    names = pool.sort(() => r() - 0.5).slice(0, 3 + R(4)),
    first = weeks * 7;
  const more: Change[] = [];
  // mid-semester exams for some, quizzes for some, deadlines, habits, classes, a vacation
  if (r() < 0.6)
    names.forEach((n, i) => {
      if (r() < 0.8)
        more.push({
          b: 'events',
          id: 'm' + i,
          f: {
            k: 'exam',
            n: `${n} mid sem`,
            s: 's' + i,
            d: addDays(T, Math.floor(first / 2) + i),
            rv: 5,
            a: r() < 0.5 ? '10:00' : null,
          },
        });
    });
  for (let k = R(3); k--;)
    more.push({
      b: 'events',
      id: 'q' + k,
      f: {
        k: 'exam',
        n: pick(['Quiz', 'Class test']),
        s: 's' + R(names.length),
        d: addDays(T, 5 + R(first - 10)),
        rv: 1,
      },
    });
  for (let k = R(7); k--;)
    more.push(
      task(
        'Work ' + k,
        {
          m: pick([30, 45, 90, 180, 300, 600]),
          due: r() < 0.85 ? addDays(T, 2 + R(first)) : null,
          dt: r() < 0.3 ? '17:00' : null,
          s: r() < 0.5 ? 's0' : null,
        },
        'k' + k,
      ),
    );
  if (r() < 0.4) more.push(task('Walk', { m: 30, rep: [1, 3, 5], pt: r() < 0.5 ? '18:30' : null }, 'walk'));
  if (r() < 0.8)
    more.push(
      {
        b: 'setup',
        id: 'c1',
        f: { k: 'busy', n: 'Classes', days: [1, 2, 3, 4, 5], a: '09:00', b: '17:00', t: 'class' },
      },
      {
        b: 'setup',
        id: 'c2',
        f: { k: 'busy', n: 'Dinner', days: [0, 1, 2, 3, 4, 5, 6], a: '20:00', b: '20:45', t: 'other' },
      },
    );
  if (r() < 0.3)
    more.push({ b: 'events', id: 'v', f: { k: 'break', n: 'Vacation', d: addDays(T, 12), b: addDays(T, 17) } });
  const cap = pick([45, 60, 90, 120, 150, 180, 240]);
  begin(`${T}T08:00`, {
    subs: names.map((n, i) => ({
      n,
      topics: topicsOf(n),
      exam: addDays(T, first + i * pick([1, 2, 3])),
      f: r() < 0.5 ? { a: '10:00', b: '13:00' } : {},
    })),
    me: {
      cap,
      capOff: pick([cap, cap * 1.5, cap * 2]),
      len: pick([25, 45, 45, 45, 60]),
      win: pick(WINDOWS),
      winOff: pick([
        ['10:00-13:00', '16:00-22:00'],
        ['09:00-12:30', '19:00-23:00'],
      ]),
      practice: r() < 0.7 ? 'a2z' : 'off',
      focus: pick([0, 2, 4, 4, 4, 6]),
    },
    more,
  });
  return { r, R, pick, zeal, who, last: addDays(T, first + names.length * 3 + 2) };
}

/** Lives one semester. Returns what went wrong first, or null. */
function live(seed: number): string | null {
  const { r, R, pick, zeal, who, last } = student(seed);
  const start = plan();
  const promised = new Set(start.fits.filter((f) => f.fits).map((f) => f.ev.id)),
    kept = new Map(start.fits.map((f) => [f.ev.id, f]));
  const said = new Set<string>(),
    lifted = new Set<string>();
  const check = (p: Plan, whole: boolean) => {
    count('plans');
    const x = wrong(world.value, p, minute(), whole);
    return x && `${who}, ${today.value} ${minute()}: ${x}`;
  };
  for (let i = 0; addDays(T, i) <= last; i++) {
    const d = addDays(T, i),
      chaos = zeal < 0;
    if (i && (chaos ? r() < 0.25 : zeal < 1 && r() > zeal + 0.25)) {
      count('days away');
      continue;
    }
    go(`${d}T${chaos ? String(5 + R(18)).padStart(2, '0') : '08'}:${pick(['00', '13', '47'])}`);
    if (today.value !== d) continue;
    const whole = i % 8 === 0;
    const news = lateSince(world.value, d).map((t) => t.id);
    let p = keep(whole ? 0 : -1);
    let bad = check(p, whole);
    if (bad) return bad;
    if (whole && JSON.stringify(plan()) !== JSON.stringify(p)) return `${who}: two plans from the same data`;
    if (whole && JSON.stringify(plan(-1).days[0]) !== JSON.stringify(p.days[0]))
      return `${who}, ${d}: today depends on how far is looked ahead`;
    for (const id of news) {
      if (said.has(id)) return `${who}, ${d}: late work said twice`;
      said.add(id);
      count('late work said');
    }
    if (news.length !== lateNews(world.value, p).length) return `${who}, ${d}: late work not said`;
    if (whole) {
      count('blocks moved', movedSince(world.value, p).length);
      const f = floorOf(world.value, p);
      if (/undefined|\bnull\b|NaN/.test(f.n + f.why) || f.m > 25) return `${who}, ${d}: floor ${JSON.stringify(f)}`;
      const y = whyFirst(world.value, p);
      if (y && (/undefined|\bnull\b|NaN/.test(y.say) || !y.say)) return `${who}, ${d}: first ${y.say}`;
    }
    // a lifted lock stays lifted
    if (p.days[0].focus && lifted.has(p.days[0].focus.id)) return `${who}, ${d}: the lock came back`;
    if (p.days[0].focus && chaos && r() < 0.15) {
      const e = p.days[0].focus;
      A.setReady(e, true);
      lifted.add(e.id);
      promised.clear();
      count('ready');
      p = keep(-1);
    }
    for (let g = 0; g < 14; g++) {
      const l = open(p),
        was0 = world.value;
      if (!l.length) break;
      const x = r();
      if (chaos ? x < 0.3 : x > zeal) {
        // something else than the plan
        const y = r(),
          c = l[R(l.length)],
          was = l.map((s) => s.key);
        promised.clear();
        if (y < 0.3) {
          A.cantToday(c);
          // what comes may only be from this morning's list, or a deadline that gets the time
          const morning = (world.value.days.get(d)?.pl || []).map((s) => s.slice(0, s.indexOf('|')));
          const came = open(plan(-1)).filter(
            (s) =>
              !was.includes(s.key) && !morning.includes(s.key) && !['due', 'late', 'pin', 'time'].includes(s.cause!),
          );
          if (came.length)
            return `${who}, ${d}: "Not today" for ${c.key} brought new work: ${came.map((s) => s.key)}. ${was}. ${JSON.stringify(world.value.days.get(d))}`;
          count('not today');
        } else if (y < 0.4) A.oneMore();
        else if (y < 0.5) {
          A.start(c);
          pass(4 + R(20));
          A.pause();
          count('stopped');
        } else if (y < 0.55) A.lighter(d, true);
        else if (y < 0.6) A.dayOff(addDays(d, 1 + R(3)), true);
        else if (y < 0.65 && (c.kind === 'learn' || c.kind === 'task'))
          A.moveTo(c, addDays(d, 1 + R(4)), r() < 0.5 ? '19:30' : null);
        else if (y < 0.7) A.busyOnce(d, '19:00', '20:30', 'Friends');
        else if (y < 0.85) pass(30 + R(150));
        else break;
      } else {
        const c = open(p)[chaos ? R(l.length) : 0];
        if (c.a > minute()) pass(c.a - minute());
        p = keep(-1);
        const s = open(p).find((q) => q.key === c.key);
        if (!s) break;
        const rest = open(p)
          .filter((q) => q.key !== s.key)
          .map((q) => q.key);
        A.start(s);
        // things take as long as they take
        pass(Math.max(4, Math.round((s.b - s.a) * (zeal === 1 ? 1 : 0.6 + r() * 1.1))));
        p = plan(-1);
        bad = check(p, false);
        if (bad) return bad;
        const run = open(p).find((q) => q.running);
        if (!run && today.value !== d) {
          count('ran past 3 AM'); // the session itself knows what to do then: see src/model/run.ts
          break;
        }
        if (!run) return `${who}, ${d}: the running session was lost: ${s.key} ${s.a} ${minute()} ${today.value}`;
        A.finish(run, {
          notDone: zeal !== 1 && r() < 0.1,
          recalled: Object.fromEntries(
            (run.ref || []).map((id) => [id, zeal === 1 || r() < 0.8 ? 'most' : 'blank'] as const),
          ),
        });
        p = keep(-1);
        const left = open(p).map((q) => q.key);
        const came = left.filter(
          (k) => !rest.includes(k) && k.split(':')[0] !== s.key.split(':')[0] && !k.startsWith('rec'),
        );
        if (came.length && !world.value.days.get(d)?.mo) count('done brought something else');
        count('sessions');
      }
      if (p.today !== today.value || !open(p).length || world.value !== was0) p = keep(-1);
      count('moved in the day', movedToday(world.value, p, now()).length ? 1 : 0);
      bad = check(p, false);
      if (bad) return bad;
    }
  }
  if (zeal === 1)
    for (const [id, f] of kept) {
      const e = f.ev,
        w = world.value,
        part = w.tops.filter((t) => t.s === e.s).slice(0, e.cov || undefined);
      const late = part.filter((t) => !t.d || t.d >= e.d).length;
      if (promised.has(id) && late && !/mid sem|Quiz|Class test/.test(e.n))
        return `${who}: said that everything fits before ${e.n}, but ${late} of ${part.length} topics were left`;
      count(promised.has(id) ? 'exams that fit' : 'exams that did not fit');
    }
  return null;
}

describe('sixty semesters', () => {
  for (let k = 0; k < 4; k++)
    it(`${['who do everything', 'who do most of it', 'who do less than half', 'in chaos'][k]}`, () => {
      const bad: string[] = [];
      for (let s = 0; s < 15; s++) {
        if (process.env.ONE && !process.env.ONE.split(',').includes(String(s * 4 + k))) continue; // to look at one student again
        const x = live(s * 4 + k);
        if (x) bad.push(x);
      }
      expect(bad).toEqual([]);
    }, 60000);
  afterAll(() => console.log(JSON.stringify(seen)));
});
