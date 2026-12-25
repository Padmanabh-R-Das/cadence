// Small things that several parts need: which days may be counted, how a line runs to a target, and how a plan's key is read.

import { addDays, gap } from '../dates';
import type { Change, World } from '../types';

/** What a tap does: the changes, and the words the student sees with Undo beside them. No changes means nothing to do. */
export interface Act {
  changes: Change[];
  say: string;
}
export const act = (changes: Change[], say = ''): Act => ({ changes, say });
export const nothing: Act = { changes: [], say: '' };
export const logOf = (d: string) => 'log-' + d.slice(0, 7);
/** The words a person typed, cut to a length that every screen can hold. */
export const words = (x: string, max = 140) => x.replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * Days that are never held against a student: days off, exam days, and the days before an exam that belong to that exam.
 * The same days are left out of every "where you should be by today".
 */
export function restDays(w: World): Set<string> {
  const had = known.get(w);
  if (had) return had;
  const out = new Set<string>();
  for (const [d, x] of w.days) if (x.off) out.add(d);
  for (const e of w.dated)
    if (e.k === 'exam' && e.st !== 'skip')
      for (let i = 0; i <= Math.max(0, w.me.focus || 0); i++) out.add(addDays(e.d, -i));
  known.set(w, out);
  return out;
}
/** Every screen asks for the same days, and a world is never changed, only replaced. */
const known = new WeakMap<World, Set<string>>();
/** Days from a up to, and not counting, b that may be counted. */
export function openDays(rest: Set<string>, a: string, b: string): number {
  let out = Math.max(0, gap(a, b));
  if (out) for (const d of rest) if (d >= a && d < b) out--;
  return out;
}
/**
 * Where a number should be this morning, on its way from its start to its target. Each day carries its share of what is
 * left. A day that may not be counted carries nothing, and later days share it. So a day off never raises what is expected,
 * and planning one for next week doesn't change what was expected until now. Today itself doesn't count yet, so nobody is
 * behind on the first morning.
 */
export function dueToday(
  rest: Set<string>,
  x: { from: string; by: string; v0: number; to: number },
  today: string,
): number {
  if (today > x.by) return x.to;
  const n = gap(x.from, today),
    all = gap(x.from, x.by) + 1;
  let due = x.v0;
  for (let i = 0; i < n; i++) if (!rest.has(addDays(x.from, i))) due += (x.to - due) / (all - i);
  // the sums of many small shares may miss a whole number by a hair
  return Math.round(due * 1e6) / 1e6;
}

export type KeyKind = 'learn' | 'recall' | 'revise' | 'paper' | 'task' | 'code' | 'again' | 'other';
const KINDS: Record<string, KeyKind> = {
  top: 'learn',
  rec: 'recall',
  rev: 'revise',
  paper: 'paper',
  task: 'task',
  code: 'code',
  again: 'again',
};
/** What a session's key stands for: "top:t1#0" is the topic t1, "rec:t1+t2" two topics, "code:lc-two-sum" a problem. */
export function readKey(key: string): { kind: KeyKind; ids: string[]; part: string } {
  const at = key.indexOf(':'),
    kind = KINDS[key.slice(0, at)] || 'other',
    rest = key.slice(at + 1);
  if (kind === 'learn') return { kind, ids: [rest.split('#')[0]], part: rest.split('#')[1] || '' };
  if (kind === 'recall') return { kind, ids: rest.split('+'), part: '' };
  if (kind === 'code' || kind === 'again') return { kind, ids: [rest], part: '' };
  const cut = rest.indexOf(':');
  return cut < 0 ? { kind, ids: [rest], part: '' } : { kind, ids: [rest.slice(0, cut)], part: rest.slice(cut + 1) };
}
/** A line of a day's record, "key|title". The title may hold the same sign. */
export const readLine = (x: string) => {
  const at = x.indexOf('|');
  return at < 0 ? { key: x, n: '' } : { key: x.slice(0, at), n: x.slice(at + 1) };
};

export const count = (n: number, one: string, many = one + 's') => `${n}\u00a0${n === 1 ? one : many}`;
/** "a", "a and b", "a, b and c" */
export const listed = (l: string[]) =>
  l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
export const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
