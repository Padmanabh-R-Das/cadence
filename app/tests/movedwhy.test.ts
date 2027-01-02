import { expect, it } from 'vitest';
import { movedNow } from '../src/model/day';
import { addDays, minuteOf } from '../src/model/dates';
import { whyMoved } from '../src/model/movedwhy';
import { dayFacts, makePlan } from '../src/model/planner';
import { withRule } from '../src/model/taskrules';
import type { Day, Task, World } from '../src/model/types';
import { mk } from './make';

const today = '2027-01-04'; // a Monday
const at = (h: string, d = today) => ({ today: d, minute: minuteOf(new Date(`${d}T${h}:00`), '03:00'), ms: 0 });
const task = (id: string, o: Partial<Task> = {}): Task => ({ id, k: 'task', n: `Task ${id}`, m: 45, ...o });
const world = (tasks: Task[], o: Partial<World> = {}) =>
  mk({ tasks, ...o }, { win: ['14:00-22:00'], winOff: ['14:00-22:00'], cap: 180, capOff: 180, practice: 'off' });
/** The day as it was written down when it began. */
function morning(w: World, h = '09:00'): World {
  const p = makePlan(w, at(h)),
    rows = p.days[0].rows.filter((r) => r.type === 'session');
  const day: Day = {
    id: today,
    k: 'day',
    d: today,
    pl: rows.map((r) => `${r.key}|${r.n}`),
    pa: rows.map((r) => `${r.key}|${r.a}|${r.b}`),
  };
  return { ...w, days: new Map([[today, day]]) };
}
const why = (w: World, now = at('09:00'), id = 'a') => {
  const p = makePlan(w, now),
    m = movedNow(w, p, now).find((x) => x.key.startsWith(`task:${id}:`))!;
  return { ...whyMoved(w, p, now, m), m, p };
};
const rowOf = (w: World, id: string, now = at('09:00')) => {
  for (const d of makePlan(w, now).days) {
    const r = d.rows.find((x) => x.ref?.[0] === id && !x.done);
    if (r) return { d: d.d, r };
  }
  return null;
};
/** Sets a rule the way the screen does. */
const rule = (w: World, id: string, r: Parameters<typeof withRule>[1]): World => ({
  ...w,
  tasks: w.tasks.map((t) => (t.id === id ? { ...t, ...withRule(t, r, (d) => dayFacts(w, d, today)) } : t)),
});

it('says what took the hour', () => {
  const w = morning(world([task('a', { pd: today })]));
  const lunch = { ...w, busy: [{ id: 'l', k: 'busy', n: 'Lunch', days: [1], a: '14:00', b: '15:00', t: 'meal' }] };
  const x = why(lunch);
  expect(x.left).toEqual([{ id: 'busy', n: 'Lunch', a: 840 }]);
  expect(x.here[0]).toEqual({ id: 'chosen-day' });
  expect(x.here[1]).toMatchObject({ id: 'after', n: 'Lunch' });
});
it('says that its day or its hour went by', () => {
  const w = morning(world([task('a', { pd: today })]));
  expect(why(w, at('16:00')).left).toEqual([{ id: 'time-passed', a: 840 }]);
  const next = addDays(today, 1);
  expect(why(w, at('09:00', next)).left).toEqual([{ id: 'missed-day', d: today }]);
});
it('says that a day was full', () => {
  // four tasks a day can hold; a fifth and sixth must wait
  const w = world(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => task(id)));
  const p = makePlan(w, at('09:00'));
  expect(p.days[0].full).toBe(true);
  const later = p.days[1].rows.find((r) => r.type === 'session')!;
  const m = { key: later.key, n: later.n, from: { d: today, a: null }, to: { d: p.days[1].d, a: later.a }, why: 'pushed' as const };
  const x = whyMoved(w, p, at('09:00'), m);
  expect(x.left).toEqual([{ id: 'full', d: today }]);
  expect(x.here).toContainEqual({ id: 'earlier-full', d: today });
});
it('never starts before the hour asked, today or on a later plan', () => {
  const w = rule(world([task('a', { pd: today }), task('b', { pd: today })]), 'a', { k: 'after', v: '18:00' });
  expect(rowOf(w, 'a')!.r.a).toBe(1080);
  expect(rowOf(w, 'b')!.r.a).toBe(840); // the time before it stays open for others
  expect(rowOf(w, 'a', at('09:00', addDays(today, 1)))!.r.a).toBeGreaterThanOrEqual(1080);
});
it('says the rule as the reason, and keeps it when planned again', () => {
  const w = morning(world([task('a', { pd: today })]));
  const ruled = rule(w, 'a', { k: 'after', v: '19:00' });
  const x = why(ruled);
  expect(x.left).toEqual([{ id: 'rule', rule: 'after:19:00' }]);
  expect(x.here).toContainEqual({ id: 'rule', rule: 'after:19:00' });
  expect(x.m.to).toEqual({ d: today, a: 1140 });
});
it('drops a fixed hour that the new rule forbids', () => {
  const t = task('a', { pd: today, pt: '14:00' });
  expect(withRule(t, { k: 'after', v: '18:00' }, (d) => dayFacts(world([t]), d, today))).toEqual({
    rl: ['after:18:00'],
    pt: null,
  });
});
it('keeps it on the asked day, before the asked date, and off the days refused', () => {
  const wed = addDays(today, 2);
  expect(rowOf(rule(world([task('a')]), 'a', { k: 'on', v: wed }), 'a')!.d).toBe(wed);
  const many = world(['b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'z'].map((id) => task(id)));
  expect(rowOf(many, 'z')!.d > today).toBe(true);
  expect(rowOf(rule(many, 'z', { k: 'before', v: addDays(today, 1) }), 'z')!.d).toBe(today);
  // Saturday and Sunday are the days off
  const weekend = rule(world([task('a')]), 'a', { k: 'not', v: 'class' });
  expect(rowOf(weekend, 'a')!.d).toBe('2027-01-09');
});
it('goes where its companion goes, right after it', () => {
  const thu = addDays(today, 3);
  const w = rule(world([task('a'), task('b', { pd: thu })]), 'a', { k: 'with', v: 'b' });
  const a = rowOf(w, 'a')!,
    b = rowOf(w, 'b')!;
  expect(a.d).toBe(thu);
  expect(a.r.a).toBeGreaterThanOrEqual(b.r.b);
  expect(a.r.slot).toEqual({ id: 'with', n: 'Task b' });
});
it('gives no account of the earlier days when the day was chosen', () => {
  const w = morning(world([task('a')]));
  const x = why(rule(w, 'a', { k: 'on', v: addDays(today, 2) }));
  expect(x.here.map((h) => h.id)).not.toContain('earlier-full');
  expect(x.here.map((h) => h.id)).not.toContain('lighter');
});
