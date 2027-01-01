import { describe, expect, it } from 'vitest';
import { makePlan, sayTight } from '../src/model/planner';
import type { Task, World } from '../src/model/types';
import { mk } from './small';

const MON = '2027-01-18',
  TUE = '2027-01-19';
const task = (id: string, n: string, f: Partial<Task>) => ({ id, k: 'task', n, m: 40, ...f }) as Task;
// a study window that does not hold the hours the student fixed, as on a holiday at home
const world = (tasks: Task[]): World =>
  mk({ tasks }, { win: ['05:30-07:00', '20:00-21:00'], flip: '03:00', len: 45, cap: 90 });
const rowsOn = (w: World, today: string, minute: number, day = 0) =>
  sayTight(makePlan(w, { today, minute, ms: 0 })).days[day].rows.filter((r) => r.type === 'session');

describe('work planned for a day that has gone by', () => {
  const first = task('a', 'Video, first half', { pd: MON, pt: '10:00' }),
    second = task('b', 'Video, second half', { pd: TUE, pt: '10:00' });
  it('keeps its hour on the next day and goes before what was planned after it', () => {
    const l = rowsOn(world([second, first]), TUE, 6 * 60);
    const a = l.find((r) => r.ref?.[0] === 'a')!,
      b = l.find((r) => r.ref?.[0] === 'b')!;
    expect(a.a).toBe(600);
    expect(b.a).toBeGreaterThanOrEqual(a.b);
    expect(a.why).toMatch(/still open/);
    expect(a.why).toMatch(/keeps its hour/);
  });
  it('does not wait for a gap in the study window that never comes', () => {
    const l = rowsOn(world([first]), TUE, 6 * 60);
    expect(l.find((r) => r.ref?.[0] === 'a')).toBeTruthy();
  });
  it('once its hour has gone by today, it still takes the next free place', () => {
    const l = rowsOn(world([first]), TUE, 11 * 60);
    const a = l.find((r) => r.ref?.[0] === 'a');
    if (a) expect(a.a).toBeGreaterThanOrEqual(11 * 60);
  });
});

describe('a task that cannot be finished by its date', () => {
  it('says so where it stands, with what can be done', () => {
    const big = task('c', 'C++ basics', { m: 300, due: TUE });
    const l = rowsOn(world([big]), MON, 6 * 60, 0);
    const r = l.find((x) => x.ref?.[0] === 'c')!;
    expect(r.why).toMatch(/doesn't fit before/);
    expect(r.why).toMatch(/move its date/);
  });
  it('a task that fits says nothing of the kind', () => {
    const small = task('d', 'Read notes', { m: 40, due: TUE });
    const r = rowsOn(world([small]), MON, 6 * 60, 0).find((x) => x.ref?.[0] === 'd')!;
    expect(r.why).not.toMatch(/doesn't fit/);
  });
});

describe('a date that is only my own target', () => {
  const plan = (t: Task[], today = MON) => sayTight(makePlan(world(t), { today, minute: 6 * 60, ms: 0 }));
  it('moves when it does not fit, says to when, and is not flagged as tight', () => {
    const p = plan([task('c', 'C++ basics', { m: 300, due: TUE, own: 1 })]);
    expect(p.short).toEqual([]);
    expect(p.eased).toHaveLength(1);
    expect(p.eased[0].to! > TUE).toBe(true);
    const r = p.days[0].rows.find((x) => x.ref?.[0] === 'c')!;
    expect(r.why).toMatch(/Your own target/);
    expect(r.why).toMatch(/moved to/);
    expect(r.why).not.toMatch(/move its date/);
  });
  it('a real deadline of the same size never moves: it is flagged, as before', () => {
    const p = plan([task('c', 'C++ basics', { m: 300, due: TUE })]);
    expect(p.eased).toEqual([]);
    expect(p.short.map((x) => x.t.id)).toEqual(['c']);
  });
  it('once its own date has gone by, it does not jump ahead of other work as overdue', () => {
    const own = task('o', 'My own reading', { m: 40, due: MON, own: 1 }),
      real = task('r', 'Lab record', { m: 40, due: MON });
    const l = plan([own, real], TUE).days[0].rows.filter((x) => x.type === 'session');
    const ro = l.find((x) => x.ref?.[0] === 'r')!,
      oo = l.find((x) => x.ref?.[0] === 'o');
    expect(ro.why).toMatch(/goes first now/);
    if (oo) {
      expect(oo.why ?? '').not.toMatch(/goes first now/);
      expect(oo.a).toBeGreaterThan(ro.a);
    }
  });
});

describe('a sitting that just ended', () => {
  it('earns its break: the next session does not start at once', () => {
    const w = mk({ tasks: [task('a', 'Lab record', { m: 90 }), task('b', 'Read notes', { m: 40 })] }, { win: ['18:00-23:00'], len: 45, cap: 240 });
    w.days.set(MON, { id: MON, k: 'day', d: MON, sw: ['task:a:0|20:00|20:46'] } as never);
    const first = sayTight(makePlan(w, { today: MON, minute: 20 * 60 + 47, ms: 0 })).days[0].rows.find((r) => r.type === 'session' && !r.done)!;
    expect(first.a).toBeGreaterThanOrEqual(20 * 60 + 51); // 20:46 and the default 5-min break
  });
  it('an hour later it changes nothing', () => {
    const w = mk({ tasks: [task('b', 'Read notes', { m: 40 })] }, { win: ['18:00-23:00'], len: 45, cap: 240 });
    w.days.set(MON, { id: MON, k: 'day', d: MON, sw: ['task:a:0|05:30|06:00'] } as never);
    const first = makePlan(w, { today: MON, minute: 20 * 60, ms: 0 }).days[0].rows.find((r) => r.type === 'session')!;
    expect(first.a).toBe(20 * 60);
  });
});
