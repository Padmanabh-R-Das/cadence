// One answer per problem and day, read the same way everywhere: Today's row, Practice and the Log.

import { shortDate, dayName, gap } from '../dates';
import type { Change, Did, Item, Problem, World } from '../types';
import { answered, markOf, type How, type Mark } from './practice';
import { logOf } from './shared';
import type { Parts, Wrong } from './types';

/** What the day's record calls an answer. Help from the team is help. */
export const wordOf = (how: How) => (how === 'no' ? 'not' : how === 'alone' ? 'alone' : 'help');
const FROM: Record<string, How> = { alone: 'alone', help: 'help', not: 'no' };
export const keyOfDid = (x: { key: string }) => x.key.slice(x.key.indexOf(':') + 1);
const isCode = (x: Item) => x.t === 'code' || x.t === 'again';

/** The answer for a problem on a day: the problem's own record while it is from that day, otherwise what the day kept. */
export function answerOn(w: World, key: string, d: string): Mark | null {
  const p = w.probs.get(key);
  if (p && p.d === d && !p.pre) {
    const m = markOf(p);
    if (m !== 'new') return m;
  }
  const x = w.did.find((y) => y.d === d && isCode(y) && keyOfDid(y) === key);
  return (x && FROM[String(x.w)]) || null;
}
/** The line in the notebook that belongs to this answer: written on the day of the answer or after it. */
export function wrongLine(parts: Parts, key: string, from: string): Wrong | undefined {
  return [...parts.wrongs].reverse().find((y) => y.p === key && y.d >= from);
}
/** "today", "tomorrow", "Mon", or a date when it is more than a week away */
export function backDay(d: string, today: string): string {
  const n = gap(today, d);
  return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : n < 7 ? dayName(d).slice(0, 3) : shortDate(d);
}
/** The day's records of one problem get the corrected answer. Their minutes and hours stay as they were. */
export function corrected(w: World, key: string, d: string, how: How): Change[] {
  return w.did
    .filter((x) => x.d === d && isCode(x) && keyOfDid(x) === key)
    .map((x) => ({ b: logOf(d), id: x.id, f: { w: wordOf(how), cl: how === 'no' ? null : 1 } }));
}
/** Taking an answer back: a line no clock measured goes; a session a clock ran keeps its minutes and loses the answer. */
export function withdrawn(w: World, key: string, d: string, clocked?: Set<string>): Change[] {
  return w.did
    .filter((x) => x.d === d && isCode(x) && keyOfDid(x) === key)
    .map((x) => ({
      b: logOf(d),
      id: x.id,
      f: x.q || !(x.pm || clocked?.has(x.key)) ? { del: 1 } : { w: null, cl: null },
    }));
}
/**
 * Older data may hold an answer only in a day's record. It is read as the problem's record, so that the list, "comes back"
 * and the week know it. Nothing is written; a record that was deleted or taken back is never brought back.
 */
export function recovered(did: Did[], records: Record<string, unknown> = {}): Problem[] {
  const out = new Map<string, Problem>();
  for (const x of [...did].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))) {
    const how = FROM[String(x.w)],
      key = keyOfDid(x);
    if (!how || !isCode(x) || records[key]) continue;
    const f = answered(out.get(key), how, x.d);
    out.set(key, {
      ...(f as object),
      id: key,
      k: 'p',
      n2: x.n.replace(/^Solve again: /, ''),
      u: x.u,
    } as unknown as Problem);
  }
  return [...out.values()];
}

// ── taking an answer out ─────────────────────────────────────────────────
/**
 * Back to "not started": the record goes, and so do the minutes the answer itself put into the Log. Time that a clock
 * measured stays, without the answer.
 */
export function notStarted(w: World, key: string, clocked?: Set<string>): Change[] {
  const p = w.probs.get(key);
  if (!p) return [];
  return [{ b: 'practice', id: key, f: { del: 1 } }, ...withdrawn(w, key, p.d, clocked)];
}

/** Two answers this close together, without a clock, are more likely taps than work. */
const BURST = 2 * 60000;
/**
 * Does an answer given in Practice, for work done outside Cadence, need "Did you work on it just now?" first? The first one
 * of a day does, and so does one that follows another within two minutes. Correcting today's answer never does.
 */
export function needsCheck(w: World, key: string, today: string, ms: number): boolean {
  if (answerOn(w, key, today)) return false;
  const last = Math.max(0, ...[...w.probs.values()].filter((p) => p.d === today && p.out).map((p) => p.u || 0));
  return !last || ms - last < BURST;
}
