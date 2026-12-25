// Reads what a student pushed to a public repository and says which problem, topic or task each file belongs to.
// A file proves that work was done, not how: so it never marks anything by itself, it asks "alone, with help, or not yet?".
// What isn't clear is left unmatched. Fetching the files is a separate part (src/data/github.ts).

import { addDays, gap } from '../dates';
import type { Change, World } from '../types';
import { markOf, type Mark, type Prob, type TrackDef } from './practice';
import { act, byText, count, listed, nothing, type Act } from './shared';
import { findSlips, langOf, SLIPS, unwritten, type SlipInfo } from './slips';
import type { Repo } from './types';

/** One file of a repository. The text is only there for files that were read. */
export interface PushedFile {
  path: string;
  /** GitHub's fingerprint of the content: it changes when the file does */
  sha: string;
  size: number;
  text?: string;
}

/** Splits any way of writing a name into small words: "TwoSum_v2 (1)" gives two, sum, v, 2, 1. */
export const wordsOf = (x: string) =>
  x
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => (/^\d+$/.test(w) ? String(Number(w)) : w));
const NOISE = new Set(
  'solution solutions sol soln answer ans final code program prog main index py cpp java c copy new old v ver version try attempt again redo brute force better optimal optimised optimized my test'.split(
    ' ',
  ),
);
/** Folder names that hold the problem when the file itself is only called "solution". */
const isPlainName = (w: string[]) => !w.some((x) => !NOISE.has(x) && !/^\d+$/.test(x));
const single = (w: string) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
const glue = (w: string[]) => w.map(single).join(' ');

const CODE = /\.(c|cpp|cc|cxx|py|java)$/i;
const NOT_MINE =
  /(^|\/)(node_modules|venv|\.venv|env|build|dist|bin|obj|target|\.git|\.idea|\.vscode|__pycache__|site-packages|vendor)\//i;
/** Code files that a student may have written. */
export const isCode = (path: string) => CODE.test(path) && !NOT_MINE.test(path);

const SITES: [RegExp, string][] = [
  [/(^|[^a-z])(leetcode|leet code|lc|neetcode)([^a-z]|$)/i, 'lc'],
  [/(^|[^a-z])(codeforces|code forces|cf)([^a-z]|$)/i, 'cf'],
  [/(^|[^a-z])cses([^a-z]|$)/i, 'cses'],
  [/(^|[^a-z])(usaco)([^a-z]|$)/i, 'usaco'],
  [/(^|[^a-z])(gfg|geeksforgeeks|geeks)([^a-z]|$)/i, 'gfg'],
];
const DSA =
  /(^|[^a-z])(dsa|striver|a2z|data ?structures?|algorithms?|algo|competitive|cp|problems?|practice|coding)([^a-z]|$)/i;

export interface Match {
  path: string;
  sha: string;
  kind: 'problem' | 'topic' | 'task';
  /** the problem's key, or the id of the topic or task */
  id: string;
  n: string;
  prob?: Prob;
  /** the student's mark so far, for a problem */
  mark?: Mark;
}
interface Index {
  byKey: Map<string, Prob>;
  byName: Map<string, Prob[]>;
  numbers: Record<string, string>;
  folders: Set<string>;
}
const slugWords = (key: string) => wordsOf(key.replace(/^[a-z]+-/, '').replace(/-?\d{4,}$/, ''));
/** Give it the tracks that are on: a file named "gray-code" then isn't taken for a site the student doesn't use. */
export function indexOf(defs: TrackDef[], numbers: Record<string, string> = {}): Index {
  const byKey = new Map<string, Prob>(),
    byName = new Map<string, Prob[]>(),
    folders = new Set<string>();
  const put = (w: string[], x: Prob) => {
    const k = glue(w);
    if (!k) return;
    const l = byName.get(k) || [];
    if (!l.some((y) => y.key === x.key)) byName.set(k, [...l, x]);
  };
  for (const d of defs)
    for (const s of d.steps) {
      folders.add(glue(wordsOf(s.n)));
      for (const x of s.list) {
        if (byKey.has(x.key)) continue;
        byKey.set(x.key, x);
        put(wordsOf(x.n), x);
        if (/^(lc|gfg|tuf)-/.test(x.key)) put(slugWords(x.key), x);
      }
    }
  return { byKey, byName, numbers, folders };
}

/** A problem that is on no track, but whose site and number are clear from the file. */
const offList = (key: string): Prob | null => {
  const c = key.match(/^cf-(\d{1,4})([A-Z]\d?)$/),
    s = key.match(/^cses-(\d{4})$/);
  return c
    ? { key, n: `Codeforces ${c[1]}${c[2]}`, url: `https://codeforces.com/problemset/problem/${c[1]}/${c[2]}`, lv: '' }
    : s
      ? { key, n: `CSES ${s[1]}`, url: `https://cses.fi/problemset/task/${s[1]}`, lv: '' }
      : null;
};

function problemOf(f: PushedFile, ix: Index): Prob | null {
  // a link in the file says it best: many people paste it on the first line
  const head = (f.text || '').slice(0, 1500),
    url = head.match(
      /(?:leetcode\.com\/problems\/([a-z0-9-]+))|(?:cses\.fi\/(?:problemset|alon)\/task\/(\d+))|(?:codeforces\.com\/(?:problemset\/problem\/(\d+)|contest\/(\d+)\/problem)\/([A-Z]\d?))/,
    );
  const byKey = (k: string) => ix.byKey.get(k) || offList(k);
  if (url) {
    const x = byKey(url[1] ? 'lc-' + url[1] : url[2] ? 'cses-' + url[2] : `cf-${url[3] || url[4]}${url[5]}`);
    if (x) return x;
  }
  const parts = f.path.replace(CODE, '').split('/'),
    file = parts[parts.length - 1],
    above = parts.slice(0, -1),
    site = [...parts]
      .reverse()
      .flatMap((p) => SITES.filter(([re]) => re.test(p.replace(/_/g, ' '))).map((x) => x[1]))[0],
    drills = !!site || above.some((p) => DSA.test(p.replace(/_/g, ' ')) || ix.folders.has(glue(wordsOf(p))));

  // Codeforces: 4A, 4-A, 1234_B1, CF4A, or a folder 4 with a file A
  if (site === 'cf' || !site) {
    const m = file.match(/^(?:cf|codeforces)?[\s_-]*(\d{1,4})[\s_-]?([A-Ha-h]\d?)(?![A-Za-z0-9])/i),
      two = above.length && /^\d{1,4}$/.test(above[above.length - 1]) && /^[A-Ha-h]\d?$/.test(file);
    const k = m
      ? `cf-${Number(m[1])}${m[2].toUpperCase()}`
      : two
        ? `cf-${Number(above[above.length - 1])}${file.toUpperCase()}`
        : '';
    // without the site's name only a known problem with a large number counts: "4A" may be a question of an assignment
    if (k && (site === 'cf' ? byKey(k) : /^cf-\d{3,}/.test(k) && ix.byKey.has(k))) return byKey(k);
  }
  const names = [file, ...(isPlainName(wordsOf(file)) && above.length ? [above[above.length - 1]] : [])];
  for (const raw of names) {
    let w = wordsOf(raw.replace(/\(\d+\)\s*$/, ''));
    // the site's own name in front says nothing about the problem
    while (w.length && /^(lc|leetcode|leet|cf|cses|usaco|gfg|problem|q|question|day)$/.test(w[0]))
      w = w.slice(w[0] === 'leet' ? 2 : 1);
    const num = /^\d+$/.test(w[0] || '') ? w[0] : '',
      rest = num ? w.slice(1) : w;
    while (
      rest.length > 1 &&
      (NOISE.has(rest[rest.length - 1]) || /^\d$/.test(rest[rest.length - 1])) &&
      !ix.byName.has(glue(rest))
    )
      rest.pop();
    const bare = rest.filter((x) => !NOISE.has(x));
    const lc = num && ix.numbers[num] ? ix.byKey.get('lc-' + ix.numbers[num]) : undefined;
    if (bare.length) {
      const hits = ix.byName.get(glue(w)) || ix.byName.get(glue(rest)) || ix.byName.get(glue(bare)) || [];
      const own = hits.filter((x) => (site ? x.key.startsWith(site + '-') : x === lc));
      const x = own[0] || hits[0];
      // one word such as "candy" or "sort" could be anything, unless the folder says that these are problems
      const words = ix.byName.has(glue(w)) ? w.length : rest.length,
        sheet = !!x && (site ? x.key.startsWith(site + '-') : /^(lc|gfg|tuf)-/.test(x.key));
      if (x && (words > 1 || (drills && sheet) || x === lc)) return x;
      continue;
    }
    // only a number: the folder must name the site
    if (num && site === 'lc' && lc) return lc;
    if (num && site === 'cses') return byKey('cses-' + num);
    if (num && site === 'usaco') return ix.byKey.get('usaco-' + num) || null;
  }
  return null;
}

const SMALL = new Set(
  'a an and as at by do for from in into is it its of on or the to up using via with your finish submit complete write make solve study learn hand upload prepare start read practise practice'.split(
    ' ',
  ),
);
const telling = (x: string) =>
  wordsOf(x)
    .filter((w) => !SMALL.has(w))
    .map(single);
const holds = (all: Set<string>, need: string[]) => need.every((x) => all.has(x));

/** A task or a topic whose words are all in the file's path. The most exact one wins, and a tie means it isn't clear. */
function workOf(f: PushedFile, w: World): Omit<Match, 'path' | 'sha'> | null {
  const path = f.path.replace(CODE, ''),
    all = new Set(wordsOf(path).map(single)),
    named = new Set(
      wordsOf(path.split('/').slice(-2).join(' '))
        .filter((x) => !NOISE.has(x))
        .map(single),
    );
  for (const s of w.subs)
    if (holds(all, telling(s.n)) || all.has(s.sh.toLowerCase()))
      for (const x of [...telling(s.n), s.sh.toLowerCase()]) all.add(x);
  const best = <T>(l: { x: T; n: number }[]) => {
    const top = l.sort((a, b) => b.n - a.n);
    return top.length && (top.length === 1 || top[0].n > top[1].n) ? top[0].x : null;
  };
  const task = best(
    w.tasks
      .filter((t) => !t.d && !t.rep?.length)
      .map((t) => ({ t, need: telling(t.n) }))
      // two words at least, and one of them a number or part of the file's own name
      .filter(({ need }) => need.length > 1 && holds(all, need) && need.some((x) => named.has(x)))
      .map(({ t, need }) => ({ x: t, n: need.length })),
  );
  if (task) return { kind: 'task', id: task.id, n: task.n };
  const live = new Map(w.subs.filter((s) => !s.off).map((s) => [s.id, s]));
  const topic = best(
    w.tops
      .filter((t) => live.has(t.s))
      .map((t) => ({ t, need: telling(t.n) }))
      .filter(({ t, need }) => {
        if (!need.length || !holds(named, need)) return false;
        const s = live.get(t.s)!;
        return need.length > 1 || (need[0].length > 3 && (all.has(s.sh.toLowerCase()) || holds(all, telling(s.n))));
      })
      .map(({ t, need }) => ({ x: t, n: need.length })),
  );
  return topic ? { kind: 'topic', id: topic.id, n: topic.n } : null;
}

export function matchFile(f: PushedFile, w: World, ix: Index): Match | null {
  if (!isCode(f.path)) return null;
  const at = { path: f.path, sha: f.sha },
    // a file that is named after an open task belongs to it, even if a problem has a similar name
    own = workOf(f, w);
  if (own?.kind === 'task') return { ...at, ...own };
  const x = problemOf(f, ix);
  if (x) return { ...at, kind: 'problem', id: x.key, n: x.n, prob: x, mark: markOf(w.probs.get(x.key)) };
  return own && { ...at, ...own };
}

// ── one check ────────────────────────────────────────────────────────────
const tag = (f: { path: string; sha: string }) => `${f.sha.slice(0, 8)}|${f.path}`;
/** How many files are remembered. Older ones are read again at most once more, and change nothing. */
const REMEMBER = 600;
/** The code files that are new or changed since the last check. The caller fetches their text. */
export function toRead(files: PushedFile[], repo: Repo | null, max = 40): { read: PushedFile[]; later: number } {
  const seen = new Set(repo?.fs || []),
    fresh = files
      .filter((f) => isCode(f.path) && f.path.length < 300 && f.size <= 60000 && !seen.has(tag(f)))
      .sort((a, b) => byText(a.path, b.path));
  return { read: fresh.slice(0, max), later: Math.max(0, fresh.length - max) };
}

export interface SlipAt extends SlipInfo {
  id: string;
  path: string;
  line: number;
}
export interface Check {
  /** files that were read now */
  read: number;
  /** files still to be read by the next check */
  later: number;
  /** work that was found and has no mark yet: ask "alone, with help, or not yet?" */
  ask: Match[];
  /** work that was found and is marked already */
  known: Match[];
  /** files that are empty, or hold only what the editor put there */
  blank: { path: string; n: string; why: 'empty' | 'start' }[];
  slips: SlipAt[];
  /** code files that belong to nothing Cadence knows */
  other: string[];
  /** the same in plain sentences */
  say: string[];
}
/** What the files that were read show. The files need their text. One without it is not judged. */
export function checkCode(files: PushedFile[], w: World, ix: Index, later = 0): Check {
  const out: Check = { read: 0, later, ask: [], known: [], blank: [], slips: [], other: [], say: [] },
    met = new Set<string>();
  for (const f of files) {
    const lang = langOf(f.path);
    if (f.text === undefined || !lang || !isCode(f.path)) continue;
    out.read++;
    const m = matchFile(f, w, ix),
      why = unwritten(f.text, lang);
    if (why) {
      // an __init__.py is empty on purpose
      if (m || !/__init__\.py$/.test(f.path)) out.blank.push({ path: f.path, n: m?.n || nameOf(f.path), why });
      continue;
    }
    for (const s of findSlips(f.text, lang)) out.slips.push({ ...SLIPS[s.id], id: s.id, path: f.path, line: s.line });
    if (!m) out.other.push(f.path);
    else if (!met.has(m.kind + m.id)) {
      met.add(m.kind + m.id);
      const done =
        m.kind === 'problem'
          ? m.mark !== 'new'
          : m.kind === 'task'
            ? !!w.tasks.find((t) => t.id === m.id)?.d
            : !!w.tops.find((t) => t.id === m.id)?.d;
      (done ? out.known : out.ask).push(m);
    }
  }
  const names = (l: string[]) => listed(l.length > 3 ? [...l.slice(0, 3), `${l.length - 3}\u00a0more`] : l);
  if (!out.read) out.say.push(later ? 'More files are waiting to be read.' : 'Nothing new since the last check.');
  else {
    out.say.push(`Read ${count(out.read, 'new or changed file', 'new or changed files')}.`);
    if (out.ask.length)
      out.say.push(`Found ${names(out.ask.map((m) => m.n))}. How did ${out.ask.length === 1 ? 'it' : 'they'} go?`);
    if (out.blank.length)
      out.say.push(
        `${names(out.blank.map((x) => x.n))} ${out.blank.length === 1 ? 'has' : 'have'} no code of yours yet.`,
      );
    if (out.other.length)
      out.say.push(`${count(out.other.length, 'file')} couldn't be matched to anything in your plan.`);
    if (later) out.say.push(`${count(later, 'more file')} will be read by the next check.`);
  }
  return out;
}
const nameOf = (path: string) => path.split('/').pop()!;

/** Chooses the repository to read. Its record starts empty. */
export function chooseRepo(name: string, today: string): Act {
  return act(
    [
      {
        b: 'setup',
        id: 'repo',
        f: { k: 'repo', n: name, d: today, ms: null, fs: null, et: null, at: null, op: null, bl: null },
      },
    ],
    `The code check reads ${name}`,
  );
}
export const forgetRepo = (repo: Repo | null): Act =>
  repo ? act([{ b: 'setup', id: repo.id, f: { del: 1 } }], 'The code check is off') : nothing;
/**
 * Remembers what was read, so that no device reads it twice. Returns no change at all when nothing was new.
 * Mistakes are kept for the last 90 days, at most 60 of them.
 */
export function saveCheck(repo: Repo, files: PushedFile[], c: Check, etag: string | null, today: string): Change[] {
  const read = files.filter((f) => f.text !== undefined).map(tag);
  if (!read.length && (files.length || (etag || null) === (repo.et || null))) return [];
  const all = files.every((f) => f.text !== undefined) && !c.later;
  const paths = new Set(files.map((f) => f.path)),
    line = (s: SlipAt) => `${s.id}|${today}|${s.path}`.slice(0, 240);
  const ms = [
    ...new Set([...(repo.ms || []).filter((x) => gap(x.split('|')[1], today) <= 90), ...c.slips.map(line)]),
  ].slice(-60);
  return [
    {
      b: 'setup',
      id: repo.id,
      f: {
        k: 'repo',
        fs: [...(repo.fs || []).filter((x) => !paths.has(x.slice(x.indexOf('|') + 1))), ...read].slice(-REMEMBER),
        ms: ms.length ? ms : null,
        // while files wait, or couldn't be fetched, the next check must see the whole list again
        et: all ? etag : null,
        at: today,
        ...stillOpen(repo, paths, c),
      },
    },
  ];
}
const LINES = 60;
/** What was found keeps waiting until the student says how it went, also after the page was closed. */
function stillOpen(repo: Repo, paths: Set<string>, c: Check) {
  const op = [
      ...(repo.op || []).filter((x) => !paths.has(x.split('|').slice(2).join('|'))),
      ...c.ask.map((m) => `${m.kind}|${m.id}|${m.path}`),
    ].slice(-LINES),
    bl = [...(repo.bl || []).filter((x) => !paths.has(x)), ...c.blank.map((x) => x.path)].slice(-LINES);
  return { op: op.length ? op : null, bl: bl.length ? bl : null };
}
/** Work found by earlier checks that has no answer yet. Whatever was marked since then is no longer in it. */
export function waitingFor(repo: Repo | null, w: World, ix: Index): Match[] {
  const out = new Map<string, Match>();
  for (const x of repo?.op || []) {
    const [kind, id, ...rest] = x.split('|'),
      at = { path: rest.join('|'), sha: '' };
    if (kind === 'problem') {
      const p = ix.byKey.get(id) || offList(id);
      if (p && markOf(w.probs.get(id)) === 'new') out.set(kind + id, { ...at, kind, id, n: p.n, prob: p, mark: 'new' });
    } else {
      const t = (kind === 'topic' ? w.tops : w.tasks).find((y) => y.id === id);
      if (t && !t.d) out.set(kind + id, { ...at, kind: kind as 'topic' | 'task', id, n: t.n });
    }
  }
  return [...out.values()];
}
/** "Not yet", or "this isn't mine": the file is no longer asked about until it changes. */
export const letGo = (repo: Repo, m: Pick<Match, 'kind' | 'id' | 'n'>): Act => {
  const left = (repo.op || []).filter((x) => !x.startsWith(`${m.kind}|${m.id}|`));
  return left.length === (repo.op || []).length
    ? nothing
    : act([{ b: 'setup', id: repo.id, f: { op: left.length ? left : null } }], `Left open: ${m.n}`);
};

export interface Repeated extends SlipInfo {
  id: string;
  /** in how many files, and on which days it was seen, the latest first */
  files: string[];
  days: string[];
}
/** Mistakes seen in at least two files during the last 60 days. Once is chance, twice is worth a small exercise. */
export function repeats(repo: Repo | null, today: string): Repeated[] {
  const by = new Map<string, { files: Set<string>; days: Set<string> }>();
  for (const x of repo?.ms || []) {
    const [id, d, ...rest] = x.split('|');
    if (!SLIPS[id] || d < addDays(today, -60)) continue;
    const g = by.get(id) || { files: new Set(), days: new Set() };
    g.files.add(rest.join('|'));
    g.days.add(d);
    by.set(id, g);
  }
  return [...by]
    .filter(([, g]) => g.files.size > 1)
    .map(([id, g]) => ({ ...SLIPS[id], id, files: [...g.files], days: [...g.days].sort().reverse() }))
    .sort((a, b) => b.files.length - a.files.length || byText(b.days[0], a.days[0]) || byText(a.id, b.id));
}
/** One small exercise for a mistake that repeats, as a task for today. Asking twice doesn't add it twice. */
export function practiseSlip(id: string, w: World, today: string): Act {
  const x = SLIPS[id],
    key = 'slip-' + id;
  if (!x || w.tasks.some((t) => t.id === key && !t.d)) return nothing;
  return act(
    [
      {
        b: 'tasks',
        id: key,
        f: { k: 'task', n: `Fix a habit: ${x.n}`, m: 15, x: null, d: null, pd: today, note: x.task, del: null },
      },
    ],
    `Added to today: ${x.n}`,
  );
}
