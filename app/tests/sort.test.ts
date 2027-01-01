import { describe, expect, it } from 'vitest';
import { addDays } from '../src/model/dates';
import { results } from '../src/model/parts/results';
import {
  goalViews,
  ladderViews,
  mileViews,
  saveGoal,
  saveMile,
  saveRung,
  stepTask,
  type MileForm,
} from '../src/model/parts/roadmap';
import {
  canFinish,
  clashes,
  linkTask,
  moveBefore,
  notOnRoad,
  openByTask,
  proposals,
  setFinishes,
  unlinkTask,
} from '../src/model/parts/sort';
import { starsOf } from '../src/model/parts/stars';
import { Student, T, TRACKS } from './parts/help';

const views = (s: Student, d = T) => mileViews(s.w, s.p, TRACKS, d);
const mile = (s: Student, id: string, d = T) => {
  const v = views(s, d);
  return [...v.missed, ...v.open, ...v.done, ...v.parked].find((x) => x.id === id)!;
};
const add = (s: Student, id: string, n: string, o: Partial<MileForm> = {}) =>
  s.do(saveMile({ n, src: 'yes', to: 1, by: addDays(T, 40), ...o }, id, null, 0, T));
const task = (s: Student, id: string, n: string, f: Record<string, string | number | number[] | null> = {}) =>
  s.put('tasks', id, { k: 'task', n, m: 45, ...f });
const stars = (s: Student, d = T) => {
  const v = views(s, d);
  return starsOf(goalViews(s.p, v), [...v.missed, ...v.open, ...v.done], ladderViews(s.p, d, s.w), s.p);
};
const ask = (s: Student, d = T) => proposals(s.w, s.p, stars(s, d), d);
const named = (id: string) => ({ id, n: id });

describe('a task that finishes its step', () => {
  it('reaches it on the day it was done, and opens it again when the task is not done', () => {
    const s = new Student();
    add(s, 'm', 'First Kaggle notebook');
    task(s, 'a', 'Write the notebook', { way: 'm', fin: 1 });
    expect(mile(s, 'm').state).toBe('open');
    s.put('tasks', 'a', { d: addDays(T, 2) });
    expect(mile(s, 'm', addDays(T, 5))).toMatchObject({
      state: 'done',
      on: addDays(T, 2),
      won: 'Write the notebook',
      part: 1,
    });
    expect(s.p.miles[0].st ?? null).toBeNull(); // nothing is written
    const r = results(s.w, s.p, addDays(T, 3)).filter((x) => x.id === 'm-m');
    expect(r).toEqual([expect.objectContaining({ d: addDays(T, 2), src: 'A finished task' })]);
    s.put('tasks', 'a', { d: null });
    expect(mile(s, 'm').state).toBe('open');
    expect(results(s.w, s.p, T).filter((x) => x.id === 'm-m')).toEqual([]);
  });
  it('can be opened again without touching the task’s tick', () => {
    const s = new Student();
    add(s, 'm', 'First Kaggle notebook');
    task(s, 'a', 'Write it', { way: 'm', fin: 1, d: T });
    s.do(openByTask(s.w, { id: 'm', n: 'First Kaggle notebook' }));
    expect(mile(s, 'm').state).toBe('open');
    expect(s.w.tasks[0].d).toBe(T);
  });
  it('is not needed: other linked tasks only fill the part', () => {
    const s = new Student();
    add(s, 'm', 'Portfolio online');
    task(s, 'a', 'One', { way: 'm', d: T });
    task(s, 'b', 'Two', { way: 'm' });
    task(s, 'c', 'Gone', { way: 'm', del: 1 });
    expect(mile(s, 'm')).toMatchObject({ state: 'open', part: 0.5 });
  });
  it('never ticks a number', () => {
    const s = new Student();
    add(s, 't', 'Rating 1000', { src: 'typed', to: 1000, v: 600 });
    add(s, 'p', 'Solve 50 problems', { src: 'practice', to: 50 });
    task(s, 'a', 'Contest', { way: 't', fin: 1, d: T });
    task(s, 'b', 'Problems', { way: 'p', fin: 1, d: T });
    expect([mile(s, 't').state, mile(s, 'p').state]).toEqual(['open', 'open']);
    expect(mile(s, 't').part).toBe(0);
    expect(canFinish('t', s.p)).toBe(false);
  });
  it('closes a ladder step the same way', () => {
    const s = new Student();
    s.put('setup', 'l', { k: 'ladder', n: 'Contests', o: 0 });
    s.do(saveRung('r', 'l', { n: 'First contest' }, 0));
    task(s, 'a', 'Sit it', { way: 'r', fin: 1, d: T });
    expect(ladderViews(s.p, T, s.w)[0].rungs[0]).toMatchObject({ is: 'done', d: T, won: 'Sit it' });
    expect(results(s.w, s.p, T).filter((x) => x.id === 'r-r')).toHaveLength(1);
  });
  it('is set when a step is brought into a day and asks for it', () => {
    const s = new Student();
    add(s, 'm', 'Portfolio online');
    s.do(stepTask('k', { n: 'Publish it', m: 45, d: T, from: 'm', fin: true }, T));
    expect(s.w.tasks[0]).toMatchObject({ way: 'm', fin: 1 });
  });
});

describe('proposing where a task belongs', () => {
  const road = () => {
    const s = new Student();
    s.do(saveGoal('g', 'Be a data scientist', null, 0));
    add(s, 'k', 'First Kaggle notebook', { g: 'g' });
    add(s, 'w', 'Portfolio website online', { g: 'g' });
    return s;
  };
  it('names the step when its words and its area agree', () => {
    const s = road();
    task(s, 'a', 'First Kaggle notebook practice');
    const [p] = ask(s);
    expect(p).toMatchObject({ task: 'a', star: 'k', area: 'data' });
    expect(p.why).toBe('Its words match “First Kaggle notebook” and it is in Data science.');
  });
  it('gives only the area, with steps to pick, when the match is weak', () => {
    const s = road();
    task(s, 'a', 'Clean a dataset with pandas');
    const [p] = ask(s);
    expect(p).toMatchObject({ star: null, area: 'data', picks: ['k'] });
    expect(p.why).toContain('no step of yours matches');
  });
  it('never proposes what is linked, refused or removed, and forgets old done tasks', () => {
    const s = road();
    task(s, 'a', 'Kaggle notebook');
    task(s, 'b', 'Kaggle notebook', { way: 'k' });
    task(s, 'c', 'Kaggle notebook', { nw: 1 });
    task(s, 'd', 'Kaggle notebook', { del: 1 });
    task(s, 'e', 'Kaggle notebook', { d: addDays(T, -61) });
    task(s, 'f', 'Kaggle notebook', { d: addDays(T, -60) });
    expect(
      ask(s)
        .map((p) => p.task)
        .sort(),
    ).toEqual(['a', 'f']);
  });
  it('asks two matching words of a habit and of plain study', () => {
    const s = road();
    s.subject('ds', 1, 1, { n: 'Kaggle', sh: 'Kaggle' });
    task(s, 'a', 'Kaggle', { rep: [1] });
    task(s, 'b', 'Study Kaggle', { s: 'ds' });
    expect(ask(s)).toEqual([]);
    task(s, 'c', 'Kaggle notebook', { rep: [1] });
    expect(ask(s).map((p) => [p.task, p.star])).toEqual([['c', 'k']]);
  });
  it('links, unlinks and refuses by the student’s tap only', () => {
    const s = road();
    task(s, 'a', 'Kaggle notebook');
    expect(s.w.tasks[0].way).toBeUndefined();
    s.do(linkTask(named('a'), named('k')));
    expect([s.w.tasks[0].way, s.w.tasks[0].fin ?? null]).toEqual(['k', null]);
    s.do(setFinishes(named('a'), true));
    expect(s.w.tasks[0].fin).toBe(1);
    s.do(unlinkTask(named('a')));
    expect(ask(s)).toHaveLength(1);
    s.do(notOnRoad(named('a')));
    expect(ask(s)).toEqual([]);
  });
});

describe('a task after its step’s date', () => {
  const by = addDays(T, 10);
  const road = () => {
    const s = new Student();
    add(s, 'm', 'Portfolio online', { by });
    return s;
  };
  it('is found by its planned day, or else its due day', () => {
    const s = road();
    task(s, 'late', 'Late', { way: 'm', pd: addDays(by, 2) });
    task(s, 'due', 'Due late', { way: 'm', due: addDays(by, 1) });
    task(s, 'on', 'On the day', { way: 'm', pd: by });
    task(s, 'early', 'Planned in time', { way: 'm', pd: addDays(by, -3), due: addDays(by, 5) });
    task(s, 'done', 'Done', { way: 'm', pd: addDays(by, 2), d: T });
    expect(
      clashes(s.w, 'm', by, T)
        .map((c) => c.task.id)
        .sort(),
    ).toEqual(['due', 'late']);
  });
  it('moves to the day before, never before today', () => {
    const s = road();
    task(s, 'a', 'Late', { way: 'm', pd: addDays(by, 2) });
    const [c] = clashes(s.w, 'm', by, T);
    expect(c.to).toBe(addDays(by, -1));
    expect(clashes(s.w, 'm', by, by)[0].to).toBe(by);
    expect(clashes(s.w, 'm', by, addDays(by, 1))[0].to).toBeNull();
    s.do(moveBefore(c, c.to!));
    expect(clashes(s.w, 'm', by, T)).toEqual([]);
  });
});

describe('a habit and a counted milestone', () => {
  it('is not offered for a milestone its number already counts', () => {
    const s = new Student();
    add(s, 'm60', '60 problems solved alone', { src: 'typed', to: 60 });
    task(s, 'k1', 'One problem, solved alone', { rep: [1, 2, 3, 4, 5] });
    expect(ask(s).find((p) => p.task === 'k1')).toBeUndefined();
  });
});
