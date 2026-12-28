// What changed in the plan, and who did it: Cadence itself, the student, their AI, or another device. One list, each with its way back.
// This device remembers what it showed at the last look, so that a change from elsewhere can be named.

import { computed, effect, signal } from '@preact/signals';
import { lookOf, noted, whatChanged } from '../model/parts/changes';
import { reported } from '../model/parts/small';
import type { Buckets, Change } from '../model/types';
import { state } from './account';
import { read, write } from './local';
import { apply } from './merge';
import { moved } from './plan';
import { parts, run } from './parts';
import { buckets, change, GUEST, hasPlan, heard, history, newId, ready, tick, today, uid, undo } from './store';

interface Look {
  at: number;
  /** the plan as it was shown then. Without an account there is no other device, so nothing is kept. */
  b?: Buckets;
}
const seen = signal<Look | null>(null);
let whose = '',
  timer = 0;
const save = () => {
  clearTimeout(timer);
  const who = uid.value;
  timer = window.setTimeout(() => void (who === uid.value && seen.value && write(who + ':seen', seen.value)), 400);
};
/** The list was read: from here on only what comes later is new. */
export function looked() {
  seen.value = { at: Date.now(), ...(uid.value === GUEST ? {} : { b: lookOf(buckets.value) }) };
  save();
}
effect(() => {
  const who = uid.value;
  if (!ready.value || !hasPlan.value) return;
  if (whose !== who) {
    whose = who;
    seen.value = null;
    void read<Look>(who + ':seen').then((x) => {
      if (uid.value === who) seen.value = x || { at: 0 };
    });
    return;
  }
  // the first time there is nothing to compare with: begin once the account's plan is here
  const x = seen.value;
  if (x && (!x.at || (who !== GUEST && !x.b)) && (who === GUEST || state.value === 'synced')) queueMicrotask(looked);
});
heard.add((changes, at) => {
  const x = seen.value;
  if (!x?.b) return;
  const own = changes.filter((c) => x.b![c.b] && (x.b![c.b][c.id] || c.f.k));
  if (!own.length) return;
  seen.value = { ...x, b: apply(x.b, own, at) };
  save();
});

const PAST: [RegExp, string][] = [
  [/^Add\b/, 'Added'],
  [/^Update\b/, 'Updated'],
  [/^Move\b/, 'Moved'],
  [/^Remove\b/, 'Removed'],
  [/^Tick off\b/, 'Ticked off'],
  [/^Change\b/, 'Changed'],
];
/** What it only wrote down, where it can be read and removed by itself. */
const QUIET = /^(Show on Today|New finding|Write the|Screen time|Answer the doubt)/;
/** What the student's AI changed. Each of its changes is kept on its own, so that one can be taken back and the rest stay. */
export function fromAI(ops: { say: string; changes: Change[] }[], label: string, lost: string[] = []) {
  const at = Date.now(),
    out: Change[] = [];
  let b = buckets.value;
  for (const x of ops) {
    const said = PAST.reduce((s, [a, z]) => s.replace(a, z), x.say),
      l = QUIET.test(x.say) ? x.changes : noted(b, x.changes, { n: said, by: 'ai', at, d: today.value, id: newId('c') }); // prettier-ignore
    out.push(...l);
    b = apply(b, l, at);
  }
  for (const n of lost) out.push(reported(newId('h'), n, today.value));
  return change(out, label);
}

export type Who = 'cadence' | 'you' | 'ai' | 'device';
export interface Changed {
  id: string;
  /** in ms. Null: only that it was since the last look is known. */
  at: number | null;
  who: Who;
  n: string;
  why: string;
  m: number | null;
  undone: boolean;
  fresh: boolean;
  /** takes it back, or does it again. Null when that is no longer possible. */
  flip: (() => void) | null;
  /** it moved by itself to this day: there is nothing to take back, but it can be brought to today */
  to?: string;
}
const parsed = computed(() => {
  const x = seen.value;
  return whatChanged(x?.b || null, buckets.value, parts.value, x?.at || Date.now(), today.value, tick.value);
});
/** Everything that changed, the newest first. */
export const changes = computed((): Changed[] => {
  const w = parsed.value,
    since = seen.value?.at || Infinity,
    told = new Set(parts.value.autos.map((x) => x.id)),
    line = (fresh: boolean) => (x: (typeof w.fresh)[number]): Changed => ({
      id: x.id, at: x.at, who: x.by, n: x.n, why: x.why, m: x.m, undone: x.undone, fresh, flip: x.can ? () => void run(x.do) : null,
    }); // prettier-ignore
  const own = history.value
    .filter((x) => x.label && !/^(Undone$|Taken back: |Done again: )/.test(x.label) && !x.back.some((c) => told.has(c.id)))
    .map((x): Changed => ({
      id: x.id, at: x.at, who: 'you', n: x.label, why: '', m: null, undone: !!x.undone, fresh: x.at > since, flip: x.undone ? null : () => undo(x.id),
    })); // prettier-ignore
  const slid = moved.value.map((x): Changed => ({ id: 'to:' + x.key, at: null, who: 'cadence', n: x.n, why: x.why === 'off' ? 'You put it off.' : x.from.d < today.value ? 'It wasn’t done on its day.' : x.why === 'pushed' ? 'What comes before it takes longer.' : 'Its time went by.', m: null, undone: false, fresh: true, flip: null, to: x.to?.d })); // prettier-ignore
  return [
    ...slid,
    ...[...w.fresh.map(line(true)), ...w.older.map(line(false)), ...own].sort(
      (a, b) => (b.at ?? 9e15) - (a.at ?? 9e15),
    ),
  ];
});
