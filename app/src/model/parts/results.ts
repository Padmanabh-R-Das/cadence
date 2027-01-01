// What really moved: results with their source, never ticks, minutes or days. The newest first.

import { addDays, gap, shortDate } from '../dates';
import type { World } from '../types';
import { finishers, papersOf, valuesOf } from './roadmap';
import { count } from './shared';
import type { Parts } from './types';

export type From = 'solved' | 'number' | 'step' | 'marks' | 'event';
export interface Result {
  id: string;
  d: string;
  from: From;
  n: string;
  /** the change itself: "980, was 900" */
  say: string;
  /** where it is known from */
  src: string;
}
/** The results of the last days, today included. A number that stayed the same is not a result. */
export function results(w: World, parts: Parts, today: string, days = 30): Result[] {
  const from = addDays(today, 1 - days),
    fresh = (d: unknown): d is string => typeof d === 'string' && d >= from && d <= today,
    out: Result[] = [];
  // problems solved alone, one line for each week, counted back from today
  const weeks = new Map<number, { n: number; d: string; seen: number }>();
  for (const p of w.probs.values()) {
    if (p.st !== 'solo' || p.pre || !fresh(p.d)) continue;
    const i = Math.floor(gap(p.d, today) / 7),
      x = weeks.get(i) || { n: 0, d: p.d, seen: 0 };
    weeks.set(i, { n: x.n + 1, d: p.d > x.d ? p.d : x.d, seen: x.seen + (p.file ? 1 : 0) });
  }
  for (const [i, x] of weeks)
    out.push({
      id: `solved-${i}`,
      d: x.d,
      from: 'solved',
      n: `${count(x.n, 'problem')} solved alone`,
      say: i === 0 ? 'In the last seven days' : `In the week until ${shortDate(addDays(today, -7 * i))}`,
      src: x.seen ? `Your answers in Practice, ${x.seen} seen in your repository` : 'Your answers in Practice',
    });
  for (const m of parts.miles) {
    const l = valuesOf(m).filter((x) => x.d <= today),
      last = l[l.length - 1],
      // against the last value before this stretch, or the first one in it
      first = [...l].reverse().find((x) => x.d < from) || l[0];
    if (m.src !== 'yes' && last && first && last.d !== first.d && last.v !== first.v && fresh(last.d))
      out.push({
        id: `v-${m.id}`,
        d: last.d,
        from: 'number',
        n: m.n,
        say: `${last.v}${m.un ? ' ' + m.un : ''}, it was ${first.v} on ${shortDate(first.d)}`,
        src:
          m.src === 'push'
            ? 'Read from your repository'
            : m.ref?.startsWith('cf:')
              ? 'Read from Codeforces'
              : 'You typed it',
      });
    if (m.st === 'done' && fresh(m.dn))
      out.push({
        id: `m-${m.id}`,
        d: m.dn,
        from: 'step',
        n: m.n,
        say: 'Reached',
        src: m.nt || 'A milestone of your road',
      });
    // reached by a finished task: never also by hand, so it is said once
    const t = m.src === 'yes' && m.st !== 'done' && !m.dn ? finishers(w, m.id)[0] : undefined;
    if (t && fresh(t.d)) out.push({ id: `m-${m.id}`, d: t.d, from: 'step', n: m.n, say: 'Reached', src: 'A finished task' });
  }
  for (const r of parts.rungs) {
    const t = r.d ? undefined : finishers(w, r.id)[0],
      d = r.d || t?.d;
    if (fresh(d))
      out.push({
        id: `r-${r.id}`,
        d,
        from: 'step',
        n: r.n,
        say: 'Closed',
        src: t ? 'A finished task' : parts.ladders.find((l) => l.id === r.l)?.n || 'A step of a ladder',
      });
  }
  for (const p of papersOf(w))
    if (fresh(p.d))
      out.push({
        id: `p-${p.id}`,
        d: p.d,
        from: 'marks',
        n: p.n,
        say: `${p.got} of ${p.of}, ${Math.round((100 * p.got) / p.of)}%`,
        src: p.from === 'exam' ? 'Marks you typed' : 'A practice paper you marked',
      });
  for (const e of w.dated)
    if (fresh(e.d) && e.went === 1 && typeof e.came === 'string' && e.came)
      out.push({ id: `e-${e.id}`, d: e.d, from: 'event', n: e.n, say: e.came, src: 'Your words after it' });
  return out.sort((a, b) => b.d.localeCompare(a.d) || a.id.localeCompare(b.id));
}
