import { describe, expect, it } from 'vitest';
import { readTopics } from '../../src/data/actions';
import { addDays, gap, weekday } from '../../src/model/dates';
import {
  addMarks,
  courseOf,
  markKnown,
  markNew,
  papersOf,
  placeTopic,
  readUnits,
  setFar,
  topicsIn,
  unitsOf,
  upTo,
} from '../../src/model/parts/subjects';
import { honour, withChanges } from '../../src/model/parts/week';
import { makePlan } from '../../src/model/planner';
import { stateOf, sureOf, type Known } from '../../src/model/show';
import type { World } from '../../src/model/types';
import { mk, sub } from '../small';

const T = '2027-01-18';
const now = { today: T, minute: 360, ms: 0 };
const read = (x: string) => readUnits(x, (y) => readTopics(y));
const did = (w: World, a: { changes: Parameters<typeof withChanges>[1] }) => withChanges(w, a.changes);

describe('a pasted syllabus', () => {
  it('keeps its units', () => {
    expect(
      read('Unit 1: Trees, Graphs, Hashing (8 hours)\nUnit 2: Sorting: merge sort, quick sort, heap sort').map((x) => [
        x.u,
        x.n,
      ]),
    ).toEqual([
      ['Unit 1', 'Trees'],
      ['Unit 1', 'Graphs'],
      ['Unit 1', 'Hashing'],
      ['Unit 2: Sorting', 'Merge sort'],
      ['Unit 2: Sorting', 'Quick sort'],
      ['Unit 2: Sorting', 'Heap sort'],
    ]);
    expect(read('MODULE II - Memory\nPaging\nSegmentation').map((x) => [x.u, x.n])).toEqual([
      ['Module II: Memory', 'Paging'],
      ['Module II: Memory', 'Segmentation'],
    ]);
  });
  it('takes a unit without lines as a topic, and a plain list as it is', () => {
    expect(read('Unit 1: Trees\nUnit 2: Graphs').map((x) => x.n)).toEqual(['Trees', 'Graphs']);
    expect(read('Trees\nGraphs | 2')).toEqual([
      { u: null, n: 'Trees', m: 1 },
      { u: null, n: 'Graphs', m: 2 },
    ]);
  });
});
describe('what is known already', () => {
  const w = mk(sub('ds', 10));
  it('counts as the word of the student, and comes back two a day', () => {
    const x = did(w, markKnown(w, upTo(w, w.tops[4]), 1, T)),
      l = topicsIn(x, 'ds');
    expect(l.map(stateOf)).toEqual([1, 1, 1, 1, 1, 0, 0, 0, 0, 0]);
    expect(sureOf(x, 'ds')).toMatchObject({ shown: 0, word: 5 });
    expect(l.slice(0, 5).map((t) => gap(T, t.rn!))).toEqual([1, 1, 2, 2, 3]);
    expect(makePlan(x, now).days[0].rows.find((r) => r.kind === 'learn')!.ref).toEqual(['ds5']);
    expect(topicsIn(did(x, markNew(x, ['ds1'])), 'ds').map(stateOf)[1]).toBe(0);
    expect(markNew(w, ['ds1']).changes).toEqual([]);
  });
  it('sets several subjects in one step, and never touches what was shown', () => {
    const b = sub('os', 4),
      two = mk({
        subs: [...w.subs, ...b.subs],
        tops: [...w.tops, ...b.tops.map((t, i) => (i === 3 ? { ...t, d: T, st: 3, pf: 1 } : t))],
      }),
      x = did(two, setFar(two, { ds: 2, os: 1 }, T)),
      y = did(x, setFar(x, { ds: 0, os: 1 }, T));
    expect(topicsIn(x, 'ds').filter((t) => t.d)).toHaveLength(2);
    expect(topicsIn(y, 'ds').filter((t) => t.d)).toHaveLength(0);
    expect(stateOf(topicsIn(y, 'os')[3])).toBe(3);
  });
});
describe('order, units and marks', () => {
  it('moves a topic, and it joins the unit it lands in', () => {
    const s = sub('ds', 4),
      w = mk({ ...s, tops: s.tops.map((t, i) => ({ ...t, un: i < 2 ? 'One' : 'Two' })) }),
      x = did(w, placeTopic(w, 'ds3', 0));
    x.tops.sort((a, b) => a.o - b.o);
    expect(x.tops.map((t) => t.id)).toEqual(['ds3', 'ds0', 'ds1', 'ds2']);
    expect(unitsOf(x.tops as Known[]).map((u) => [u.n, u.l.length])).toEqual([
      ['One', 3],
      ['Two', 1],
    ]);
    expect(placeTopic(w, 'ds0', -3).changes).toEqual([]);
  });
  it('keeps marks on the day of the paper', () => {
    const w = mk(sub('ds', 3)),
      x = did(w, addMarks({ s: 'ds', n: 'Quiz 1', d: '2027-01-10', got: 7.5, of: 10 }, 'a'));
    expect(papersOf(x, 'ds')).toEqual([{ id: '2027-01-10:mark:a', n: 'Quiz 1', d: '2027-01-10', got: 7.5, of: 10 }]);
    expect(sureOf(x, 'ds').paper).toEqual({ got: 7.5, of: 10, d: '2027-01-10' });
    expect(addMarks({ s: 'ds', n: 'Quiz', d: '2027-01-10', got: 11, of: 10 }, 'a').changes).toEqual([]);
  });
});
describe('a course at one’s own pace', () => {
  const course = (f = {}) => mk(sub('ml', 12, 1, { kd: 'side', ...f }));
  it('gets its sessions a week and no more', () => {
    const days = makePlan(course({ pw: 2 }), now, [], 40).days,
      by = new Map<string, number>();
    for (const d of days)
      for (const r of d.rows)
        if (r.kind === 'learn') {
          const m = addDays(d.d, -((weekday(d.d) + 6) % 7));
          by.set(m, (by.get(m) || 0) + 1);
        }
    expect([...by.values()].slice(0, 5)).toEqual([2, 2, 2, 2, 2]);
  });
  it('knows its last day from the plan itself, and says when that is too late', () => {
    const w = honour(course({ pw: 2, need: '2027-02-10' }), T),
      c = courseOf(w, now, 'ml');
    expect(c).toMatchObject({ left: 12, late: true });
    expect(gap(T, c.ends!)).toBeGreaterThan(28);
    expect(c.say.replace(/\u00a0/g, ' ')).toBe(
      'At this pace it ends in February, later than you need it. 9 h are left, and the plan gives it about 1 h 30 min a week.',
    );
    expect(courseOf(course({ off: 1 }), now, 'ml').say).toContain('paused');
  });
});
