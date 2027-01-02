// Why a moved task left its old place and why it stands at the new one: as data, read from the plan and the stored day.
// The words are made on the screen (ui/moved.tsx). Nothing is said that the data doesn't hold.

import { baseOf, type Moved } from './day';
import { dayFacts, freeSpans, takenOn, type Now, type Plan, type Row } from './planner';
import { barredBy, earliest, ruleOf, ruleText, rulesOf, type Rule, type Ruled } from './taskrules';
import type { Task, Topic, World } from './types';

export type Left =
  | { id: 'rule'; rule: string }
  | { id: 'not-today' }
  | { id: 'day-off'; d: string }
  | { id: 'busy'; n: string; a: number }
  | { id: 'missed-day'; d: string }
  | { id: 'time-passed'; a: number }
  | { id: 'ran-over'; n: string }
  | { id: 'full'; d: string }
  | { id: 'taken'; n: string; a: number }
  | { id: 'outside'; a: number }
  | { id: 'replanned' };
export type Here =
  | { id: 'rule'; rule: string }
  | { id: 'chosen-day' | 'chosen-time' | 'repeats' | 'overdue' | 'next-problem' | 'again' | 'recall-due' | 'free-place' }
  | { id: 'due' | 'before-exam'; d: string; n?: string }
  | { id: 'next-in'; n: string }
  | { id: 'free-time'; a: number }
  | { id: 'after'; n: string }
  | { id: 'with'; n: string }
  | { id: 'earlier-full'; d: string }
  | { id: 'lighter'; d: string }
  | { id: 'no-room' | 'no-room-rule'; rule?: string };
export interface Why {
  left: Left[];
  here: Here[];
}

/** The stored item a plan key stands for. A recall, a revision or a problem has none: nothing can be ruled about it. */
export function itemAt(w: World, key: string): { kind: 'task' | 'learn'; item: Task | Topic } | null {
  const [kind, id] = baseOf(key).split(':');
  const item =
    kind === 'task' ? w.tasks.find((t) => t.id === id) : kind === 'top' ? w.tops.find((t) => t.id === id) : null;
  return item ? { kind: kind === 'task' ? 'task' : 'learn', item } : null;
}
/** Where it stands in the plan now: its first place that isn't done. */
export function rowAt(plan: Plan, key: string, d?: string): { d: string; r: Row } | null {
  const base = baseOf(key);
  for (const day of plan.days) {
    if (d && day.d !== d) continue;
    const r = day.rows.find((x) => x.type === 'session' && !x.done && baseOf(x.key) === base);
    if (r) return { d: day.d, r };
  }
  return null;
}
const minutesOn = (plan: Plan, d: string) =>
  plan.days
    .find((x) => x.d === d)
    ?.rows.filter((r) => r.type === 'session')
    .reduce((n, r) => n + r.b - r.a, 0) ?? 0;

/** The rule of the item that forbids the old place, if one does. */
function broke(w: World, x: Ruled, from: Moved['from'], today: string): Rule | null {
  const d = from.d < today ? today : from.d,
    day = barredBy(x, dayFacts(w, d, today));
  if (day) return day;
  const min = earliest(x, w.me.flip);
  return from.a != null && from.a < min ? ruleOf(x, 'after')! : null;
}

function leftOld(w: World, plan: Plan, now: Now, m: Moved, len: number): Left {
  const { d, a } = m.from,
    item = itemAt(w, m.key)?.item,
    rule = item && broke(w, item, m.from, now.today);
  if (rule) return { id: 'rule', rule: ruleText(rule) };
  if (m.why === 'off') return { id: 'not-today' };
  if (w.days.get(d)?.off) return { id: 'day-off', d };
  if (a != null) {
    const clash = takenOn(w, d).find((x) => x.a < a + len && x.b > a);
    if (clash) return { id: 'busy', n: clash.n, a };
  }
  if (d < now.today) return { id: 'missed-day', d };
  if (a != null) {
    // what stands, or stood, at that hour today: work that ran over, or work that was given the place
    const there = plan.days
      .find((x) => x.d === d)
      ?.rows.find((r) => r.type === 'session' && baseOf(r.key) !== baseOf(m.key) && r.a <= a && r.b > a);
    if (there && (there.done || there.running)) return { id: 'ran-over', n: there.n };
    if (there) return { id: 'taken', n: there.n, a };
    const free = freeSpans(w, d);
    if (!free.some(([p, q]) => a >= p && a < q)) return { id: 'outside', a };
    if (m.why === 'missed') return { id: 'time-passed', a };
  }
  if (plan.days.find((x) => x.d === d)?.full) return { id: 'full', d };
  return { id: 'replanned' };
}

/** Why it is wanted on a day at all. */
function cause(w: World, m: Moved, r: Row): Here | null {
  const sub = w.subs.find((s) => s.id === r.s)?.n,
    item = itemAt(w, m.key)?.item;
  switch (r.cause) {
    case 'rule': {
      const rule = item && (ruleOf(item, 'on') || ruleOf(item, 'before') || ruleOf(item, 'with'));
      return rule ? { id: 'rule', rule: ruleText(rule) } : null;
    }
    case 'pin':
      return { id: 'chosen-day' };
    case 'time':
      return { id: 'chosen-time' };
    case 'repeat':
      return { id: 'repeats' };
    case 'late':
      return { id: 'overdue' };
    case 'due':
      return r.by ? { id: 'due', d: r.by } : null;
    case 'exam':
    case 'tight':
    case 'lock':
    case 'today': {
      const e = w.dated.find((x) => x.k === 'exam' && x.d === r.by && x.s === r.s);
      return r.by ? { id: 'before-exam', d: r.by, n: e?.n } : null;
    }
    case 'recall':
      return { id: 'recall-due' };
    case 'again':
      return { id: 'again' };
    case 'problem':
      return { id: 'next-problem' };
    case 'part':
      return r.by ? { id: 'due', d: r.by } : sub ? { id: 'next-in', n: sub } : { id: 'free-place' };
    default:
      return sub ? { id: 'next-in', n: sub } : { id: 'free-place' };
  }
}

/** The reasons for one task, two or three of them: one for leaving, then what holds for the new place. */
export function whyMoved(w: World, plan: Plan, now: Now, m: Moved): Why {
  const at = rowAt(plan, m.key, m.to?.d) || rowAt(plan, m.key),
    len = at ? at.r.b - at.r.a : w.me.len,
    left = [leftOld(w, plan, now, m, len)];
  if (!at) {
    const item = itemAt(w, m.key)?.item,
      rule = item && rulesOf(item)[0];
    return { left, here: [rule ? { id: 'no-room-rule', rule: ruleText(rule) } : { id: 'no-room' }] };
  }
  const { d, r } = at,
    here: Here[] = [],
    item = itemAt(w, m.key)?.item;
  const why = cause(w, m, r);
  if (why) here.push(why);
  // why this day rather than an earlier one
  const start = m.from.d > now.today ? m.from.d : now.today;
  // a day the person chose, or a rule fixed, needs no account of the days before it
  const fixed = why?.id === 'chosen-day' || (why?.id === 'rule' && why.rule.startsWith('on:'));
  if (d > start && !fixed) {
    const before = plan.days.filter((x) => x.d >= start && x.d < d);
    const full = before.find((x) => x.full && !(item && barredBy(item, dayFacts(w, x.d, now.today))));
    if (full) here.push({ id: 'earlier-full', d: full.d });
    else if (minutesOn(plan, d) < minutesOn(plan, start)) here.push({ id: 'lighter', d });
  }
  const s = r.slot,
    slot: Here | null = !s
      ? null
      : s.id === 'rule'
        ? { id: 'rule', rule: `after:${item ? ruleOf(item, 'after')?.v : ''}` }
        : s.id === 'with'
          ? { id: 'with', n: s.n! }
          : s.id === 'after'
            ? { id: 'after', n: s.n! }
            : s.id === 'free'
              ? { id: 'free-time', a: r.a }
              : why?.id === 'chosen-time'
                ? null
                : { id: 'chosen-time' };
  // what a rule decided is always said
  if (slot && (slot.id === 'rule' || slot.id === 'with')) here.splice(1, 0, slot);
  else if (slot) here.push(slot);
  return { left, here: here.slice(0, 2) };
}
