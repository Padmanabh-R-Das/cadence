// What changed without the student: by Cadence itself, or on another device. Each line says it in plain words, and each can
// be taken back. Taking back restores exactly the fields that were changed, and only where nobody changed them since.

import { near } from '../dates';
import type { Buckets, Change, Flat, Item } from '../types';
import { act, count, logOf, nothing, type Act } from './shared';
import type { Auto, Parts } from './types';

const same = (a: Flat, b: Flat) =>
  a === b ||
  (a == null && b == null) ||
  (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]));
/** One field: bucket, id, field, value before, value after. The field "+" says that the item was new. */
type Row = [string, string, string, Flat, Flat];

/** The fields a list of changes really alters, with their old values. */
export function rowsOf(before: Buckets, changes: Change[]): Row[] {
  const out: Row[] = [];
  for (const c of changes) {
    const old = before[c.b]?.[c.id];
    if (!old || old.del) out.push([c.b, c.id, '+', null, null]);
    for (const [k, v] of Object.entries(c.f))
      if (k !== 'u' && !same(old?.[k], v)) out.push([c.b, c.id, k, old?.[k] ?? null, v ?? null]);
  }
  return out;
}
/**
 * The record of something Cadence did by itself. Put it into the same change([...]) call as the changes it describes.
 * "m" is how many minutes of work it added (or took away). Leave it out when that isn't known.
 */
export function noted(
  before: Buckets,
  changes: Change[],
  x: { n: string; why?: string; m?: number; at: number; d: string; id: string; by?: 'ai' },
): Change[] {
  const rows = rowsOf(before, changes);
  if (!rows.length) return [];
  return [
    ...changes,
    {
      b: logOf(x.d),
      id: x.id,
      f: {
        k: 'chg',
        d: x.d,
        at: x.at,
        n: x.n.slice(0, 200),
        why: x.why?.slice(0, 200) || null,
        m: x.m ?? null,
        by: x.by || null,
        bk: rows.map((r) => JSON.stringify(r)),
      },
    },
  ];
}
const read = (l: string[]): Row[] =>
  l.flatMap((x) => {
    try {
      const r = JSON.parse(x);
      return Array.isArray(r) &&
        r.length === 5 &&
        typeof r[0] === 'string' &&
        typeof r[1] === 'string' &&
        typeof r[2] === 'string'
        ? [r as Row]
        : [];
    } catch {
      return [];
    }
  });

/** Sets each field to one of its two values, where the other one still stands. */
function swap(rows: Row[], now: Buckets, back: boolean): { changes: Change[]; kept: number } {
  const by = new Map<string, Row[]>();
  for (const r of rows) by.set(r[0] + '\n' + r[1], [...(by.get(r[0] + '\n' + r[1]) || []), r]);
  const changes: Change[] = [];
  let kept = 0;
  for (const l of by.values()) {
    const [b, id] = l[0],
      item = now[b]?.[id],
      fields = l.filter((r) => r[2] !== '+'),
      created = l.length !== fields.length,
      holds = (r: Row) => same(item?.[r[2]], back ? r[4] : r[3]);
    if (!item) {
      kept++;
      continue;
    }
    if (created) {
      // something new goes as a whole, or stays as a whole when it was changed since
      if (back ? !item.del && fields.every(holds) : !!item.del) changes.push({ b, id, f: { del: back ? 1 : null } });
      else kept++;
      continue;
    }
    if (item.del && !fields.some((r) => r[2] === 'del')) {
      kept++;
      continue;
    }
    const f = Object.fromEntries(fields.filter(holds).map((r) => [r[2], back ? r[3] : r[4]]));
    kept += fields.length - Object.keys(f).length;
    if (Object.keys(f).length) changes.push({ b, id, f });
  }
  return { changes, kept };
}
const outcome = (n: string, x: { changes: Change[]; kept: number }) =>
  x.kept ? `Taken back: ${n}. What you changed since stays as it is.` : `Taken back: ${n}`;

export interface ChangeLine {
  id: string;
  /** when it happened, in ms. Null for another device: only that it was since the last look is known. */
  at: number | null;
  by: 'cadence' | 'device' | 'ai';
  n: string;
  why: string;
  /** minutes of work it added or took away. Null: not known. */
  m: number | null;
  undone: boolean;
  /** can still be taken back, at least in part */
  can: boolean;
  do: Act;
}
const autoLine = (x: Auto, now: Buckets, ms: number): ChangeLine => {
  const back = !x.ub,
    r = swap(read(x.bk), now, back),
    mark: Change = { b: logOf(x.d), id: x.id, f: { ub: back ? ms : null } };
  return {
    id: x.id,
    at: x.at,
    by: x.by === 'ai' ? 'ai' : 'cadence',
    n: x.n,
    why: x.why || '',
    m: x.m ?? null,
    undone: !!x.ub,
    can: r.changes.length > 0,
    do: r.changes.length ? act([...r.changes, mark], back ? outcome(x.n, r) : `Done again: ${x.n}`) : nothing,
  };
};

// ── another device ───────────────────────────────────────────────────────
/** What the student saw last on this device. Days and practice are left out: they fill up by the student's own work. */
const WATCHED = ['setup', 'study', 'tasks', 'events'];
export const lookOf = (b: Buckets): Buckets => Object.fromEntries(WATCHED.map((k) => [k, b[k] || {}]));

/** Fields that Cadence moves along by itself while the student works. They are never worth a line. */
const QUIET = new Set([
  'u',
  'x',
  'r',
  'rn',
  'o',
  'c',
  'at',
  'v',
  'fs',
  'ms',
  'et',
  'sg',
  'pv',
  'st',
  'pf',
  'fd',
  'ld',
  'sure',
  'lw',
  'qs',
  'rv',
  'theme',
  'sky',
  'look',
  'quiet',
  'sh',
  'k',
  'ok',
]);
const NAMES: Record<string, string> = {
  sub: 'the subject',
  top: 'the topic',
  task: 'the task',
  exam: '',
  contest: '',
  event: '',
  busy: '',
  goal: 'the goal',
  mile: 'the milestone',
  phase: 'the phase',
  rung: 'the step',
  ladder: 'the ladder',
  area: 'the area',
  you: '',
  doubt: 'the doubt',
  thought: 'the note',
};
const nameOf = (x: Item) => {
  const kind = NAMES[x.k] ?? '',
    n = String(x.n || 'something');
  return kind ? `${kind} ${n}` : n;
};
function sentence(a: Item | undefined, b: Item, keys: string[], today: string): string {
  const day = (x: Flat) => (typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) ? near(x, today) : 'no day'),
    n = nameOf(b);
  if (!a || a.del)
    return `Added ${n}${typeof b.d === 'string' && b.k !== 'doubt' && b.k !== 'thought' ? `, ${day(b.d)}` : b.due ? `, due ${day(b.due)}` : ''}`;
  if (b.del) return `Removed ${nameOf(a)}`;
  if (b.k === 'me')
    return keys.some((k) => ['cap', 'capOff', 'len', 'win', 'winOff', 'offDays'].includes(k))
      ? 'Your study times changed'
      : keys.includes('practice') || keys.includes('nocode')
        ? 'Coding practice changed'
        : 'Your settings changed';
  if (b.k === 'doubt' && keys.includes('h') && b.h) return `Your AI answered ${n}`;
  if (keys.includes('n')) return `Renamed ${nameOf(a)} to ${b.n}`;
  const has = (k: string) => keys.includes(k);
  if (b.k === 'top' || b.k === 'task') {
    if (has('d')) return b.d ? `Finished ${n}` : `Opened ${n} again`;
    if (has('due')) return `${b.n}: due ${day(b.due)} instead of ${day(a.due)}`;
    if (has('pd')) return b.pd ? `Put ${n} on ${day(b.pd)}` : `Let Cadence choose the day for ${n}`;
    if (has('m')) return `${b.n} takes ${b.k === 'top' ? count(Number(b.m) || 1, 'session') : `${b.m}\u00a0min`} now`;
  }
  if (has('d') && a.d && b.d) return `${b.n} moved from ${day(a.d)} to ${day(b.d)}`;
  if (has('st') && ['exam', 'event', 'contest'].includes(b.k))
    return b.st === 'skip' ? `Skipped ${n}` : `${n} is in the plan again`;
  if (has('off')) return b.off ? `Paused ${n}` : `Continued ${n}`;
  return `Changed ${n}`;
}
/** Everything that differs from what the student saw last, one line for each thing. */
export function fromElsewhere(seen: Buckets, now: Buckets, today: string): ChangeLine[] {
  const out: (ChangeLine & { u: number })[] = [];
  for (const b of WATCHED)
    for (const x of Object.values(now[b] || {})) {
      const a = seen[b]?.[x.id];
      if (!a && (x.del || !x.k)) continue;
      if (a?.del && x.del) continue;
      const keys = [...new Set([...Object.keys(a || {}), ...Object.keys(x)])].filter(
          (k) => k !== 'id' && k !== 'u' && !same(a?.[k], x[k]),
        ),
        loud = keys.filter((k) => !QUIET.has(k) || (k === 'st' && x.k !== 'top'));
      if (!loud.length || ['track', 'repo'].includes(x.k)) continue;
      const rows: Row[] = keys.map((k) => [b, x.id, k, a?.[k] ?? null, x[k] ?? null]);
      if (!a || (a.del && !x.del)) rows.unshift([b, x.id, '+', null, null]);
      const n = sentence(a, x, loud, today),
        r = swap(rows, now, true);
      out.push({
        id: `${b}:${x.id}`,
        at: null,
        by: 'device',
        n,
        why: 'Changed on another device',
        m: null,
        undone: false,
        can: r.changes.length > 0,
        do: r.changes.length ? act(r.changes, outcome(n, r)) : nothing,
        u: x.u || 0,
      });
    }
  // a subject that came or went with its topics is one line, not thirty
  const subs = new Set(
      out
        .filter((x) => x.id.startsWith('study:') && /^(Added|Removed) the subject/.test(x.n))
        .map((x) => x.id.slice(6)),
    ),
    part = (x: ChangeLine) => {
      const t = x.id.startsWith('study:') ? now.study?.[x.id.slice(6)] : undefined;
      return t?.k === 'top' && subs.has(String(t.s)) ? String(t.s) : '';
    };
  const lines = out.filter((x) => !part(x));
  for (const x of lines) {
    const own = out.filter((y) => x.id === 'study:' + part(y));
    if (own.length) x.do = act([...x.do.changes, ...own.flatMap((y) => y.do.changes)], x.do.say);
  }
  return lines.sort((a, b) => b.u - a.u || (a.id < b.id ? -1 : 1)).map(({ u: _, ...x }) => (void _, x));
}

export interface Changes {
  /** new since the last look */
  fresh: ChangeLine[];
  /** what Cadence did in the last 21 days, already seen */
  older: ChangeLine[];
  /** one line for Today. Empty when nothing changed. */
  say: string;
}
/**
 * What changed since the student last looked. "seen" is what this device showed then: keep lookOf(buckets) when the list
 * is opened, and add the student's own changes to it as they make them. "since" is the moment of that look, in ms.
 */
export function whatChanged(
  seen: Buckets | null,
  now: Buckets,
  parts: Parts,
  since: number,
  today: string,
  ms: number,
): Changes {
  const autos = parts.autos.filter((x) => x.at > ms - 21 * 864e5),
    told = new Set(autos.filter((x) => x.at > since).flatMap((x) => read(x.bk).map((r) => `${r[0]}:${r[1]}`)));
  const fresh = [
    ...autos.filter((x) => x.at > since).map((x) => autoLine(x, now, ms)),
    // what Cadence did on the other device is said once, with its own reason
    ...(seen ? fromElsewhere(seen, now, today).filter((x) => !told.has(x.id)) : []),
  ];
  return {
    fresh,
    older: autos
      .filter((x) => x.at <= since)
      .slice(0, 30)
      .map((x) => autoLine(x, now, ms)),
    say: !fresh.length
      ? ''
      : fresh.length === 1
        ? `${fresh[0].n}.`
        : `${count(fresh.length, 'thing')} changed since you last looked.`,
  };
}
