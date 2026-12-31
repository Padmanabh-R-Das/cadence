import { describe, expect, it } from 'vitest';
import { addDays, mins } from '../../src/model/dates';
import {
  cancelClass,
  dayOff,
  fitLines,
  giveTimeBack,
  honour,
  levelNow,
  lighterDay,
  makeRoom,
  mondayOf,
  moveWarning,
  moveWork,
  preview,
  refOf,
  repeatTime,
  selfKey,
  setAim,
  setLevel,
  skipDate,
  takeTime,
  usualDay,
  changedDay,
  weekLoad,
  weeksAhead,
  weekView,
  withChanges,
} from '../../src/model/parts/week';
import { freeSpans, makePlan } from '../../src/model/planner';
import { plain, Student, T } from './help';

const now = (d = T, minute = 6 * 60) => ({ today: d, minute, ms: 0 });
const plan = (s: Student, d = T) => makePlan(honour(s.w, d), now(d), []);
const view = (s: Student, d = T) => weekView(plan(s, d), s.w);
const study = (s: Student) =>
  s
    .subject('ds', 8)
    .subject('os', 6)
    .exam('e1', 'ds', addDays(T, 20))
    .put('setup', 'c1', { k: 'busy', n: 'OS class', days: [1, 3], a: '18:00', b: '20:00', t: 'class' });

describe('seven days', () => {
  it('holds seven days with true sums, and a plain reason for each', () => {
    const s = study(new Student());
    s.put('tasks', 'k', { k: 'task', n: 'Lab report', m: 180, due: addDays(T, 3) });
    const v = view(s);
    expect(v.days).toHaveLength(7);
    for (const d of v.days) {
      expect(d.plan).toBe(d.blocks.filter((b) => b.kind === 'study' && !b.done).reduce((n, b) => n + b.m, 0));
      plain(d.why.replace(/\u00a0/g, ' '));
    }
    expect(v.days[0].blocks.some((b) => b.kind === 'class' && b.n === 'OS class')).toBe(true);
    expect(v.aim!.own).toBe(false);
    plain(v.aim!.say.replace(/\u00a0/g, ' '));
    // the line under the aim says where it came from: here no exam is near, so it is the subject with the most sessions
    expect(v.aim!.from).toBe(/exam/.test(v.aim!.say) ? 'date' : 'most');
  });
  it('says why: day off, light day, exam, kept days, classes', () => {
    const s = study(new Student());
    s.do(dayOff(addDays(T, 1), true, T)).do(lighterDay(addDays(T, 2), true, T));
    s.exam('e2', 'os', addDays(T, 6), { a: '10:00' });
    const w = view(s).days.map((d) => d.why.replace(/\u00a0/g, ' '));
    expect(w[1]).toBe('Day off. Nothing is planned, and nothing counts as missed.');
    expect(w[2]).toBe('A light day, as you asked: one short session is enough.');
    expect(w[4]).toMatch(/^Kept for OS exam, 2 days later\./);
    expect(w[6]).toMatch(/^OS exam at 10:00 AM\./);
    const t = new Student({ win: ['16:00-21:00'] }).subject('ds', 20);
    t.put('setup', 'c', { k: 'busy', n: 'Lab', days: [1], a: '14:00', b: '20:00', t: 'class' });
    expect(view(t).days[0].why.replace(/\u00a0/g, ' ')).toMatch(/classes until 8:00 PM leave 1 h of study time/);
  });
  it('lists what is left out, what is kept, and later dates', () => {
    const s = study(new Student());
    s.put('events', 'h', { k: 'event', n: 'Hackathon', d: addDays(T, 2) });
    s.do(
      skipDate(
        s.w.dated.find((e) => e.id === 'h')!,
        true,
      ),
    );
    s.put('study', 'os', { off: 1 });
    s.exam('e2', 'ds', addDays(T, 5));
    s.put('tasks', 'k', { k: 'task', n: 'Form', m: 20, due: addDays(T, 11) });
    const v = view(s);
    expect(v.out.map((x) => x.n)).toEqual(['Hackathon', 'OS']);
    expect(v.kept!.say.replace(/\u00a0/g, ' ')).toMatch(/only DS exam is planned/);
    expect(v.later.map((x) => [x.id, x.left])).toEqual([
      ['k', 11],
      ['e1', 20],
    ]);
  });
  it("keeps the student's own aim for that week only", () => {
    const s = study(new Student());
    s.do(setAim('Finish trees', T));
    expect(view(s).aim).toEqual({ say: 'Finish trees', own: true, from: 'own' });
    expect(view(s, addDays(T, 7)).aim?.own).toBe(false);
    s.do(setAim('', T));
    expect(view(s).aim!.own).toBe(false);
  });
});

describe('changing one day', () => {
  it('cancels a class on one day only, and brings it back', () => {
    const s = study(new Student()),
      free = (d: string) => freeSpans(honour(s.w, T), d).reduce((n, [a, b]) => n + b - a, 0),
      was = [free(T), free(addDays(T, 2)), free(addDays(T, 7))];
    s.do(cancelClass(s.w, 'c1', T, true, T));
    expect(free(T)).toBe(was[0] + 60);
    expect([free(addDays(T, 2)), free(addDays(T, 7))]).toEqual(was.slice(1));
    expect(view(s).days[0].gone).toEqual([{ id: 'c1', n: 'OS class' }]);
    s.do(cancelClass(s.w, 'c1', addDays(T, 7), true, T));
    expect(free(addDays(T, 9))).toBe(was[1]);
    expect(cancelClass(s.w, 'c1', T, true, T).changes).toEqual([]);
    expect(cancelClass(s.w, 'c1', addDays(T, 1), true, T).changes).toEqual([]);
    s.do(cancelClass(s.w, 'c1', T, false, T)).do(cancelClass(s.w, 'c1', addDays(T, 7), false, T));
    expect([free(T), free(addDays(T, 2)), free(addDays(T, 7))]).toEqual(was);
  });
  it('takes hours on one day, gives them back, and can make them repeat', () => {
    const s = new Student().subject('ds', 9);
    s.do(takeTime(s.w, T, '19:00', '20:30', 'Doctor', T));
    const line = s.w.days.get(T)!.busy![0];
    expect(freeSpans(s.w, T)[0][0]).toBe(mins('20:30'));
    s.do(repeatTime(s.w, T, line, [1, 3], 'b1', T));
    expect(s.w.days.get(T)!.busy).toBeUndefined();
    expect(freeSpans(s.w, addDays(T, 2))[0][0]).toBe(mins('20:30'));
    s.do(takeTime(s.w, T, '21:00', '21:30', '', T));
    s.do(giveTimeBack(s.w, T, s.w.days.get(T)!.busy![0], T));
    expect(s.w.days.get(T)!.busy).toBeUndefined();
    expect(takeTime(s.w, T, '20:00', '20:00', 'x', T).changes).toEqual([]);
  });
  it('takes several days off at once', () => {
    const s = study(new Student());
    s.do(dayOff(addDays(T, 1), true, T, addDays(T, 3)));
    expect(view(s).days.map((d) => d.off)).toEqual([false, true, true, true, false, false, false]);
  });
});

describe('does it fit', () => {
  /** One topic more than what fits, whatever the planner thinks that is. */
  const tight = () => {
    for (let n = 6; n < 60; n++) {
      const s = new Student({ cap: 45, capOff: 45 }).subject('ds', n).exam('e1', 'ds', addDays(T, 12), { rv: 1 });
      if (!plan(s).fits[0].fits) return s;
    }
    throw new Error('everything fits');
  };
  it('names what does not fit, and only offers room that really works', () => {
    const s = tight(),
      p = plan(s),
      [f] = fitLines(p, s.w);
    expect(f.fits).toBe(false);
    expect(f.left.length).toBeGreaterThan(0);
    plain(f.say.replace(/\u00a0/g, ' '));
    const room = makeRoom(s.w, now(), [], 'e1');
    expect(room.length).toBeGreaterThan(0);
    for (const r of room) {
      const t = new Student();
      t.b = s.b;
      t.do(r.do);
      expect(fitLines(plan(t), t.w)[0].fits).toBe(true);
    }
  });
  it('offers nothing when it fits, and nothing false when nothing helps', () => {
    const s = study(new Student());
    expect(makeRoom(s.w, now(), [], 'e1')).toEqual([]);
    const t = new Student({ win: ['20:00-20:45'], winOff: ['20:00-20:45'] })
      .subject('ds', 40)
      .exam('e1', 'ds', addDays(T, 5));
    expect(makeRoom(t.w, now(), [], 'e1')).toEqual([]);
  });
});

describe('trying a move first', () => {
  it('shows exactly what the real change then does', () => {
    const s = study(new Student());
    const p = plan(s),
      row = p.days[0].rows.find((r) => r.type === 'session' && r.kind === 'learn')!,
      ref = refOf(row, s.w)!,
      to = addDays(T, 5),
      before = JSON.stringify(s.b),
      pre = preview(s.w, now(), [], moveWork(s.w, ref, to, T), selfKey(ref));
    expect(JSON.stringify(s.b)).toBe(before);
    pre.say.forEach((x) => plain(x.replace(/\u00a0/g, ' ')));
    s.do(pre.do);
    const q = plan(s),
      day = (n: string) =>
        q.days.slice(0, 14).find((d) => d.rows.some((r) => r.type === 'session' && !r.done && r.n.startsWith(n)))?.d;
    expect(q.days[5].rows.some((r) => r.ref?.[0] === ref.id)).toBe(true);
    for (const m of pre.moves) expect(day(m.n) || null).toBe(m.to);
  });
  it('warns about a day after the exam, a deadline or a day off', () => {
    const s = study(new Student());
    s.put('tasks', 'k', { k: 'task', n: 'Form', m: 20, due: addDays(T, 4) });
    s.do(dayOff(addDays(T, 3), true, T));
    expect(moveWarning(s.w, { kind: 'task', id: 'k' }, addDays(T, 5))).toMatch(/due/);
    expect(moveWarning(s.w, { kind: 'learn', id: 'ds0' }, addDays(T, 21))).toMatch(/not before DS exam/);
    expect(moveWarning(s.w, { kind: 'learn', id: 'ds0' }, addDays(T, 3))).toMatch(/day off/);
    expect(moveWarning(s.w, { kind: 'learn', id: 'ds0' }, addDays(T, 5))).toBe('');
  });
  it('does not move repeating things or into the past', () => {
    const s = study(new Student()).put('tasks', 'r', { k: 'task', n: 'Walk', m: 20, rep: [1] });
    expect(moveWork(s.w, { kind: 'task', id: 'r' }, addDays(T, 1), T).changes).toEqual([]);
    expect(moveWork(s.w, { kind: 'learn', id: 'ds0' }, addDays(T, -1), T).changes).toEqual([]);
  });
  it('a copy with changes equals the stored student with them', () => {
    const s = study(new Student());
    const l = [
      ...dayOff(addDays(T, 1), true, T).changes,
      ...cancelClass(s.w, 'c1', T, true, T).changes,
      { b: 'events', id: 'n', f: { k: 'exam', n: 'New', s: 'os', d: addDays(T, 9) } },
      { b: 'events', id: 'e1', f: { del: 1 } },
      { b: 'study', id: 'ds0', f: { d: T } },
      { b: 'setup', id: 'me', f: { cap: 90 } },
    ];
    const copy = withChanges(s.w, l);
    s.do(l);
    const strip = (x: unknown) =>
      JSON.stringify(x, (k, v) => (k === 'u' || k === 'k' ? undefined : v instanceof Map ? [...v] : v));
    for (const k of ['me', 'busy', 'subs', 'tops', 'tasks', 'dated'] as const)
      expect(JSON.parse(strip(copy[k]))).toEqual(JSON.parse(strip(s.w[k])));
    expect(copy.days.get(addDays(T, 1))!.off).toBe(1);
  });
});

describe('a lighter or a fuller week', () => {
  const lived = (held: number) => {
    const s = new Student({ made: addDays(T, -20), cap: 90 }).subject('ds', 30);
    for (let i = 1; i <= 10; i++) {
      const d = addDays(T, -i),
        b = 'log-' + d.slice(0, 7);
      s.put(b, d, { k: 'day', d, pl: ['top:ds0#0|x'] });
      if (i <= held) s.put(b, d + ':x', { k: 'did', d, key: 'top:ds0#0', n: 'x', m: 30, a: '20:00', t: 'learn' });
    }
    return s;
  };
  it('suggests it only with enough to go by', () => {
    expect(weekLoad(new Student().w, T).suggest).toBe(null);
    expect(weekLoad(lived(3).w, T).suggest).toBe(-1);
    expect(weekLoad(lived(7).w, T).suggest).toBe(null);
    expect(weekLoad(lived(10).w, T).suggest).toBe(1);
    for (const n of [3, 7, 10]) plain(weekLoad(lived(n).w, T).say);
  });
  it('changes the plan for this week alone', () => {
    const s = lived(10),
      minutes = (d: string) => plan(s, d).days[0].rows.reduce((n, r) => n + (r.type === 'session' ? r.b - r.a : 0), 0);
    const was = minutes(T);
    s.do(setLevel(-1, T));
    expect(levelNow(s.w, addDays(T, 6))).toBe(-1);
    expect(levelNow(s.w, addDays(T, 7))).toBe(0);
    expect(minutes(T)).toBeLessThan(was);
    s.do(setLevel(0, T));
    expect(honour(s.w, T)).toBe(s.w);
    expect(mondayOf(addDays(T, 6))).toBe(T);
  });
});

describe('the weeks after this one, and the usual day', () => {
  it('says what is planned, and only dates where the plan ends', () => {
    const s = study(new Student());
    s.exam('e9', 'os', addDays(T, 26));
    s.put('events', 'v', { k: 'break', n: 'Fest', d: addDays(T, 8), b: addDays(T, 9) });
    const p = plan(s),
      l = weeksAhead(p, s.w, 5);
    expect(l.map((x) => x.from)).toEqual([7, 14, 21, 28, 35].map((n) => addDays(mondayOf(T), n)));
    expect(l[0].plan).toBe(
      p.days
        .filter((d) => d.d >= l[0].from && d.d <= l[0].to)
        .reduce((n, d) => n + d.rows.filter((r) => r.type === 'session').reduce((a, r) => a + r.b - r.a, 0), 0),
    );
    expect(l[0].say).toMatch(/planned\. No classes: Fest$/);
    expect(l[4].say).toBe('Not planned yet');
    expect(l.flatMap((x) => x.dates.map((y) => y.n))).toContain('os exam'.replace('os', 'OS'));
  });
  it('brings the usual day back in one step', () => {
    const s = study(new Student());
    s.do(lighterDay(addDays(T, 1), true, T)).do(cancelClass(s.w, 'c1', addDays(T, 2), true, T));
    expect(changedDay(s.w, addDays(T, 1))).toBe(true);
    s.do(usualDay(s.w, addDays(T, 1), T)).do(usualDay(s.w, addDays(T, 2), T));
    expect(changedDay(s.w, addDays(T, 1)) || changedDay(s.w, addDays(T, 2))).toBe(false);
    expect(usualDay(s.w, addDays(T, 1), T).changes).toEqual([]);
  });
});
