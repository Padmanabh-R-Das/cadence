// The five practice tracks. Striver's A2Z sheet comes with the app. The other four are one larger file that is only
// loaded when practice is opened, so this module never imports it by itself: whoever loads it passes it to readTracks.

import type { Free, Prob, TrackDef } from '../model/parts/practice';
import extraRaw from './a2zextra.json';
import { PROBLEMS, STEPS } from './index';

/** Problems beyond the main list, and free places for the ones whose own page is only for paying members. */
const EXTRA = extraRaw as unknown as { extra: string[]; free: Record<string, [string, string, 1?][]> };
const BEYOND = new Set(EXTRA.extra);
/** LeetCode shows these only to paying members. In the LeetCode track they are extra, never missing. */
const PREMIUM = [
  'encode-and-decode-strings',
  'walls-and-gates',
  'number-of-connected-components-in-an-undirected-graph',
  'graph-valid-tree',
  'alien-dictionary',
  'meeting-rooms',
  'meeting-rooms-ii',
].map((x) => 'lc-' + x);
const PAID = new Set([
  ...PREMIUM,
  // these are part of A2Z too, where they do count: each has a free page elsewhere
  ...Object.keys(EXTRA.free).filter((x) => x.startsWith('lc-')),
]);
/** What makes a problem optional or paid, so that every track says the same about it. */
function about(key: string, n: string, opt: boolean): Partial<Prob> {
  const paid = key.startsWith('tuf-') || PAID.has(key),
    free = (EXTRA.free[key] || []).map(([at, url, close]): Free => ({ at, url, ...(close ? { close: true } : {}) }));
  return {
    ...(opt ? { opt: true } : {}),
    ...(paid ? { paid: true } : {}),
    ...(free.length ? { free } : {}),
    // a drawn pattern needs no judge: it is right when it looks right
    ...(paid && !free.length && !/^tuf-pattern-\d/.test(key)
      ? { look: `https://leetcode.com/problemset/?search=${encodeURIComponent(n)}` }
      : {}),
  };
}
/** The same problem has the same key in every track, whatever the track's own file calls it. The link decides. */
export function keyOf(url: string, key: string): string {
  const m = url.match(
      /^https:\/\/(?:www\.)?(?:cses\.fi\/problemset\/task\/(\d+)|leetcode\.com\/problems\/([a-z0-9-]+))\/?$/,
    ),
    c = url.match(/^https:\/\/codeforces\.com\/(?:problemset\/problem\/(\d+)|contest\/(\d+)\/problem)\/([A-Z]\d?)$/);
  return m ? (m[1] ? 'cses-' + m[1] : 'lc-' + m[2]) : c ? `cf-${c[1] || c[2]}${c[3]}` : key;
}

export const TRACK_ORDER = ['a2z', 'cf', 'lc', 'cses', 'usaco'];
const LEVEL: Record<string, string> = { e: 'Easy', m: 'Medium', h: 'Hard' };
/** What each step of the sheet trains, in one line. */
const WHY = [
  'Loops, functions and small number problems: the language stops being the hard part.',
  'Six ways to sort, written by you. You learn how to count the steps a program takes.',
  'The most asked topic. Two pointers, running sums and careful indexes start here.',
  'Looking something up at once instead of searching for it.',
  'Halving the search each time, also on answers that are not in any list.',
  'Text handled letter by letter, with the edge cases that break programs.',
  'A function that calls itself on a smaller problem. Trees, graphs and dynamic programming need it.',
  'Nodes and pointers. Draw them on paper first.',
  'Numbers as bits: short tricks that make slow programs fast.',
  'Taking the best next choice, and knowing when that is allowed.',
  'One moving stretch of a list instead of checking every stretch.',
  'Last in, first out, and first in, first out. Brackets, next greater numbers and more.',
  'Recursion on real shapes: visit, measure and rebuild a tree.',
  'Trees kept in order, so that searching is fast.',
  'Always having the smallest or largest one ready.',
  'Networks of points and lines: search, shortest paths and connections.',
  'Solving each small problem once and reusing its answer. The longest step, so go slowly.',
  'A tree of letters for words that begin the same way.',
  'Finding a pattern in a long text without starting over.',
  'Primes, powers and other number tools that contests use.',
];

/** Where each step of the sheet is used in competitive programming: the USACO Guide module and CSES part to go on with. */
const USE = [
  'USACO Guide General and Bronze (time complexity, simulation, complete search), CSES Introductory, CP-31 at 800.',
  'USACO Guide Bronze: sorting, sets and maps.',
  'USACO Guide Silver: prefix sums.',
  'USACO Guide Silver: prefix sums with counting maps.',
  'USACO Guide Silver: binary search, then CSES Sorting and Searching.',
  '',
  'USACO Guide Bronze: complete search with recursion.',
  '',
  'USACO Guide Silver: intro to bitwise operators.',
  'USACO Guide Bronze and Silver: greedy, greedy with sorting.',
  'USACO Guide Silver two pointers, Gold sliding window.',
  'USACO Guide Gold: stacks.',
  'USACO Guide Silver: intro to tree algorithms.',
  'USACO Guide Gold: more operations on sorted sets.',
  'USACO Guide Silver: priority queues.',
  'USACO Guide Silver graph traversal and flood fill, then Gold: BFS, disjoint sets, topological sort, Dijkstra, MST. CSES Graph Algorithms.',
  'USACO Guide Gold dynamic programming modules, CSES Dynamic Programming.',
  '',
  'USACO Guide Gold: hashing.',
  'USACO Guide Gold: divisibility, modular arithmetic, combinatorics.',
];

export const A2Z_TRACK: TrackDef = {
  id: 'a2z',
  n: 'Striver A2Z',
  what: 'Data structures and algorithms from the beginning, in the order interviews ask for them.',
  url: 'https://takeuforward.org/dsa/strivers-a2z-sheet-learn-dsa-a-to-z',
  of: PROBLEMS.filter((p) => !BEYOND.has(p.key)).length,
  steps: STEPS.map((n, i) => ({
    n,
    why: WHY[i] || '',
    ...(USE[i] ? { use: USE[i] } : {}),
    list: PROBLEMS.filter((p) => p.step === i + 1).map((p) => ({
      key: p.key,
      n: p.n,
      url: p.url,
      // drawing patterns is where everyone begins
      lv: LEVEL[p.d] || (/^tuf-pattern-\d/.test(p.key) ? 'Easy' : ''),
      ...about(p.key, p.n, BEYOND.has(p.key)),
    })),
  })),
};

const isRow = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (x: unknown, max = 200) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
/** Only web addresses: a link in a data file must never be able to run anything. */
const link = (x: unknown) => (/^https:\/\/[^\s"'<>]+$/.test(str(x, 400)) ? str(x, 400) : '');

/**
 * Turns the data file into tracks. What is damaged is left out, and "faults" says what that was, so that a test can
 * hold the file to its promise while a student never sees an empty screen because of one bad row.
 */
export function readTracks(raw: unknown): { tracks: TrackDef[]; faults: string[] } {
  const faults: string[] = [],
    tracks: TrackDef[] = [];
  if (!isRow(raw)) return { tracks, faults: ['the file is not a list of tracks'] };
  for (const [id, t] of Object.entries(raw)) {
    if (!isRow(t) || !Array.isArray(t.steps) || !str(t.n)) {
      faults.push(`${id}: no name or no steps`);
      continue;
    }
    const seen = new Set<string>();
    const steps = t.steps.flatMap((s: unknown, i: number) => {
      if (!isRow(s) || !str(s.n) || !Array.isArray(s.list)) {
        faults.push(`${id}: step ${i + 1} has no name or no list`);
        return [];
      }
      const list = s.list.flatMap((x: unknown): Prob[] => {
        const [own, n, url, lv] = Array.isArray(x) ? x : [],
          key = keyOf(str(url, 400), str(own));
        if (!/^[a-z0-9]+-[\w.-]+$/i.test(key) || !str(n) || !link(url)) {
          faults.push(`${id}: a problem in "${str(s.n)}" is damaged: ${JSON.stringify(x)?.slice(0, 80)}`);
          return [];
        }
        if (seen.has(key)) {
          faults.push(`${id}: ${key} is there twice`);
          return [];
        }
        seen.add(key);
        return [
          {
            key,
            n: str(n),
            url: link(url),
            lv: str(lv ?? '', 20) || (typeof lv === 'number' ? String(lv) : ''),
            ...about(key, str(n), PREMIUM.includes(key)),
          },
        ];
      });
      // a step without problems is there to be read
      return [{ n: str(s.n), why: str(s.why, 300), list }];
    });
    if (!seen.size) continue;
    if (typeof t.of === 'number' && t.of !== seen.size)
      faults.push(`${id}: says ${t.of} problems and holds ${seen.size}`);
    tracks.push({
      id,
      n: str(t.n),
      what: str(t.what, 300),
      url: link(t.url),
      of: steps.flatMap((x) => x.list).filter((x) => !x.opt).length,
      steps,
    });
  }
  const place = (x: string) => (TRACK_ORDER.indexOf(x) + 1 || 99) as number;
  return { tracks: tracks.sort((a, b) => place(a.id) - place(b.id)), faults };
}
/** All tracks a student can choose from, A2Z first. Without the file it is A2Z alone. */
export const allTracks = (raw?: unknown): TrackDef[] => [
  A2Z_TRACK,
  ...(raw ? readTracks(raw).tracks.filter((t) => t.id !== 'a2z') : []),
];
