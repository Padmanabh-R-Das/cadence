import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/model/dates';
import { fromElsewhere, lookOf, noted, whatChanged } from '../../src/model/parts/changes';
import type { Change } from '../../src/model/types';
import { plain, Student, T } from './help';

const NOW = 1_800_000_000_000;
const setup = () =>
  new Student()
    .subject('ds', 3)
    .exam('e1', 'ds', addDays(T, 20))
    .put('tasks', 'k1', { k: 'task', n: 'Form', m: 20, due: addDays(T, 2) });
const auto = (s: Student, l: Change[], at = NOW, id = 'c' + at) =>
  s.do(noted(s.b, l, { n: 'The exam moved', why: 'The college changed it', m: 30, at, d: T, id }));
const see = (s: Student, seen = s.b, since = NOW - 1) => whatChanged(lookOf(seen), s.b, s.p, since, T, NOW + 5);

describe('what Cadence did by itself', () => {
  it('is said once with its reason, and taken back exactly', () => {
    const s = setup(),
      before = structuredClone(s.b);
    auto(s, [{ b: 'events', id: 'e1', f: { d: addDays(T, 25), rv: 5 } }]);
    const v = see(s, before);
    expect(v.fresh).toHaveLength(1);
    expect(v.fresh[0]).toMatchObject({
      n: 'The exam moved',
      why: 'The college changed it',
      m: 30,
      by: 'cadence',
      can: true,
    });
    expect(v.say).toBe('The exam moved.');
    s.do(v.fresh[0].do);
    expect({ ...s.b.events.e1, u: 0 }).toEqual({ ...before.events.e1, u: 0 });
    const w = see(s, s.b);
    expect(w.fresh[0]).toMatchObject({ undone: true, can: true });
    s.do(w.fresh[0].do);
    expect(s.b.events.e1.d).toBe(addDays(T, 25));
  });
  it('leaves alone what was changed since', () => {
    const s = setup();
    auto(s, [{ b: 'events', id: 'e1', f: { d: addDays(T, 25), rv: 5 } }]);
    s.put('events', 'e1', { d: addDays(T, 30) });
    const x = see(s).fresh[0];
    expect(x.do.say).toContain('stays as it is');
    s.do(x.do);
    expect(s.b.events.e1).toMatchObject({ d: addDays(T, 30), rv: 3 });
    const t = setup();
    auto(t, [{ b: 'events', id: 'e1', f: { d: addDays(T, 25) } }]);
    t.put('events', 'e1', { d: addDays(T, 30) });
    expect(see(t).fresh[0].can).toBe(false);
  });
  it('takes back something new as a whole, unless it was changed', () => {
    const add: Change[] = [{ b: 'tasks', id: 'n1', f: { k: 'task', n: 'New one', m: 30 } }];
    const s = setup();
    auto(s, add);
    s.do(see(s).fresh[0].do);
    expect(s.w.tasks.map((t) => t.id)).toEqual(['k1']);
    s.do(see(s).fresh[0].do);
    expect(s.w.tasks).toHaveLength(2);
    s.put('tasks', 'n1', { m: 90 });
    expect(see(s).fresh[0].can).toBe(false);
  });
  it('brings back what it removed', () => {
    const s = setup();
    auto(s, [{ b: 'tasks', id: 'k1', f: { del: 1 } }]);
    expect(s.w.tasks).toEqual([]);
    s.do(see(s).fresh[0].do);
    expect(s.w.tasks[0].n).toBe('Form');
  });
  it('writes nothing when nothing would change, survives damaged rows, and forgets after 21 days', () => {
    const s = setup();
    expect(noted(s.b, [{ b: 'tasks', id: 'k1', f: { m: 20 } }], { n: 'x', at: NOW, d: T, id: 'c' })).toEqual([]);
    s.put('log-2027-01', 'bad', { k: 'chg', d: T, at: NOW, n: 'Broken', bk: ['{', '[1]', '["a","b","c",null,null]'] });
    expect(see(s).fresh[0].can).toBe(false);
    auto(s, [{ b: 'tasks', id: 'k1', f: { m: 50 } }], NOW - 22 * 864e5);
    expect(see(s, s.b, 0).fresh).toHaveLength(1);
    auto(s, [{ b: 'tasks', id: 'k1', f: { m: 60 } }], NOW - 864e5);
    expect(see(s).older).toHaveLength(1);
  });
});

describe('what another device did', () => {
  it('says each thing in plain words and can take it back', () => {
    const s = setup(),
      seen = lookOf(structuredClone(s.b));
    s.do([
      { b: 'events', id: 'e1', f: { d: addDays(T, 22) } },
      { b: 'tasks', id: 'k1', f: { d: T } },
      { b: 'tasks', id: 'k9', f: { k: 'task', n: 'Print notes', m: 10, due: addDays(T, 1) } },
      { b: 'study', id: 'ds0', f: { n: 'Arrays' } },
      { b: 'study', id: 'ds1', f: { del: 1 } },
      { b: 'setup', id: 'me', f: { cap: 90 } },
    ]);
    const l = fromElsewhere(seen, s.b, T);
    expect(l.map((x) => x.n.replace(/\u00a0/g, ' ')).sort()).toEqual([
      'Added the task Print notes, due tomorrow',
      'DS exam moved from Sun 7 Feb to Tue 9 Feb',
      'Finished the task Form',
      'Removed the topic ds topic 1',
      'Renamed the topic ds topic 0 to Arrays',
      'Your study times changed',
    ]);
    l.forEach((x) => plain(x.n));
    for (const x of l) s.do(x.do);
    expect(fromElsewhere(seen, s.b, T)).toEqual([]);
    expect(s.w.tops.map((t) => t.n)).toEqual(['ds topic 0', 'ds topic 1', 'ds topic 2']);
  });
  it('stays silent on things that move by themselves', () => {
    const s = setup(),
      seen = lookOf(structuredClone(s.b));
    s.put('study', 'ds0', { x: 1, r: 1, rn: T, pf: 1 }).put('setup', 'track-cf', { k: 'track', on: 1 });
    expect(fromElsewhere(seen, s.b, T)).toEqual([]);
  });
  it('says a whole subject in one line, and takes it back with its topics', () => {
    const s = setup(),
      seen = lookOf(structuredClone(s.b));
    s.subject('os', 12);
    const l = fromElsewhere(seen, s.b, T);
    expect(l.map((x) => x.n)).toEqual(['Added the subject OS']);
    s.do(l[0].do);
    expect([s.w.subs.length, s.w.tops.length]).toEqual([1, 3]);
  });
  it('does not repeat what Cadence did on the other device', () => {
    const s = setup(),
      seen = structuredClone(s.b);
    auto(s, [{ b: 'events', id: 'e1', f: { d: addDays(T, 25) } }]);
    s.put('tasks', 'k1', { due: addDays(T, 5) });
    const v = see(s, seen);
    expect(v.fresh.map((x) => x.by)).toEqual(['cadence', 'device']);
    expect(v.say).toBe('2\u00a0things changed since you last looked.');
    expect(whatChanged(null, s.b, s.p, NOW + 1, T, NOW + 5)).toMatchObject({ fresh: [], say: '' });
  });
});

it('says when the student’s own AI did it', () => {
  const s = setup();
  s.do(noted(s.b, [{ b: 'tasks', id: 'k1', f: { m: 60 } }], { n: 'Updated Form', by: 'ai', at: NOW, d: T, id: 'c1' }));
  const x = see(s).fresh[0];
  expect(x).toMatchObject({ by: 'ai', can: true });
  s.do(x.do);
  expect(s.w.tasks[0].m).toBe(20);
});
