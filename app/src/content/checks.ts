// The question bank: one file for each subject, loaded when a topic of that subject comes up, and kept on the device
// after that. This file also finds the bank topic that a student's own topic means, or says that there is none.

import { signal } from '@preact/signals';
import type { BankTopic } from '../model/quiz';
import { oneSlip } from '../model/quiz';
import type { World } from '../model/types';
import { listFor, topicsOf } from './index';

// ── finding the topic ────────────────────────────────────────────────────
/** Short forms and second names, written out before anything is compared. */
const SAME: [RegExp, string][] = (
  [
    ['bfs', 'breadth first search'],
    ['dfs', 'depth first search'],
    ['bst', 'binary search tree'],
    ['mst', 'minimum spanning tree'],
    ['lcs', 'longest common subsequence'],
    ['dp', 'dynamic programming'],
    ['nfa to dfa', 'nondeterministic automata'],
    ['dnf', 'normal form'],
    ['dfa', 'deterministic finite automata'],
    ['nfa', 'nondeterministic automata'],
    ['non deterministic', 'nondeterministic'],
    ['automaton', 'automata'],
    ['pda', 'pushdown automata'],
    ['cfgs?', 'context free grammar'],
    ['ers?|e r|er model|er diagrams?', 'entity relationship modelling'],
    ['normali[sz]ation|bcnf|[1-5]nf', 'normal form'],
    ['fds?', 'functional dependency'],
    ['k ?maps?', 'karnaugh map'],
    ['process scheduling', 'cpu scheduling'],
    ['process synchroni[sz]ation', 'critical section'],
    ['memory management', 'memory allocation'],
    ['concurrency control', 'locking timestamps'],
    ['joint distributions?', 'joint marginal'],
    ['complexity analysis|analysis of algorithms', 'complexity'],
    // whoever writes "binary trees" doesn't mean search trees yet
    ['binary trees?', 'trees'],
    ['tries', 'trie'],
    ['tcp ip', 'tcpip'],
    ['dbms', ''],
    ['cnns?', 'convolution network'],
    ['rnns?', 'recurrent network'],
    ['svms?', 'support vector machine'],
    ['pca', 'principal component'],
    ['knn', 'nearest neighbour'],
    ['neighbor', 'neighbour'],
    ['clt|central limit theorem', 'central limit'],
    ['mle', 'maximum likelihood'],
    ['evs?', 'expected value'],
    ['expectation', 'expected value'],
    ['rvs?', 'random variable'],
    ['odes?', 'differential equation'],
    ['pdes?', 'partial differential equation'],
    ['ipc', 'interprocess communication'],
    ['crc', 'error detection'],
    ['colors?', 'colour'],
    ['behaviors?', 'behaviour'],
    ['iot', 'internet of things'],
  ] as const
).map(([a, b]) => [new RegExp(`\\b(${a})\\b`, 'g'), b]);
/** Words that say nothing about which topic it is. */
const EMPTY = new Set(
  'a an and or of the in to for with by on its it their your from into as at is are how what why when using use used basic basics introduction intro concept concepts overview fundamental fundamentals unit module chapter part topic notes theory types type study various simple more other different vs versus between general problems problem questions example examples algorithm algorithms technique techniques method methods'.split(
    ' ',
  ),
);
const root = (w: string) => {
  const x = w.replace(/i[sz](ation|ing|ed|e)s?$/, 'is');
  if (x !== w || w.length < 4) return x;
  return w
    .replace(/(sses|shes|ches|xes)$/, (y) => y.slice(0, -2))
    .replace(/ies$/, 'y')
    .replace(/([^su])s$/, '$1')
    .replace(/^(.{4,})ing$/, '$1')
    .replace(/([^aeiou])\1$/, '$1')
    .replace(/^(.{4,})e$/, '$1')
    .replace(/^matric$/, 'matrix');
};
const read = new Map<string, string[]>();
/** The words of a title that carry its meaning. */
export function wordsOf(t: string): string[] {
  const had = read.get(t);
  if (had) return had;
  let x = ` ${t.toLowerCase()} `
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(\w)\+(?=\W)/g, '$1plus')
    .replace(/['’]s\b/g, '')
    .replace(/[^\p{L}\p{N}#*]+/gu, ' ');
  for (const [a, b] of SAME) x = x.replace(a, b);
  const all = x.trim().split(/\s+/).filter(Boolean),
    some = all.filter((w) => !EMPTY.has(w));
  const out = [...new Set((some.length ? some : all).map(root))];
  if (read.size < 5000) read.set(t, out);
  return out;
}
const alike = (a: string, b: string) =>
  a === b || (a.length > 6 && b.length > 6 && a[0] === b[0] && Math.abs(a.length - b.length) < 2 && oneSlip(a, b));
const has = (l: string[], w: string) => l.some((x) => alike(x, w));

export interface Hit {
  /** place in the list */
  at: number;
  /** 0 to 1 */
  score: number;
}
/** The words of a list of titles, and in how many of them each word stands: worked out once for each list. */
const indexes = new Map<string, { lists: string[][]; heads: string[][]; counts: Map<string, number> }>();
function indexOf(titles: string[]) {
  const key = titles.join('\n');
  let x = indexes.get(key);
  if (!x) {
    x = { lists: titles.map(wordsOf), heads: titles.map((t) => wordsOf(t.split(':')[0])), counts: new Map() };
    if (indexes.size > 300) indexes.clear();
    indexes.set(key, x);
  }
  return x;
}

/**
 * The title that means the same as the student's topic, or null. A wrong match would ask about something never studied,
 * so nearly all of the student's words have to be there, and rare words count for more than common ones.
 */
export function matchTitle(name: string, titles: string[]): Hit | null {
  const mine = wordsOf(name),
    { lists, heads, counts } = indexOf(titles);
  if (!mine.length) return null;
  const often = (w: string) => {
      let n = counts.get(w);
      if (n === undefined) counts.set(w, (n = lists.filter((l) => has(l, w)).length));
      return n;
    },
    // a word that is nowhere in the subject is a sign that the topic is something else
    weight = (w: string) => Math.log(1 + titles.length / Math.max(0.5, often(w))),
    sum = (l: string[]) => l.reduce((n, w) => n + weight(w), 0);
  const found = lists
    .map((l, at) => {
      const covered = sum(mine.filter((w) => has(l, w))) / sum(mine),
        back = sum(l.filter((w) => has(mine, w))) / sum(l),
        head = heads[at].length === mine.length && mine.every((w) => has(heads[at], w));
      return { at, covered, back, head, score: head ? 1 : 0.65 * covered + 0.35 * back };
    })
    .sort((a, b) => b.score - a.score || a.at - b.at);
  const [first, second] = found;
  if (!first) return null;
  if (first.head) return { at: first.at, score: 1 };
  const whole = found.filter((x) => x.covered > 0.999);
  if (whole.length) {
    // "Trees" stands in several titles: whoever studied it has met the first of them. A word that is everywhere says nothing.
    if (whole.length > Math.max(2, titles.length / 4)) return null;
    const early = [...whole].sort((a, b) => a.at - b.at)[0],
      near = [...whole].sort((a, b) => b.back - a.back)[0],
      pick = near.back >= early.back + 0.2 ? near : early;
    return { at: pick.at, score: 0.75 + 0.25 * pick.back };
  }
  if (first.covered < 0.6 || first.back < 0.45 || (second && first.score - second.score < 0.08)) return null;
  return { at: first.at, score: first.score };
}
/** The same for a loaded subject. What a topic has to hold helps where its title doesn't: "Selection and projection". */
export function matchTopic(name: string, bank: BankTopic[]): BankTopic | null {
  const hit = matchTitle(
    name,
    bank.map((b) => b.t),
  );
  if (hit) return bank[hit.at];
  const mine = wordsOf(name),
    titles = bank.map((b) => wordsOf(b.t));
  if (mine.length < 2 || mine.every((w) => titles.some((l) => has(l, w)))) return null;
  const inside = bank.filter((b) => {
    const l = wordsOf([b.t, b.say, ...b.must].join(' '));
    return mine.every((w) => has(l, w));
  });
  return inside.length === 1 ? inside[0] : null;
}

/**
 * The bank subjects in which a student's subject can be found, the best first and at most three. The name decides when it
 * is known for certain. Otherwise the topics do: a course called "MA165" whose topics are those of Probability is Probability.
 */
const found = new Map<string, string[]>();
export function bankSubjects(name: string, topics: string[], all: string[]): string[] {
  const work = searching(name, topics, all);
  for (;;) {
    const x = work.next();
    if (x.done) return x.value;
  }
}
/** The same, letting the screen draw in between: comparing every list in one go held a cheap phone still. */
async function subjectsSlowly(name: string, topics: string[], all: string[]): Promise<string[]> {
  const work = searching(name, topics, all);
  for (let since = Date.now(); ; ) {
    const x = work.next();
    if (x.done) return x.value;
    if (Date.now() - since >= 12) {
      await new Promise((r) => setTimeout(r));
      since = Date.now();
    }
  }
}
/** Stops after each list it has compared. */
function* searching(name: string, topics: string[], all: string[]): Generator<undefined, string[]> {
  // Asked for every subject of a day each time the plan changes. The answer follows from these three alone, so it is
  // worked out once.
  const key = JSON.stringify([name, topics, all]),
    had = found.get(key);
  if (had) return had;
  const l = listFor(name),
    named = [l.from, ...l.maybe].filter((x): x is string => !!x && all.includes(x));
  let out = named.slice(0, 1);
  if (!(l.from && l.sure && named.length)) {
    const votes: { s: string; n: number }[] = [];
    for (const s of all) {
      const titles = topicsOf(s).map(([t]) => t);
      votes.push({ s, n: topics.filter((t) => (matchTitle(t, titles)?.score || 0) >= 0.8).length });
      yield;
    }
    const won = votes
      .filter((x) => x.n >= 2 && x.n >= topics.length * (named.length ? 0.15 : 0.3))
      .sort((a, b) => b.n - a.n || all.indexOf(a.s) - all.indexOf(b.s))
      .map((x) => x.s);
    out = [...new Set([...named, ...won])].slice(0, 3);
  }
  if (found.size > 200) found.clear();
  found.set(key, out);
  return out;
}

// ── loading ──────────────────────────────────────────────────────────────
const KEEP = 'cad-checks';
/** Goes up when a subject has arrived, so that a screen or a signal that read the bank looks again. */
export const arrived = signal(0);
const banks = new Map<string, BankTopic[]>(),
  coming = new Map<string, Promise<BankTopic[] | null>>();
let list: Record<string, string> | null = null;

/** Opens one file. `fresh` asks the network first, otherwise the copy on the device is enough. */
async function open(file: string, fresh: boolean): Promise<unknown> {
  const url = 'checks/' + file,
    box = 'caches' in globalThis ? await caches.open(KEEP).catch(() => null) : null,
    kept = await box?.match(url).catch(() => undefined);
  if (kept && !fresh) return kept.json();
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(String(r.status));
    const copy = r.clone(),
      data = await r.json();
    if (box) {
      // the same file under an older fingerprint isn't needed any more
      for (const old of await box.keys())
        if (new URL(old.url).pathname.endsWith('/' + url.split('?')[0])) await box.delete(old);
      await box.put(url, copy).catch(() => {}); // a full device: it is loaded again next time
    }
    return data;
  } catch (e) {
    if (kept) return kept.json();
    throw e;
  }
}
/** The subjects that have questions, with their files. Null while there is no connection and nothing was kept. */
async function subjects() {
  if (list) return list;
  // The copy on the device first, so the steps of today's work are written at once and don't change a second later when
  // the network answers; the network's copy replaces it in the background, for the next files and the next visit.
  const box = 'caches' in globalThis ? await caches.open(KEEP).catch(() => null) : null,
    kept = await box?.match('checks/list.json').catch(() => undefined);
  if (!kept) return (list = (await open('list.json', true).catch(() => null)) as typeof list);
  list = (await kept.json().catch(() => null)) as typeof list;
  void open('list.json', true)
    .then((x) => (list = x as typeof list))
    .catch(() => {});
  return list;
}
export function load(subject: string): Promise<BankTopic[] | null> {
  const had = banks.get(subject);
  if (had) return Promise.resolve(had);
  if (!coming.has(subject))
    coming.set(
      subject,
      (async () => {
        try {
          const file = (await subjects())?.[subject];
          if (!file) return null;
          const got = (await open(file, false)) as BankTopic[];
          banks.set(subject, got);
          arrived.value++;
          return got;
        } catch {
          return null;
        } finally {
          coming.delete(subject);
        }
      })(),
    );
  return coming.get(subject)!;
}

const matched = new Map<string, BankTopic | null>();
/** Loads what these topics need. Call it when Today opens, and wait for it before a quiz. */
export async function ready(w: World, topicIds: string[]): Promise<void> {
  const all = Object.keys((await subjects()) || {}),
    subs = new Set(w.tops.filter((t) => topicIds.includes(t.id)).map((t) => t.s));
  // only a change is news: `arrived` makes the steps and the screens be worked out again
  let news = false;
  for (const id of subs) {
    const sub = w.subs.find((s) => s.id === id),
      tops = w.tops.filter((t) => t.s === id);
    if (!sub) continue;
    const names = await subjectsSlowly(
        sub.n,
        tops.map((t) => t.n),
        all,
      ),
      got = await Promise.all(names.map(load));
    for (const t of tops) {
      const key = sub.n + '|' + t.n;
      if (matched.get(key)) continue;
      let hit: BankTopic | null = null;
      for (const b of got) hit ||= b && matchTopic(t.n, b);
      // no answer is kept while a file is missing: it may come later
      if ((hit || got.every(Boolean)) && matched.get(key) !== hit) {
        news ||= !!hit || matched.has(key);
        matched.set(key, hit);
      }
    }
  }
  if (news) arrived.value++;
}
/** What the bank holds for a topic. Null when nothing fits, or when it hasn't been loaded yet. */
export const bankOf =
  (w: World) =>
  (topic: string): BankTopic | null => {
    const t = w.tops.find((x) => x.id === topic),
      s = t && w.subs.find((x) => x.id === t.s);
    return (s && matched.get(s.n + '|' + t.n)) || null;
  };
