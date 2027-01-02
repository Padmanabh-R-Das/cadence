// The timeline of the Roadmap: where a date stands on the axis, which months are written, how marks that are close in time
// share the rows of a lane, and the same things as a list by month for a phone.
import { addDays, gap, toDate } from '../dates';

export type Kind = 'goal' | 'mile' | 'rung' | 'exam' | 'event' | 'year' | 'end' | 'phase';
export interface When {
  id: string;
  /** the lane: a goal, a ladder, or "" for the course itself */
  lane: string;
  /** null: no day yet */
  d: string | null;
  /** the last day of something that lasts */
  to?: string;
  k: Kind;
  n: string;
  done?: boolean;
  late?: boolean;
}
/** The choices of how close one looks: how many days fill the width. 1 is the whole course. */
export const daysIn = (zoom: number, all: number) => (zoom >= 14 ? 91 : zoom >= 4 ? 365 : all);

/** The first and the last day of the axis: everything dated, today, and the course itself. */
export function span(items: When[], today: string, ends: { from?: string; to?: string } = {}) {
  const l = [today, ends.from, ends.to, ...items.flatMap((x) => [x.d, x.to])].filter(Boolean).sort() as string[];
  return { from: addDays(l[0], -10), to: addDays(l[l.length - 1], 20) };
}

export interface Tick {
  d: string;
  x: number;
  year: boolean;
}
/** A mark for every month, or every third or sixth where months are narrow. Years are always there. */
export function ticks(from: string, to: string, ppd: number): Tick[] {
  const every = ppd * 30 >= 34 ? 1 : ppd * 91 >= 34 ? 3 : 6,
    out: Tick[] = [],
    a = toDate(from);
  for (let y = a.getFullYear(), m = a.getMonth(); ; m++) {
    if (m > 11) ((m = 0), y++);
    const d = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    if (d > to) break;
    if (d >= from && m % every === 0) out.push({ d, x: gap(from, d) * ppd, year: !m });
  }
  return out;
}

/**
 * Marks that would cover each other go into further rows, `most` rows at most. Takes each mark's left and right edge and
 * gives its row, or -1 where none is free. A `first` mark is placed before the others.
 */
export function pack(l: { a: number; b: number; first?: boolean }[], space = 6, most = Infinity): number[] {
  const rows: { a: number; b: number }[][] = [],
    row: number[] = Array(l.length).fill(-1);
  for (const i of l.map((_, i) => i).sort((p, q) => +!!l[q].first - +!!l[p].first || l[p].a - l[q].a || p - q)) {
    let r = rows.findIndex((x) => x.every((m) => m.b + space <= l[i].a || l[i].b + space <= m.a));
    if (r < 0 && rows.length < most) r = rows.push([]) - 1;
    if (r < 0) continue;
    rows[r].push(l[i]);
    row[i] = r;
  }
  return row;
}
/** What found no row is gathered into "+N" marks, each `width` wide, that don't cover each other. */
export function chips(x: number[], width: number): { x: number; of: number[] }[] {
  const out: { x: number; of: number[] }[] = [];
  for (const i of x.map((_, i) => i).sort((p, q) => x[p] - x[q] || p - q)) {
    const last = out[out.length - 1];
    if (last && x[i] < last.x + width) last.of.push(i);
    else out.push({ x: x[i], of: [i] });
  }
  return out;
}

export interface Month {
  /** "2027-01" */
  m: string;
  items: When[];
}
/** The list for a phone: month by month in order of the days, and what has no day yet. */
export function byMonth(items: When[]): { months: Month[]; undated: When[] } {
  const months: Month[] = [];
  for (const x of items.filter((x) => x.d).sort((a, b) => a.d!.localeCompare(b.d!) || a.id.localeCompare(b.id))) {
    const m = x.d!.slice(0, 7);
    if (months[months.length - 1]?.m !== m) months.push({ m, items: [] });
    months[months.length - 1].items.push(x);
  }
  return { months, undated: items.filter((x) => !x.d) };
}
