// How fast a road is really being walked, and where that leads. Only reaches with a known day count, and with too few of them
// no pace is said at all.

import { addDays, gap, isDate, shortDate } from '../dates';
import { valuesOf, type MileView } from './roadmap';
import { behind, type Star } from './stars';
import type { Mile } from './types';

const WINDOW = 42;
/** The steps that lead to one goal: those that stand under it, and those said to come before it. */
export function stepsOf(goal: { id: string }, stars: Star[]): Star[] {
  const before = behind(stars, goal.id);
  return stars.filter((s) => !s.seed && (s.k === 'mile' || s.k === 'rung') && (s.g === goal.id || before.has(s.id)));
}
export interface Forecast {
  /** steps reached a week over the last six weeks. Null when fewer than two were. */
  rate: number | null;
  left: number;
  eta: string | null;
  /** days after the goal's date, or 0 */
  late: number;
  /** the whole thing in words. Empty when nothing is left. */
  basis: string;
}
const year = (d: string, today: string) => (d.slice(0, 4) === today.slice(0, 4) ? shortDate(d) : `${shortDate(d)} ${d.slice(0, 4)}`);
const span = (days: number) => {
  const [n, w] = days < 14 ? [days, 'day'] : [Math.round(days / 7), 'week'];
  return `${n} ${w}${n === 1 ? '' : 's'}`;
};
export const oneDecimal = (x: number) => Math.round(x * 10) / 10 || 0.1;

export function forecast(goal: { id: string; by?: string | null }, stars: Star[], today: string): Forecast {
  const steps = stepsOf(goal, stars),
    left = steps.filter((s) => s.is !== 'done').length,
    since = addDays(today, -(WINDOW - 1)),
    reached = steps.filter((s) => s.is === 'done' && s.on && s.on >= since && s.on <= today).length;
  if (!left) return { rate: null, left, eta: null, late: 0, basis: '' };
  if (reached < 2) return { rate: null, left, eta: null, late: 0, basis: 'Not enough done yet to see a pace.' };
  const rate = reached / (WINDOW / 7),
    eta = addDays(today, Math.ceil((left / rate) * 7)),
    by = isDate(goal.by) ? goal.by : null,
    late = by && eta > by ? gap(by, eta) : 0,
    n = oneDecimal(rate),
    against = !by ? '' : late ? `, ${span(late)} after your date` : eta === by ? ', on your date' : `, ${span(gap(eta, by))} before your date`;
  return {
    rate,
    left,
    eta,
    late,
    basis: `At your pace (about ${n} ${n === 1 ? 'step' : 'steps'} a week over the last six weeks) you reach this around ${year(eta, today)}${against}.`,
  };
}
/** When a number arrives if it keeps moving as in the last four weeks. Null with fewer than two values, or none toward it. */
export function etaOfMile(m: Mile, v: MileView, today: string): string | null {
  if (v.state !== 'open' || m.src === 'yes' || v.have == null) return null;
  const since = addDays(today, -27),
    l = valuesOf(m).filter((x) => x.d >= since && x.d <= today);
  if (l.length < 2) return null;
  const a = l[0],
    b = l[l.length - 1],
    rate = (b.v - a.v) / Math.max(1, gap(a.d, b.d)),
    days = (v.to - v.have) / rate;
  // more than ten years away is no forecast
  return rate && days > 0 && days < 3650 ? addDays(today, Math.ceil(days)) : null;
}
/** A path's steps, each with its day counted from today, drawn closer so that the last one ends before the limit. */
export function fitDays(steps: [string, number][], today: string, before?: string | null): [string, number][] {
  const last = steps.length ? steps[steps.length - 1][1] : 0,
    room = before ? gap(today, before) - 1 : last;
  if (last <= room) return steps;
  return steps.map(([n, d]) => [n, Math.max(1, Math.floor((d * Math.max(1, room)) / last))]);
}
