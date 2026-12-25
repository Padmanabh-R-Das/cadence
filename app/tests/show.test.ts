import { describe, expect, it } from 'vitest';
import { addDays, gap } from '../src/model/dates';
import type { Row } from '../src/model/planner';
import { sumUp, type Mark, type Question, type Sign } from '../src/model/quiz';
import {
  closeSession, FORGET, judge, lookAtCode, lookAtMarks, lookAtNote, lookAtPush, lookAtWords, notebook, noteSlips, openSlips, pace,
  returnDay, risksOf, stateOf, strength, sureOf, type Closing, type Known, type Proved, type Shown, type Slip, type Work,
} from '../src/model/show'; // prettier-ignore
import type { Change, World } from '../src/model/types';
import { mk } from './make';

const T = '2027-01-18';
const top = (f: Partial<Known> = {}): Known => ({ id: 't1', k: 'top', s: 'db', n: 'Joins', m: 1, o: 0, ...f });
const marks = (signs: string, slip = 'Left join drops rows') =>
  sumUp([...signs].map((as, i): Mark => ({ i: 'q' + i, as: as as Sign, slip: as === '-' ? slip : '' })));
const work = (f: Partial<Work> = {}): Work => ({ kind: 'learn', made: 0, word: null, ...f });
const known = (f: Partial<Known> = {}) =>
  top({ d: '2027-01-10', fd: '2027-01-10', ld: '2027-01-15', st: 2, pf: 1, sure: 70, r: 1, x: 1, ...f });

describe('the verdict on a topic', () => {
  it('a tick is always enough to finish, stays the student’s word, and is checked soon', () => {
    const v = judge(top(), work(), T, []);
    expect(v).toMatchObject({ closed: true, by: 'word', st: 1, f: { d: T, pf: 0, r: 0 } });
    expect(v.say).toBe('This rests on your word for now. A quick check comes tomorrow.');
  });
  it('is never "alone" on the first day, however well it went', () => {
    const v = judge(top(), work({ quiz: marks('+++'), work: 1, made: 2, said: 1, word: 'alone' }), T, []);
    expect(v).toMatchObject({ closed: true, st: 2, by: 'shown', back: addDays(T, 2) });
  });
  it('becomes "alone" after success alone on a later day', () => {
    const v = judge(known(), work({ kind: 'recall', quiz: marks('+++'), word: 'alone' }), T, []);
    expect(v).toMatchObject({ st: 3, was: 2, say: expect.stringMatching(/^Right again on a later day, and alone/) });
    for (const x of [
      { word: 'help' as const },
      { word: null },
      { word: 'alone' as const, quiz: null },
      { word: 'alone' as const, quiz: marks('+-?') },
    ])
      expect(
        judge(known(), work({ kind: 'recall', quiz: marks('+++'), ...x }), T, []).st,
        JSON.stringify(x.word),
      ).toBeLessThan(3);
  });
  it('ticking the points of one’s own explanation is not enough for "alone"', () => {
    let t = known({ sure: 90 });
    for (let i = 0; i < 6; i++) {
      const v = judge(t, work({ kind: 'recall', said: 1, word: 'alone' }), addDays(T, i * 3), []);
      expect(v.st).toBe(2);
      t = { ...t, ...v.f } as Known;
    }
  });
  it('believes the answers more than the feeling, and says why', () => {
    const low = judge(known(), work({ kind: 'recall', quiz: marks('+--'), word: 'alone' }), T, []);
    expect(low.say).toBe('You felt sure, but 2 of 3 answers went wrong, so it comes back sooner, on Wednesday.');
    const high = judge(known(), work({ kind: 'recall', quiz: marks('+++'), word: 'not' }), T, []);
    expect(high.say).toMatch(
      /^You said not yet, but every answer was right, so it counts as practised\. It comes back on .* to make sure\.$/,
    );
    expect(high.st).toBe(2);
  });
  it('plans one more session after "not yet", and after three it goes on in small portions', () => {
    let t = top();
    for (const closed of [false, false, true]) {
      const v = judge(t, work({ word: 'not' }), T, []);
      expect(v.closed).toBe(closed);
      t = { ...t, ...v.f } as Known;
    }
    expect(t).toMatchObject({ d: T, st: 1 });
  });
  it('closes anyway when the student wants to', () => {
    expect(judge(top(), work({ quiz: marks('---'), word: 'not', anyway: true }), T, []).closed).toBe(true);
  });
  it('taps faster than reading count for nothing, and nobody is called a cheat', () => {
    const v = judge(top(), work({ quiz: marks('!!!'), word: 'alone' }), T, []);
    expect(v).toMatchObject({ by: 'word', closed: true, st: 1 });
    expect(v.say).toMatch(/faster than the questions can be read, so this rests on your word/);
  });
  it('comes back later the better it goes: about 2, 5, 14 and 30 days', () => {
    let t = top(),
      d = T;
    const gaps: number[] = [];
    for (let i = 0; i < 5; i++) {
      const v = judge(
        t,
        work({ kind: i ? 'recall' : 'learn', quiz: marks('+++'), work: 1, made: 2, word: 'alone' }),
        d,
        [],
      );
      t = { ...t, ...v.f } as Known;
      if (!v.back) break;
      gaps.push(gap(d, v.back));
      d = v.back;
    }
    expect(gaps).toEqual([2, 6, 17, 36]);
    expect(t).toMatchObject({ st: 3, rn: null });
    const help = judge(known(), work({ kind: 'recall', quiz: marks('+++'), word: 'help' }), T, []);
    expect(gap(T, help.back!)).toBeLessThan(10);
  });
  it('never comes back later than a third of the time to its exam, nor on an exam day', () => {
    for (let n = 1; n < 60; n++)
      for (const days of [2, 5, 14, 30]) {
        const back = returnDay(T, days, [addDays(T, n), addDays(T, n + 7)]);
        if (!back) continue;
        const exam = n > 1 ? n : n + 7;
        expect(gap(T, back)).toBeLessThanOrEqual(Math.max(n > 1 ? 1 : 2, Math.floor(exam / 3)));
        expect(back).not.toBe(addDays(T, n));
      }
    expect(returnDay(T, 5, [addDays(T, 1)])).toBe(null);
    expect(returnDay(T, 5, [])).toBe(addDays(T, 5));
  });
  it('steps down kindly when it has faded, and is learnt again once at most', () => {
    const t = known({ st: 3, sure: 80, ld: addDays(T, -20) });
    const one = judge(t, work({ kind: 'recall', quiz: marks('---'), word: 'not' }), T, []);
    expect(one).toMatchObject({ st: 2, say: expect.stringMatching(/faded a little, which is normal/) });
    const two = judge(
      { ...t, ...one.f } as Known,
      work({ kind: 'recall', quiz: marks('---'), word: 'not' }),
      addDays(T, 1),
      [],
    );
    expect(two.f).toMatchObject({ d: null, gn: 1 });
    expect(
      judge(known({ gn: 1, ms: 1, sure: 10 }), work({ kind: 'recall', quiz: marks('---'), word: 'not' }), T, []).f.d,
    ).toBeUndefined();
  });
  it('a long topic goes on until its last part, unless everything already works', () => {
    const t = top({ m: 3 });
    expect(judge(t, work({ word: 'help' }), T, [])).toMatchObject({
      st: 1,
      back: null,
      say: 'Part 1 of 3 is done.',
      f: { x: 1 },
    });
    expect(judge(t, work({ quiz: marks('+++'), word: 'alone' }), T, []).f).toMatchObject({ x: 3, d: T });
  });
  it('reads topics saved before states existed: never more than practised', () => {
    expect([top(), top({ x: 1 }), top({ d: T }), top({ d: T, r: 2 })].map(stateOf)).toEqual([0, 1, 1, 2]);
    expect(stateOf({ ...known({ st: 3 }), ...FORGET, d: null, x: null } as Known)).toBe(0);
    expect(strength(top(), T)).toBe(0);
    expect(strength(known(), addDays(T, 40))).toBeLessThan(strength(known(), T));
  });
});

describe('looking at what was handed in', () => {
  it('words', () => {
    const must = ['A.', 'B.', 'C.'];
    expect(lookAtWords({ secs: 55, ticks: [true, true, false] }, must)).toMatchObject({
      level: 2,
      why: 'Shown. One to look at again: C.',
    });
    expect(lookAtWords({ secs: 55, ticks: [true] }, must).level).toBe(1);
    expect(
      lookAtWords(
        { text: 'It joins two tables on a key.\nRows without a partner are lost.\nA left join keeps them.' },
        [],
      ).level,
    ).toBe(2);
    expect(lookAtWords({ text: 'done\ndone\ndone' }, []).level).toBe(1);
    expect(lookAtWords({ text: 'Rows without a partner are lost' }, [], 1).level).toBe(2);
    expect(lookAtWords({ text: 'ok' }, [], 1).why).toMatch(/One full line/);
  });
  it('code, a push, marks, files', () => {
    expect(lookAtCode('def f(n):\n  if n < 2:\n    return n\n  return f(n-1) + f(n-2)').level).toBe(2);
    expect(lookAtCode('SELECT name FROM s\nJOIN e ON s.id = e.id\nWHERE e.x > 3').level).toBe(2);
    expect(lookAtCode('int main() {\n int a = 1;\n a++;\n printf("}");\n for(;;) {').why).toMatch(/bracket/);
    expect(lookAtCode('I solved it yesterday\nit was easy\nreally').level).toBe(1);
    expect([lookAtPush({ files: 2, lines: 40 }).level, lookAtPush({ files: 0, lines: 0 }).level]).toEqual([2, 1]);
    expect([lookAtMarks(12, 50), lookAtMarks(60, 50)].map((x) => x.level)).toEqual([2, 1]);
    expect(['slides.pptx', 'https://docs.google.com/x', 'done'].map((x) => lookAtNote(x, 'file').level)).toEqual([
      2, 2, 1,
    ]);
    expect(['Sent at 5:40', 'Sir signed it', 'ok'].map((x) => lookAtNote(x, 'send').level)).toEqual([2, 2, 1]);
  });
});

const put = (l: Slip[], c: Change[]) => {
  const m = new Map(l.map((x) => [x.id, x]));
  for (const x of c) m.set(x.id, { ...m.get(x.id), ...x.f, id: x.id } as Slip);
  return [...m.values()].filter((x) => !x.del);
};
describe('the mistake notebook', () => {
  const day = (n: number) => addDays(T, n);
  it('keeps a slip until it went right on two later days, and takes it back when it returns', () => {
    let l = put([], noteSlips([], marks('-++'), top(), T));
    expect(l).toMatchObject([{ n: 'Left join drops rows', t: 't1', seen: [T], q: ['q0'] }]);
    l = put(l, noteSlips(l, marks('+++'), top(), T)); // the same day proves nothing
    expect(l[0].ok ?? null).toBe(null);
    l = put(l, noteSlips(l, marks('+++'), top(), day(2)));
    expect(openSlips(l, 't1').length).toBe(1);
    l = put(l, noteSlips(l, marks('+++'), top(), day(7)));
    expect(notebook(l)[0]).toMatchObject({ retired: day(7), ok: 2 });
    l = put(l, noteSlips(l, marks('-++'), top(), day(9)));
    expect(notebook(l)[0]).toMatchObject({ retired: null, repeats: true, times: 2 });
  });
  it('also learns from another question in which the same slip was possible', () => {
    const l = put([], noteSlips([], marks('-'), top(), T)),
      other = { i: 'z', e: ['', 'Left join drops rows.', '', ''] } as Question,
      m = sumUp([{ i: 'z', as: '+', slip: '' }]);
    expect(noteSlips(l, m, top(), day(1), () => other)[0].f).toEqual({ ok: [day(1)] });
    expect(noteSlips(l, m, top(), day(1))).toEqual([]);
  });
  it('puts the same slip in two topics in one line, repeating ones first', () => {
    let l = put([], noteSlips([], marks('-', 'Took rows for columns'), top(), T));
    l = put(l, noteSlips(l, marks('-'), top(), T));
    l = put(l, noteSlips(l, marks('-'), top({ id: 't2' }), day(1)));
    expect(notebook(l).map((x) => [x.n, x.repeats, x.tops.length])).toEqual([
      ['Left join drops rows', true, 2],
      ['Took rows for columns', false, 1],
    ]);
  });
  it('writes nothing for a guess', () => expect(noteSlips([], marks('!!-'), top(), T)).toEqual([]));
});

describe('closing a session', () => {
  const w = (f: Partial<World> = {}) =>
    mk({
      subs: [{ id: 'db', k: 'sub', n: 'Databases', sh: 'DB', c: 0, cr: 3, hard: 2, o: 0 }],
      tops: [top(), known({ id: 't2', n: 'Keys', o: 1 })],
      ...f,
    });
  const row = (kind: string, ref: string[]) =>
    ({ key: kind + ':' + ref, type: 'session', a: 0, b: 45, n: 'X', s: 'db', kind, ref }) as Row;
  const step = (f: Partial<Shown>): Shown => ({ id: 'x', kind: 'tick', st: 0, ...f });
  const c = (f: Partial<Closing> = {}): Closing => ({
    steps: [],
    word: null,
    m: 50,
    pl: 45,
    timed: true,
    a: '20:00',
    ...f,
  });
  const did = (l: Change[]) => l[0].f as unknown as Proved;

  it('keeps one record with what was shown', () => {
    const steps = [
        step({ kind: 'quiz', t: 't1', st: 2, quiz: marks('+-+') }),
        step({ kind: 'marks', t: 't1', st: 2, part: 0.8 }),
        step({ st: 1 }),
      ],
      out = closeSession(w(), row('learn', ['t1']), c({ steps, left: 1, word: 'help' }), [], T);
    expect(did(out.changes)).toMatchObject({
      k: 'did',
      d: T,
      sh: '221',
      lo: 1,
      qz: '2/3',
      w: 'help',
      pm: 45,
      m: 50,
      cl: 1,
    });
    expect(out.topics[0]).toMatchObject({ id: 't1', st: 2, by: 'shown' });
    expect(out.changes.filter((x) => x.f.k === 'slip').length).toBe(1);
    expect(new Set(out.changes.map((x) => x.b))).toEqual(new Set(['log-2027-01', 'study']));
  });
  it('a step the student added does not prove the topic', () => {
    const out = closeSession(
      w(),
      row('learn', ['t1']),
      c({ steps: [step({ own: true, t: 't1', kind: 'marks', st: 2, part: 1 })], word: 'alone' }),
      [],
      T,
    );
    expect(out.topics[0].by).toBe('word');
  });
  it('a pack judges each topic by its own answers', () => {
    const steps = [
      step({ kind: 'quiz', t: 't1', st: 2, quiz: marks('+++') }),
      step({ kind: 'quiz', t: 't2', st: 2, quiz: marks('---', 'Took a key for a row') }),
    ];
    const out = closeSession(
      w({ tops: [known({ id: 't1', n: 'Joins' }), known({ id: 't2', n: 'Keys', o: 1 })] }),
      row('recall', ['t1', 't2']),
      c({ steps, word: 'alone' }),
      [],
      T,
    );
    expect(out.topics.map((x) => x.st)).toEqual([3, expect.toBeOneOf([1, 2])]);
    expect(out.say).toMatch(/^All shown\. Keys comes back first/);
  });
  it('a task goes on when the time is over but the work is not', () => {
    const at = (t: object, x: Partial<Closing>) =>
      closeSession(w({ tasks: [{ id: 'k', k: 'task', n: 'Project', m: 45, ...t }] }), row('task', ['k']), c(x), [], T);
    expect(at({}, { word: 'alone' })).toMatchObject({ closed: true });
    expect(at({}, { word: 'not', m: 60 }).changes.find((x) => x.id === 'k')!.f).toMatchObject({
      x: 60,
      m: 105,
      pd: null,
    });
    // a sitting that took longer than planned leaves as much to do as before
    expect(at({ m: 180 }, { word: 'alone', m: 70 })).toMatchObject({ closed: false, say: 'The rest is planned.' });
    expect(at({ m: 180 }, { word: 'alone', m: 70 }).changes.find((x) => x.id === 'k')!.f).toMatchObject({
      x: 70,
      m: 205,
    });
    expect(at({ steps: ['a', 'b'] }, { word: 'alone', own: ['a'] })).toMatchObject({ closed: false });
    expect(at({ steps: ['a', 'b'], ok: ['a'] }, { word: 'alone', own: ['b'] })).toMatchObject({ closed: true });
  });
  it('a paper brings back the topics that lost marks', () => {
    const out = closeSession(w(), row('paper', []), c({ marks: '34/50', lost: ['t2', 't1'] }), [], T);
    expect(did(out.changes).mk).toBe('34/50');
    expect(out.topics.map((x) => x.id)).toEqual(['t2']); // the other one was never studied
    expect(gap(T, out.topics[0].back!)).toBeLessThanOrEqual(2);
  });
  it('knows the pace only from sessions the clock measured', () => {
    const l = (m: number, pm: number | null, n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: 'd' + i,
        k: 'did',
        d: T,
        key: 'k',
        n: '',
        m,
        a: '',
        t: 'learn',
        s: 'db',
        pm,
      })) as Proved[];
    expect(pace(l(90, 45, 2))).toBe(null);
    expect(pace(l(90, null, 9))).toBe(null);
    expect(pace(l(60, 45, 9))).toMatchObject({ n: 9, say: '45 planned minutes take about 55.' });
    expect(pace(l(45, 45, 5))!.say).toBe('It takes about as long as planned.');
  });
});

describe('how sure we are', () => {
  const tops = [
    known({ id: 'a', n: 'A', st: 3, sure: 90, ld: T }),
    known({ id: 'b', n: 'B', pf: 0, st: 1, sure: 25, o: 1 }),
    top({ id: 'c', n: 'C', o: 2 }),
    known({ id: 'd', n: 'D', ms: 1, o: 3 }),
  ];
  const w = mk({
    tops,
    did: [{ id: 'p', k: 'did', d: T, key: 'paper:e', n: '', m: 90, a: '', t: 'paper', s: 'db', mk: '34/50' } as Proved],
  });
  it('tells proof from word', () => {
    expect(sureOf(w, 'db')).toMatchObject({
      total: 4,
      states: [1, 1, 1, 1],
      shown: 2,
      word: 1,
      paper: { got: 34, of: 50 },
    });
    expect(sureOf(w, 'db').say).toBe(
      '1 topic you can do alone, 1 practised and 1 studied. 2 of these were shown, 1 rests on your word.',
    );
    expect(sureOf(mk({ tops: [top()] }), 'db').say).toBe('Joins comes first.');
    expect(sureOf(mk(), 'db').say).toBe('No topics here yet.');
  });
  it('names the biggest risks before an exam, each with its reason', () => {
    const l = risksOf(w, { id: 'e', k: 'exam', n: 'Mid', s: 'db', d: addDays(T, 9) }, T);
    expect(l[0]).toMatchObject({ t: { id: 'c' }, risk: 1, why: 'Not started yet.' });
    expect(l[3].t.id).toBe('a');
    expect(l.find((x) => x.t.id === 'b')!.why).toBe('It rests on your word, nothing was shown yet.');
    expect(l.find((x) => x.t.id === 'd')!.why).toBe('It did not work out last time.');
    expect(risksOf(w, { id: 'e', k: 'exam', n: 'Mid', s: 'db', d: addDays(T, 9), cov: 2 }, T).length).toBe(2);
    expect(
      risksOf(w, { id: 'e', k: 'exam', n: 'Second', s: 'db', d: addDays(T, 9), cf: 2 }, T)
        .map((x) => x.t.id)
        .sort(),
    ).toEqual(['c', 'd']);
    expect(risksOf(w, { id: 'e', k: 'exam', n: 'Mid', d: T }, T)).toEqual([]);
  });
});
