// What the Roadmap's screens added to the engine: numbers from outside, words for a pace, goals, aims, a pasted plan, results.
import { describe, expect, it } from 'vitest';
import { codeforces, readHandle } from '../../src/data/ratings';
import { addDays, gap } from '../../src/model/dates';
import { aimDay, aimPlan, AIMS, takeAim } from '../../src/model/parts/aims';
import { readPlan, readSpan, rowProblem, takePlan, type PlanRow } from '../../src/model/parts/ownplan';
import { results } from '../../src/model/parts/results';
import * as R from '../../src/model/parts/roadmap';
import { lanes, place, type Mark } from '../../src/ui/roadmap-lay';
import { plain, Student, T, TRACKS } from './help';

const views = (s: Student, d = T) => R.mileViews(s.w, s.p, TRACKS, d);
const mile = (s: Student, id: string, d = T) => {
  const m = views(s, d);
  return [...m.missed, ...m.open, ...m.done, ...m.parked].find((x) => x.id === id)!;
};
const row = (s: Student, id: string) => s.p.miles.find((m) => m.id === id)!;
const put = (s: Student, id: string, f: Record<string, never> | object) =>
  s.put('setup', id, { k: 'mile', n: id, src: 'typed', to: 10, from: T, by: addDays(T, 50), ...f } as never);

describe('where a number comes from', () => {
  it('adds what was solved before Cadence, and never counts it twice', () => {
    const s = new Student();
    s.put('practice', 'a', { k: 'p', st: 'solo', d: T, n: 1 }).put('practice', 'b', {
      k: 'p',
      st: 'solo',
      d: T,
      n: 1,
      pre: 1,
    });
    put(s, 'm', { src: 'practice', to: 300 });
    expect(mile(s, 'm').have).toBe(2);
    put(s, 'm', { src: 'practice', to: 300, pre: 120 });
    expect(mile(s, 'm').have).toBe(121);
  });
  it('averages marks, exams before practice papers, and refuses nonsense', () => {
    const s = new Student().subject('x', 1).subject('y', 1);
    put(s, 'm', { src: 'marks', ref: 'x', to: 80 });
    expect(mile(s, 'm')).toMatchObject({ have: null, say: 'No marks are known yet.' });
    s.put('log-2027-01', 'd1', {
      k: 'did',
      d: T,
      key: 'paper:e',
      n: 'Old paper',
      t: 'paper',
      s: 'x',
      m: 60,
      a: '10:00',
      mk: '20/50',
    });
    expect(mile(s, 'm').have).toBe(40);
    s.exam('e1', 'x', addDays(T, -9)).exam('e2', 'y', addDays(T, -9));
    s.do(R.saveMarks({ id: 'e1', n: 'E1' }, '34 / 50')).do(R.saveMarks({ id: 'e2', n: 'E2' }, '10/50'));
    expect(mile(s, 'm').have).toBe(68);
    s.do(R.addMarks('p1', 'x', 'Last mid-sem', addDays(T, -90), '45/50'));
    expect(mile(s, 'm').have).toBe(79);
    expect(R.averageMarks(s.w)).toBe(59);
    for (const bad of ['60/50', 'ninety', '5/0', '-3/10'])
      expect(R.saveMarks({ id: 'e1', n: 'E1' }, bad).changes).toEqual([]);
    expect(s.w.dated.find((e) => e.id === 'p1')!.k).toBe('paper'); // a past exam would end the plan of the subject
  });
  it('counts the files of code, from the newer of two readings', () => {
    const s = new Student();
    put(s, 'm', { src: 'push', to: 30 });
    expect(mile(s, 'm').have).toBe(null);
    s.do(R.typeValue(row(s, 'm'), 12, T));
    expect(mile(s, 'm').have).toBe(12);
    s.put('setup', 'repo', {
      k: 'repo',
      n: 'a/b',
      at: addDays(T, 1),
      fs: ['1|a.py', '2|b.cpp', '3|README.md', '4|a.py'],
    });
    expect(mile(s, 'm', addDays(T, 1)).have).toBe(2);
  });
  it('keeps the values that were typed, one for each day', () => {
    const s = new Student();
    put(s, 'm', { v: 900, at: addDays(T, -20), un: 'rating', to: 1200 });
    s.do(R.typeValue(row(s, 'm'), 950, T)).do(R.typeValue(row(s, 'm'), 960, T));
    expect(R.valuesOf(row(s, 'm')).map((x) => x.v)).toEqual([900, 960]);
  });
});

it('says a pace the way a person would, and always enough of it', () => {
  expect([
    R.pace(30, 10),
    R.pace(15, 10),
    R.pace(20, 30),
    R.pace(5, 60),
    R.pace(2, 100),
    R.pace(0, 10),
    R.pace(3, 0),
  ]).toEqual(['3 a day', '1.5 a day', '5 a week', '1 a week', '1 every 7 weeks', '', '']);
  for (let left = 1; left < 90; left += 4)
    for (let days = 2; days < 200; days += 9) {
      const x = R.pace(left, days),
        n = parseFloat(x),
        per = / day$/.test(x) ? 1 : /a week$/.test(x) ? 7 : 7 * Number(x.match(/every (\d+)/)![1]);
      expect((n / per) * days).toBeGreaterThanOrEqual(left * 0.97);
    }
  const s = new Student();
  put(s, 'cg', { un: 'CGPA', to: 9, v: 8 });
  put(s, 'later', { un: 'tests', v: 0, from: addDays(T, 30), to: 21 });
  expect(mile(s, 'cg').need).toBe('');
  expect(mile(s, 'later')).toMatchObject({ need: '1 a day' });
  expect(mile(s, 'later').say).toMatch(/^Begins on/);
});

describe('goals', () => {
  it('shows how far all steps are, where they should be, and the next one', () => {
    const s = new Student();
    s.do(R.saveGoal('g', 'A job', addDays(T, 200), 0));
    put(s, 'a', { g: 'g', src: 'yes', to: 1, by: addDays(T, 5), st: 'done', dn: T });
    put(s, 'b', { g: 'g', v: 5, v0: 0, by: addDays(T, 19) });
    put(s, 'c', { g: 'g', src: 'yes', to: 1, by: addDays(T, 90), st: 'parked' });
    const v = R.goalViews(s.p, views(s))[0];
    expect(v.cells.map((x) => x.id)).toEqual(['a', 'b']);
    expect(v.part).toBeCloseTo(0.75);
    expect(v.next!.id).toBe('b');
    expect(R.goalViews(s.p, views(s, addDays(T, 25)))[0].next!.state).toBe('missed');
    s.do(R.reachGoal(s.p.goals[0], T, true));
    expect(R.goalViews(s.p, views(s))[0].reached).toBe(T);
    s.do(R.removeGoal(s.p.goals[0], s.p, true));
    expect([s.p.goals.length, s.p.miles.length]).toEqual([0, 0]);
  });
  it('changes their order with as few writes as possible', () => {
    const s = new Student();
    ['a', 'b', 'c'].forEach((x, i) => s.do(R.saveGoal(x, x + x, null, i)));
    const a = R.orderRows(s.p.goals, ['b', 'a', 'c']);
    expect(a.changes).toHaveLength(2);
    expect(s.do(a).p.goals.map((g) => g.id)).toEqual(['b', 'a', 'c']);
  });
  it('turns a step into a task on the chosen day, which moves no milestone', () => {
    const s = new Student();
    put(s, 'm', { src: 'practice', to: 100 });
    const v = mile(s, 'm');
    expect(R.taskName(v)).toBe('Solve 2 problems alone');
    s.do(R.stepTask('k', { n: R.taskName(v), m: 45, d: addDays(T, 2), from: 'm' }, T));
    expect(s.w.tasks[0]).toMatchObject({ pd: addDays(T, 2), way: 'm', m: 45 });
    s.put('tasks', 'k', { d: T });
    expect(mile(s, 'm').have).toBe(0);
    expect(R.tasksFrom(s.w, 'm')).toHaveLength(1);
    expect(R.stepTask('k', { n: 'x', m: 45, d: addDays(T, -1), from: 'm' }, T).changes).toEqual([]);
  });
});

describe('the road', () => {
  it('grows when a goal lies after graduation, and keeps the days of the course', () => {
    const s = new Student({ sem: 8 }),
      a = R.road(s.w, s.p, 4, T)!;
    s.do(R.saveGoal('g', 'A company', addDays(a.end, 300), 0));
    const b = R.road(s.w, s.p, 4, T)!;
    expect([a.endAt, b.days === a.days, b.endAt < 1, b.to > a.to]).toEqual(
      [1, true, true, true].map((x, i) => (i ? x : a.endAt)),
    );
    expect(b.end).toBe(a.end);
  });
  it('takes the number of years from the student first', () => {
    expect([
      R.courseYears(new Student().w, 3),
      R.courseYears(new Student({ yrs: 5 }).w, 3),
      R.courseYears(new Student({ yrs: 40 }).w),
    ]).toEqual([3, 5, 4]);
  });
});

describe('a road for one aim', () => {
  it('is laid for every semester and every aim, whole, in order and in plain words', () => {
    for (const sem of [1, 2, 3, 4, 5, 6, 7, 8])
      for (const len of [3, 4, 5])
        for (const solved of [0, 260]) {
          const d = sem % 2 ? '2026-09-10' : '2027-01-18',
            s = new Student({ sem, made: d });
          for (const a of AIMS) {
            const by = aimDay(a.id, s.w, len, d),
              p = aimPlan(a.id, by, s.w, s.p, d, solved)!;
            expect(gap(d, by)).toBeGreaterThan(59);
            [
              a.n,
              a.what,
              a.tip,
              a.day,
              p.tight,
              ...p.parts.flatMap((x) => [x.n, x.about.replace(/\u00a0/g, ' ')]),
            ].forEach(plain);
            const ph = p.parts.filter((x) => x.kind === 'phase');
            expect(ph[0].a).toBe(d);
            expect(ph[ph.length - 1].b).toBe(by);
            ph.forEach((x, i) => i && expect(x.a).toBe(addDays(ph[i - 1].b, 1)));
            expect(new Set(p.parts.map((x) => x.id)).size).toBe(p.parts.length);
            const u = new Student({ sem, made: d }).do(
              takeAim(
                a.id,
                by,
                p.parts.map((x) => x.id),
                s.w,
                s.p,
                d,
                solved,
              ),
            );
            expect(u.p.goals).toHaveLength(1);
            for (const m of views(u, d).open) expect([m.behind || 0, m.goal]).toEqual([0, u.p.goals[0].id]);
            expect(views(u, d).missed).toEqual([]);
            expect(
              takeAim(
                a.id,
                by,
                p.parts.map((x) => x.id),
                u.w,
                u.p,
                d,
                solved,
              ).changes,
            ).toEqual([]);
          }
        }
  });
  it('gives a first year more to begin with, and starts from what is solved', () => {
    const d = '2026-12-26',
      one = new Student({ sem: 1, made: d }),
      six = new Student({ sem: 6, made: d }),
      of = (s: Student, before: number) => aimPlan('internship', aimDay('internship', s.w, 4, d), s.w, s.p, d, before)!;
    expect(aimDay('internship', six.w, 4, d)).toBe('2027-06-01');
    expect(aimDay('internship', one.w, 4, d)).toBe('2029-06-01');
    expect(of(one, 0).parts[0].n).toBe('First steps');
    expect(of(six, 0).parts[0].n).toBe('Something to show');
    const n = (x: ReturnType<typeof of>) =>
      x.parts.filter((p) => /problems solved/.test(p.n)).map((p) => parseInt(p.n));
    expect(Math.min(...n(of(six, 120)))).toBeGreaterThan(120);
    expect(aimPlan('gate', addDays(d, 5), six.w, six.p, d)).toBe(null);
  });
  it('takes a habit with its phase, and leaves out what was not chosen', () => {
    const s = new Student({ sem: 5 }),
      by = aimDay('product', s.w, 4, T);
    s.do(takeAim('product', by, ['am-product-build-h-build'], s.w, s.p, T));
    expect([s.p.phases.length, s.w.tasks.length, s.p.miles.length]).toEqual([1, 1, 0]);
  });
});

describe('a pasted plan', () => {
  const D = '2026-12-26',
    s = () => new Student({ sem: 6, made: D });
  const read = (text: string) => readPlan(text, D, s().w, 4);
  const one = (text: string) => read(text)[0] as PlanRow;
  it('understands goals, stretches, days, habits and steps', () => {
    expect(one('Goal: Internship by June 2027')).toMatchObject({ kind: 'goal', n: 'Internship', b: '2027-06-30' });
    expect(one('Jan to Mar 2027: DSA with Striver')).toMatchObject({
      kind: 'phase',
      n: 'DSA with Striver',
      a: '2027-01-01',
      b: '2027-03-31',
    });
    expect(one('Dec 2026 - Feb 2027 Web dev')).toMatchObject({ kind: 'phase', a: '2026-12-01', b: '2027-02-28' });
    expect(one('300 problems by 30 June')).toMatchObject({ kind: 'mile', src: 'practice', to: 300, b: '2027-06-30' });
    expect(one('Codeforces rating 1400 by August 2027')).toMatchObject({
      kind: 'mile',
      src: 'typed',
      to: 1400,
      un: 'rating',
    });
    expect(one('CGPA above 8.5 by 6th sem')).toMatchObject({ kind: 'mile', to: 8.5, un: 'CGPA', n: 'CGPA above 8.5' });
    expect(one('25 applications before May')).toMatchObject({ kind: 'mile', to: 25, b: '2027-04-30' });
    expect(one('Every Mon, Wed and Fri: one old problem 30 min')).toMatchObject({
      kind: 'habit',
      days: [1, 3, 5],
      m: 30,
    });
    expect(one('Mock interview 3 times a week')).toMatchObject({ kind: 'habit', n: 'Mock interview', days: [1, 3, 5] });
    expect(one('Hackathon on 12 March')).toMatchObject({ kind: 'event', b: '2027-03-12' });
    expect(one('- [x] Arrays')).toMatchObject({ kind: 'step', n: 'Arrays', done: true });
    expect(one('Read "may be" the book')).toMatchObject({ kind: 'step' });
    expect(one('Oct 2024: joined college').kind).toBe('skip');
    expect(read('Semester 7')[0]).toMatchObject({ kind: 'phase', a: '2027-08-01', b: '2027-12-31' });
    expect(readSpan('Phase of 6 weeks', { today: D, at: '2027-02-01', start: null, len: 4 })).toMatchObject({
      a: '2027-02-01',
      b: '2027-03-14',
    });
  });
  it('puts all of it on the road in one step, tied together', () => {
    const u = s(),
      rows = read(
        'Goal: GATE\nResume by 15 Feb\nMonth 1-2: Python\n- lists\n- [x] loops\nEvery Sunday one test 2 hours\nLearning path:\n1. NumPy\n2. Pandas',
      );
    expect(rows.every((r) => !rowProblem(r, D))).toBe(true);
    let i = 0;
    u.do(takePlan(rows, (p) => p + i++, u.w, u.p, D));
    expect(u.p.miles[0].g).toBe(u.p.goals[0].id);
    expect(u.p.ladders.map((l) => l.n)).toEqual(['Python', 'Learning path']);
    expect(u.p.rungs.filter((r) => r.d).map((r) => r.n)).toEqual(['Loops']);
    expect(u.w.tasks[0]).toMatchObject({ rep: [0], m: 120, ph: u.p.phases[0].id });
    expect(views(u, D).missed).toEqual([]);
  });
  it('survives anything', () => {
    for (const x of [
      '',
      '\n\n',
      '***\n---',
      '😀',
      '32 March',
      'week 0',
      '99 99 99',
      'by by by',
      ':'.repeat(50),
      'a'.repeat(5000),
      'Jan Feb Mar',
      '1/2/3/4',
      'sem 99',
      '0 problems by today',
    ])
      for (const r of read(x)) {
        expect(r.n.length).toBeLessThanOrEqual(90);
        rowProblem(r, D);
      }
    expect(read(Array(500).fill('one line').join('\n')).length).toBeLessThanOrEqual(120);
  });
});

it('shows what moved with its source, and nothing that is only a tick', () => {
  const s = new Student();
  put(s, 'r', {
    un: 'rating',
    vs: [`${addDays(T, -40)}|900`, `${addDays(T, -2)}|980`],
    v: 980,
    at: addDays(T, -2),
    n: 'Rating 1200',
  });
  put(s, 'same', { vs: [`${addDays(T, -9)}|5`, `${T}|5`] });
  put(s, 'y', { src: 'yes', st: 'done', dn: T });
  s.put('practice', 'p', { k: 'p', st: 'solo', d: T, n: 1 })
    .put('practice', 'q', { k: 'p', st: 'help', d: T, n: 1 })
    .put('practice', 'z', { k: 'p', st: 'solo', d: T, n: 1, pre: 1 });
  s.put('tasks', 't', { k: 'task', n: 'Ticked', m: 30, d: T });
  s.put('events', 'e', { k: 'event', n: 'Hackathon', d: addDays(T, -3), went: 1, came: 'Third place' }).put(
    'events',
    'f',
    { k: 'event', n: 'Talk', d: addDays(T, -3), went: 1 },
  );
  const l = results(s.w, s.p, T);
  expect(l.map((x) => x.id).sort()).toEqual(['e-e', 'm-y', 'solved-0', 'v-r']);
  expect(l.find((x) => x.id === 'v-r')!.say).toMatch(/^980 rating, it was 900/);
  expect(l.find((x) => x.id === 'solved-0')!.n.replace('\u00a0', ' ')).toBe('1 problem solved alone');
  l.forEach((x) => [x.n, x.say.replace(/\u00a0/g, ' '), x.src].forEach(plain));
});

it('reads a rating from Codeforces, and says plainly when it cannot', async () => {
  const get = (body: unknown) => async () => new Response(JSON.stringify(body));
  expect(readHandle('https://codeforces.com/profile/some_one')).toBe('some_one');
  expect(await codeforces('some_one', get({ status: 'OK', result: [{ handle: 'Some_One', rating: 1234 }] }))).toEqual({
    ok: true,
    handle: 'Some_One',
    rating: 1234,
  });
  for (const g of [
    get({ status: 'OK', result: [{ handle: 'x' }] }),
    get({ status: 'FAILED', comment: 'handles: User with handle x not found' }),
    get({}),
    () => Promise.reject(new Error('off')),
  ]) {
    const r = await codeforces('someone', g as never);
    expect(r.ok).toBe(false);
    if (!r.ok) plain(r.say);
  }
  expect((await codeforces('a b', get({}))).ok).toBe(false);
});

describe('the words along the road', () => {
  it('never cover each other, the line or the title', () => {
    const size = (t: string) => t.length * 8;
    for (const [w, h] of [
      [390, 236],
      [320, 236],
      [768, 396],
      [1368, 396],
    ])
      for (let k = 0; k < 40; k++) {
        const y = (x: number) => h - 80 - (h - 130) * Math.sin(Math.PI * (x / w) * 0.6),
          marks = Array.from({ length: 12 }, (_, i): Mark => ({
            id: String(i),
            x: 20 + ((i * 97 + k * 31) % (w - 40)),
            r: 4 + (i % 3) * 5,
            title: ['A paid product of my own', 'Now', 'GATE'][i % 3],
            sub: i % 2 ? 'Final year begins' : '',
            side: i % 2 ? 'up' : 'down',
            pri: i % 5,
          })),
          top = { x: 0, y: 0, w: w / 3, h: 70 },
          l = place(marks, { w, h, most: 120, y, taken: [top], size });
        expect(l.length).toBeGreaterThan(1);
        l.forEach((a, i) => {
          expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= w && a.y + a.h <= h).toBe(true);
          expect(a.x < top.w && a.y < top.h).toBe(false);
          for (const b of l.slice(i + 1))
            expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
          for (let x = a.x; x < a.x + a.w; x += 5) expect(y(x) > a.y && y(x) < a.y + a.h).toBe(false);
        });
      }
  });
  it('lays stretches of the same time beside each other', () => {
    expect(
      lanes([
        { at: 0, to: 0.4 },
        { at: 0.1, to: 0.3 },
        { at: 0.41, to: 0.6 },
      ]),
    ).toEqual([0, 1, 0]);
  });
});
