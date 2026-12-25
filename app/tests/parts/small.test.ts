import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/model/dates';
import {
  addDoubt,
  addPast,
  addThought,
  addYours,
  bookContest,
  contestClashes,
  contests,
  doubts,
  drop,
  dropPast,
  fillIn,
  fillSolved,
  itWas,
  meant,
  reported,
  notDone,
  onlyYou,
  reopenDoubt,
  settleDoubt,
  skipContest,
  sortThought,
  toFillIn,
  warmUp,
  yoursDone,
  type Contest,
} from '../../src/model/parts/small';
import { PAGES, pageView, placePart, shapePart, usualPage, type Page } from '../../src/model/parts/tune';
import { plain, Student, T, TRACKS } from './help';

const ago = (n: number) => addDays(T, -n);

describe('filling in the last two days', () => {
  const setup = () =>
    new Student({ made: ago(10) })
      .subject('ds', 4, 1)
      .put('study', 'ds3', { d: ago(8), r: 0, rn: ago(1), x: 1 })
      .put('tasks', 'k1', { k: 'task', n: 'Form', m: 20 })
      .put('log-2027-01', ago(1), {
        k: 'day',
        d: ago(1),
        pl: ['top:ds0#0|ds topic 0', 'rec:ds3|Recall ds topic 3', 'task:k1:0|Form', 'code:lc-two-sum|Two Sum'],
      })
      .put('log-2027-01', ago(2), { k: 'day', d: ago(2), pl: ['top:ds1#0|ds topic 1'] })
      .put('log-2027-01', ago(3), { k: 'day', d: ago(3), pl: ['top:ds2#0|ds topic 2'] });
  it('asks only about two days, and only about what has no answer', () => {
    const s = setup();
    expect(toFillIn(s.w, T).map((g) => g.n)).toEqual([
      'ds topic 0',
      'Recall ds topic 3',
      'Form',
      'Two Sum',
      'ds topic 1',
    ]);
    s.put('log-2027-01', ago(2), { off: 1 });
    s.do(notDone(toFillIn(s.w, T)[0]));
    expect(toFillIn(s.w, T).map((g) => g.n)).toEqual(['Recall ds topic 3', 'Form', 'Two Sum']);
    s.exam('e', 'ds', ago(1));
    expect(toFillIn(s.w, T)).toEqual([]);
  });
  it('counts what was filled in on its own day, and moves the plan on', () => {
    const s = setup();
    for (const g of toFillIn(s.w, T)) if (g.kind !== 'code') s.do(fillIn(s.w, g, 30, T));
    expect(s.w.did.map((x) => [x.d, x.lt]).every(([d, lt]) => String(d) < T && lt === T)).toBe(true);
    const top = (id: string) => s.w.tops.find((t) => t.id === id)!;
    expect(top('ds0')).toMatchObject({ d: ago(1), x: 1, r: 0 });
    expect(top('ds0').rn! >= T).toBe(true);
    expect(top('ds3').r).toBe(1);
    expect(s.w.tasks[0].d).toBe(ago(1));
    expect(toFillIn(s.w, T).map((g) => g.kind)).toEqual(['code']);
  });
  it('takes work that was never planned', () => {
    const s = setup();
    s.do(addPast(ago(9), 'Read a book', 50, null, 'a', T));
    expect(s.w.did[0]).toMatchObject({ d: ago(9), m: 50, lt: T });
    expect(addPast(T, 'x', 50, null, 'a', T).changes).toEqual([]);
  });
});

describe('small lists', () => {
  it('keeps doubts until they are settled', () => {
    const s = new Student().subject('ds', 2);
    s.do(addDoubt('d1', 'Why is it O(log n)?', ago(9), 'ds')).do(addDoubt('d2', 'What is a heap?', T));
    const v = doubts(s.w, s.p, T);
    expect(v.open.map((x) => [x.id, x.wait, x.subject])).toEqual([
      ['d1', 9, 'DS'],
      ['d2', 0, ''],
    ]);
    plain(v.say);
    expect(doubts(s.w, s.p, T, 'ds').open).toHaveLength(1);
    s.do(settleDoubt(s.p.doubts[0], 'It halves each time', T));
    expect(doubts(s.w, s.p, T).settled[0].a).toBe('It halves each time');
    s.do(reopenDoubt(s.p.doubts[0]));
    expect(doubts(s.w, s.p, T).open).toHaveLength(2);
  });
  it('sorts a note without losing it', () => {
    const s = new Student();
    s.do(addThought('t1', 'Print the lab file', T))
      .do(addThought('t2', 'What is a trie', T))
      .do(addThought('t3', 'Pay the fee', T))
      .do(addThought('t4', 'x', T));
    const t = Object.fromEntries(s.p.thoughts.map((x) => [x.id, x]));
    s.do(sortThought(t.t1, 'task', { m: 15, due: addDays(T, 2) }))
      .do(sortThought(t.t2, 'doubt'))
      .do(sortThought(t.t3, 'you', { due: addDays(T, 1) }))
      .do(drop(t.t4));
    expect(s.p.thoughts).toEqual([]);
    expect(s.w.tasks[0]).toMatchObject({ n: 'Print the lab file', m: 15, due: addDays(T, 2) });
    expect(s.w.tasks[0].d).toBeUndefined();
    expect(s.p.doubts[0].n).toBe('What is a trie');
    expect(onlyYou(s.p, T)[0]).toMatchObject({ n: 'Pay the fee', left: 1, say: 'By tomorrow' });
  });
  it('lists what only the student can do, until it is done', () => {
    const s = new Student();
    s.do(addYours('y1', 'Get the form signed', ago(1), 'It needs your parent')).do(addYours('y2', 'Call the office'));
    expect(onlyYou(s.p, T).map((x) => x.left)).toEqual([-1, null]);
    s.do(yoursDone(s.p.yours[0], T));
    expect(onlyYou(s.p, T).map((x) => x.id)).toEqual(['y2']);
    s.do(yoursDone(s.p.yours[0], T, false));
    expect(onlyYou(s.p, T)).toHaveLength(2);
  });
});

describe('contests', () => {
  const at = (n: number, h: number) => {
    const d = new Date(2027, 0, 18 + n, h, 5);
    return d.toISOString();
  };
  const now = new Date(2027, 0, 18, 9).getTime();
  const c = (id: string, n: number, f: Partial<Contest> = {}): Contest => ({
    p: 'cf',
    id,
    name: 'Round ' + id,
    start: at(n, 20),
    dur: 120,
    url: 'https://codeforces.com/contests/' + id,
    rated: true,
    div: 3,
    ...f,
  });
  const list = [
    c('1', 3),
    c('2', 9),
    c('3', 20),
    c('4', 5, { url: 'javascript:1' }),
    c('5', 6, { start: 'soon' }),
    c('6', -1),
  ];
  it('shows the next two weeks in local time, without damaged rows', () => {
    const l = contests(list, new Student().w, now, T);
    expect(l.map((x) => [x.id, x.d, x.a, x.b, x.state])).toEqual([
      ['1', addDays(T, 3), '20:05', '22:05', 'open'],
      ['2', addDays(T, 9), '20:05', '22:05', 'open'],
    ]);
    expect(l[0]).toMatchObject({ site: 'Codeforces', easy: true, clash: null });
  });
  it('books with preparation before and after, and takes both away again', () => {
    const s = new Student(),
      line = () => contests(list, s.w, now, T)[0];
    s.do(bookContest(s.w, line(), T));
    expect(line().state).toBe('booked');
    expect(s.w.tasks.map((t) => t.pd)).toEqual([addDays(T, 4), addDays(T, 2)]);
    expect(bookContest(s.w, line(), T).changes).toEqual([]);
    s.do(skipContest(s.w, line()));
    expect([line().state, s.w.tasks.length]).toEqual(['skipped', 0]);
    s.do(bookContest(s.w, line(), T));
    expect([line().state, s.w.tasks.length]).toEqual(['booked', 2]);
  });
  it('never clashes with an exam, also when the exam comes later', () => {
    const s = new Student().subject('ds', 3).exam('e', 'ds', addDays(T, 5));
    const l = contests(list, s.w, now, T);
    expect(l[0].clash).toMatch(/^Too close to DS exam/);
    expect(bookContest(s.w, l[0], T).changes).toEqual([]);
    s.do(bookContest(s.w, l[1], T));
    expect(contestClashes(s.w, T)).toEqual([]);
    s.exam('e2', 'ds', addDays(T, 9));
    const [x] = contestClashes(s.w, T);
    plain(x.why);
    s.do(x.do);
    expect([contestClashes(s.w, T).length, s.w.tasks.length]).toEqual([0, 0]);
  });
  it('puts no preparation on days that belong to an exam', () => {
    const s = new Student().subject('ds', 3).exam('e', 'ds', addDays(T, 2));
    s.do(bookContest(s.w, contests(list, s.w, now, T)[0], T));
    expect(s.w.dated.some((e) => e.k === 'contest')).toBe(true);
    expect(s.w.tasks.map((t) => t.pd)).toEqual([addDays(T, 4)]);
  });
  it('warns about a class or a day off, and still lets the student go', () => {
    const s = new Student().put('setup', 'b', { k: 'busy', n: 'Lab', days: [4], a: '19:00', b: '21:00', t: 'class' });
    expect(contests(list, s.w, now, T)[0].clash).toBe('Lab is at that hour.');
    expect(bookContest(s.w, contests(list, s.w, now, T)[0], T).changes.length).toBeGreaterThan(0);
  });
  it('names two problems to try before it, also when the track is off', () => {
    const s = new Student({ practice: 'off' });
    expect(warmUp(TRACKS, s.w, s.p, T).map((x) => x.lv)).toEqual(['800', '800']);
  });
});

describe("making a page one's own", () => {
  it('shows everything at first, on every page', () => {
    for (const p of Object.keys(PAGES) as Page[]) {
      const v = pageView(new Student().w, p);
      expect([v.parts.length, v.hidden.length, v.usual]).toEqual([PAGES[p].length, 0, true]);
      v.all.forEach((x) => plain(x.n));
    }
  });
  it('hides, folds, moves, and never loses a part', () => {
    const s = new Student();
    s.do(shapePart(s.w, 'practice', 'weak', 'hide'))
      .do(shapePart(s.w, 'practice', 'map', 'fold'))
      .do(placePart(s.w, 'practice', 'code', 0));
    const v = pageView(s.w, 'practice');
    expect(v.parts[0].id).toBe('code');
    expect(v.hidden.map((x) => x.id)).toEqual(['weak']);
    expect(v.all.map((x) => x.id).sort()).toEqual(PAGES.practice.map((x) => x.id).sort());
    expect(shapePart(s.w, 'practice', 'today', 'hide').changes).toEqual([]);
    s.do(shapePart(s.w, 'practice', 'weak', 'show'));
    expect(pageView(s.w, 'practice').hidden).toEqual([]);
    s.do(usualPage(s.w, 'practice'));
    expect(pageView(s.w, 'practice').usual).toBe(true);
    expect(s.w.me.pg_practice).toBeUndefined();
  });
  it('shows a part that came later, and ignores ones that are gone or damaged', () => {
    const s = new Student().put('setup', 'me', { pg_log: ['week:fold', 'rays:hide', 'ghost', 'week'] }),
      v = pageView(s.w, 'log');
    expect(v.all.map((x) => x.id).sort()).toEqual(PAGES.log.map((x) => x.id).sort());
    expect(v.all.find((x) => x.id === 'rays')!.shape).toBe('show');
    expect(v.parts).toHaveLength(PAGES.log.length);
  });
  it('stores nothing when the page is as usual again', () => {
    const s = new Student();
    s.do(placePart(s.w, 'log', 'week', 0)).do(
      placePart(
        s.w,
        'log',
        'week',
        PAGES.log.findIndex((x) => x.id === 'week'),
      ),
    );
    expect(s.w.me.pg_log).toBeUndefined();
  });
});

describe('what the Log and Fill in need besides', () => {
  const setup = () =>
    new Student({ made: ago(10) })
      .put('tasks', 'k1', { k: 'task', n: 'Physics lab record', m: 20 })
      .put('tasks', 'k2', { k: 'task', n: 'Resume, one page', m: 45 })
      .put('log-2027-01', ago(1), { k: 'day', d: ago(1), pl: ['code:lc-two-sum|Two Sum'] });
  it('fills in a problem with how it was solved, on its own day', () => {
    const s = setup(),
      g = toFillIn(s.w, T)[0];
    s.do(fillSolved(s.w, g, 30, 'help', T));
    expect(s.w.probs.get('lc-two-sum')).toMatchObject({ st: 'help', d: ago(1), n2: 'Two Sum' });
    expect(s.w.did[0]).toMatchObject({ d: ago(1), m: 30, lt: T, t: 'code' });
    expect(toFillIn(s.w, T)).toEqual([]);
  });
  it('takes away only work that was added by hand', () => {
    const s = setup();
    s.do(addPast(ago(5), 'Old paper', 60, null, 'z', T));
    const x = s.w.did[0];
    expect(dropPast(ago(5), { key: 'top:a#0', n: 'x' }).changes).toEqual([]);
    s.do(dropPast(ago(5), x));
    expect(s.w.did).toEqual([]);
  });
  it('asks which task a report meant, the likeliest first', () => {
    const s = setup();
    s.do([reported('r1', 'Finished the resume', ago(1))]);
    const x = s.p.thoughts[0];
    expect(x.rep).toBe(1);
    expect(meant(s.w, x.n).map((t) => t.id)).toEqual(['k2', 'k1']);
    s.do(itWas(x, meant(s.w, x.n)[0]));
    expect(s.w.tasks.find((t) => t.id === 'k2')!.d).toBe(ago(1));
    expect(s.p.thoughts).toEqual([]);
  });
});
