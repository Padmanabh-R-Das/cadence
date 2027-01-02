// The vertical timeline: which things show at which zoom, and where their cards stand so that none covers another.
import { addDays, gap, toDate } from '../dates';
import { linesOf } from './metro';

export type Kind = 'goal' | 'mile' | 'rung' | 'exam' | 'event' | 'task';
export interface When {
  id: string;
  /** the lane: a goal, a ladder, or "" for the trunk */
  lane: string;
  d: string;
  k: Kind;
  n: string;
  done?: boolean;
  late?: boolean;
}
/** Pixels to a day. */
export const LEVELS = [
  { n: 'Years', ppd: 0.6 },
  { n: 'Terms', ppd: 1.6 },
  { n: 'Months', ppd: 5 },
  { n: 'Weeks', ppd: 16 },
  { n: 'Days', ppd: 56 },
] as const;
export const MIN_PPD = 0.35,
  MAX_PPD = 80;
export const clampPpd = (x: number) => Math.min(MAX_PPD, Math.max(MIN_PPD, x));
export const levelOf = (ppd: number) =>
  LEVELS.reduce((a, b) => (Math.abs(Math.log(ppd / b.ppd)) < Math.abs(Math.log(ppd / a.ppd)) ? b : a)).n;
/** From which zoom on a thing shows: goals always, then milestones, then steps, then the tasks planned for a day. */
const FROM: Record<Kind, number> = { goal: 0, mile: 0.9, exam: 0.9, event: 0.9, rung: 3, task: 9 };
export const shows = (k: Kind, ppd: number) => ppd >= FROM[k];

export interface Card {
  id: string;
  col: number;
  y: number;
  h: number;
  /** where its day is on the axis */
  at: number;
  items: When[];
}
export interface Laid {
  cards: Card[];
  from: string;
  to: string;
  h: number;
  yOf: (d: string) => number;
}
export const PAD = 28;

/**
 * Cards stand at their day. Where two would cover each other the later one moves down, and one that would stray too far
 * from its day is folded into the card before it ("and 3 more"). `cols` maps a lane to its column; all lanes share one
 * column on a narrow screen.
 */
export function lay(
  items: When[],
  today: string,
  ppd: number,
  cols: (lane: string) => number,
  width: number,
  ends: { from?: string; to?: string } = {},
): Laid {
  const dates = items.map((x) => x.d).sort(),
    from = [addDays(today, -45), dates[0], ends.from || today].filter(Boolean).sort()[0]!,
    to = [addDays(today, 400), dates[dates.length - 1], ends.to || today].filter(Boolean).sort().reverse()[0]!,
    yOf = (d: string) => PAD + gap(from, d) * ppd,
    last = new Map<number, Card>(),
    cards: Card[] = [];
  const order = [...items]
    .filter((x) => shows(x.k, ppd))
    .sort((a, b) => a.d.localeCompare(b.d) || +(b.k === 'goal') - +(a.k === 'goal') || a.id.localeCompare(b.id));
  for (const x of order) {
    const col = cols(x.lane),
      at = yOf(x.d),
      h = Math.max(44, linesOf((x.k === 'goal' ? '★ ' : '') + x.n, width - 30, 8) * 17 + 24),
      before = last.get(col),
      y = Math.max(at - 14, before ? before.y + before.h + 4 : 0);
    // a goal is never folded away
    if (before && y - (at - 14) > 72 && x.k !== 'goal') {
      if (before.items.length === 1) before.h += 18;
      before.items.push(x);
      continue;
    }
    const c = { id: x.id, col, y, h, at, items: [x] };
    cards.push(c);
    last.set(col, c);
  }
  const h = Math.max(yOf(to), ...cards.map((c) => c.y + c.h)) + PAD * 2;
  return { cards, from, to, h, yOf };
}
export interface Tick {
  d: string;
  y: number;
  k: 'year' | 'month' | 'week' | 'day';
}
/** The marks of the axis between two heights; only these are drawn. */
export function ticks(from: string, ppd: number, y0: number, y1: number): Tick[] {
  const out: Tick[] = [],
    a = Math.max(0, Math.floor((y0 - PAD) / ppd)),
    b = Math.ceil((y1 - PAD) / ppd);
  for (let i = a; i <= b; i++) {
    const d = addDays(from, i),
      x = toDate(d),
      first = x.getDate() === 1;
    const k: Tick['k'] | null =
      first && !x.getMonth()
        ? 'year'
        : first && ppd * 30 >= 26
          ? 'month'
          : ppd >= 26
            ? 'day'
            : x.getDay() === 1 && ppd * 7 >= 34
              ? 'week'
              : null;
    if (k) out.push({ d, y: PAD + i * ppd, k });
  }
  // two labels never share a line: the larger mark stays
  const big = out.filter((t) => t.k === 'year' || t.k === 'month');
  return out.filter((t) => big.includes(t) || !big.some((b) => Math.abs(b.y - t.y) < 17));
}
