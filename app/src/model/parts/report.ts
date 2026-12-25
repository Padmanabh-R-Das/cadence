// A report the student can hand to a parent, a mentor or their own AI: plain text, in the first person, and only what they
// chose to put in. Every number is read from the record. What rests on the student's word says so.

import { addDays, gap, long, monthShort, near, shortDate, toDate } from '../dates';
import type { Slip } from '../show';
import { notebook } from '../show';
import type { World } from '../types';
import { oneThing, ownLines, rays, showed } from './log';
import { count, listed } from './shared';
import type { Parts } from './types';

export type Piece = 'time' | 'subjects' | 'shown' | 'dates' | 'change' | 'doubts' | 'mistakes' | 'lines' | 'days';
export const PIECES: [Piece, string][] = [
  ['time', 'Time'],
  ['subjects', 'By subject'],
  ['shown', 'What I showed'],
  ['dates', 'What is coming'],
  ['change', 'One thing to change'],
  ['doubts', 'Open doubts'],
  ['mistakes', 'Repeated mistakes'],
  ['days', 'Day by day'],
  ['lines', 'My own lines'],
];
export type Reader = 'parent' | 'mentor' | 'ai';
/** What each reader usually needs. The student's own lines are private: they are in only when the student puts them in. */
export const USUAL: Record<Reader, Piece[]> = {
  parent: ['time', 'shown', 'dates'],
  mentor: ['time', 'subjects', 'shown', 'dates', 'change', 'doubts', 'mistakes'],
  ai: ['time', 'subjects', 'shown', 'dates', 'change', 'doubts', 'mistakes', 'days'],
};
const full = (d: string) => `${toDate(d).getDate()}\u00a0${monthShort(d)}\u00a0${d.slice(0, 4)}`;
/** The engines speak to the student. In a report the student speaks. */
const mine = (x: string) =>
  x
    .replace(/\bfit you better/g, 'fit me better')
    .replace(/\bYou\b/g, 'I')
    .replace(/\byou\b/g, 'I')
    .replace(/\bYour\b/g, 'My')
    .replace(/\byour\b/g, 'my');

/** The first day anything is known about. */
export function firstDay(w: World, parts: Parts): string {
  let d = w.me.made || '9';
  for (const x of w.did) if (x.d < d) d = x.d;
  for (const x of w.probs.values()) if (!x.pre && x.d < d) d = x.d;
  for (const x of parts.lines.keys()) if (x < d) d = x;
  return d;
}
export function report(
  w: World,
  parts: Parts,
  slips: Slip[],
  today: string,
  o: { who: Reader; from: string; to: string; has: Piece[] },
): string {
  const { from, to } = o,
    has = new Set(o.has),
    n = gap(from, to) + 1,
    r = rays(w, parts, today, n, to),
    did = w.did.filter((x) => x.d >= from && x.d <= to),
    out: string[] = [
      `Study report${w.me.name ? ` from ${w.me.name}` : ''}`,
      `${from.slice(0, 4) === to.slice(0, 4) ? full(from).slice(0, -5) : full(from)} to ${full(to)}`,
    ],
    part = (title: string, l: string[]) => l.length && out.push('', title, ...l.map((x) => `- ${x}`));
  if (has.has('time')) {
    const worked = r.days.filter((x) => x.is === 'work').length,
      off = r.days.filter((x) => x.day === 'rest').length,
      exams = r.days.filter((x) => x.day === 'exam').length,
      l = worked
        ? [r.minutes ? `${long(r.minutes)} on ${count(worked, 'day')}` : `I solved problems on ${count(worked, 'day')}`]
        : ['Nothing is recorded for these days yet'];
    if (r.shown) l.push(`${long(r.shown)} of it I could show: questions answered, topics explained, marks, or code`);
    if (r.best) l.push(`The fullest day was ${shortDate(r.best)}`);
    if (off || exams)
      l.push(listed([off ? count(off, 'day') + ' off' : '', exams ? count(exams, 'exam day') : ''].filter(Boolean)));
    if (n > 62) {
      const by = new Map<string, number>();
      for (const x of r.days) if (x.m) by.set(x.d.slice(0, 7), (by.get(x.d.slice(0, 7)) || 0) + x.m);
      for (const [k, m] of by) l.push(`${monthShort(k + '-01')} ${k.slice(0, 4)}: ${long(m)}`);
    }
    part('Time', l);
  }
  if (has.has('subjects')) {
    const by = new Map<string, number>();
    for (const x of did) by.set(x.s || '', (by.get(x.s || '') || 0) + x.m);
    const name = (s: string) => w.subs.find((x) => x.id === s)?.n || 'Tasks and practice',
      joined = new Map<string, number>();
    for (const [s, m] of by) joined.set(name(s), (joined.get(name(s)) || 0) + m);
    part('By subject', [...joined].sort((a, b) => b[1] - a[1]).map(([s, m]) => `${s}: ${long(m)}`)); // prettier-ignore
  }
  if (has.has('shown')) {
    const l = showed(w, from, to);
    part('What I showed', l.filter((x) => x.sure).map((x) => `${x.n} (${mine(x.from[0].toLowerCase() + x.from.slice(1))})`)); // prettier-ignore
    part('Done, on my word', l.filter((x) => !x.sure).map((x) => x.n)); // prettier-ignore
  }
  if (has.has('dates'))
    part('What is coming', w.dated.filter((e) => e.d >= today && e.st !== 'skip' && e.k !== 'break').slice(0, 6).map((e) => `${e.n}, ${/^to/.test(near(e.d, today)) ? near(e.d, today) : shortDate(e.d)}`)); // prettier-ignore
  if (has.has('change')) {
    const x = oneThing(w, parts, from, to < today ? to : addDays(today, -1));
    if (x) part('One thing to change', [mine(x)]);
  }
  if (has.has('doubts')) part('Open doubts', parts.doubts.filter((x) => !x.ad).slice(0, 12).map((x) => x.n)); // prettier-ignore
  if (has.has('mistakes'))
    part('Mistakes that came more than once', notebook(slips).filter((x) => x.repeats).slice(0, 6).map((x) => x.n)); // prettier-ignore
  if (has.has('days')) {
    const l = r.days.slice(-28).filter((x) => x.is !== 'unknown' || x.line);
    part(
      n > 28 ? 'Day by day, the last four weeks' : 'Day by day',
      l.map((x) => {
        const names = [...new Set(did.filter((y) => y.d === x.d).map((y) => y.n))],
          kind = x.day === 'exam' ? 'exam day' : x.day === 'rest' ? 'day off' : '';
        return `${shortDate(x.d)}: ${[x.m ? long(x.m) : '', x.shown ? `${long(x.shown)} shown` : '', kind].filter(Boolean).join(', ') || 'no time recorded'}${names.length ? `. ${listed(names.slice(0, 5))}` : ''}`;
      }),
    );
  }
  if (has.has('lines')) {
    const l = ownLines(w, parts).filter((x) => x.d >= from && x.d <= to);
    part('In my own words', l.slice(0, 60).map((x) => `${shortDate(x.d)}: ${x.n}`)); // prettier-ignore
  }
  if (out.length === 2) out.push('', 'Choose at least one part, and it stands here.');
  if (o.who === 'ai')
    out.push('', 'Please tell me the one thing to change next week, and why. Use only what stands here, and ask me when something is missing.'); // prettier-ignore
  return out.join('\n').replace(/\u00a0/g, ' ');
}
