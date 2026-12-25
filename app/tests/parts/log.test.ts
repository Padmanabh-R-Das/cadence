import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/model/dates';
import { todaysCall, weekSummary } from '../../src/model/parts/call';
import { lastWeek, lookUp, ownLines, rays, showed, shownPart, writeLine } from '../../src/model/parts/log';
import { answer } from '../../src/model/parts/practice';
import { firstDay, report, USUAL } from '../../src/model/parts/report';
import { mileViews } from '../../src/model/parts/roadmap';
import { makePlan } from '../../src/model/planner';
import type { Flat } from '../../src/model/types';
import { plain, Student, T, track, TRACKS } from './help';

const ago = (n: number) => addDays(T, -n);
const did = (s: Student, d: string, id: string, m: number, f: Record<string, Flat> = {}) =>
  s.put('log-' + d.slice(0, 7), `${d}:${id}`, {
    k: 'did',
    d,
    key: id,
    n: 'Study ' + id,
    m,
    a: '20:00',
    t: 'learn',
    ...f,
  });
const old = () => new Student({ made: ago(40) }).subject('ds', 5);

describe('four weeks as rays', () => {
  it('counts time, and the part that was shown', () => {
    const s = old();
    did(s, ago(1), 'top:a#0', 60, { sh: '122' });
    did(s, ago(1), 'top:b#0', 30, { lt: T });
    did(s, ago(3), 'paper:e', 90, { mk: '34/50' });
    const r = rays(s.w, s.p, T);
    expect(r.days).toHaveLength(28);
    expect(r.days[26]).toMatchObject({ d: ago(1), m: 90, shown: 40, late: true, is: 'work' });
    expect([r.minutes, r.shown, r.best]).toEqual([180, 130, ago(1)]);
    plain(r.say.replace(/\u00a0/g, ' '));
    expect(
      shownPart(
        s.w.did.find((x) => x.key === 'top:b#0')!,
        s.w,
      ),
    ).toBe(0);
  });
  it('never calls a day without a record a failure', () => {
    const s = old();
    s.exam('e', 'ds', ago(2)).put('log-2027-01', ago(4), { k: 'day', d: ago(4), off: 1, pl: ['x|y'] });
    const r = rays(s.w, s.p, T),
      at = (d: string) => r.days.find((x) => x.d === d)!;
    expect([at(ago(2)).is, at(ago(4)).is, at(ago(5)).is]).toEqual(['exam', 'rest', 'unknown']);
    expect([at(ago(2)).fill, at(ago(4)).fill, at(ago(5)).fill, at(T).fill]).toEqual([false, false, true, false]);
    for (const d of [ago(2), ago(4), ago(5), T, addDays(T, 4)]) {
      const x = lookUp(s.w, s.p, d, T);
      expect(plain(x.say)).not.toMatch(/miss|fail|zero|0 of/i);
    }
    expect(rays(new Student({ made: T }).w, s.p, T).days.some((x) => x.fill)).toBe(false);
  });
  it('knows a day on which only problems were solved', () => {
    const s = old(),
      x = track('a2z').steps[0].list[0];
    s.do(answer(s.w, x, 'alone', ago(1)));
    expect(rays(s.w, s.p, T).days[26]).toMatchObject({ is: 'work', m: 0 });
    expect(lookUp(s.w, s.p, ago(1), T)).toMatchObject({
      problems: [{ key: x.key, how: 'alone' }],
      say: '1\u00a0problem.',
    });
  });
});

describe("what was shown, and the student's words", () => {
  it('puts work that others can see first, and says where each comes from', () => {
    const s = old(),
      l = track('a2z').steps[0].list;
    s.do(answer(s.w, l[0], 'alone', ago(1), 'a.py')).do(answer(s.w, l[1], 'alone', ago(1)));
    did(s, ago(2), 'paper:e', 90, { mk: '34/50', n: 'DS exam: one timed paper' });
    s.put('study', 'ds0', { d: ago(3), pf: 1 }).put('study', 'ds1', { d: ago(3) });
    const x = showed(s.w, ago(6), T);
    expect(x.map((y) => [y.n.replace(/\u00a0/g, ' '), y.sure])).toEqual([
      ['1 problem solved alone', true],
      ['DS exam: 34 of 50', true],
      ['1 topic learnt: ds topic 0', true],
      ['1 problem more solved alone', false],
      ['1 topic studied: ds topic 1', false],
    ]);
  });
  it('keeps a line of any length, changes it, and takes it away', () => {
    const s = old();
    s.do(writeLine(s.p, ago(1), 'ok', T)).do(writeLine(s.p, ago(3), 'was ill', T));
    did(s, ago(1), 'top:a#0', 30);
    expect(ownLines(s.w, s.p)).toEqual([
      { d: ago(1), n: 'ok', reason: false },
      { d: ago(3), n: 'was ill', reason: true },
    ]);
    expect(writeLine(s.p, ago(1), 'ok', T).changes).toEqual([]);
    s.do(writeLine(s.p, ago(1), ' ', T));
    expect(ownLines(s.w, s.p)).toHaveLength(1);
    s.do(writeLine(s.p, ago(1), 'again', T));
    expect(lookUp(s.w, s.p, ago(1), T).line).toBe('again');
    expect(writeLine(s.p, addDays(T, 1), 'x', T).changes).toEqual([]);
  });
  it('finds the neighbours of a day', () => {
    const s = old();
    did(s, ago(9), 'top:a#0', 30);
    did(s, ago(2), 'top:b#0', 30);
    expect(lookUp(s.w, s.p, ago(5), T)).toMatchObject({ before: ago(9), after: ago(2), items: [] });
  });
});

describe('last week, and the call', () => {
  it('says it in three lines at most, and the last one only with a reason', () => {
    const s = old();
    expect(lastWeek(s.w, s.p, T)).toBe(null);
    did(s, ago(7), 'top:a#0', 60, { sh: '2' });
    did(s, ago(5), 'top:b#0', 60, { sh: '2' });
    s.put('study', 'ds0', { d: ago(5), pf: 1 });
    const a = lastWeek(s.w, s.p, T)!;
    expect([a.from, a.to, a.lines.length]).toEqual([ago(7), ago(1), 2]);
    for (const i of [2, 3, 4]) did(s, ago(i), `top:c${i}#0`, 70, { pm: 45 });
    const b = lastWeek(s.w, s.p, T)!;
    expect(b.lines[2]).toMatch(/longer than planned/);
    [b.title, ...b.lines].forEach((x) => plain(x.replace(/\u00a0/g, ' ')));
  });
  it('writes at most five true sentences on the week', () => {
    const s = old().exam('e', 'ds', addDays(T, 9));
    did(s, ago(1), 'top:a#0', 60);
    const p = makePlan(s.w, { today: T, minute: 400, ms: 0 }),
      l = weekSummary(s.w, s.p, p, mileViews(s.w, s.p, TRACKS, T), T);
    expect(l.length).toBeGreaterThan(1);
    expect(l.length).toBeLessThanOrEqual(5);
    l.forEach((x) => plain(x.replace(/\u00a0/g, ' ')));
    const n = new Student();
    expect(weekSummary(n.w, n.p, makePlan(n.w, { today: T, minute: 400, ms: 0 }), null, T)).toEqual([]);
  });
  it('calls the one thing that matters today', () => {
    const call = (s: Student) => {
      const c = todaysCall(s.w, makePlan(s.w, { today: T, minute: 400, ms: 0 }));
      plain(c.say.replace(/\u00a0/g, ' '));
      return c;
    };
    expect(call(new Student()).about).toBe('start');
    expect(call(old()).about).toBe('plan');
    expect(call(old().exam('e', 'ds', T, { a: '10:00' }))).toMatchObject({ about: 'exam', ref: 'e' });
    expect(call(old().exam('e', 'ds', addDays(T, 2)))).toMatchObject({ about: 'focus', ref: 'e' });
    expect(call(old().put('tasks', 'k', { k: 'task', n: 'Form', m: 20, due: T })).about).toBe('task');
    expect(call(old().put('log-2027-01', T, { k: 'day', d: T, off: 1 })).about).toBe('off');
    expect(call(new Student({ cap: 45, capOff: 45 }).subject('ds', 30).exam('e', 'ds', addDays(T, 10))).about).toBe(
      'late',
    );
  });
});

describe('looking further back, and what the report says', () => {
  it('turns the circle to earlier weeks, and marks exam days and days off also when work was done', () => {
    const s = old();
    did(s, ago(30), 'top:a#0', 60);
    s.exam('e', 'ds', ago(30)).put('log-' + ago(33).slice(0, 7), ago(33), { k: 'day', d: ago(33), off: 1 });
    const r = rays(s.w, s.p, T, 28, ago(28));
    expect([r.days[27].d, r.days.some((x) => x.today)]).toEqual([ago(28), false]);
    expect(r.days.find((x) => x.d === ago(30))).toMatchObject({ is: 'work', day: 'exam', m: 60 });
    expect(r.days.find((x) => x.d === ago(33))).toMatchObject({ is: 'rest', day: 'rest' });
  });
  it('says only what was put in, in the first person, and keeps the own lines out until asked', () => {
    const s = old();
    did(s, ago(1), 'top:ds0#0', 60, { sh: '22', s: 'ds' });
    did(s, ago(2), 'paper:e', 90, { mk: '34/50', s: 'ds' });
    s.do(writeLine(s.p, ago(1), 'A hard day at home', T)).exam('e', 'ds', addDays(T, 5));
    s.put('tasks', 'd1', { k: 'doubt', n: 'Why is the average case linear?', d: ago(1) });
    const say = (who: 'parent' | 'mentor' | 'ai', has = USUAL[who], from = ago(27)) =>
      report(s.w, s.p, [], T, { who, from, to: T, has });
    const p = say('parent');
    plain(p.replace(/\n+/g, ' '));
    expect(p).toContain('2 h 30 min on 2 days');
    expect(p).toContain('34 of 50');
    expect(p).not.toMatch(/\byou\b|\byour\b|hard day|average case/i);
    expect(say('mentor')).toContain('Why is the average case linear?');
    expect(say('ai')).toMatch(/Day by day[\s\S]*Please tell me the one thing/);
    expect(say('parent', ['lines'])).toContain('A hard day at home');
    expect(say('parent', [])).toContain('Choose at least one part');
    expect(say('parent', ['time'], ago(400))).toMatch(/January 2027|Jan 2027/);
    expect(firstDay(s.w, s.p)).toBe(ago(40));
  });
  it('gives the marks of a day', () => {
    const s = old();
    did(s, ago(2), 'paper:e', 90, { mk: '34/50' });
    expect(lookUp(s.w, s.p, ago(2), T).items[0].mk).toBe('34/50');
  });
});
