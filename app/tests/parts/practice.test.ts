import { describe, expect, it } from 'vitest';
import raw from '../../src/content/tracks.json';
import numbers from '../../src/content/lcnumbers.json';
import { allTracks, readTracks } from '../../src/content/tracks';
import { addDays } from '../../src/model/dates';
import {
  answer,
  beginAt,
  clearTarget,
  comingBack,
  knowStep,
  levelUp,
  markOf,
  minutesFor,
  nextProblems,
  openUrl,
  practiceToday,
  practiceWeek,
  setTarget,
  skipProblem,
  solvedBefore,
  stepList,
  switchTrack,
  takeBack,
  targetProblem,
  trackOn,
  trackView,
  weakSteps,
  weekLine,
  type How,
  type Prob,
} from '../../src/model/parts/practice';
import { plain, Student, T, track, TRACKS } from './help';

const a2z = track('a2z'),
  cf = track('cf');
const first = a2z.steps[0].list[0];
const solve = (s: Student, x: Prob, how: How, d = T) => s.do(answer(s.w, x, how, d));

describe('the five tracks', () => {
  it('reads the file without a fault, and holds what it promises', () => {
    const r = readTracks(raw);
    expect(r.faults).toEqual([]);
    expect(TRACKS.map((t) => [t.id, t.of, t.steps.length])).toEqual([
      ['a2z', 413, 20],
      ['cf', 91, 7],
      ['lc', 143, 15],
      ['cses', 118, 4],
      ['usaco', 112, 13],
    ]);
    expect(track('usaco').steps.filter((s) => !s.list.length)).toHaveLength(2);
  });
  it('works with A2Z alone, and with a damaged file', () => {
    expect(allTracks().map((t) => t.id)).toEqual(['a2z']);
    expect(readTracks('x').tracks).toEqual([]);
    const bad = readTracks({
      lc: {
        n: 'L',
        steps: [{ n: 'S', list: [['lc-a', 'A', 'javascript:x', ''], 7, ['lc-b', 'B', 'https://b.in/', 'Easy']] }],
      },
    });
    expect(bad.tracks[0].of).toBe(1);
    expect(bad.faults).toHaveLength(2);
  });
  it('gives one problem one key in every track', () => {
    const byUrl = new Map<string, string>();
    for (const x of TRACKS.flatMap((t) => t.steps.flatMap((s) => s.list))) {
      const u = x.url.replace(/\/$/, '');
      expect(byUrl.get(u) ?? x.key).toBe(x.key);
      byUrl.set(u, x.key);
    }
  });
  it('knows the number of every LeetCode problem', () => {
    const have = new Set(Object.values(numbers).map((x) => 'lc-' + x));
    for (const t of TRACKS)
      for (const s of t.steps)
        for (const x of s.list) if (x.key.startsWith('lc-')) expect(have.has(x.key), x.key).toBe(true);
  });
  it('opens a free page wherever one exists, and never counts paid LeetCode problems as missing', () => {
    const paid = track('lc')
      .steps.flatMap((s) => s.list)
      .filter((x) => x.paid);
    expect(paid).toHaveLength(7);
    expect(paid.every((x) => x.opt && x.free)).toBe(true);
    const moved = a2z.steps.flatMap((s) => s.list).find((x) => x.key === 'tuf-power-set')!;
    expect(openUrl(moved)).toBe('https://leetcode.com/problems/subsets/');
    const star = a2z.steps[0].list[0];
    expect([star.key, star.lv, star.look]).toEqual(['tuf-pattern-1', 'Easy', undefined]);
    for (const x of a2z.steps.flatMap((s) => s.list)) expect(openUrl(x)).toMatch(/^https:/);
  });
  it('writes plain English', () => {
    for (const t of TRACKS) for (const x of [t.n, t.what, ...t.steps.flatMap((s) => [s.n, s.why])]) plain(x);
  });
});

describe('answers', () => {
  it('brings a problem back: with help after 2, 7 and 21 days, alone after 7 and 30', () => {
    const s = new Student();
    let d = T;
    const next = (how: How) => {
      solve(s, first, how, d);
      const p = s.w.probs.get(first.key)!;
      const n = p.nx ?? null;
      if (n) d = n;
      return n;
    };
    expect([next('help'), next('help'), next('help'), next('help')]).toEqual([
      addDays(T, 2),
      addDays(T, 9),
      addDays(T, 30),
      addDays(T, 51),
    ]);
    const now = d;
    expect(next('alone')).toBe(addDays(now, 7));
    expect(next('alone')).toBe(addDays(now, 37));
    expect(next('alone')).toBe(null);
  });
  it('rests a problem that failed three times', () => {
    const s = new Student();
    solve(s, first, 'no', T);
    solve(s, first, 'no', addDays(T, 2));
    solve(s, first, 'no', addDays(T, 4));
    expect(s.w.probs.get(first.key)!.nx).toBe(addDays(T, 11));
  });
  it('takes a second answer on one day as a correction', () => {
    const s = new Student();
    solve(s, first, 'alone');
    solve(s, first, 'no');
    const p = s.w.probs.get(first.key)!;
    expect([p.st, p.n, p.f, p.nx]).toEqual(['no', 1, 1, addDays(T, 2)]);
    solve(s, first, 'alone');
    const q = s.w.probs.get(first.key)!;
    expect([q.st, q.n, q.f, q.sg]).toEqual(['solo', 1, undefined, 0]);
  });
  it('undoes every kind of mark exactly', () => {
    const s = new Student();
    solve(s, first, 'help');
    const before = JSON.stringify({ ...s.w.probs.get(first.key), u: 0, pv: 0 });
    const d = addDays(T, 2);
    for (const a of [
      answer(s.w, first, 'alone', d),
      answer(s.w, first, 'no', d),
      answer(s.w, first, 'team', d),
      skipProblem(s.w, first, d),
      solvedBefore(s.w, first, d),
    ]) {
      const t = new Student();
      t.b = s.b;
      t.do(a).do(takeBack(t.w, first.key));
      const back = Object.fromEntries(Object.entries({ ...t.w.probs.get(first.key), u: 0, pv: 0 }).sort());
      expect(back).toEqual(Object.fromEntries(Object.entries(JSON.parse(before)).sort()));
      expect(takeBack(t.w, first.key).changes).toEqual([]);
    }
  });
  it('undoes a first mark completely, and marking again starts clean', () => {
    const s = new Student();
    solve(s, first, 'no');
    s.do(takeBack(s.w, first.key));
    expect(s.w.probs.has(first.key)).toBe(false);
    s.do(answer(s.w, first, 'alone', T).changes.map((c) => ({ ...c, f: { ...c.f, del: null } })));
    expect(s.w.probs.get(first.key)!.f).toBeUndefined();
  });
  it('reads records saved by the app before this one', () => {
    const s = new Student().put('practice', first.key, { k: 'p', st: 'help', d: addDays(T, -2), n: 1, sg: 0, nx: T });
    expect(markOf(s.w.probs.get(first.key))).toBe('help');
    solve(s, first, 'help');
    expect(s.w.probs.get(first.key)!.nx).toBe(addDays(T, 7));
    s.do(takeBack(s.w, first.key));
    expect(s.w.probs.get(first.key)).toMatchObject({ st: 'help', sg: 0, nx: T });
  });
  it('counts a problem in both tracks it sits in', () => {
    const s = new Student(),
      x = track('lc').steps[0].list.find((y) => a2z.steps.some((q) => q.list.some((z) => z.key === y.key)))!;
    solve(s, x, 'alone');
    expect(trackView(a2z, s.w, s.p, T).alone).toBe(1);
    expect(trackView(track('lc'), s.w, s.p, T).alone).toBe(1);
  });
});

describe('where one stands', () => {
  it('says nothing about being late without a target', () => {
    const s = new Student(),
      v = trackView(a2z, s.w, s.p, addDays(T, 90));
    expect([v.due, v.behind, v.target, v.perDay]).toEqual([null, null, null, null]);
  });
  it('draws the line from the day the target was set, and never counts days off or exam days', () => {
    const s = new Student();
    s.do(setTarget(trackView(a2z, s.w, s.p, T), 28, addDays(T, 27), T));
    const due = (n: number) => trackView(a2z, s.w, s.p, addDays(T, n)).due;
    expect([due(0), due(7), due(28), due(99)]).toEqual([0, 7, 28, 28]);
    for (let i = 0; i < 7; i++) s.put('log-2027-01', addDays(T, i), { k: 'day', d: addDays(T, i), off: 1 });
    expect(due(7)).toBe(0);
    expect(due(28)).toBe(28);
  });
  it('refuses a target that makes no sense, in words', () => {
    const s = new Student();
    solve(s, first, 'alone');
    const v = trackView(a2z, s.w, s.p, T);
    for (const [n, d] of [
      [0, addDays(T, 9)],
      [1, addDays(T, 9)],
      [9999, addDays(T, 9)],
      [5, T],
    ] as const)
      expect(plain(targetProblem(v, n, d, T))).not.toBe('');
    expect(targetProblem(v, 20, addDays(T, 9), T)).toBe('');
  });
  it('clears a target', () => {
    const s = new Student();
    s.do(setTarget(trackView(a2z, s.w, s.p, T), 20, addDays(T, 9), T));
    s.do(clearTarget(trackView(a2z, s.w, s.p, T)));
    const v = trackView(a2z, s.w, s.p, addDays(T, 5));
    expect([v.on, v.target, v.due]).toEqual([true, null, null]);
  });
  it('starts at the chosen step and comes back to earlier ones at the end', () => {
    const s = new Student();
    s.do(beginAt(a2z, s.w, s.p, 3));
    expect(trackView(a2z, s.w, s.p, T).step!.i).toBe(3);
    for (let i = 3; i <= 20; i++) s.do(knowStep(a2z, i, s.w, T));
    expect(trackView(a2z, s.w, s.p, T).step!.i).toBe(1);
  });
  it('marks a whole step as known without touching marks that are there, or this week', () => {
    const s = new Student();
    solve(s, first, 'help');
    s.do(knowStep(a2z, 1, s.w, T));
    const v = trackView(a2z, s.w, s.p, T);
    expect([v.steps[0].help, v.steps[0].state, v.step!.i]).toEqual([1, 'again', 2]);
    expect(practiceWeek(s.w, T)).toEqual({ alone: 0, help: 1, no: 0 });
    expect(knowStep(a2z, 1, s.w, T).changes).toEqual([]);
  });
  it('shows the steps that are only for reading, and skips over them', () => {
    const s = new Student(),
      v = trackView(track('usaco'), s.w, s.p, T);
    expect(v.steps.slice(0, 3).map((x) => x.state)).toEqual(['read', 'read', 'now']);
  });
  it('counts an extra problem on top, never as missing', () => {
    const s = new Student(),
      x = a2z.steps.flatMap((q) => q.list).find((y) => y.opt)!;
    solve(s, x, 'alone');
    const v = trackView(a2z, s.w, s.p, T);
    expect([v.alone, v.extra, v.of]).toEqual([0, 1, 413]);
  });
});

describe('moving up a level', () => {
  it('needs ten alone, and six of the last eight', () => {
    const s = new Student();
    s.do(switchTrack(TRACKS, s.w, s.p, 'cf', true));
    const l = cf.steps[0].list;
    l.slice(0, 10).forEach((x, i) => solve(s, x, 'alone', addDays(T, i)));
    expect(trackView(cf, s.w, s.p, addDays(T, 10)).step!.i).toBe(2);
    const t = new Student();
    t.do(switchTrack(TRACKS, t.w, t.p, 'cf', true));
    l.slice(0, 9).forEach((x, i) => solve(t, x, 'alone', addDays(T, i)));
    const u = levelUp(cf, t.w, t.p)!;
    expect(u).toMatchObject({ at: 'Rated 800', next: 'Rated 900', alone: 9, last: 8 });
    expect(plain(u.say.replace(/\u00a0/g, ' '))).toBe(
      'Rated 900 opens after 1 more problem solved alone, with 6 of the last 8 alone.',
    );
    expect(levelUp(a2z, t.w, t.p)).toBe(null);
  });
  it('stays when the last tries went badly', () => {
    const s = new Student(),
      l = cf.steps[0].list;
    l.slice(0, 10).forEach((x, i) => solve(s, x, 'alone', addDays(T, i)));
    l.slice(10, 13).forEach((x, i) => solve(s, x, 'help', addDays(T, 10 + i)));
    // 3 of the last 8 with help: 5 alone isn't enough
    expect(trackView(cf, s.w, s.p, addDays(T, 20)).steps[0].state).toBe('again');
  });
  it('takes a level the student knows at their word', () => {
    const s = new Student();
    s.do(knowStep(cf, 1, s.w, T));
    expect(trackView(cf, s.w, s.p, T).step!.n).toBe('Rated 900');
  });
});

describe("today's problems", () => {
  it('puts what is due first and never goes over the time', () => {
    const s = new Student(),
      l = a2z.steps[0].list;
    l.slice(0, 5).forEach((x, i) => solve(s, x, i % 2 ? 'help' : 'no'));
    const d = addDays(T, 2);
    for (let time = 0; time <= 200; time += 5) {
      const p = practiceToday(TRACKS, s.w, s.p, d, time);
      expect(p.used).toBeLessThanOrEqual(time);
      expect(p.used).toBe(p.items.reduce((n, x) => n + x.m, 0));
      const kinds = p.items.map((x) => x.kind).join();
      expect(kinds).not.toMatch(/new,again/);
      expect(p.items.filter((x) => x.kind === 'again').length + p.waiting).toBe(5);
      if (time >= 15) expect(p.items.length).toBeGreaterThan(0);
      if (p.waiting) expect(kinds).not.toContain('new');
      p.items.forEach((x) => plain(x.why));
    }
  });
  it('offers nothing new while something due has to wait', () => {
    const s = new Student(),
      hard = a2z.steps.flatMap((q) => q.list).find((x) => x.lv === 'Hard')!;
    solve(s, hard, 'help');
    const p = practiceToday(TRACKS, s.w, s.p, addDays(T, 2), 25);
    expect(p.items.map((x) => [x.key, x.kind, x.part, x.m])).toEqual([[hard.key, 'again', true, 25]]);
    expect(p.waiting).toBe(0);
  });
  it('gives someone with little time one problem to begin, instead of none', () => {
    const s = new Student();
    s.do(beginAt(a2z, s.w, s.p, 16));
    const p = practiceToday(TRACKS, s.w, s.p, T, 20);
    expect(p.items).toHaveLength(1);
    expect(p.items[0]).toMatchObject({ m: 20, part: true });
    expect(p.more!.key).not.toBe(p.items[0].key);
    solve(s, p.items[0], 'help');
    expect(practiceToday(TRACKS, s.w, s.p, T, 20).items).toEqual([]);
  });
  it('counts what was solved today against the time, and names the next one', () => {
    const s = new Student();
    const a = practiceToday(TRACKS, s.w, s.p, T, 45);
    expect(a.items).toHaveLength(1);
    solve(s, a.items[0], 'alone');
    const b = practiceToday(TRACKS, s.w, s.p, T, 45);
    expect([b.items.length, b.done.length]).toEqual([0, 1]);
    expect(b.more).toBeTruthy();
  });
  it('gives nothing when practice is off or paused, and says so', () => {
    const s = new Student();
    s.do(switchTrack(TRACKS, s.w, s.p, 'a2z', false));
    expect(s.w.me.practice).toBe('off');
    expect(practiceToday(TRACKS, s.w, s.p, T, 90)).toMatchObject({ on: false, items: [], more: null });
    s.do(switchTrack(TRACKS, s.w, s.p, 'cses', true));
    expect(TRACKS.filter((t) => trackOn(s.w, s.p, t.id)).map((t) => t.id)).toEqual(['cses']);
    s.put('setup', 'me', { nocode: addDays(T, 3) });
    expect(practiceToday(TRACKS, s.w, s.p, T, 90).on).toBe(false);
  });
  it('serves the track that is behind first, and otherwise lets them take turns', () => {
    const s = new Student();
    for (const id of ['cf', 'cses']) s.do(switchTrack(TRACKS, s.w, s.p, id, true));
    const firsts = new Set([0, 1, 2].map((i) => nextProblems(TRACKS, s.w, s.p, addDays(T, i), 5)[0].track));
    expect(firsts.size).toBe(3);
    s.do(setTarget(trackView(cf, s.w, s.p, T), 40, addDays(T, 20), T));
    for (const i of [2, 3, 4]) expect(nextProblems(TRACKS, s.w, s.p, addDays(T, i), 5)[0].track).toBe('cf');
  });
  it('offers an extra one only when everything else was tried', () => {
    const s = new Student();
    for (let i = 1; i <= 20; i++) s.do(knowStep(a2z, i, s.w, T));
    const p = practiceToday([a2z], s.w, s.p, addDays(T, 1), 90);
    expect(p.items).toEqual([]);
    expect(p.more!.opt).toBe(true);
    expect(trackView(a2z, s.w, s.p, T)).toMatchObject({ step: null, next: null, alone: 413, of: 413 });
  });
  it('lists what is waiting, with its day', () => {
    const s = new Student();
    solve(s, a2z.steps[0].list[0], 'help');
    solve(s, a2z.steps[0].list[1], 'alone');
    const c = comingBack(TRACKS, s.w, addDays(T, 2));
    expect(c.now.map((x) => x.due)).toEqual([addDays(T, 2)]);
    expect(c.later.map((x) => x.due)).toEqual([addDays(T, 7)]);
  });
  it('gives no problem to someone who left it out', () => {
    const s = new Student();
    s.do(skipProblem(s.w, first, T));
    expect(nextProblems(TRACKS, s.w, s.p, T).some((x) => x.key === first.key)).toBe(false);
    expect(trackView(a2z, s.w, s.p, T).of).toBe(412);
    expect(stepList(a2z, 1, s.w)[0]).toMatchObject({ mark: 'skip', undo: true });
  });
  it('estimates longer for harder problems and shorter for a second time', () => {
    expect(minutesFor('Easy')).toBeLessThan(minutesFor('Hard'));
    expect(minutesFor('800')).toBeLessThan(minutesFor('1400'));
    expect(minutesFor('Hard', true)).toBeLessThan(minutesFor('Hard'));
  });
});

describe('where one is weak', () => {
  it('stays silent on little, then names the step', () => {
    const s = new Student(),
      l = a2z.steps[2].list.filter((x) => !x.opt);
    l.slice(0, 3).forEach((x) => solve(s, x, 'help'));
    expect(weakSteps(TRACKS, s.w)).toEqual([]);
    solve(s, l[3], 'alone');
    const [x] = weakSteps(TRACKS, s.w);
    expect(x).toMatchObject({ track: 'a2z', step: 3, tried: 4, alone: 1, help: 3 });
    expect(x.say).toBe("3 of 4 needed help or didn't work yet");
  });
  it('writes one sentence on the week, and none before an exam', () => {
    const s = new Student().subject('ds', 4);
    expect(weekLine(s.w, T)).toBe('');
    solve(s, first, 'alone');
    expect(plain(weekLine(s.w, T).replace(/\u00a0/g, ' '))).toBe('This week: 1 problem alone.');
    s.exam('e', 'ds', addDays(T, 1));
    expect(weekLine(s.w, T)).toBe('');
  });
});
