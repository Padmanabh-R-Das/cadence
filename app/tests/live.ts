// A student at the real app without its screens: the same store, the same actions, and a clock that can be turned.
import { vi } from 'vitest';
import { PROBLEMS } from '../src/content';
import * as A from '../src/data/actions';
import { buckets, change, history, newId, tick, today, world } from '../src/data/store';
import { addDays, minuteOf } from '../src/model/dates';
import { freeSpans, makePlan, revisionDays, type Plan, type Row } from '../src/model/planner';
import type { Change, World } from '../src/model/types';

export { A, change, today, world };
vi.useFakeTimers({ toFake: ['Date'] });

export const go = (at: string) => {
  vi.setSystemTime(new Date(at.length === 16 ? at + ':00' : at));
  tick.value = Date.now();
};
export const pass = (m: number) => {
  vi.setSystemTime(Date.now() + m * 6e4);
  tick.value = Date.now();
};
export const minute = () => minuteOf(new Date(), world.value.me.flip);
export const now = () => ({ today: today.value, minute: minute(), ms: Date.now() });
let left = { n: -1, list: PROBLEMS };
export const plan = (horizon = 0): Plan => {
  const w = world.value;
  if (left.n !== w.probs.size) left = { n: w.probs.size, list: PROBLEMS.filter((p) => !w.probs.has(p.key)) };
  return makePlan(w, now(), left.list, horizon);
};
export const sessions = (p: Plan, i = 0) => p.days[i].rows.filter((r) => r.type === 'session');
export const open = (p: Plan, i = 0) => sessions(p, i).filter((r) => !r.done);
export const names = (p: Plan, i = 0) => open(p, i).map((r) => r.n.replace(/\u00a0/g, ' '));

export interface Setup {
  /** name of the subject, its topics (a number or [name, sessions]), and its exam */
  subs: { n: string; topics: number | [string, number][]; exam?: string; f?: Record<string, unknown> }[];
  me?: Record<string, unknown>;
  more?: Change[];
}
export function begin(at: string, o: Setup) {
  buckets.value = {};
  history.value = [];
  go(at);
  const out: Change[] = [
    {
      b: 'setup',
      id: 'me',
      f: { k: 'me', name: '', branch: 'cse', sem: 3, made: today.value, ...(o.me as object) },
    },
  ];
  o.subs.forEach((s, i) => {
    out.push({ b: 'study', id: 's' + i, f: { k: 'sub', n: s.n, sh: s.n.slice(0, 4), c: i % 8, cr: 3, hard: 2, o: i } });
    const l: [string, number][] =
      typeof s.topics === 'number'
        ? Array.from({ length: s.topics }, (_, j) => [`${s.n} ${j + 1}`, 1] as [string, number])
        : s.topics;
    l.forEach(([n, m], j) =>
      out.push({ b: 'study', id: `s${i}t${String(j).padStart(2, '0')}`, f: { k: 'top', s: 's' + i, n, m, o: j } }),
    );
    if (s.exam)
      out.push({
        b: 'events',
        id: 'e' + i,
        f: {
          k: 'exam',
          n: `${s.n} exam`,
          s: 's' + i,
          d: s.exam,
          rv: revisionDays(today.value, s.exam),
          ...(s.f as object),
        },
      });
  });
  change([...out, ...(o.more || [])]);
}
export const task = (n: string, f: Record<string, unknown>, id = newId('k')): Change => ({
  b: 'tasks',
  id,
  f: { k: 'task', n, m: 45, ...(f as object) },
});
/** What the app does by itself as the time passes: it begins the day's record, and slides on when a session was let go. */
export function keep(horizon = 0): Plan {
  let p = plan(horizon);
  for (let i = 0; i < 12; i++) {
    const day = world.value.days.get(p.today);
    if (!day?.pl) A.beginDay(p);
    else if (day.ri) break;
    else {
      const next = sessions(p).find((r) => !r.done && r.a >= (day.an || 0));
      if (!next || next.b > minute()) break;
      A.reanchor();
    }
    p = plan(horizon);
  }
  return p;
}
/** Starts a session, works for some minutes, and finishes it. */
export function work(key?: string, m?: number, o: A.Outcome = {}) {
  const r = open(plan(-1)).find((x) => !key || x.key === key || x.key.startsWith(key))!;
  if (r.a > minute()) pass(r.a - minute());
  A.start(r);
  pass(m ?? r.b - r.a);
  A.finish(
    open(plan(-1)).find((x) => x.running)!,
    o,
  );
  return r;
}

/** What must be true of every plan, for every student, at every moment. Returns the first thing that isn't. */
export function wrong(w: World, p: Plan, at: number, everyDay = true): string | null {
  const show = (r: Row) => `${r.key} "${r.n}" ${r.a}-${r.b}`;
  for (const [i, d] of p.days.entries()) {
    if (i && !everyDay) break;
    const day = w.days.get(d.d),
      s = d.rows.filter((r) => r.type === 'session'),
      left = s.filter((r) => !r.done);
    const fixed = (r: Row) =>
      r.kind === 'task'
        ? !!w.tasks.find((t) => t.id === r.ref![0])?.pt
        : r.kind === 'learn'
          ? !!w.tops.find((t) => t.id === r.ref![0])?.pt
          : false;
    if (new Set(s.map((r) => r.key)).size !== s.length) return `${d.d}: the same session twice ${s.map((r) => r.key)}`;
    const walls = d.rows.filter((r) => r.type !== 'session' && r.a >= 0);
    for (const [j, r] of left.entries()) {
      if (!(r.b > r.a)) return `${d.d}: no length ${show(r)}`;
      if (j && left[j - 1].b > r.a) return `${d.d}: two at once ${show(left[j - 1])} and ${show(r)}`;
      const hit = !r.running && walls.find((x) => r.a < x.b && x.a < r.b);
      if (hit) return `${d.d}: ${show(r)} during ${hit.n} ${hit.a}-${hit.b}`;
      if (!r.running && !fixed(r) && !(i === 0 && day?.mo)) {
        const spans = freeSpans(w, d.d);
        if (!spans.some(([a, b]) => r.a >= a && r.b <= b))
          return `${d.d}: outside the study time ${show(r)} ${JSON.stringify([spans, day, w.tasks.find((t) => t.id === r.ref![0])])}`;
      }
      if (!r.why || /undefined|NaN|\bnull\b/.test(r.why + r.n)) return `${d.d}: no true reason ${show(r)} ${r.why}`;
      if (r.kind === 'recall' || r.kind === 'revise') {
        for (const id of r.ref!) {
          const t = w.tops.find((x) => x.id === id)!;
          const before = p.days
            .slice(0, i + 1)
            .some((x) => x.rows.some((y) => y.kind === 'learn' && (y.done ? y.key : y.ref![0]).includes(id)));
          if (!t.d && !before) return `${d.d}: ${show(r)} but ${t.n} was never studied`;
        }
      }
      // a subject whose last exam that covers everything is over
      if (r.s && r.kind !== 'task' && !(r.cause === 'pin' || r.cause === 'time') && !r.running) {
        const l = w.dated.filter((e) => e.k === 'exam' && e.s === r.s && e.st !== 'skip');
        if (l.length && l.every((e) => e.d < d.d) && l.some((e) => !e.cov && !/quiz|mid/i.test(e.n)))
          return `${d.d}: ${show(r)} for a subject that is over`;
      }
    }
    if (d.off && left.some((r) => !r.running)) return `${d.d}: work on a day off`;
    // never more than one session beyond the hours that were chosen, unless the student asked for it
    const off =
      w.me.offDays.includes(new Date(d.d + 'T12:00:00Z').getUTCDay()) ||
      w.dated.some((e) => e.k === 'break' && e.d <= d.d && (e.b || e.d) >= d.d);
    if (!(i === 0 && (day?.mo || s.some((r) => r.done || r.running)))) {
      const mine = left.filter((r) => !['repeat', 'pin', 'time'].includes(r.cause!)).reduce((n, r) => n + r.b - r.a, 0),
        len = Math.max(w.me.len, p.pace);
      if (mine > Math.max(off ? w.me.capOff : w.me.cap, len) + len + 1)
        return `${d.d}: ${mine} minutes planned, chosen ${off ? w.me.capOff : w.me.cap}, session ${w.me.len}, pace ${p.pace}: ${left.map((r) => `${r.key.slice(0, 12)} ${r.cause} ${r.b - r.a}`).join(', ')}`;
    }
  }
  void at;
  return null;
}
export { addDays };
