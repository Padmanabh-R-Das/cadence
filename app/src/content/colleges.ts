// The official subjects of a college, branch and semester, with their units and topics where the college has published them.
// Each college is a file of its own, and only the chosen one is loaded. Every answer says where it comes from and for whom it
// holds, because a wrong list is worse than none. The student can always change everything afterwards.

import { listFor, subjectsFor } from '.';
import raw from './colleges/list.json';

/** name, sessions, unit, and the lines of the official syllabus that are inside */
export type TopicRow = [n: string, m: number, unit?: string, inside?: string[]];
export interface College {
  id: string;
  n: string;
  short: string;
  also: string[];
  /** branches with an official list: their name, their semesters, and the semesters whose topics are known */
  branches: Record<string, { n: string; sems: number[]; topics: number[] }>;
}
interface Known extends College {
  scheme: string;
  joined: Record<string, [number | null, number | null]>;
  note?: string;
}
const LIST = raw as unknown as Known[];
type Row = [string, string, number, string, string, [string, string][], string?, number?];
interface File {
  src: [string, string, string][];
  sems: Record<string, Row[]>;
}
const FILES = import.meta.glob<{ default: File }>('./colleges/college-*.json');

export const colleges: College[] = LIST;
const plain = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
/** Finds a college while its name is being typed: "vtu", "anna univ", "iiit dharwad". */
export function findCollege(q: string): College[] {
  const w = plain(q).split(' ').filter(Boolean);
  if (!w.length || w.join('').length < 2) return [];
  return LIST.filter((c) =>
    [c.short, c.n, ...c.also].some((x) => {
      const y = plain(x).split(' ');
      return w.every((a) => y.some((b) => b.startsWith(a)));
    }),
  );
}

export interface Offer {
  n: string;
  /** the code in the official list, or "" */
  code: string;
  /** credits, or null when the college doesn't say */
  cr: number | null;
  kind: 'core' | 'lab' | 'elective' | 'other';
  /** electives of one group: the student takes one of them */
  group: string | null;
  /** official: from the college. general: a common list for a subject of this name. none: nobody knows them yet. */
  from: 'official' | 'general' | 'none';
  topics: TopicRow[];
  /** the official units, word for word, when there are any */
  units: { n: string; topics: string[] }[];
  /** one line for the student about these topics, or "" */
  say: string;
}
export interface Semester {
  /** null when there is no official list for this choice */
  college: string | null;
  scheme: string | null;
  /** where the list was read: title, address and day */
  sources: { title: string; url: string; read: string }[];
  /** where the subjects come from and for whom they hold, in one to three short sentences */
  say: string;
  /** false when the student should compare the list with their own before trusting it */
  sure: boolean;
  subjects: Offer[];
}
const KIND: Record<string, Offer['kind']> = { c: 'core', l: 'lab', e: 'elective', o: 'other' };

/** Official lists name forty to eighty small things in a subject. A session holds three to five of them, so neighbours of one
 *  unit go together, never more than five sessions a unit. All lines stay inside, word for word. */
export function rowsOf(units: Offer['units'], credits: number | null = null): TopicRow[] {
  const rows = units.flatMap((u) => {
    const places = Math.max(1, Math.min(5, Math.round(u.topics.length / 4))),
      out: TopicRow[] = [];
    for (let i = 0; i < places; i++) {
      const l = u.topics.slice(
        Math.round((i * u.topics.length) / places),
        Math.round(((i + 1) * u.topics.length) / places),
      );
      // as many names as a line holds, then how many more there are
      let n = l[0],
        k = 1;
      while (k < l.length && (n + ', ' + l[k]).length <= (k + 1 < l.length ? 58 : 70)) n += ', ' + l[k++];
      if (k < l.length) n += ` and\u00a0${l.length - k}\u00a0more`;
      out.push([n.length > 90 ? n.slice(0, 87).trimEnd() + '...' : n, 1, u.n, l]);
    }
    return out;
  });
  // some papers name few things and mean much: about six sessions for each credit, a first estimate that the student can change
  const m = Math.max(1, Math.min(3, Math.floor(((credits || 3) * 6) / (rows.length || 1) + 0.4)));
  return rows.map(([n, , u, l]) => [n, m, u, l]);
}

const general = (n: string, match = ''): Pick<Offer, 'from' | 'topics' | 'units' | 'say'> => {
  let f = listFor(n);
  const lab = /\b(lab|laboratory|practicals?|workshop)\b/i.test(n);
  if (!f.topics.length && match && !lab) f = { ...listFor(match), sure: false };
  return f.topics.length
    ? {
        from: 'general',
        topics: f.topics.map(([t, m]) => [t, m]),
        units: [],
        say: `These are the usual topics of ${f.from}, not your college's own list. Compare them with your syllabus.`,
      }
    : {
        from: 'none',
        topics: [],
        units: [],
        say:
          lab || f.maybe.length > 1
            ? f.say
            : 'Cadence has no topics for this yet. Add yours: paste them from your syllabus.',
      };
};

/** What a student who chose college, branch and semester is offered. `today` tells which year they probably joined in. */
export async function semester(college: string | null, branch: string, sem: number, today: string): Promise<Semester> {
  const c = LIST.find((x) => x.id === college),
    b = c?.branches[branch];
  const COMMON =
    'These are the usual subjects of this semester. Take away what you don\u2019t have, and add what is missing.';
  const likely = subjectsFor(branch, sem).likely;
  const usual = (say: string): Semester => ({
    college: null,
    scheme: null,
    sources: [],
    say: likely.length ? `${say} ${COMMON}`.trim() : `${say} Add your subjects by name.`.trim(),
    sure: false,
    subjects: likely.map((n) => ({
      n,
      code: '',
      cr: null,
      kind: 'core',
      group: null,
      ...general(n),
    })),
  });
  if (!c) return usual('');
  if (!b)
    return usual(
      `For ${c.short}, Cadence has the official list of ${Object.values(c.branches)
        .map((x) => x.n.replace(/^(B\.?\s?(Tech|E)\.?)\s*(in\s)?/i, ''))
        .join(', ')} only.`,
    );
  if (!b.sems.includes(sem)) return usual(`Cadence has no official list of ${c.short} for semester ${sem} yet.`);
  let file: File;
  try {
    file = (await FILES[`./colleges/college-${c.id}-${branch}.json`]()).default;
  } catch {
    return usual(`The list of ${c.short} couldn\u2019t be loaded, so check your connection and choose it again.`);
  }
  const subjects = file.sems[sem].map(([n, code, cr, kind, match, units, group, half]): Offer => {
    const base = { n, code, cr: cr || null, kind: KIND[kind] || 'other', group: group || null };
    if (!units.length) return { ...base, ...general(n, match) };
    const l = units.map(([u, t], i) => ({ n: u || `Unit ${i + 1}`, topics: t.split('|') }));
    return {
      ...base,
      from: 'official',
      units: l,
      topics: rowsOf(l, cr || null),
      say: half ? 'Only the first units of the official syllabus are here. Add the rest from yours.' : '',
    };
  });
  // the year of joining, if the student moves on every year. The academic year begins in July.
  const year = +today.slice(0, 4) - (+today.slice(5, 7) < 7 ? 1 : 0) - Math.floor((sem - 1) / 2),
    [first, last] = c.joined[sem] || c.joined.all,
    other = (first && year < first) || (last && year > last);
  const known = subjects.some((x) => x.from === 'official');
  const say = [
    `From the official ${c.short} papers, ${c.scheme}.`,
    other
      ? `It is for students who joined in ${first === last ? first : first && year < first ? `${first} or later` : `${last} or before`}, and semester ${sem} now usually means ${year}. So compare it with your own.`
      : '',
    c.note && other ? c.note : '',
    known ? '' : 'The college gives the subjects of this semester, but not their topics.',
  ];
  return {
    college: c.id,
    scheme: c.scheme,
    sources: file.src.map(([title, url, read]) => ({ title, url, read })),
    say: say.filter(Boolean).join(' '),
    sure: !other,
    subjects,
  };
}
