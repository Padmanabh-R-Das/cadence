import { describe, expect, it } from 'vitest';
import { apply, joinGuest, keepable, type Pending } from '../src/data/merge';
import { addDays } from '../src/model/dates';
import { goalViews, mileViews, saveGoal, saveMile, type MileForm } from '../src/model/parts/roadmap';
import { answerAll, linkTask, notOnRoad, proposals, sortedWorld, sorting } from '../src/model/parts/sort';
import { starsOf } from '../src/model/parts/stars';
import type { Buckets } from '../src/model/types';
import { Student, T, TRACKS } from './parts/help';

const add = (s: Student, id: string, n: string, o: Partial<MileForm> = {}) =>
  s.do(saveMile({ n, src: 'yes', to: 1, by: addDays(T, 40), ...o }, id, null, 0, T));
const task = (s: Student, id: string, n: string, f: Record<string, string | number | null> = {}) =>
  s.put('tasks', id, { k: 'task', n, m: 45, ...f });
const stars = (s: Student) => {
  const v = mileViews(s.w, s.p, TRACKS, T);
  return starsOf(goalViews(s.p, v), [...v.missed, ...v.open, ...v.done], [], s.p);
};
const sort = (s: Student) => sorting(s.w, s.p, stars(s), T);
const road = () => {
  const s = new Student();
  s.do(saveGoal('g', 'Be a web developer', null, 0));
  add(s, 'w', 'Portfolio website online', { g: 'g' });
  add(s, 'r', 'First paying client', { g: 'g' });
  return s;
};

describe('sorting by default', () => {
  it('puts a task under its step without being asked and writes nothing', () => {
    const s = road();
    task(s, 'a', 'Portfolio website: projects page');
    const x = sort(s);
    expect(x.auto.get('a')?.way).toBe('w');
    expect(x.ask).toEqual([]);
    expect(s.w.tasks[0].way).toBeUndefined();
    expect(sortedWorld(s.w, x).tasks[0].way).toBe('w');
    expect(mileViews(sortedWorld(s.w, x), s.p, TRACKS, T).open.find((m) => m.id === 'w')!.part).toBe(0);
  });
  it('asks once for tasks of one name it is not sure of, and one answer holds for all', () => {
    const s = road();
    task(s, 'a', 'Website hero');
    task(s, 'b', 'Website hero', { due: addDays(T, 3) });
    add(s, 'x', 'Website for a client', { g: 'g' });
    const x = sort(s);
    expect(x.ask).toHaveLength(1);
    expect(x.ask[0].also).toHaveLength(1);
    s.do(answerAll([{ id: 'a', n: 'Website hero' }, { id: 'b', n: 'Website hero' }], { way: 'x', nw: null }, 'ok'));
    expect(sort(s).ask).toEqual([]);
    expect(s.w.tasks.map((t) => t.way)).toEqual(['x', 'x']);
  });
  it('lets the student’s word win, and a later task of the same name follows it', () => {
    const s = road();
    task(s, 'a', 'Portfolio website: projects page');
    s.do(linkTask({ id: 'a', n: 'x' }, { id: 'r', n: 'r' }));
    task(s, 'b', 'Portfolio website: projects page');
    expect(sort(s).auto.get('b')?.way).toBe('r');
    s.do(notOnRoad({ id: 'a', n: 'x' }));
    s.put('tasks', 'b', { way: null });
    const x = sort(s);
    expect(x.auto.size).toBe(0);
    expect(x.ask).toEqual([]);
  });
});

describe('a confirmed place stays, also on a second device', () => {
  it('is written through the ordinary change path and survives the cloud and a reload', () => {
    const s = road();
    task(s, 'a', 'Website hero');
    const before = structuredClone(s.b);
    const change = linkTask({ id: 'a', n: 'x' }, { id: 'w', n: 'w' }).changes[0];
    const p: Pending = { ...change, seq: 1, at: 100, was: { way: null, fin: null, nw: null } };
    const sent = keepable(p, before.tasks.a);
    expect(sent).toMatchObject({ way: 'w' });
    const cloud = apply(before, [{ ...change, f: sent }], 100);
    expect(JSON.parse(JSON.stringify(cloud)).tasks.a.way).toBe('w');
  });
  // it was lost here: the account kept its own milestone of that name, and the task went on pointing at the device's copy
  it('keeps the link when a plan made without an account joins one that has the same step', () => {
    const guest = road(),
      cloud = new Student();
    cloud.put('setup', 'me', { k: 'me', made: T });
    add(cloud, 'cw', 'Portfolio website online');
    task(guest, 'a', 'Website hero', { way: 'w' });
    const all: Buckets = apply(cloud.b, joinGuest(guest.b, cloud.b), 5);
    expect(all.tasks.a.way).toBe('cw');
  });
  it('carries the link to the account’s own copy of the same task', () => {
    const guest = road(),
      cloud = road();
    cloud.put('setup', 'me', { k: 'me', made: T });
    task(guest, 'g1', 'Website hero', { way: 'w' });
    task(cloud, 'c1', 'Website hero');
    expect(apply(cloud.b, joinGuest(guest.b, cloud.b), 5).tasks.c1.way).toBe('w');
  });
  // and here: a link to a removed step hid the task from sorting for ever
  it('sorts a task afresh when its step is gone', () => {
    const s = road();
    task(s, 'a', 'Portfolio website: projects page', { way: 'gone' });
    expect(proposals(s.w, s.p, stars(s), T)).toHaveLength(1);
    expect(sort(s).auto.get('a')?.way).toBe('w');
  });
});
