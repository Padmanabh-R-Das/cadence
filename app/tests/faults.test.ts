// Every fault that the last council found in the planner, as a student met it.
import { describe, expect, it } from 'vitest';
import { gap, mins } from '../src/model/dates';
import { floorOf, lateNews, semesterOver } from '../src/model/day';
import {
  A,
  addDays,
  begin,
  change,
  go,
  keep,
  minute,
  names,
  open,
  pass,
  plan,
  sessions,
  task,
  today,
  work,
  world,
  wrong,
} from './live';

const T = '2027-01-04'; // a Monday
const ok = (p = plan()) => expect(wrong(world.value, p, minute())).toBe(null);

describe('the clock', () => {
  it('study after midnight has its place in the evening before', () => {
    begin(`${T}T18:00`, {
      subs: [{ n: 'OS', topics: 20, exam: '2027-03-01' }],
      me: { win: ['00:00-02:30'], winOff: ['00:00-02:30'] },
    });
    expect(open(plan())[0].a).toBeGreaterThanOrEqual(1440);
    go('2027-01-05T00:20');
    expect(today.value).toBe(T);
    expect(open(keep()).length).toBeGreaterThan(0);
    ok();
  });
  it('a party from 10 PM to 1 AM keeps the study time free of study', () => {
    begin(`${T}T18:00`, { subs: [{ n: 'OS', topics: 20 }], me: { win: ['20:00-02:00'] } });
    A.busyOnce(T, '22:00', '01:00', 'Party');
    ok();
    expect(open(plan()).every((r) => r.b <= 22 * 60 || r.a >= 25 * 60)).toBe(true);
  });
});

describe('revision and what was never studied', () => {
  it('never revises again and again while topics are still unopened', () => {
    for (const cap of [60, 90, 120, 180, 240])
      for (const D of [2, 3, 5, 7, 10, 14, 21])
        for (const n of [4, 6, 8, 12, 16]) {
          begin(`${T}T10:00`, {
            subs: [{ n: 'X', topics: n, exam: addDays(T, D) }],
            me: { cap, capOff: cap, win: ['16:00-22:00'], winOff: ['16:00-22:00'], practice: 'off' },
          });
          const p = plan(),
            rows = p.days.slice(0, D).flatMap((d) => d.rows.filter((r) => r.type === 'session')),
            many = (k: string) => rows.filter((r) => r.kind === k).length;
          ok(p);
          // everything is opened when there is one session for each topic and one to spare
          if (rows.length >= n + 2) expect([cap, D, n, p.fits[0].left.length]).toEqual([cap, D, n, 0]);
          if (p.fits[0].left.length) expect(many('revise')).toBeLessThanOrEqual(Math.ceil(n / 3));
        }
  });
  it('an exam for which nothing was learnt gets study, not "Revise"', () => {
    begin(`${T}T10:00`, { subs: [{ n: 'DBMS', topics: 9, exam: addDays(T, 2) }] });
    expect(open(plan())[0].kind).toBe('learn');
  });
});

describe('the rest of the day stays as it is', () => {
  const four = [12, 14, 16, 18].map((n, i) => ({ n: 'S' + i, topics: n, exam: addDays(T, 40 + 2 * i) }));
  it('"Not today" takes one session away and changes nothing else', () => {
    begin(`${T}T15:00`, { subs: four, me: { cap: 240, win: ['16:00-22:00'] } });
    const was = names(keep()),
      gone = open(plan())[1];
    A.cantToday(gone);
    expect(names(plan())).toEqual(was.filter((_, i) => i !== 1));
    A.cantToday(open(plan())[0]);
    expect(names(plan())).toEqual(was.slice(2));
    ok();
  });
  it('finishing one, early or late, leaves the others in their order', () => {
    begin(`${T}T15:00`, { subs: four, me: { cap: 240, win: ['16:00-23:00'] } });
    for (let i = 0; i < 9; i++) {
      go(`${addDays(T, i)}T15:50`);
      let left = open(keep()).map((r) => r.key);
      for (const m of [20, 70, 45]) {
        if (left.length < 2) break;
        work(undefined, m);
        expect(open(keep()).map((r) => r.key)).toEqual(left.slice(1));
        left = left.slice(1);
      }
      ok();
    }
  });
  it('the student can still change the order of topics during the day', () => {
    begin(`${T}T15:00`, { subs: [{ n: 'OS', topics: 9, exam: addDays(T, 40) }], me: { practice: 'off' } });
    expect(names(keep())[0]).toBe('OS 1');
    change([{ b: 'study', id: 's0t04', f: { o: -1 } }]);
    expect(names(plan())).toContain('OS 5');
  });
});

describe('dates and deadlines', () => {
  it('late work is said once, and then stays quiet', () => {
    begin(`${T}T15:00`, { subs: [], more: [task('Lab record', { due: addDays(T, 1) }, 'k1')] });
    keep();
    go(`${addDays(T, 2)}T15:00`);
    expect(lateNews(world.value, plan()).map((x) => x.t.n)).toEqual(['Lab record']); // before the day has begun
    keep();
    expect(lateNews(world.value, plan()).map((x) => [x.t.n, x.to])).toEqual([['Lab record', addDays(T, 2)]]);
    expect(open(plan())[0].why).toBe('It was due yesterday, so it goes first now.');
    go(`${addDays(T, 3)}T15:00`);
    keep();
    expect(lateNews(world.value, plan())).toEqual([]);
    expect(names(plan())).toContain('Lab record'); // it is still in the plan
  });
  it('a quiz covers what was learnt so far, not the whole subject, and is marked as a guess', () => {
    begin(`${T}T10:00`, { subs: [{ n: 'DBMS', topics: 16 }], me: { practice: 'off' } });
    for (const i of [0, 1, 2, 3, 4]) A.tickTopic(`s0t0${i}`, true);
    change([A.examChange('DBMS quiz', 's0', addDays(T, 5))]);
    const [f] = plan().fits;
    expect([f.scope, f.fits, f.left.length]).toEqual(['guess', true, 0]);
    expect(open(plan(), 6).length).toBeGreaterThan(0); // the subject goes on after it
    ok();
  });
  it('a second internal can start where the first one ended', () => {
    begin(`${T}T10:00`, {
      subs: [{ n: 'CN', topics: 10, exam: addDays(T, 20), f: { n: 'CN internal 2', cf: 5 } }],
      me: { practice: 'off' },
    });
    expect(plan().fits[0].need).toBe(5 * 45);
    expect(names(plan())[0]).toBe('CN 6');
  });
  it('an exam without a time is over in the evening, and that evening is not for it', () => {
    begin(`${T}T10:00`, {
      subs: [
        { n: 'OS', topics: 6, exam: addDays(T, 9) },
        { n: 'CN', topics: 20, exam: addDays(T, 30) },
      ],
    });
    for (const i of [0, 1, 2]) A.tickTopic(`s0t0${i}`, true);
    expect(sessions(plan(), 9).some((r) => r.s === 's0')).toBe(false); // seen from far away
    go(`${addDays(T, 9)}T18:30`);
    const p = keep();
    expect([p.days[0].exam, p.fits.some((f) => f.ev.id === 'e0')]).toEqual([null, false]);
    expect(open(p).some((r) => r.s === 's0')).toBe(false);
    go(`${addDays(T, 9)}T08:00`);
    expect(plan().days[0].exam?.id).toBe('e0');
  });
  it('the morning of an exam holds one short look, and nothing else for it', () => {
    begin(`${T}T10:00`, {
      subs: [{ n: 'OS', topics: 6, exam: addDays(T, 3), f: { a: '14:00', b: '17:00' } }],
      me: { win: ['08:00-12:00', '19:00-22:00'], practice: 'off' },
    });
    for (let i = 0; i < 6; i++) A.tickTopic(`s0t0${i}`, true);
    go(`${addDays(T, 3)}T07:00`);
    const l = open(keep()).filter((r) => r.s === 's0');
    expect(l.map((r) => [r.cause, r.b <= 13 * 60, r.b - r.a])).toEqual([['today', true, 30]]);
    expect(floorOf(world.value, plan())).toMatchObject({ counts: false, day: 'exam', row: null });
  });
  it('a task due today at 5 PM is planned before 5 PM', () => {
    begin(`${T}T08:00`, {
      subs: [],
      me: { win: ['15:00-22:00'] },
      more: [task('Form', { m: 30, due: T, dt: '17:00' }), task('Essay', { m: 90, due: addDays(T, 1) })],
    });
    expect(open(plan()).find((r) => r.n === 'Form')!.b).toBeLessThanOrEqual(17 * 60);
  });
});

describe('honest numbers', () => {
  it('the time to spare counts places that could wait, and never less than what is free', () => {
    begin(`${T}T10:00`, {
      subs: [
        { n: 'Small', topics: 5, exam: addDays(T, 49) },
        { n: 'Big', topics: 60 },
      ],
      me: { cap: 120 },
    });
    const [f] = plan().fits;
    expect(f.fits).toBe(true);
    expect(f.spare).toBeGreaterThan(20 * 60); // seven weeks for five topics are not "no room to spare"
  });
  it('recalls come close to their day', () => {
    begin(`${T}T09:00`, {
      subs: [0, 1, 2, 3, 4].map((i) => ({ n: 'S' + i, topics: 16, exam: addDays(T, 88 + i) })),
      me: { cap: 180, capOff: 270, win: ['16:00-22:00'], winOff: ['10:00-13:00', '16:00-22:00'] },
    });
    const late: number[] = [];
    for (let i = 0; i < 70; i++) {
      go(`${addDays(T, i)}T09:00`);
      const due = new Map(world.value.tops.map((t) => [t.id, t.rn]));
      let p = keep(-1);
      for (let k = 0; k < 12 && open(p).length; k++) {
        const r = work();
        if (r.kind === 'recall') for (const id of r.ref!) late.push(gap(due.get(id)!, today.value));
        p = keep(-1);
      }
    }
    late.sort((a, b) => a - b);
    expect(late.length).toBeGreaterThan(80);
    expect([late[late.length >> 1] <= 1, late[Math.floor(late.length * 0.9)] <= 4]).toEqual([true, true]);
  });
  it('coding never takes the place of a topic that would be left out', () => {
    begin(`${T}T10:00`, { subs: [{ n: 'OS', topics: 20, exam: addDays(T, 7) }] });
    const p = plan();
    expect(p.codeWaits?.id).toBe('e0');
    expect(
      p.days
        .slice(0, 7)
        .flatMap((d) => d.rows)
        .some((r) => r.kind === 'code'),
    ).toBe(false);
    begin(`${T}T10:00`, { subs: [{ n: 'OS', topics: 5, exam: addDays(T, 40) }] });
    expect([
      plan().codeWaits,
      plan()
        .days.slice(0, 5)
        .flatMap((d) => d.rows)
        .some((r) => r.kind === 'code'),
    ]).toEqual([null, true]);
  });
  it('a finished semester asks for the next one, a finished mid-semester exam does not', () => {
    begin(`${T}T10:00`, {
      subs: [
        { n: 'OS', topics: 5, exam: addDays(T, 5) },
        { n: 'CN', topics: 5, exam: addDays(T, 7), f: { n: 'CN mid sem' } },
      ],
    });
    go(`${addDays(T, 9)}T10:00`);
    expect(semesterOver(world.value, today.value)).toBe(null);
    change([A.examChange('CN end sem', 's1', addDays(T, 20))]);
    expect(semesterOver(world.value, today.value)).toBe(null);
    go(`${addDays(T, 21)}T10:00`);
    expect(semesterOver(world.value, today.value)).toEqual({ last: addDays(T, 20) });
    expect(
      plan()
        .days.flatMap((d) => d.rows)
        .some((r) => r.type === 'session' && r.s),
    ).toBe(false);
  });
});

describe('one more session', () => {
  it('always gives one, also after the study time, and never at the time of something else', () => {
    begin(`${T}T21:00`, {
      subs: [{ n: 'OS', topics: 20, exam: addDays(T, 40) }],
      me: { cap: 45, win: ['19:00-22:00'], practice: 'off' },
    });
    A.busyOnce(T, '22:20', '23:00', 'Call');
    keep();
    work();
    for (let k = 0; k < 4; k++) {
      A.oneMore();
      const p = keep();
      expect(open(p).length).toBe(1);
      expect(open(p)[0].why).toMatch(/^You asked for one more\./);
      ok(p);
      work();
      pass(3);
    }
  });
  void mins;
});
