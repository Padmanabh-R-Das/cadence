// What the student says about when a task or a topic may be planned. A rule is a short string kept on the item itself (`rl`),
// so it is stored, merged and synced like any other field, and the planner reads it every time it plans again.
//   after:18:00   never starts before this time
//   on:2027-01-08   planned on this day
//   before:2027-01-15   planned on a day before this one
//   with:<task id>   on the same day as that task, right after it
//   not:off | not:class | not:exam   never on such a day
// A rule whose day has gone by says nothing any more.

import { isDate, mins } from './dates';

export type Rule =
  | { k: 'after'; v: string }
  | { k: 'on'; v: string }
  | { k: 'before'; v: string }
  | { k: 'with'; v: string }
  | { k: 'not'; v: 'off' | 'class' | 'exam' };
export type RuleKind = Rule['k'];
export type Ruled = { rl?: string[] | null };
/** What a day is, as far as a rule asks. */
export interface DayFacts {
  d: string;
  today: string;
  off: boolean;
  exam: boolean;
}

export const ruleText = (r: Rule) => `${r.k}:${r.v}`;
export function readRule(s: string): Rule | null {
  const i = s.indexOf(':'),
    k = s.slice(0, i),
    v = s.slice(i + 1);
  if (k === 'after') return /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? { k, v } : null;
  if (k === 'on' || k === 'before') return isDate(v) ? { k, v } : null;
  if (k === 'with') return v ? { k, v } : null;
  if (k === 'not') return v === 'off' || v === 'class' || v === 'exam' ? { k, v } : null;
  return null;
}
export const rulesOf = (x: Ruled): Rule[] => (x.rl || []).map(readRule).filter((r): r is Rule => !!r);
export const ruleOf = <K extends RuleKind>(x: Ruled, k: K) =>
  rulesOf(x).find((r): r is Extract<Rule, { k: K }> => r.k === k);

/** The rule that keeps an item off this day, if one does. */
export function barredBy(x: Ruled, day: DayFacts): Rule | null {
  if (!x.rl?.length) return null;
  for (const r of rulesOf(x)) {
    if (r.k === 'on' && r.v >= day.today && r.v !== day.d) return r;
    if (r.k === 'before' && r.v > day.today && day.d >= r.v) return r;
    if (r.k === 'not' && (r.v === 'off' ? day.off : r.v === 'class' ? !day.off : day.exam)) return r;
  }
  return null;
}
/** The earliest minute it may start, counted as the plan counts: a time before the day's turn belongs to the evening. */
export function earliest(x: Ruled, flip: string): number {
  const r = x.rl?.length ? ruleOf(x, 'after') : undefined;
  return r ? mins(r.v) + (mins(r.v) < mins(flip) ? 1440 : 0) : 0;
}

/**
 * The fields to write when a rule is set: one rule of each kind, and a day or an hour the student fixed before that the new
 * rule forbids is let go, or the two would contradict each other.
 */
export function withRule(
  x: Ruled & { pd?: string | null; pt?: string | null },
  rule: Rule,
  facts: (d: string) => DayFacts,
): { rl: string[]; pd?: null; pt?: null } {
  const rl = [...rulesOf(x).filter((r) => r.k !== rule.k), rule].map(ruleText),
    out: { rl: string[]; pd?: null; pt?: null } = { rl };
  const pd = x.pd && (rule.k === 'on' || rule.k === 'with' || !!barredBy({ rl }, facts(x.pd)));
  if (pd) out.pd = null;
  if (x.pt && (pd || rule.k === 'after')) out.pt = null;
  return out;
}
export const withoutRule = (x: Ruled, k: RuleKind): string[] | null => {
  const l = rulesOf(x)
    .filter((r) => r.k !== k)
    .map(ruleText);
  return l.length ? l : null;
};
