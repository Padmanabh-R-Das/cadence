import { describe, expect, it } from 'vitest';
import numbers from '../../src/content/lcnumbers.json';
import { listRepo, readFiles, readRepo, type Fetch } from '../../src/data/github';
import { addDays } from '../../src/model/dates';
import {
  checkCode,
  chooseRepo,
  forgetRepo,
  indexOf,
  matchFile,
  practiseSlip,
  repeats,
  saveCheck,
  toRead,
  type PushedFile,
} from '../../src/model/parts/codecheck';
import { answer } from '../../src/model/parts/practice';
import { findSlips, SLIPS, unwritten, type Lang } from '../../src/model/parts/slips';
import { plain, Student, T, TRACKS } from './help';

const ix = indexOf(TRACKS, numbers as Record<string, string>);
const file = (path: string, text = 'x = 1\nprint(x)\n'): PushedFile => ({
  path,
  sha: path + text.length,
  size: text.length,
  text,
});
const student = () =>
  new Student()
    .subject('ds', 0, 1, { n: 'Data Structures', sh: 'DS' })
    .put('study', 't1', { k: 'top', s: 'ds', n: 'Binary Search Trees', m: 2, o: 0 })
    .put('study', 't2', { k: 'top', s: 'ds', n: 'Stacks', m: 1, o: 1 })
    .put('tasks', 'k1', { k: 'task', n: 'DS lab 4', m: 90, s: 'ds' })
    .put('tasks', 'k2', { k: 'task', n: 'Finish the library project', m: 90 });

describe('matching files', () => {
  const s = student(),
    id = (p: string, text?: string) => matchFile(file(p, text), s.w, ix)?.id ?? null;
  it.each([
    ['leetcode/1.py', 'lc-two-sum'],
    ['lc_1.cpp', 'lc-two-sum'],
    ['LC-0001.java', 'lc-two-sum'],
    ['0001-two-sum.cpp', 'lc-two-sum'],
    ['1. Two Sum.py', 'lc-two-sum'],
    ['two_sum.py', 'lc-two-sum'],
    ['TwoSum.java', 'lc-two-sum'],
    ['twoSum_v2.cpp', 'lc-two-sum'],
    ['two-sum (1).py', 'lc-two-sum'],
    ['Two Sum/solution.py', 'lc-two-sum'],
    ['leetcode/0001-two-sum/Solution.java', 'lc-two-sum'],
    ['LeetCode/15-3sum.py', 'lc-3sum'],
    ['3sum.py', 'lc-3sum'],
    ['dsa/3Sum.cpp', 'lc-3sum'],
    ['cses/1068.cpp', 'cses-1068'],
    ['cses-1068.cpp', 'cses-1068'],
    ['CSES/Weird Algorithm.cpp', 'cses-1068'],
    ['cses/weird_algorithm.cpp', 'cses-1068'],
    ['codeforces/4A.cpp', 'cf-4A'],
    ['cf_4a.py', 'cf-4A'],
    ['CF/4-A.cpp', 'cf-4A'],
    ['codeforces/4/A.cpp', 'cf-4A'],
    ['Watermelon.cpp', null],
    ['codeforces/Watermelon.cpp', 'cf-4A'],
    ['codeforces/1999C.cpp', 'cf-1999C'],
    ['usaco/shell_game.py', 'usaco-891'],
    ['A2Z/Step 1/pattern-3.cpp', 'tuf-pattern-3'],
    ['striver/arrays/leaders.cpp', null],
  ])('%s', (p, want) => expect(id(p)).toBe(want));
  it('trusts a link at the top of the file most', () => {
    expect(id('day3/a.py', '# https://leetcode.com/problems/valid-anagram/\nprint(1)')).toBe('lc-valid-anagram');
    expect(id('x.cpp', '// https://codeforces.com/contest/1/problem/A\nint x;')).toBe('cf-1A');
  });
  it.each([
    '1.py',
    '12.c',
    'lab/4A.c',
    'assignment2/3B.py',
    'permutations.txt',
    'subsets/readme.md',
    'main.cpp',
    'src/index.py',
    'candy.py',
    'test.py',
    'node_modules/two-sum.py',
    'os/process.c',
    'week1/q2.c',
  ])('leaves %s alone', (p) => expect(id(p)).toBe(null));
  it('finds topics and open tasks', () => {
    expect(id('ds/binary_search_tree.c')).toBe('t1');
    expect(id('Data Structures/stack.c')).toBe('t2');
    expect(id('stack.c')).toBe(null);
    expect(id('DS/lab4/main.c')).toBe('k1');
    expect(id('DataStructures/Lab_04.c')).toBe('k1');
    expect(id('DS/lab5/main.c')).toBe(null);
    expect(id('library-project/app.py')).toBe('k2');
  });
});

describe('files without work in them', () => {
  const T1: [string, Lang, string | null][] = [
    ['', 'py', 'empty'],
    ['  \n\n', 'c', 'empty'],
    ['# todo\n', 'py', 'start'],
    ['#include <stdio.h>\nint main() {\n  // your code here\n  return 0;\n}\n', 'c', 'start'],
    ['#include <bits/stdc++.h>\nusing namespace std;\nint main(){\n}\n', 'cpp', 'start'],
    [
      'class Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        \n    }\n};',
      'cpp',
      'start',
    ],
    ['class Solution {\n    public int[] twoSum(int[] nums, int target) {\n        \n    }\n}', 'java', 'start'],
    ['public class Main {\n  public static void main(String[] args) {\n  }\n}', 'java', 'start'],
    ['class Solution:\n    def twoSum(self, nums, target):\n        pass\n', 'py', 'start'],
    ['print(1)', 'py', null],
    ['#include <stdio.h>\nint main() {\n  printf("hi");\n  return 0;\n}\n', 'c', null],
    ['class Solution {\npublic:\n int f(int a) {\n return a + 1;\n }\n};', 'cpp', null],
  ];
  it.each(T1)('%j', (text, lang, want) => expect(unwritten(text, lang)).toBe(want));
  it('stays quick on a strange file', () => {
    const t = Date.now();
    unwritten('a '.repeat(9000) + '{', 'cpp');
    findSlips('for(' + 'a('.repeat(9000), 'cpp');
    findSlips('int a, '.repeat(6000), 'java');
    findSlips('for x in a:\n' + '    a\n'.repeat(5000), 'py');
    expect(Date.now() - t).toBeLessThan(1500);
  });
});

describe('mistakes', () => {
  const ids = (text: string, lang: Lang) => findSlips(text, lang).map((x) => x.id);
  const wrong: [string, Lang, string][] = [
    ['int x; if (x = 5) { x++; }', 'c', 'assign'],
    ['for (int i = 0; i < n; i++); {\n sum += i; }', 'cpp', 'semicolon'],
    ['int n=5; int a[n];\nfor (int i = 0; i <= n; i++) { a[i] = 0; }', 'c', 'end'],
    ['for (int i = 0; i <= v.size(); i++) { cout << v[i]; }', 'cpp', 'end'],
    ['for (int i = 0; i <= a.length; i++) System.out.println(a[i]);', 'java', 'end'],
    ['int sum = 7, n = 2;\ndouble avg = sum / n;', 'c', 'divide'],
    ['char s[9]; if (s == "yes") puts("x");', 'c', 'text'],
    ['if (name == "yes") {}', 'java', 'text'],
    ['int n;\nscanf("%d", n);', 'c', 'amp'],
    ['char s[9]; gets(s);', 'c', 'gets'],
    ['x = input("n: ")\nif x == 5:\n    print(1)', 'py', 'input'],
    ['a = [3, 1]\na = a.sort()\n', 'py', 'none'],
    ['for x in a:\n    if x % 2 == 0:\n        a.remove(x)\n', 'py', 'remove'],
    ['def f(x, l=[]):\n    l.append(x)\n    return l\n', 'py', 'shared'],
    ['if x is 5:\n    pass', 'py', 'is'],
    ['for i in range(len(a) + 1):\n    print(a[i])\n', 'py', 'end'],
  ];
  it.each(wrong)('%j', (text, lang, id) => expect(ids(text, lang)).toEqual([id]));
  const right: [string, Lang][] = [
    ['if (x == 5) {} while ((c = getchar()) != EOF) {} if (p = next(p)) {}', 'c'],
    ['// if (x = 5)\nprintf("if (x = 5) gets(s)");', 'c'],
    ['while (n % 2 == 0);\n', 'c'],
    ['int a[n + 1]; for (int i = 0; i <= n; i++) { a[i] = 0; }', 'c'],
    ['vector<int> dp(n + 1); for (int i = 0; i <= n; i++) { dp[i] = i; }', 'cpp'],
    ['string s; for (int i = 0; i <= s.size(); i++) { cout << s[i]; }', 'cpp'],
    ['for (int i = 0; i <= v.size(); i++) { if (i < v.size()) cout << v[i]; }', 'cpp'],
    ['int sum = 7, n = 2; double avg = (double) sum / n; double b = 1.0 * sum / n;', 'cpp'],
    ['double sum = 7; int n = 2; double avg = sum / n;', 'cpp'],
    ['string s; if (s == "yes") {}', 'cpp'],
    ['int *p; int a[5]; scanf("%d", p); char s[9]; scanf("%s", s);', 'c'],
    ['fgets(s, 9, stdin);', 'c'],
    ['x = input()\nx = int(x)\nif x == 5:\n    pass', 'py'],
    ['x = int(input())\nif x == 5:\n    pass', 'py'],
    ['x = input()\nif x == "5":\n    pass', 'py'],
    ['for x in list(a):\n    a.remove(x)\n', 'py'],
    ['for x in a:\n    if x == 3:\n        a.remove(x)\n        break\n', 'py'],
    ['for x in b:\n    a.remove(x)\n', 'py'],
    ['def f(x, l=None):\n    pass\ndef g(l=[]):\n    return len(l)\n', 'py'],
    ['if x is None:\n    pass', 'py'],
    ['a.sort()\nb = sorted(a)\n', 'py'],
  ];
  it.each(right)('stays silent on %j', (text, lang) => expect(ids(text, lang)).toEqual([]));
  it('has a question, both forms and a small task for every mistake', () => {
    for (const x of Object.values(SLIPS)) for (const t of [x.n, x.ask, x.task]) plain(t);
  });
  it('names the right line', () => {
    expect(findSlips('int x;\n\nif (x = 5) {\n}', 'c')).toEqual([{ id: 'assign', line: 3 }]);
  });
});

describe('one check', () => {
  const setup = () => {
    const s = student();
    s.do(chooseRepo('ada/work', T));
    return s;
  };
  it('asks how it went, and never marks anything by itself', () => {
    const s = setup(),
      files = [
        file('dsa/two_sum.py'),
        file('dsa/3sum.py', ''),
        file('DS/lab4/main.c', 'int main(){ puts("a"); }'),
        file('notes/x9.py'),
      ];
    const c = checkCode(files, s.w, ix);
    expect(c.ask.map((m) => m.id)).toEqual(['lc-two-sum', 'k1']);
    expect(c.blank.map((x) => [x.n, x.why])).toEqual([['3 Sum', 'empty']]);
    expect(c.other).toEqual(['notes/x9.py']);
    c.say.forEach((x) => plain(x));
    s.do(answer(s.w, c.ask[0].prob!, 'alone', T, c.ask[0].path));
    expect(s.w.probs.get('lc-two-sum')!.file).toBe('dsa/two_sum.py');
    expect(checkCode(files, s.w, ix).known.map((m) => m.id)).toEqual(['lc-two-sum']);
  });
  it('reads a file once, again when it changes, and writes nothing when nothing is new', () => {
    const s = setup(),
      f = [file('a.py'), file('b.py')];
    expect(toRead([...f, file('photo.png'), { ...file('huge.py'), size: 1e6 }], s.p.repo).read).toHaveLength(2);
    s.do(saveCheck(s.p.repo!, f, checkCode(f, s.w, ix), 'v1', T));
    expect(toRead(f, s.p.repo).read).toEqual([]);
    expect(toRead([file('a.py', 'changed = 1'), f[1]], s.p.repo).read.map((x) => x.path)).toEqual(['a.py']);
    expect(saveCheck(s.p.repo!, [], checkCode([], s.w, ix), 'v1', addDays(T, 1))).toEqual([]);
    s.do(forgetRepo(s.p.repo));
    expect(s.p.repo).toBe(null);
  });
  it('comes back for files that could not be fetched or had to wait', () => {
    const s = setup(),
      many = Array.from({ length: 55 }, (_, i) => file(`p${i}.py`)),
      r = toRead(many, s.p.repo);
    expect([r.read.length, r.later]).toEqual([40, 15]);
    s.do(saveCheck(s.p.repo!, r.read, checkCode(r.read, s.w, ix, r.later), 'v1', T));
    expect(s.p.repo!.et).toBeUndefined();
    expect(toRead(many, s.p.repo).read).toHaveLength(15);
    const lost = [{ ...file('q.py'), text: undefined }];
    expect(saveCheck(s.p.repo!, lost, checkCode(lost, s.w, ix), 'v2', T)).toEqual([]);
  });
  it('offers one small exercise for a mistake that repeats, once', () => {
    const s = setup(),
      bad = 'if (x = 5) {}';
    const day = (p: string, d: string) => {
      const f = [file(p, bad + p)];
      s.do(saveCheck(s.p.repo!, f, checkCode(f, s.w, ix), p, d));
    };
    day('a.c', T);
    expect(repeats(s.p.repo, T)).toEqual([]);
    day('b.c', addDays(T, 3));
    const [r] = repeats(s.p.repo, addDays(T, 3));
    expect([r.id, r.files, r.days]).toEqual(['assign', ['a.c', 'b.c'], [addDays(T, 3), T]]);
    expect(repeats(s.p.repo, addDays(T, 100))).toEqual([]);
    s.do(practiseSlip('assign', s.w, T));
    expect(s.w.tasks.find((t) => t.id === 'slip-assign')!.m).toBe(15);
    expect(practiseSlip('assign', s.w, T).changes).toEqual([]);
  });
});

describe('asking GitHub', () => {
  const reply = (status: number, body: unknown = {}, headers: Record<string, string> = {}) =>
    new Response(status === 304 ? null : JSON.stringify(body), { status, headers });
  const from = (...l: Response[]): Fetch & { urls: string[]; heads: unknown[] } => {
    const urls: string[] = [],
      heads: unknown[] = [];
    return Object.assign(
      async (u: string, o?: { headers?: Record<string, string> }) => {
        urls.push(u);
        heads.push(o?.headers);
        return l.shift()!;
      },
      { urls, heads },
    );
  };
  it('reads a name in any form', () => {
    for (const x of [
      'ada/work',
      'https://github.com/ada/work',
      'github.com/ada/work.git',
      'git@github.com:ada/work.git',
      ' https://github.com/ada/work/tree/main?x=1 ',
    ])
      expect(readRepo(x)).toEqual({ user: 'ada', repo: 'work' });
    for (const x of ['', 'ada', 'ada/', 'a b/c', 'ada/..', '-a/b']) expect(readRepo(x)).toBe(null);
  });
  it('needs one request, and none of the text again when nothing changed', async () => {
    const g = from(
      reply(
        200,
        {
          tree: [
            { path: 'a.py', type: 'blob', sha: 'abc', size: 3 },
            { path: 'd', type: 'tree', sha: 'x' },
          ],
        },
        { etag: 'W/"1"' },
      ),
      reply(304),
    );
    expect(await listRepo('ada/work', null, g, 0)).toEqual({
      ok: true,
      same: false,
      etag: 'W/"1"',
      partial: false,
      files: [{ path: 'a.py', sha: 'abc', size: 3 }],
    });
    expect(await listRepo('ada/work', 'W/"1"', g, 0)).toMatchObject({ ok: true, same: true });
    expect(g.urls).toHaveLength(2);
    expect(g.heads[1]).toMatchObject({ 'If-None-Match': 'W/"1"' });
  });
  it('says clearly what is wrong', async () => {
    const why = async (...l: Response[]) => {
      const r = await listRepo('ada/work', null, from(...l), 0);
      if (r.ok) throw new Error('should fail');
      plain(r.say);
      return r;
    };
    expect((await why(reply(404), reply(404))).why).toBe('user');
    expect((await why(reply(404), reply(200))).say).toContain('private');
    expect((await why(reply(409))).why).toBe('empty');
    expect((await why(reply(500))).why).toBe('other');
    const l = await why(reply(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '600' }));
    expect([l.why, l.say]).toEqual(['limit', expect.stringContaining('10\u00a0minutes')]);
    expect((await listRepo('ada/work', null, async () => Promise.reject(new Error('x')), 0)) as object).toMatchObject({
      why: 'offline',
    });
    expect(await listRepo('no', null, from(), 0)).toMatchObject({ why: 'name' });
  });
  it('fetches texts, and leaves out what it could not get', async () => {
    const get: Fetch = async (u) => (u.endsWith('b%20c.py') ? new Response('hi') : Promise.reject(new Error('x')));
    const r = await readFiles(
      'ada/work',
      [
        { path: 'd/b c.py', sha: '1', size: 2 },
        { path: 'e.py', sha: '2', size: 0 },
        { path: 'f.py', sha: '3', size: 2 },
      ],
      get,
    );
    expect(r.map((x) => x.text)).toEqual(['hi', '', undefined]);
  });
});
