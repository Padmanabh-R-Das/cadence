import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as A from '../src/data/actions';
import { fromBackup, overlay, type Pending } from '../src/data/merge';
import * as S from '../src/data/store';
import type { Buckets } from '../src/model/types';
import { addDays, minuteOf } from '../src/model/dates';
import { readOps } from '../src/model/ops';
import { makePlan, whatMoved } from '../src/model/planner';

// always ten in the morning, or a test run late in the evening would have no evening left to plan
vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 18, 10) });
S.tick.value = Date.now();

const w = () => S.world.value,
  t = () => S.today.value;
const plan = () => makePlan(w(), { today: t(), minute: minuteOf(new Date()), ms: Date.now() });
const open = () => plan().days[0].rows.filter((r) => r.type === 'session' && !r.done);
beforeEach(async () => {
  S.buckets.value = {};
  S.history.value = [];
  if (!S.ready.value) await S.open('guest');
  S.change([
    {
      b: 'setup',
      id: 'me',
      f: { k: 'me', made: t(), win: ['03:00-02:50'], winOff: ['03:00-02:50'], cap: 180, capOff: 180, practice: 'off' },
    },
  ]);
  A.addSubject(
    'Operating Systems',
    [
      ['Processes', 2],
      ['Threads', 1],
      ['Deadlock', 1],
      ['Paging', 1],
    ],
    addDays(t(), 30),
  );
  A.addSubject(
    'Databases',
    [
      ['SQL', 1],
      ['Joins', 1],
      ['Keys', 1],
    ],
    addDays(t(), 40),
  );
});
const undo = () => S.undo(S.history.value[0].id);

describe('doing something again after Undo', () => {
  it('counts a session', () => {
    const r = open()[0];
    A.finish(r);
    undo();
    expect(w().did.length).toBe(0);
    A.finish(open()[0]);
    expect(w().did.length).toBe(1);
  });
  it('takes a day off, busy hours and a solved problem', () => {
    const d = addDays(t(), 3);
    A.dayOff(d, true);
    undo();
    A.dayOff(d, true);
    expect(plan().days[3].off).toBe(true);
    A.busyOnce(addDays(t(), 4), '16:00', '18:00', 'Match');
    undo();
    A.busyOnce(addDays(t(), 4), '16:00', '18:00', 'Match');
    expect(w().days.get(addDays(t(), 4))?.busy).toEqual(['16:00-18:00 Match']);
    S.change([A.solved('lc-two-sum', 'Two sum', null, 'alone')], 'Solved');
    undo();
    S.change([A.solved('lc-two-sum', 'Two sum', null, 'alone')], 'Solved');
    expect(w().probs.has('lc-two-sum')).toBe(true);
  });
  it('shows a second note from an AI after the first was closed', () => {
    const send = (x: string) =>
      S.change(
        readOps([{ do: 'message', text: x }]).ok.flatMap((y) => y.changes),
        'AI',
      );
    send('one');
    S.change([{ b: 'setup', id: 'msg', f: { del: 1 } }]);
    send('two');
    expect([S.buckets.value.setup.msg.n, S.buckets.value.setup.msg.del]).toEqual(['two', undefined]);
  });
});
it('undoing one of two busy blocks leaves the other', () => {
  const d = addDays(t(), 2);
  A.busyOnce(d, '10:00', '11:00', 'Lab');
  A.busyOnce(d, '16:00', '18:00', 'Match');
  S.undo(S.history.value[1].id);
  expect(w().days.get(d)?.busy).toEqual(['16:00-18:00 Match']);
});
it('"Not today" leaves the place empty, and "One more session" fills one', () => {
  const n = open().length;
  expect(n).toBe(4);
  for (let i = n - 1; i >= 0; i--) {
    A.cantToday(open()[0]);
    expect(open().length).toBe(i);
  }
  A.oneMore();
  expect(open().length).toBe(1);
});
it('a stopped session keeps the minutes that were spent', () => {
  const r = open()[0];
  S.change([A.dayChange(t(), { ri: r.key, ra: Date.now() - 20 * 6e4, rm: 45 })]);
  expect(open().filter((x) => x.key === r.key).length).toBe(1);
  A.pause();
  const again = open().find((x) => x.key === r.key)!;
  expect(again.b - again.a).toBe(25);
  A.finish(again);
  expect(w().did[0].m).toBe(45);
});
it('one AI answer can build on itself', () => {
  const d = addDays(t(), 2),
    r = readOps([
      { do: 'busy', date: d, from: '10:00', to: '11:00', title: 'Lab' },
      { do: 'busy', date: d, from: '16:00', to: '18:00', title: 'Match' },
      { do: 'add_subject', name: 'Aptitude', topics: ['Ratios', 'Series'] },
      { do: 'add_exam', title: 'Aptitude test', subject: 'Aptitude', date: addDays(t(), 9) },
      { do: 'add_topics', subject: 'Aptitude', topics: ['Clocks'] },
    ]);
  expect(r.bad).toEqual([]);
  S.change(
    r.ok.flatMap((x) => x.changes),
    'AI',
  );
  const s = w().subs.find((x) => x.n === 'Aptitude')!;
  expect([
    w().days.get(d)?.busy?.length,
    w().dated.find((e) => e.n === 'Aptitude test')?.s,
    w().tops.filter((x) => x.s === s.id).length,
  ]).toEqual([2, s.id, 3]);
});
it('two offline edits of one field both count when another device changed something else later', () => {
  const remote = { me: { id: 'me', k: 'me', cap: 120, theme: 'dark', u: 5000 } },
    p: Pending[] = [
      { b: 'setup', id: 'me', f: { cap: 165 }, seq: 1, at: 1000, was: { cap: 120 } },
      { b: 'setup', id: 'me', f: { cap: 210 }, seq: 2, at: 2000, was: { cap: 165 } },
    ];
  expect(overlay(remote as never, p).me).toMatchObject({ cap: 210, theme: 'dark' });
  expect(overlay({ me: { ...remote.me, cap: 60 } } as never, p).me.cap).toBe(60); // the other device changed this very field, later
});
it('says where everything from the missed days went', () => {
  const past = addDays(t(), -4);
  S.change([{ b: 'setup', id: 'me', f: { made: past } }]);
  const then = makePlan(w(), { today: past, minute: 0, ms: 0 }),
    rows = then.days[0].rows.filter((r) => r.type === 'session');
  S.change([{ b: S.logOf(past), id: past, f: { k: 'day', d: past, pl: rows.map((r) => `${r.key}|${r.n}`) } }]);
  expect(whatMoved(w(), plan()).length).toBeGreaterThan(rows.length);
});
it('reads a pasted syllabus', () => {
  const l = A.readTopics(
    'Unit 1: Number systems, Boolean algebra, Logic gates (8 hours)\nUNIT II - Combinational circuits: adders, subtractors, multiplexers and decoders. Hazards 10 Hrs\n3. Flip-flops\nK-map | 2\nText Books:\nM. Morris Mano, Digital Design',
  );
  expect(l.map((x) => x[0])).toEqual([
    'Number systems',
    'Boolean algebra',
    'Logic gates',
    'Combinational circuits: adders',
    'Subtractors',
    'Multiplexers and decoders',
    'Hazards',
    'Flip-flops',
    'K-map',
  ]);
  expect(l[8][1]).toBe(2);
  expect(
    A.readTopics('Database systems, schemas and users|1\nDivide and conquer: merge, quick and heap sort|2', true)
      .length,
  ).toBe(2);
});

describe('a backup file', () => {
  const file: Buckets = {
    setup: { me: { id: 'me', k: 'me', n: 'Old name' } },
    study: {
      s1: { id: 's1', k: 'sub', n: 'Physics' },
      t1: { id: 't1', k: 'top', s: 's1', n: 'Optics', x: 1 },
      t2: { id: 't2', k: 'top', s: 's1', n: 'Waves' },
    },
  } as never;
  it('never overwrites newer work, and brings back what is gone', () => {
    const now: Buckets = {
      setup: { me: { id: 'me', k: 'me', n: 'New name' } },
      study: {
        s1: { id: 's1', k: 'sub', n: 'Physics' },
        t1: { id: 't1', k: 'top', s: 's1', n: 'Optics', x: 3 },
        t2: { id: 't2', k: 'top', s: 's1', n: 'Waves', del: 1 },
      },
    } as never;
    const back = fromBackup(file, now);
    expect(back.map((c) => c.id)).toEqual(['t2']);
    expect(back[0].f.del).toBeNull();
  });
  it('does not double a subject that has another id now', () => {
    const now: Buckets = {
      setup: { me: { id: 'me', k: 'me', n: 'New name' } },
      study: { z9: { id: 'z9', k: 'sub', n: 'physics' }, t7: { id: 't7', k: 'top', s: 'z9', n: 'Optics', x: 3 } },
    } as never;
    const back = fromBackup(file, now);
    expect(back.some((c) => c.f.k === 'sub')).toBe(false);
    expect(back.find((c) => c.id === 't2')?.f.s).toBe('z9');
  });
});
