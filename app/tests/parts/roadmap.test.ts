import { describe, expect, it } from 'vitest';
import { addDays, gap } from '../../src/model/dates';
import { answer } from '../../src/model/parts/practice';
import {
  answerEvent,
  closeRung,
  courseStart,
  eventsToAsk,
  goalViews,
  ladderViews,
  lateTask,
  mileProblem,
  mileViews,
  moveMile,
  orderRungs,
  parkMile,
  passMile,
  phaseView,
  removeGoal,
  removeLadder,
  removePhase,
  reopenMile,
  reopenRung,
  road,
  saveGoal,
  saveHabit,
  saveMile,
  savePhase,
  saveRung,
  setCourseStart,
  stopHabit,
  typeValue,
  waysOn,
  type MileForm,
} from '../../src/model/parts/roadmap';
import { pickParts, templates } from '../../src/model/parts/templates';
import { plain, Student, T, track, TRACKS } from './help';

const miles = (s: Student, d = T) => mileViews(s.w, s.p, TRACKS, d);
const form = (o: Partial<MileForm> = {}): MileForm => ({
  n: 'Rating 1000',
  src: 'typed',
  to: 1000,
  by: addDays(T, 40),
  un: 'rating',
  v: 600,
  ...o,
});
const add = (s: Student, o: Partial<MileForm> = {}, id = 'm1', d = T) => s.do(saveMile(form(o), id, null, 0, d));

describe('milestones', () => {
  it('draws a straight line from the day it was set', () => {
    const s = new Student();
    add(s);
    const v = (n: number) => miles(s, addDays(T, n)).open[0];
    expect([v(0).due, v(0).behind, v(0).say]).toEqual([600, 0, '600 of 1000 rating. On time.']);
    expect(v(20).due).toBe(795);
    expect(v(20).behind).toBe(195);
    expect(v(0).perDay).toBeCloseTo(9.8, 1);
  });
  it('says it does not know, instead of zero', () => {
    const s = new Student();
    add(s, { v: null });
    const v = miles(s).open[0];
    expect([v.have, v.behind, v.perDay, v.part]).toEqual([null, null, null, null]);
    plain(v.say);
    s.do(typeValue(s.p.miles[0], 700, addDays(T, 1)));
    expect(miles(s, addDays(T, 1)).open[0]).toMatchObject({ have: 700, at: addDays(T, 1) });
  });
  it('reads problems by itself, from one track or from all', () => {
    const s = new Student();
    add(s, { n: '3 alone', src: 'practice', to: 3, un: null }, 'all');
    add(s, { n: '2 on CSES', src: 'practice', to: 2, ref: 'cses', un: null }, 'one');
    const l = track('cses').steps[0].list;
    s.do(answer(s.w, l[0], 'alone', T)).do(answer(s.w, l[1], 'help', T));
    s.do(answer(s.w, track('a2z').steps[0].list[0], 'alone', T));
    const by = Object.fromEntries(miles(s).open.map((m) => [m.id, m.have]));
    expect(by).toEqual({ all: 2, one: 1 });
    s.do(answer(s.w, l[1], 'alone', addDays(T, 2)));
    expect(
      miles(s, addDays(T, 2))
        .done.map((m) => m.id)
        .sort(),
    ).toEqual(['all', 'one']);
  });
  it('understands a number that should become smaller', () => {
    const s = new Student();
    add(s, { n: 'Rank', to: 100, v: 500, un: null });
    const v = miles(s, addDays(T, 20)).open[0];
    expect(v.due).toBeLessThan(500);
    expect(v.behind).toBe(500 - v.due!);
    s.do(typeValue(s.p.miles[0], 90, addDays(T, 20)));
    expect(miles(s, addDays(T, 20)).done).toHaveLength(1);
  });
  it('offers three ways on from a missed one, and each of them works', () => {
    const s = new Student();
    add(s);
    s.do(typeValue(s.p.miles[0], 800, addDays(T, 30)));
    const d = addDays(T, 45),
      v = miles(s, d);
    expect(v.missed).toHaveLength(1);
    expect(v.next).toBe(null);
    const ways = waysOn(s.p.miles[0], v.missed[0], d);
    expect(ways.map((x) => x.id)).toEqual(['date', 'smaller', 'go']);
    ways.forEach((x) => plain(x.n));
    const after = (i: number) => {
      const t = new Student();
      t.b = s.b;
      t.do(ways[i].do);
      return miles(t, d);
    };
    expect(after(0).open[0]).toMatchObject({ behind: 0, have: 800, due: 800 });
    expect(after(1).done[0].to).toBe(800);
    expect(after(2).parked).toHaveLength(1);
    s.do(parkMile(s.p.miles[0])).do(reopenMile(s.p.miles[0]));
    expect(miles(s, d).missed).toHaveLength(1);
  });
  it('handles a yes or no: passed, or a new day with one line', () => {
    const s = new Student();
    add(s, { n: 'Clear the internship test', src: 'yes', to: 1 });
    const d = addDays(T, 41),
      v = miles(s, d).missed[0];
    expect(v.due).toBe(null);
    expect(waysOn(s.p.miles[0], v, d).map((x) => x.id)).toEqual(['date', 'go']);
    s.do(moveMile(s.p.miles[0], addDays(d, 30), d, null, 'The test moved'));
    expect(s.p.miles[0].nt).toBe('The test moved');
    s.do(passMile(s.p.miles[0], d));
    expect(miles(s, d).done).toHaveLength(1);
  });
  it('refuses what makes no sense, and starts the line again when the number changes', () => {
    expect(mileProblem(form({ n: ' ' }), T)).not.toBe('');
    expect(mileProblem(form({ by: T }), T)).not.toBe('');
    expect(mileProblem(form({ to: NaN }), T)).not.toBe('');
    const s = new Student();
    add(s);
    const d = addDays(T, 20);
    s.do(saveMile(form({ n: 'Better name' }), 'm1', s.p.miles[0], null, d));
    expect(s.p.miles[0]).toMatchObject({ n: 'Better name', from: T });
    s.do(saveMile(form({ to: 1200 }), 'm1', s.p.miles[0], null, d));
    expect(s.p.miles[0]).toMatchObject({ from: d, v0: 600 });
  });
  it('groups them under goals, and keeps them when a goal goes', () => {
    const s = new Student();
    s.do(saveGoal('g1', 'An internship', null, 0));
    add(s, { g: 'g1' });
    expect(goalViews(s.p, miles(s))[0]).toMatchObject({ n: 'An internship', done: 0, miles: [{ id: 'm1' }] });
    s.do(removeGoal(s.p.goals[0], s.p));
    expect([s.p.goals.length, s.p.miles[0].g]).toEqual([0, undefined]);
  });
});

describe('the road', () => {
  it('guesses the start from the semester, and says that it is a guess', () => {
    const at = (sem: number, made: string) => courseStart(new Student({ sem, made }).w)?.d;
    expect(at(1, '2026-09-10')).toBe('2026-08-01');
    expect(at(2, '2026-12-25')).toBe('2026-08-01');
    expect(at(2, '2027-02-01')).toBe('2026-08-01');
    expect(at(5, '2026-10-01')).toBe('2024-08-01');
    expect(at(1, '2027-01-10')).toBe('2026-08-01');
    const s = new Student({ sem: 3, made: T });
    expect(road(s.w, s.p, 4, T)!.guessed).toBe(true);
    s.do(setCourseStart('2025-09-07'));
    expect(road(s.w, s.p, 4, T)).toMatchObject({ from: '2025-09-07', to: '2029-09-06', guessed: false });
  });
  it('puts the student, the years and the phases in the right order', () => {
    const s = new Student({ sem: 2 });
    s.do(savePhase('p1', { n: 'Spring', a: '2027-01-01', b: '2027-05-31', aim: 'Trees' }));
    s.put('events', 'ev', { k: 'event', n: 'Hackathon', d: '2027-03-01' });
    add(s);
    const r = road(s.w, s.p, 4, T)!;
    expect(r.years.map((y) => y.is)).toEqual(['now', 'ahead', 'ahead', 'ahead']);
    expect(r.years.map((y) => y.n)[0]).toBe('First year');
    expect(r.phase!.id).toBe('p1');
    expect(r.phases[0].at).toBeLessThan(r.now);
    expect(r.phases[0].to).toBeGreaterThan(r.now);
    expect(r.day).toBe(gap('2026-08-01', T) + 1);
    expect(r.dots.map((x) => x.kind)).toEqual(['mile', 'event']);
    expect(road(new Student({ sem: 0 }).w, s.p, 4, T)).toBe(null);
  });
  it('keeps the student on the road after the course has ended', () => {
    const s = new Student({ sem: 8 });
    const r = road(s.w, s.p, 4, '2030-01-01')!;
    expect([r.now, r.years.every((y) => y.is === 'past')]).toEqual([1, true]);
  });
});

describe('a phase', () => {
  const setup = () => {
    const s = new Student();
    s.do(savePhase('p1', { n: 'Spring', a: '2027-01-01', b: '2027-05-31', aim: 'Trees', end: 'Trees alone' }));
    s.do(saveHabit('h1', s.p.phases[0], { n: 'One old problem', days: [2, 4], m: 30 }));
    s.put('tasks', 'k1', { k: 'task', n: 'Late one', m: 30, due: addDays(T, -2) });
    s.put('tasks', 'k2', { k: 'task', n: 'Coming one', m: 30, due: addDays(T, 9) });
    s.put('tasks', 'k3', { k: 'task', n: 'Of another time', m: 30, due: '2027-08-01' });
    s.put('events', 'e1', { k: 'event', n: 'Talk', d: addDays(T, -1) });
    s.put('events', 'e2', { k: 'contest', n: 'Round', d: addDays(T, 3) });
    return s;
  };
  it('shows its aim, habits, tasks and events', () => {
    const s = setup(),
      v = phaseView(s.p.phases[0], s.w, T);
    expect(v).toMatchObject({
      is: 'now',
      aim: 'Trees',
      end: 'Trees alone',
      weeks: 19,
      need: 60,
      have: 5 * 120 + 2 * 180,
    });
    expect([v.tasks.late.length, v.tasks.open.length]).toEqual([1, 1]);
    expect(v.events.map((e) => [e.id, e.ask])).toEqual([
      ['e1', true],
      ['e2', false],
    ]);
  });
  it('asks once about an event, and a past date never counts as gone to', () => {
    const s = setup();
    expect(eventsToAsk(s.w, T).map((e) => e.id)).toEqual(['e1']);
    s.do(answerEvent({ id: 'e1', n: 'Talk' }, false));
    expect(eventsToAsk(s.w, T)).toEqual([]);
    s.do(answerEvent({ id: 'e1', n: 'Talk' }, true, 'Met a senior'));
    expect(phaseView(s.p.phases[0], s.w, T).events[0]).toMatchObject({ went: true, came: 'Met a senior' });
    expect(eventsToAsk(s.w, addDays(T, 60))).toEqual([]);
  });
  it('gives a late task three ways on', () => {
    const s = setup(),
      t = s.w.tasks.find((x) => x.id === 'k1')!,
      w = lateTask(t, T);
    const run = (i: number, d?: string) => {
      const x = new Student();
      x.b = s.b;
      return x.do(w[i].do(d)).w.tasks.find((y) => y.id === 'k1');
    };
    expect(run(0)).toMatchObject({ pd: T, due: T });
    expect(run(1, addDays(T, 5))!.due).toBe(addDays(T, 5));
    expect(run(2)).toBeUndefined();
  });
  it('stops a habit, and lets everything stay when the phase is removed', () => {
    const s = setup();
    s.do(stopHabit({ id: 'h1', n: 'x' }, T));
    expect(phaseView(s.p.phases[0], s.w, T)).toMatchObject({ need: 0, habits: [{ on: false }] });
    s.do(removePhase(s.p.phases[0], s.w));
    expect(s.p.phases).toEqual([]);
    expect(s.w.tasks).toHaveLength(4);
  });
  it('refuses a phase or a habit that makes no sense', () => {
    expect(savePhase('p', { n: 'x', a: '2027-02-01', b: '2027-01-01' }).changes).toEqual([]);
    const s = setup();
    expect(saveHabit('h', s.p.phases[0], { n: 'x', days: [], m: 30 }).changes).toEqual([]);
  });
});

describe('ladders and templates', () => {
  it('offers a road for every year, in plain words, and gives no part twice', () => {
    for (const sem of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const s = new Student({ sem, made: sem % 2 ? '2026-08-20' : '2027-01-18' }),
        d = s.w.me.made,
        l = templates(s.w, s.p, 4, d);
      expect(l.filter((t) => t.yours).map((t) => t.year)).toEqual([Math.ceil(sem / 2)]);
      for (const t of l) for (const p of t.parts) plain(p.n + '. ' + p.about.replace(/\u00a0/g, ' '));
      const mine = l.find((t) => t.yours)!;
      const ids = mine.parts.map((p) => p.id);
      s.do(pickParts(mine.year, ids, s.w, s.p, 4, d));
      expect(s.p.phases.length + s.p.miles.length + s.p.ladders.length + s.w.tasks.length).toBe(ids.length);
      expect(pickParts(mine.year, ids, s.w, s.p, 4, d).changes).toEqual([]);
      expect(
        templates(s.w, s.p, 4, d)
          .find((t) => t.yours)!
          .parts.every((p) => p.have),
      ).toBe(true);
      for (const m of s.p.miles) expect(m.by > d && m.from >= d && m.by > m.from).toBe(true);
      for (const m of miles(s, d).open) expect(m.behind || 0).toBe(0);
      for (const r of ladderViews(s.p, d).flatMap((x) => x.rungs)) [r.n, r.act, r.closes].forEach(plain);
      expect(road(s.w, s.p, 4, d)!.phases.length).toBe(s.p.phases.length);
    }
  });
  it('works for three and five year courses, and without a semester', () => {
    for (const len of [0, 3, 5]) {
      const s = new Student({ sem: len ? 2 * len - 1 : 0, made: '2026-08-20' }),
        l = templates(s.w, s.p, len, '2026-08-20');
      expect(l).toHaveLength(4);
      if (len) expect(l[3].yours).toBe(true);
    }
  });
  it('brings the phase along with its habit, and leaves out what is reached already', () => {
    const s = new Student({ sem: 1, made: '2026-08-20' });
    for (const x of track('a2z')
      .steps.flatMap((q) => q.list)
      .slice(0, 45))
      s.do(answer(s.w, x, 'alone', '2026-08-20'));
    s.do(pickParts(1, ['y1a-code', 'y1-40', 'y1-100'], s.w, s.p, 4, '2026-08-20'));
    expect(s.p.phases).toHaveLength(1);
    expect(s.p.miles.map((m) => [m.to, m.v0])).toEqual([[100, 45]]);
  });
  it('shows the step to work on, and lets the student change everything', () => {
    const s = new Student({ sem: 3, made: '2026-08-20' });
    s.do(pickParts(2, ['contests', 'income'], s.w, s.p, 4, T));
    const l = () => ladderViews(s.p, T).find((x) => x.id === 'tp-contests')!;
    expect(l()).toMatchObject({ done: 0, due: null, now: { n: 'The first round' } });
    expect(ladderViews(s.p, T)[1].rungs).toHaveLength(6);
    s.do(closeRung(l().rungs[0], T));
    expect(l().now!.n).toBe('One problem in every round');
    s.do(reopenRung(l().rungs[0]));
    expect(l().done).toBe(0);
    s.do(saveRung('x', 'tp-contests', { n: 'My own', by: addDays(T, -1), url: 'javascript:1' }, 9));
    expect(l().rungs[7]).toMatchObject({ late: true, url: null });
    expect(l().due).toBe(1);
    const ids = l()
      .rungs.map((r) => r.id)
      .reverse();
    s.do(orderRungs(s.p.rungs, ids));
    expect(l().rungs.map((r) => r.id)).toEqual(ids);
    s.do(removeLadder(s.p.ladders[0], s.p));
    expect(s.p.rungs.filter((r) => r.l === 'tp-contests')).toEqual([]);
    expect(s.p.rungs.length).toBeGreaterThan(0);
  });
});
