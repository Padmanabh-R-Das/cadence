import a2zRaw from './a2z.json';
import branchesRaw from './branches.json';
import { findName, otherNames } from './names';
import syllabusRaw from './syllabus.json';

export interface Branch {
  id: string;
  n: string;
  len: number;
  also: string;
  years: string[][];
}
const GROUPS = branchesRaw as { id: string; name: string; list: Branch[] }[];
const BRANCHES = GROUPS.flatMap((g) => g.list);
export const branch = (id: string) => BRANCHES.find((b) => b.id === id);

const SYLLABUS = syllabusRaw as unknown as Record<string, { short: string; topics: [string, number][] }>;
const NAMES = Object.keys(SYLLABUS);
const SHORTS = Object.fromEntries(NAMES.map((n) => [n, SYLLABUS[n].short]));

export interface TopicList {
  /** the ready list that was found, or null */
  from: string | null;
  topics: [string, number][];
  /** false when colleges teach different things under this name */
  sure: boolean;
  /** lists to offer when the name can mean more than one thing */
  maybe: string[];
  /** one line for the student, or empty when there is nothing to say */
  say: string;
}
const either = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}` : l[0]);
/** The ready topics for a subject, however its name is written. It never offers a list that may be wrong without saying so. */
export function listFor(name: string): TopicList {
  const n = name.trim(),
    f = findName(n, SHORTS),
    none: TopicList = { from: null, topics: [], sure: false, maybe: f.maybe, say: '' };
  if (!n) return none;
  if (f.name)
    return {
      from: f.name,
      topics: SYLLABUS[f.name].topics,
      sure: f.sure,
      maybe: [],
      say: f.sure ? '' : `Colleges differ on ${n}. This is a common list, so check it against yours.`,
    };
  if (f.lab)
    return { ...none, say: 'A lab has its own list of experiments. Paste it here and each one becomes a topic.' };
  if (f.maybe.length > 1)
    return { ...none, say: `${n} can mean ${either(f.maybe)}. Choose one, or paste your own topics.` };
  return { ...none, say: `There is no ready list for ${n}. Paste its syllabus and Cadence reads the topics from it.` };
}
export const topicsOf = (name: string): [string, number][] => listFor(name).topics;
/** Subjects to offer while a name is being typed: "dsa" finds Data Structures. */
export function searchSubjects(q: string): string[] {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return [];
  const f = findName(q, SHORTS);
  return [
    ...new Set([
      ...(f.name ? [f.name] : f.maybe),
      ...NAMES.filter((n) => n.toLowerCase().startsWith(t)),
      ...NAMES.filter((n) => n.toLowerCase().includes(t)),
    ]),
  ];
}
/** Everything a student may call this subject in a sentence, in small letters. */
export function callsOf(name: string): string[] {
  const f = findName(name, SHORTS);
  return f.name ? [f.name, SHORTS[f.name], ...otherNames(f.name)].map((x) => x.toLowerCase()) : [];
}
export const shortOf = (name: string) =>
  SYLLABUS[name]?.short ||
  name
    .split(/\s+/)
    .filter((w) => !/^(and|of|the|to|for|in)$/i.test(w))
    .map((w) => (w.length > 3 ? w[0] : w))
    .join('')
    .toUpperCase()
    .slice(0, 6) ||
  name.slice(0, 6);
export const allSubjects = NAMES;

/** The subjects of one semester. A year's list is split in two, and the student corrects it with taps. */
export function subjectsFor(id: string, sem: number): { likely: string[]; rest: string[] } {
  const b = branch(id),
    year = b?.years[Math.min(b.years.length, Math.ceil(sem / 2)) - 1] || [];
  const half = Math.ceil(year.length / 2),
    odd = sem % 2 === 1;
  const teach = (l: string[]) =>
    l.filter((n) => !/^(Project|Final Year Project|Major Project|Seminar|Thesis|Elective)$/.test(n));
  return {
    likely: teach(odd ? year.slice(0, half) : year.slice(half)),
    rest: teach(odd ? year.slice(half) : year.slice(0, half)),
  };
}

const SKIP = new Set(
  'and in of the with engineering engg specialisation specialization specialized branch hons honours degree college be btech b tech'.split(
    ' ',
  ),
);
const words = (t: string) =>
  t
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/artificial intelligence/g, 'ai')
    .replace(/machine learning/g, 'ml')
    .replace(/data science/g, 'ds')
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !SKIP.has(w));
export function findBranch(q: string): Branch[] {
  const qs = words(q);
  if (!qs.length) return [];
  return BRANCHES.map((b, i) => {
    const hay = [...words(b.n), ...b.n.toLowerCase().split(/\s+/), ...b.also.toLowerCase().split(/\s+/)];
    let n = b.also.split(' ')[0] === qs.join('') || b.id === qs.join('') ? 6 : 0;
    for (const w of qs) {
      if (hay.includes(w)) n += 2;
      else if (hay.some((h) => h.startsWith(w))) n += 1;
      else return null;
    }
    return { b, n: n - words(b.n).length / 8 - i / 300 };
  })
    .filter((x): x is { b: Branch; n: number } => !!x)
    .sort((x, y) => y.n - x.n)
    .map((x) => x.b);
}

// Problems follow the order of Striver's public A2Z sheet. Cadence only links to them; it isn't connected to take U forward.
const A2Z = a2zRaw as unknown as { steps: string[]; list: [string, string, string, number][] };
export const STEPS = A2Z.steps;
export interface Prob {
  key: string;
  n: string;
  d: string;
  step: number;
  url: string;
}
const problemUrl = (key: string) => {
  const [p, slug] = [key.slice(0, key.indexOf('-')), key.slice(key.indexOf('-') + 1)];
  if (p === 'lc') return `https://leetcode.com/problems/${slug}/`;
  if (p === 'gfg') return `https://www.geeksforgeeks.org/problems/${slug}/1`;
  if (p === 'tuf') return `https://takeuforward.org/practice/dsa/${slug}`;
  if (p === 'cf') {
    const m = slug.match(/^(\d+)([A-Z]\d?)$/);
    return m ? `https://codeforces.com/problemset/problem/${m[1]}/${m[2]}` : 'https://codeforces.com/problemset';
  }
  if (p === 'cses') return `https://cses.fi/problemset/task/${slug}/`;
  return '';
};
export const PROBLEMS: Prob[] = A2Z.list.map(([key, n, d, step]) => ({ key, n, d, step, url: problemUrl(key) }));
