import { describe, expect, it } from 'vitest';
import { problemAt, readProblems } from '../../src/content/links';
import { addDays } from '../../src/model/dates';
import {
  chooseRepo,
  checkCode,
  indexOf,
  letGo,
  saveCheck,
  waitingFor,
  type PushedFile,
} from '../../src/model/parts/codecheck';
import {
  allNotes,
  codeNotes,
  ownNotes,
  planned,
  practise,
  putRight,
  topicNotes,
  writeWrong,
} from '../../src/model/parts/notebook';
import {
  answer,
  knowFirst,
  knowThese,
  knowUpTo,
  markOf,
  paceOf,
  perDayWords,
  setTarget,
  targetLine,
  trackView,
  tryTarget,
} from '../../src/model/parts/practice';
import type { Mistake } from '../../src/model/show';
import { plain, Student, T, track, TRACKS } from './help';

const a2z = track('a2z'),
  cses = track('cses');

describe('arriving with problems already solved', () => {
  it('reads links from every judge, and names', () => {
    const r = readProblems(
      `https://leetcode.com/problems/two-sum/description/?envType=x
       1. Valid Anagram (Easy)
       https://codeforces.com/contest/4/problem/A, https://codeforces.com/problemset/problem/9999/B
       https://cses.fi/problemset/task/1068/
       http://www.usaco.org/index.php?page=viewproblem2&cpid=891
       https://www.geeksforgeeks.org/problems/some-unknown-thing/1
       Weird Algorithm, Missing Number
       hello there`,
      TRACKS,
    );
    expect(r.found.map((x) => x.key)).toEqual(
      expect.arrayContaining(['lc-two-sum', 'lc-valid-anagram', 'cf-4A', 'cses-1068', 'cses-1083']),
    );
    expect(r.found.some((x) => /cpid=891/.test(x.url))).toBe(true);
    expect(r.other.map((x) => x.n)).toEqual(['Codeforces 9999B', 'Some Unknown Thing (geeksforgeeks.org)']);
    expect(r.unread).toEqual(['hello there']);
  });
  it('takes only real addresses', () => {
    expect(problemAt('javascript:alert(1)')).toBe(null);
    expect(problemAt('https://example.com')).toBe(null);
    expect(problemAt('http://leetcode.com/contest/weekly-contest-1/problems/two-sum/')!.key).toBe('lc-two-sum');
    expect(problemAt('http://dmoj.ca/problem/ccc12s1')!.url).toBe('https://dmoj.ca/problem/ccc12s1');
  });
  it('marks steps, a number, or a list, and leaves tried problems alone', () => {
    const s = new Student();
    s.do(answer(s.w, a2z.steps[0].list[0], 'help', T));
    const n = a2z.steps.slice(0, 2).flatMap((x) => x.list.filter((y) => !y.opt)).length;
    const x = knowUpTo(a2z, 2, s.w, T);
    plain(x.say);
    expect(x.changes.length).toBeLessThanOrEqual(n - 1);
    s.do(x);
    expect(markOf(s.w.probs.get(a2z.steps[0].list[0].key))).toBe('help');
    expect(knowUpTo(a2z, 2, s.w, T).changes).toEqual([]);
    expect(knowFirst(cses, 30, s.w, T).changes).toHaveLength(30);
    expect(knowThese([cses.steps[0].list[0], cses.steps[0].list[0]], s.w, T).changes).toHaveLength(1);
  });
});

describe('targets', () => {
  it('says what a target asks for, and where the pace leads', () => {
    const s = new Student();
    const by = addDays(T, 29);
    expect(tryTarget(cses, s.w, s.p, 60, by, T).perDay).toBe(2);
    s.do(setTarget(trackView(cses, s.w, s.p, T), 60, by, T));
    const v = () => trackView(cses, s.w, s.p, addDays(T, 6)),
      line = () => plain(targetLine(v(), paceOf(cses, s.w, addDays(T, 6)), addDays(T, 6)));
    expect(line()).toContain('no pace to compare');
    for (let i = 0; i < 7; i++) s.do(answer(s.w, cses.steps[0].list[i], 'alone', addDays(T, i)));
    expect(line()).toMatch(/53.problems to go: about 2\.\d a.day.*You solved 7.*you arrive on/);
    expect(
      plain(targetLine(trackView(cses, s.w, s.p, addDays(by, 1)), { alone: 7, days: 14 }, addDays(by, 1))),
    ).toContain('has passed');
  });
  it('doesn’t count a problem that was solved alone again', () => {
    const s = new Student(),
      x = cses.steps[0].list[0];
    s.do(answer(s.w, x, 'alone', T)).do(answer(s.w, x, 'alone', addDays(T, 7)));
    expect(paceOf(cses, s.w, addDays(T, 13)).alone).toBe(0);
    expect([perDayWords(1), perDayWords(1.5), perDayWords(0.4), perDayWords(0.1)].map(plain)).toEqual([
      'about 1 a\u00a0day',
      'about 1.5 a\u00a0day',
      'about 3 a\u00a0week',
      'about one every 10\u00a0days',
    ]);
  });
});

describe('the notebook', () => {
  const file = (path: string, text: string): PushedFile => ({ path, sha: path + text.length, size: text.length, text });
  const ix = indexOf(TRACKS);
  it('groups similar lines of the student by itself', () => {
    const s = new Student();
    const put = (id: string, n: string, d: string) => s.do(writeWrong(id, n, d, { key: 'lc-two-sum', n: 'Two Sum' }));
    put('a', 'Forgot the empty list', T);
    put('b', 'forgot to check an empty list', addDays(T, 2));
    put('c', 'Wrong loop condition', addDays(T, 3));
    const l = ownNotes(s.p.wrongs);
    expect(l.map((x) => [x.times, x.repeats])).toEqual([
      [2, true],
      [1, false],
    ]);
    s.do(putRight(l[0], addDays(T, 4)));
    expect(ownNotes(s.p.wrongs)[0].retired).toBe(addDays(T, 4));
    put('d', 'forgot the empty list', addDays(T, 9));
    expect(allNotes(ownNotes(s.p.wrongs)).map((x) => !!x.retired)).toEqual([false, false, true]);
    expect(writeWrong('e', '  ', T).changes).toEqual([]);
  });
  it('puts repeating mistakes first and folds away what new code no longer shows', () => {
    const s = new Student().do(chooseRepo('a/b', T));
    const read = (p: string, t: string, d: string) => {
      const f = [file(p, t)];
      s.do(saveCheck(s.p.repo!, f, checkCode(f, s.w, ix), p, d));
    };
    read('one.c', 'int main(){ int x=0; if (x = 5) { x++; } }', T);
    read('two.c', 'int main(){ int y=0; if (y = 5) { y++; } }', addDays(T, 1));
    const topic: Mistake = {
      key: 'k',
      n: 'Mixes up rows and columns',
      s: 'm',
      tops: [],
      days: [addDays(T, 5)],
      times: 1,
      repeats: false,
      ok: 1,
      retired: null,
    };
    const l = allNotes(topicNotes([topic], s.w), codeNotes(s.p.repo));
    expect(l.map((x) => x.from)).toEqual(['code', 'topic']);
    l.forEach((x) => [x.n, x.next, x.task, x.where || 'x'].forEach(plain));
    s.do(practise(l[0], s.w, T));
    expect([planned(l[0], s.w), practise(l[0], s.w, T).changes.length]).toEqual([true, 0]);
    read('three.c', 'int main(){ int y=0; y++; }', addDays(T, 40));
    expect(codeNotes(s.p.repo)[0].retired).toBe(addDays(T, 40));
  });
  it('keeps what was found waiting until it is answered', () => {
    const s = new Student()
      .subject('ds', 0, 1, { n: 'Data Structures', sh: 'DS' })
      .put('study', 't1', { k: 'top', s: 'ds', n: 'Binary Search Trees', m: 2, o: 0 })
      .do(chooseRepo('a/b', T));
    const f = [
      file('leetcode/two-sum.py', 'print(1)\n'),
      file('DS/binary_search_trees.c', 'int main(){ int y=0; y++; }'),
      file('empty.py', ''),
    ];
    s.do(saveCheck(s.p.repo!, f, checkCode(f, s.w, ix), 'v', T));
    expect(waitingFor(s.p.repo, s.w, ix).map((x) => x.id)).toEqual(['lc-two-sum', 't1']);
    expect(s.p.repo!.bl).toEqual(['empty.py']);
    s.do(answer(s.w, { key: 'lc-two-sum', n: 'Two Sum', url: '' }, 'alone', T, 'leetcode/two-sum.py'));
    const left = waitingFor(s.p.repo, s.w, ix);
    expect(left.map((x) => x.id)).toEqual(['t1']);
    s.do(letGo(s.p.repo!, left[0]));
    expect(waitingFor(s.p.repo, s.w, ix)).toEqual([]);
  });
});
