import { describe, expect, it } from 'vitest';
import { PROBLEMS } from '../src/content';
import { addDays, gap, mins, weekday } from '../src/model/dates';
import {
  capacity,
  freeSpans,
  makePlan,
  missedDays,
  recallGap,
  revisionDays,
  whatMoved,
  type Plan,
} from '../src/model/planner';
import type { Dated, World } from '../src/model/types';
import { mk, sub } from './small';
import { practiceMinutes } from '../src/model/parts/practice';

const T = '2027-01-18'; // a Monday
const at = (minute = 6 * 60, today = T) => ({ today, minute, ms: 0 });
const exam = (s: string, d: string, f: Partial<Dated> = {}): Dated => ({
  id: 'e' + s,
  k: 'exam',
  n: s + ' exam',
  s,
  d,
  rv: revisionDays(T, d),
  ...f,
});
const sess = (p: Plan, i: number) => p.days[i].rows.filter((r) => r.type === 'session');
const all = (p: Plan) =>
  p.days.flatMap((d) => d.rows.filter((r) => r.type === 'session').map((r) => ({ ...r, d: d.d })));

describe('free time', () => {
  it('takes classes out of the study window', () => {
    const w = mk(
      { busy: [{ id: 'c', k: 'busy', n: 'Class', days: [1, 2, 3, 4, 5], a: '09:00', b: '16:00', t: 'class' }] },
      { win: ['06:00-22:00'] },
    );
    expect(freeSpans(w, T)).toEqual([
      [360, 540],
      [960, 1320],
    ]);
  });
  it('handles a window that crosses midnight', () => {
    expect(freeSpans(mk({}, { win: ['21:00-01:30'] }), T)).toEqual([[1260, 1530]]);
  });
  it('plans the hours that were asked for, as far as the free time holds them with breaks', () => {
    expect(capacity(mk({}, { cap: 600 }), T, [[960, 1320]])).toBe(6);
    expect(capacity(mk({}, { cap: 120 }), T, [[1140, 1320]])).toBe(3);
    expect(capacity(mk({}, { cap: 90 }), T, [[0, 900]])).toBe(2);
    expect(capacity(mk(), T, [])).toBe(0);
  });
  it('says when the chosen hours do not fit', () => {
    const p = makePlan(mk({ ...sub('ds', 20) }, { cap: 300, win: ['19:00-21:00'] }), at());
    expect(p.days[0].capped).toEqual({ asked: 300, fits: 90 });
    expect(makePlan(mk({ ...sub('ds', 20) }), at()).days[0].capped).toBe(null);
  });
});

describe('choosing', () => {
  it('studies topics in order and shows only the future of today', () => {
    const p = makePlan(mk({ ...sub('ds', 8), dated: [exam('ds', addDays(T, 30))] }, { practice: 'off' }), at());
    expect(
      all(p)
        .filter((r) => r.kind === 'learn')
        .map((r) => r.ref![0]),
    ).toEqual(['ds0', 'ds1', 'ds2', 'ds3', 'ds4', 'ds5', 'ds6', 'ds7']);
  });
  it('puts the subject with the nearer exam first', () => {
    const a = sub('aa', 10),
      b = sub('bb', 10, 1, { o: 1 });
    const p = makePlan(
      mk(
        {
          subs: [...a.subs, ...b.subs],
          tops: [...a.tops, ...b.tops],
          dated: [exam('aa', addDays(T, 60)), exam('bb', addDays(T, 16))],
        },
        { practice: 'off' },
      ),
      at(),
    );
    expect(sess(p, 0)[0].s).toBe('bb');
  });
  it('only plans the exam subject during exam focus', () => {
    const a = sub('aa', 6),
      b = sub('bb', 12, 2, { o: 1 }),
      d = addDays(T, 3);
    const p = makePlan(
      mk({
        subs: [...a.subs, ...b.subs],
        tops: [...a.tops, ...b.tops],
        dated: [exam('aa', d)],
        tasks: [{ id: 'k', k: 'task', n: 'Portfolio', m: 45 }],
      }),
      at(),
      PROBLEMS,
    );
    expect(p.focus?.s).toBe('aa');
    for (let i = 0; i < 3; i++) expect(new Set(sess(p, i).map((r) => r.s))).toEqual(new Set(['aa']));
    expect(sess(p, 2).some((r) => r.kind === 'paper')).toBe(true);
    expect(sess(p, 4).some((r) => r.s === 'bb')).toBe(true);
  });
  it('still does a deadline that falls inside exam focus', () => {
    const a = sub('aa', 12),
      p = makePlan(
        mk({
          ...a,
          dated: [exam('aa', addDays(T, 3))],
          tasks: [{ id: 'k', k: 'task', n: 'Lab', m: 45, due: addDays(T, 1) }],
        }),
        at(),
      );
    expect(sess(p, 0).some((r) => r.ref?.[0] === 'k')).toBe(true);
  });
  it('finishes a task before its deadline', () => {
    const a = sub('aa', 20),
      due = addDays(T, 5),
      p = makePlan(
        mk({ ...a, dated: [exam('aa', addDays(T, 40))], tasks: [{ id: 'k', k: 'task', n: 'Report', m: 180, due }] }),
        at(),
      );
    const l = all(p).filter((r) => r.ref?.[0] === 'k');
    expect(l.reduce((n, r) => n + r.b - r.a, 0)).toBe(180);
    expect(l.every((r) => r.d <= due)).toBe(true);
  });
  it('keeps a task off the plan before its start day, and on its pinned day and time', () => {
    const p = makePlan(
      mk({
        tasks: [
          { id: 'k', k: 'task', n: 'Form', m: 30, from: addDays(T, 4) },
          { id: 'j', k: 'task', n: 'Call', m: 30, pd: addDays(T, 2), pt: '19:30' },
        ],
      }),
      at(),
    );
    expect(
      all(p)
        .filter((r) => r.ref?.[0] === 'k')
        .every((r) => r.d >= addDays(T, 4)),
    ).toBe(true);
    const j = all(p).find((r) => r.ref?.[0] === 'j')!;
    expect([j.d, j.a]).toEqual([addDays(T, 2), mins('19:30')]);
  });
  it('gives one coding problem a day, old ones first when due', () => {
    const w = mk(
      {
        ...sub('ds', 30),
        dated: [exam('ds', addDays(T, 60))],
        probs: new Map([['lc-x', { id: 'lc-x', k: 'p', st: 'solo', d: addDays(T, -7), n: 1, nx: T, n2: 'X' }]]),
      },
      { cap: 180 },
    );
    const p = makePlan(w, at(), PROBLEMS);
    expect(
      sess(p, 0)
        .filter((r) => r.kind === 'again' || r.kind === 'code')
        .map((r) => r.kind),
    ).toEqual(['again']);
    expect(sess(p, 1).filter((r) => r.kind === 'code').length).toBe(1); // no recall is due yet, so coding takes the second place
  });
  it("Today's practice block, Practice and set-up agree: the problem's own minutes, within the day's practice time", () => {
    const w = mk({ ...sub('ds', 30), dated: [exam('ds', addDays(T, 60))] }, { cap: 180 });
    const own = [{ key: 'p1', n: 'Star pattern 1', url: 'https://example.org/p1', m: 25 }];
    const r = makePlan(w, at(), own).days.flatMap((d) => d.rows).find((x) => x.kind === 'code')!;
    expect(r.b - r.a).toBe(25); // as Practice lists it, not a whole session
    expect(practiceMinutes(w.me)).toBe(w.me.len); // nothing chosen: one study session, the words the set-up uses
    expect(practiceMinutes({ ...w.me, ptime: 20 })).toBe(20);
    const short = makePlan(mk({ ...sub('ds', 30), dated: [exam('ds', addDays(T, 60))] }, { cap: 180, ptime: 20 }), at(), own)
      .days.flatMap((d) => d.rows).find((x) => x.kind === 'code')!;
    expect(short.b - short.a).toBe(20); // never more than the student's own practice time
  });
});

it('plans only what the exam covers, then goes on with the rest', () => {
  const w = mk({ ...sub('ds', 16), dated: [exam('ds', addDays(T, 14), { cov: 8 })] }, { practice: 'off' }),
    p = makePlan(w, at(), [], 40);
  expect(p.fits[0].fits).toBe(true);
  const l = all(p).filter((r) => r.kind === 'learn');
  expect(
    l
      .filter((r) => r.d < addDays(T, 14))
      .slice(0, 8)
      .map((r) => r.ref![0]),
  ).toEqual(['ds0', 'ds1', 'ds2', 'ds3', 'ds4', 'ds5', 'ds6', 'ds7']);
  expect(l.some((r) => r.ref![0] === 'ds15')).toBe(true);
});
describe('memory', () => {
  it('spaces recalls by a third of the time to the exam', () => {
    expect([recallGap(0, null), recallGap(1, null), recallGap(2, 20), recallGap(3, 3)]).toEqual([2, 5, 6, 1]);
  });
  it('brings a finished topic back two days later', () => {
    const p = makePlan(
      mk({ ...sub('ds', 20), dated: [exam('ds', addDays(T, 50))] }, { cap: 180, practice: 'off' }),
      at(),
    );
    const first = all(p).find((r) => r.kind === 'recall')!;
    expect(gap(T, first.d)).toBeGreaterThanOrEqual(2);
  });
  it('keeps the revision window where it was set', () => {
    expect([
      revisionDays('2027-01-01', '2027-02-01'),
      revisionDays('2027-01-01', '2027-01-03'),
      revisionDays('2027-01-01', '2027-06-01'),
    ]).toEqual([9, 1, 10]);
  });
});

describe('life happens', () => {
  const w0 = () =>
    mk({ ...sub('ds', 10), dated: [exam('ds', addDays(T, 40))] }, { practice: 'off', made: addDays(T, -20) });
  it('moves a missed topic forward by itself', () => {
    const w = w0();
    w.days.set(addDays(T, -1), { id: 'x', k: 'day', d: addDays(T, -1), pl: ['top:ds0#0|ds topic 0'] });
    w.did = [{ id: 'q', k: 'did', d: addDays(T, -2), key: 'z', n: 'z', m: 45, a: '20:00', t: 'task' }];
    const p = makePlan(w, at());
    expect(sess(p, 0)[0].ref).toEqual(['ds0']);
    expect(whatMoved(w, p)).toEqual([{ n: 'ds topic 0', to: T }]);
  });
  it('comes back gently after a week away', () => {
    const w = { ...w0(), me: { ...w0().me, cap: 240, win: ['14:00-22:00'] } };
    for (let i = 1; i < 9; i++)
      w.days.set(addDays(T, -i), { id: 'd' + i, k: 'day', d: addDays(T, -i), pl: ['top:ds0#0|x'] });
    w.did = [{ id: 'q', k: 'did', d: addDays(T, -9), key: 'z', n: 'z', m: 45, a: '20:00', t: 'task' }];
    expect(missedDays(w, T)).toBe(8);
    const p = makePlan(w, at());
    expect([sess(p, 0).length, sess(p, 1).length]).toEqual([1, 2]);
  });
  it('plans nothing on a day off, one short session on a light day', () => {
    const w = w0();
    w.days.set(T, { id: 'a', k: 'day', d: T, off: 1 });
    w.days.set(addDays(T, 1), { id: 'b', k: 'day', d: addDays(T, 1), lite: 1 });
    const p = makePlan(w, at());
    expect(sess(p, 0)).toEqual([]);
    expect(sess(p, 1).length).toBe(1);
    expect(sess(p, 1)[0].b - sess(p, 1)[0].a).toBeLessThanOrEqual(20);
  });
  it('uses day-off times and skips classes during a vacation', () => {
    const w = mk(
      {
        busy: [{ id: 'c', k: 'busy', n: 'Class', days: [1, 2, 3, 4, 5], a: '09:00', b: '16:00', t: 'class' }],
        dated: [{ id: 'v', k: 'break', n: 'Vacation', d: T, b: addDays(T, 2) }],
      },
      { win: ['16:00-19:00'], winOff: ['09:00-13:00'] },
    );
    expect([freeSpans(w, T), freeSpans(w, addDays(T, 3))]).toEqual([[[540, 780]], [[960, 1140]]]);
  });
  it('hands today to tomorrow when the evening is over', () => {
    const w = w0();
    w.days.set(T, { id: 'a', k: 'day', d: T, an: mins('21:50') });
    const p = makePlan(w, at(mins('21:50')));
    expect(sess(p, 0)).toEqual([]);
    expect(sess(p, 1)[0].ref).toEqual(['ds0']);
  });
  it('says what does not fit', () => {
    const w = mk({ ...sub('ds', 30, 2), dated: [exam('ds', addDays(T, 8))] }, { practice: 'off', cap: 90 }),
      p = makePlan(w, at());
    expect(p.fits[0].fits).toBe(false);
    expect(p.fits[0].left.length).toBeGreaterThan(10);
    expect(makePlan(mk({ ...sub('ds', 4), dated: [exam('ds', addDays(T, 20))] }), at()).fits[0].fits).toBe(true);
  });
  it('does not repeat finished work today', () => {
    const w = { ...w0(), me: { ...w0().me, made: T } };
    w.tops[0] = { ...w.tops[0], x: 1, d: T, r: 0, rn: addDays(T, 2) };
    w.did = [{ id: 'q', k: 'did', d: T, key: 'top:ds0#0', n: 'ds topic 0', s: 'ds', m: 45, a: '19:45', t: 'learn' }];
    w.days.set(T, { id: 'a', k: 'day', d: T, an: mins('19:45') });
    const p = makePlan(w, at(mins('19:45'))),
      r = sess(p, 0);
    expect(r.map((x) => [x.ref?.[0], !!x.done])).toEqual([
      [undefined, true],
      ['ds1', false],
    ]);
  });
});

describe('any student', () => {
  let seed = 7;
  const R = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * n);
  };
  it('never overlaps, never leaves the free time, never loses a topic (600 random plans)', () => {
    for (let k = 0; k < 600; k++) {
      const parts = Array.from({ length: 1 + R(6) }, (_, i) =>
        sub('s' + i, 1 + R(16), 1 + R(3), { cr: 1 + R(5), hard: 1 + R(3), o: i }),
      );
      const w = mk(
        {
          subs: parts.flatMap((p) => p.subs),
          tops: parts.flatMap((p) => p.tops),
          dated: parts.flatMap((_, i) =>
            R(4)
              ? [
                  exam('s' + i, addDays(T, 1 + R(70)), {
                    ...(R(2) ? { a: '10:00', b: '13:00' } : {}),
                    ...(R(3) ? {} : { cov: 1 + R(8) }),
                  }),
                ]
              : [],
          ),
          tasks: Array.from({ length: R(6) }, (_, i) => ({
            id: 'k' + i,
            k: 'task',
            n: 'Task ' + i,
            m: 15 + R(200),
            due: R(2) ? addDays(T, R(20)) : null,
            from: R(3) ? null : addDays(T, R(9)),
            rep: R(6) ? null : [R(7)],
            pd: R(6) ? null : addDays(T, R(10)),
            pt: R(3) ? null : '18:00',
          })),
          busy: Array.from({ length: R(4) }, (_, i) => ({
            id: 'b' + i,
            k: 'busy',
            n: 'Busy',
            days: [R(7), R(7)],
            a: `${8 + R(10)}:00`.padStart(5, '0'),
            b: `${9 + R(12)}:30`.padStart(5, '0'),
            t: 'class',
          })),
        },
        {
          cap: 45 + R(400),
          capOff: 45 + R(500),
          win: R(2) ? ['06:00-08:30', '17:00-23:00'] : ['20:00-01:00'],
          winOff: ['08:00-22:00'],
          focus: R(5),
          practice: R(2) ? 'a2z' : 'off',
        },
      );
      const day = R(3)
        ? null
        : { id: 'd', k: 'day', d: T, an: 300 + R(900), lite: R(4) ? null : 1, off: R(8) ? null : 1 };
      if (day) w.days.set(T, day);
      const p = makePlan(w, at(300), PROBLEMS);
      expect(JSON.stringify(makePlan(w, at(300), PROBLEMS))).toBe(JSON.stringify(p)); // same input, same plan
      const learnt = new Map<string, number>();
      for (const d of p.days) {
        const s = d.rows.filter((r) => r.type === 'session'),
          pinned = new Set(w.tasks.filter((t) => t.pt).map((t) => t.id)),
          spans = freeSpans(w, d.d, d.d === T ? day?.an || 0 : 0);
        if (new Set(s.map((r) => r.key)).size !== s.length) throw new Error('same session twice ' + JSON.stringify(s));
        for (const r of s) {
          if (!(r.b > r.a)) throw new Error('empty session');
          if (!(r.ref && pinned.has(r.ref[0])) && !spans.some(([a, b]) => r.a >= a && r.b <= b))
            throw new Error(`outside free time ${d.d} ${r.a}-${r.b} ${JSON.stringify(spans)}`);
          if (r.kind === 'learn') learnt.set(r.ref![0], (learnt.get(r.ref![0]) || 0) + 1);
        }
        const free = s.filter((r) => !(r.ref && pinned.has(r.ref[0])));
        for (let i = 1; i < free.length; i++) if (free[i].a < free[i - 1].b) throw new Error('overlap');
        if (d.off && s.length) throw new Error('work on a day off');
        for (const id of new Set(s.map((r) => r.s)))
          if (
            !d.focus &&
            id &&
            !s.some((r) => r.cause === 'tight') && // when every session counts, and on the day before an exam, the limit is lifted
            !w.dated.some((e) => e.s === id && e.d === addDays(d.d, 1)) &&
            s.filter((r) => r.s === id && r.kind !== 'task' && r.kind !== 'recall').length > 2
          )
            throw new Error(
              'too much of one subject ' +
                d.d +
                ' ' +
                JSON.stringify(s.filter((r) => r.s === id).map((r) => [r.key, r.cause, r.why])),
            );
      }
      for (const [id, n] of learnt)
        if (n > (w.tops.find((t) => t.id === id)!.m || 1)) throw new Error('topic planned too often');
      for (const f of p.fits)
        if (f.fits)
          for (const t of w.tops.filter((x) => x.s === f.ev.s && (!f.ev.cov || x.o! < f.ev.cov))) {
            const last = p.days
              .filter((d) => d.d < f.ev.d)
              .flatMap((d) => d.rows)
              .filter((r) => r.kind === 'learn' && r.ref![0] === t.id).length;
            if (last !== t.m) throw new Error('said it fits but it does not');
          }
    }
    expect(weekday(T)).toBe(1);
  }, 120000);
  it('is fast enough for a cheap phone', () => {
    const parts = Array.from({ length: 7 }, (_, i) => sub('s' + i, 16, 2, { o: i })),
      w = mk({
        subs: parts.flatMap((p) => p.subs),
        tops: parts.flatMap((p) => p.tops),
        dated: parts.map((_, i) => exam('s' + i, addDays(T, 60 + i * 2))),
      });
    for (let i = 0; i < 10; i++) makePlan(w, at(), PROBLEMS);
    // time of the processor, so that other work on the machine doesn't count
    const t = process.cpuUsage();
    for (let i = 0; i < 20; i++) makePlan(w, at(), PROBLEMS);
    const ms = process.cpuUsage(t).user / 20000;
    console.log('one plan takes', ms.toFixed(1), 'ms');
    expect(ms).toBeLessThan(30);
  });
});

describe('what the second review found', () => {
  const classes = { win: ['16:00-19:00'], winOff: ['16:00-19:00'], cap: 120, capOff: 120 };
  it('an exam without a subject blocks nothing', () => {
    const w = mk(
      {
        ...sub('ds', 20),
        dated: [exam('ds', addDays(T, 40)), { id: 'x', k: 'exam', n: 'Aptitude test', d: addDays(T, 4) } as Dated],
      },
      classes,
    );
    for (const i of [1, 2, 3]) expect(sess(makePlan(w, at()), i).length).toBeGreaterThanOrEqual(2);
  });
  it('a daily task leaves room for study', () => {
    const w = mk(
      {
        ...sub('ds', 40),
        dated: [exam('ds', addDays(T, 60))],
        tasks: [{ id: 'k', k: 'task', n: 'Walk', m: 30, rep: [0, 1, 2, 3, 4, 5, 6] }] as World['tasks'],
      },
      classes,
    );
    expect(
      makePlan(w, at())
        .days.slice(0, 14)
        .filter((d) => !d.rows.some((r) => r.kind === 'learn')).length,
    ).toBe(0);
  });
  it('two exams on one day both get revision', () => {
    const a = sub('aa', 6),
      b = sub('bb', 6, 1, { o: 1 }),
      w = mk(
        {
          subs: [...a.subs, ...b.subs],
          tops: [...a.tops, ...b.tops].map((t) => ({ ...t, d: T })),
          dated: [exam('aa', addDays(T, 8)), exam('bb', addDays(T, 8))],
        },
        { ...classes, practice: 'off' },
      );
    const rev = all(makePlan(w, at())).filter((r) => r.kind === 'revise' && r.d >= addDays(T, 5));
    expect(new Set(rev.map((r) => r.s)).size).toBe(2);
  });
  it('plans nothing for an exam that is already over today', () => {
    const w = mk(
      { ...sub('os', 6), dated: [exam('os', T, { a: '10:00', b: '13:00' })] },
      { win: ['19:00-22:00'], practice: 'off' },
    );
    expect(sess(makePlan(w, at(14 * 60)), 0).length).toBe(0);
  });
  it('a quiz does not end its subject', () => {
    const w = mk(
      { ...sub('db', 16), dated: [exam('db', addDays(T, -1), { n: 'DBMS quiz' })] },
      { ...classes, practice: 'off' },
    );
    expect(all(makePlan(w, at())).filter((r) => r.kind === 'learn').length).toBeGreaterThan(10);
  });
  it('a running session is not planned a second time', () => {
    const base = mk({ ...sub('ds', 9), dated: [exam('ds', addDays(T, 40))] }, { ...classes, practice: 'off' }),
      r = sess(makePlan(base, at(16 * 60)), 0)[0];
    const p = makePlan(
      { ...base, days: new Map([[T, { id: T, k: 'day', d: T, ri: r.key, ra: 1, rm: 45 } as never]]) },
      { today: T, minute: 16 * 60 + 10, ms: 10 * 6e4 },
    );
    expect(all(p).filter((x) => x.kind === 'learn' && x.ref?.[0] === r.ref![0]).length).toBe(1);
    expect(sess(p, 0)[0].running).toBe(true);
  });
  it('revision sessions of one day have different names', () => {
    const w = mk(
        { ...sub('ma', 12), dated: [exam('ma', addDays(T, 2))] },
        { win: ['09:00-20:00'], cap: 180, practice: 'off' },
      ),
      n = sess(makePlan({ ...w, tops: w.tops.map((t) => ({ ...t, d: T })) }, at()), 0).map((r) => r.n);
    expect(new Set(n).size).toBe(n.length);
    expect(n[0]).toMatch(/^Revise ma topic/);
  });
  it('a long task due tomorrow says which part each session is', () => {
    const w = mk(
      { tasks: [{ id: 'k', k: 'task', n: 'Assignment', m: 120, due: addDays(T, 1) }] as World['tasks'] },
      { ...classes, practice: 'off' },
    );
    expect(sess(makePlan(w, at()), 0).map((r) => r.n.replace(/\u00a0/g, ' '))).toEqual([
      'Assignment, part 1',
      'Assignment, part 2',
      'Assignment, part 3',
    ]);
  });
  it('a long task is spread until it is due, and leaves room for the rest', () => {
    const w = mk(
      {
        ...sub('dd', 8),
        tasks: [{ id: 'k', k: 'task', n: 'First PR', m: 450, due: addDays(T, 13) }] as World['tasks'],
      },
      { win: ['09:00-18:00'], winOff: ['09:00-18:00'], cap: 180, capOff: 180, practice: 'off' },
    );
    const days = makePlan(w, at())
      .days.slice(0, 7)
      .map((d) => d.rows.filter((r) => r.kind === 'task').length);
    expect(Math.max(...days)).toBeLessThanOrEqual(2);
    expect(makePlan(w, at()).days[0].rows.some((r) => r.kind === 'learn')).toBe(true);
    expect(all(makePlan(w, at())).filter((r) => r.kind === 'task').length).toBe(10);
  });
  it('overlapping study times count once', () => {
    expect(freeSpans(mk({}, { win: ['16:00-19:00', '18:00-21:00'] }), T)).toEqual([[960, 1260]]);
  });
});
