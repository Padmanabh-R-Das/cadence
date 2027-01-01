// Free videos for the topics of common college subjects, chosen by hand from trusted channels (Gate Smashers, Neso Academy,
// Apna College, NPTEL and others). Each carries where in the video the topic starts and why it was picked. The list is
// loaded only when a topic asks for it, so it never slows the first page.

export interface Video {
  title: string;
  channel: string;
  /** the address, opening at the topic's start when it is a long video */
  url: string;
  minutes: number;
  lang: string;
  /** seconds into the video where the topic starts */
  from: number;
  why: string;
}
export interface Found {
  videos: Video[];
  /** the topic of the list they were chosen for, when its name is not the same as the student's */
  on: string | null;
  /** what the list lacks for this topic, in a sentence */
  gap: string;
}
type Row = [string, [string, string, string, number, string, number, string][], string];
export type VideoList = Record<string, Row[]>;

const SMALL = new Set(['a', 'an', 'and', 'the', 'of', 'in', 'to', 'for', 'with', 'on', 'its', 'how', 'what', 'part', 'basics', 'introduction', 'intro', 'vs', 'from', 'their', 'using', 'step', 'by', 'application', 'rule', 'method', 'type', 'use', 'simple', 'first', 'look', 'its']);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const words = (s: string) => new Set(norm(s).split(' ').filter((w) => w.length > 1 && !SMALL.has(w)).map((w) => w.replace(/(ies|s)$/, (m) => (m === 'ies' ? 'y' : ''))));

// which lists a subject of another name may borrow from, when a topic's name is not on any list as it stands
const FAMILY: [RegExp, string[]][] = [
  [/math/, ['Calculus', 'Linear Algebra', 'Discrete Maths', 'Probability', 'Statistics']],
  [/digital|microprocessor|architecture|organi[sz]ation|embedded/, ['Digital Logic', 'Computer Organisation']],
  [/artificial|deep learning|\bai\b|data science|data mining|analytics/, ['Machine Learning', 'Probability', 'Statistics']],
  [/programming|problem solving|\bc\b|python|java/, ['Programming', 'Programming in C', 'Python', 'Object-Oriented Programming']],
  [/data structure|algorithm|\bdsa\b/, ['Data Structures', 'Algorithms']],
  [/network/, ['Computer Networks']],
  [/operating/, ['Operating Systems']],
  [/database|dbms|sql/, ['Databases']],
  [/automata|computation|compiler/, ['Theory of Computation']],
];

/** The address that opens the video where the topic starts. */
export function at(url: string, from: number) {
  if (!from) return url;
  const u = new URL(url);
  u.searchParams.set('t', `${from}s`);
  return u.toString();
}
const clock = (s: number) => {
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
};
export const fromWord = (v: Video) => (v.from ? `from ${clock(v.from)}` : '');

/**
 * The videos for one topic. First the topic of the same name (as the common syllabus names it), preferring the student's
 * subject; otherwise the closest topic by its words, from the lists of the same or a close subject (leaving out those the subject's name says), two of them shared, or the
 * one word a short name has, and most of both names together, again preferring the subject. Nothing is guessed beyond that.
 */
export function videosFor(list: VideoList, topic: string, subject = ''): Found | null {
  const n = norm(topic),
    sw = words(subject),
    inSubject = (s: string) => {
      const x = words(s);
      return [...x].some((w) => sw.has(w));
    },
    subjects = Object.keys(list).sort((a, b) => Number(inSubject(b)) - Number(inSubject(a))),
    kin = new Set(FAMILY.filter(([re]) => re.test(subject.toLowerCase())).flatMap(([, l]) => l)),
    // a topic found by its words only comes from a list of the same subject, or of one close to it
    near = subjects.filter((x) => inSubject(x) || kin.has(x));
  const make = (r: Row, same: boolean): Found => ({
    videos: r[1].map(([title, channel, url, minutes, lang, from, why]) => ({ title, channel, url, minutes, lang, from, why })),
    on: same ? null : r[0],
    gap: r[2],
  });
  for (const s of subjects) for (const r of list[s]) if (norm(r[0]) === n) return r[1].length || r[2] ? make(r, true) : null;
  // words the subject's name already says ("operating", "system") tell nothing about which topic it is
  const drop = (x: Set<string>) => new Set([...x].filter((w) => !sw.has(w))),
    tw = drop(words(topic));
  if (!tw.size) return null;
  const closest = (tw: Set<string>, one: number) => {
    let best: Row | null = null,
      top = 0;
    // a single word is enough only inside the same subject
    for (const s of tw.size === 1 && one < 0.5 ? near.filter(inSubject) : near)
      for (const r of list[s]) {
        if (!r[1].length) continue;
        const rw = drop(words(r[0]));
        if (!rw.size) continue;
        const both = [...tw].filter((w) => rw.has(w)).length,
          score = (2 * both) / (tw.size + rw.size) + (inSubject(s) ? 0.05 : 0);
        if (both >= Math.min(2, tw.size) && score >= (tw.size === 1 ? one : 0.6) && score > top) [best, top] = [r, score];
      }
    return best;
  };
  const whole = closest(tw, 0.5);
  if (whole) return make(whole, false);
  // "Probability axioms and counting" is two topics on the list: each part finds its own
  const parts = topic
      .split(/,|:|;| and | & /i)
      .map((x) => drop(words(x)))
      .filter((x) => x.size),
    rows = parts.length > 1 ? [...new Set(parts.map((x) => closest(x, 0.4)).filter((r): r is Row => !!r))] : [];
  if (!rows.length) return null;
  const seen = new Set<string>();
  return {
    videos: rows.flatMap((r) => make(r, false).videos).filter((v) => !seen.has(v.url + v.from) && !!seen.add(v.url + v.from)),
    on: rows.map((r) => r[0]).join('” and “'),
    gap: '',
  };
}
