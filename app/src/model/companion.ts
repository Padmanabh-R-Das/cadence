// What Cadence and the laptop companion say to each other, as data. No network and no storage here (data/companion.ts).

import { isDate } from './dates';
import { put } from './more';
import type { Lock, Row } from './planner';
import type { Step } from './steps';
import type { Change, Flat, World } from './types';

export interface WireRow {
  key: string;
  title: string;
  subject?: string;
  kind?: string;
  /** minutes of the day it is planned for, and how long */
  a: number;
  minutes: number;
  done?: boolean;
  /** the task's link, and what the subject is studied from: how the companion knows the work when it sees it */
  url?: string;
  source?: string;
  note?: string;
  steps: { id: string; n: string; done: boolean }[];
}
export interface WirePlan {
  v: 1;
  today: string;
  flip: string;
  clock: { key: string; since: number; planned: number } | null;
  rows: WireRow[];
  practice: { id: string; title: string }[];
  /** what is in its last days and not "Ready": the extension closes pages only then */
  locks: string[];
}
export type Command = { id: string } & (
  | { type: 'start'; key: string }
  | { type: 'stop'; key: string; since: number; until: number }
  | { type: 'step'; key: string; step: string; name: string }
  | { type: 'confirm'; key: string; step: string; name: string; evidence: string }
  | { type: 'solved'; problem: string; title: string; alone: boolean }
  | { type: 'screen'; day: ScreenDay }
);
export interface ScreenDay {
  date: string;
  minutes: number;
  by_kind?: Record<string, number>;
  by_subject?: Record<string, number>;
  by_site?: Record<string, number>;
  by_task?: Record<string, number>;
  by_app?: Record<string, number>;
  by_file?: Record<string, number>;
  drift?: number;
  best?: number;
  hops?: number;
  noticed?: string[];
}

export function wirePlan(
  w: World,
  today: string,
  rows: Row[],
  steps: (r: Row) => Step[],
  clock: { key: string; since: number; planned: number } | null,
  locks: Lock[] = [],
): WirePlan {
  const out: WireRow[] = rows
    .filter((r) => r.type === 'session' && !r.sat)
    .slice(0, 30)
    .map((r) => {
      const task = r.kind === 'task' ? w.tasks.find((t) => t.id === r.ref?.[0]) : undefined,
        topic = w.tops.find((t) => t.id === r.ref?.[0]),
        sub = w.subs.find((s) => s.id === r.s),
        source = String(topic?.src || sub?.src || '');
      return {
        key: r.key,
        title: r.n,
        subject: sub?.n,
        kind: r.kind,
        a: r.a,
        minutes: r.b - r.a,
        done: r.done || undefined,
        url: r.url || task?.url || undefined,
        source: source || undefined,
        note: (task?.note as string) || undefined,
        // a finished row needs no evidence
        steps: r.done ? [] : steps(r).map((s) => ({ id: s.id, n: s.n, done: s.st > 0 })),
      };
    });
  return {
    v: 1,
    today,
    flip: w.me.flip,
    clock: clock && { key: clock.key, since: clock.since, planned: clock.planned },
    rows: out,
    practice: [...w.probs.values()]
      .filter((p) => p.nx && p.nx <= today)
      .slice(0, 20)
      .map((p) => ({ id: p.id, title: String(p.n2 || p.id) })),
    locks: locks.filter((l) => !l.ready).map((l) => l.n),
  };
}

/** Minutes to keep when the laptop stops a session: up to the moment the work was left, never more than the clock ran. */
export const keptMinutes = (since: number, until: number, ran: number) =>
  Math.max(0, Math.min(ran, Math.floor((until - since) / 6e4)));

const pairs = (m?: Record<string, number>, n = 12) =>
  Object.entries(m || {})
    .filter(([k, v]) => k.trim() && Number(v) >= 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, v]) => `${k.replace(/\|/g, ' ').slice(0, 60)}|${Math.min(1440, Math.round(v))}`);

/**
 * One day of screen time as the Log keeps it. Null when it says nothing or is what is already there, so that the same
 * numbers sent again write nothing.
 */
export function screenChange(x: ScreenDay, had?: Record<string, unknown>): Change | null {
  if (!x || !isDate(x.date) || !(x.minutes >= 1)) return null;
  const f: Record<string, Flat> = {
    m: Math.min(1440, Math.round(x.minutes)),
    ki: pairs(x.by_kind),
    su: pairs(x.by_subject),
    si: pairs(x.by_site),
    ta: pairs(x.by_task),
    ap: pairs(x.by_app),
    fi: pairs(x.by_file),
    dr: Math.round(x.drift || 0) || null,
    best: Math.round(x.best || 0) || null,
    hops: Math.round(x.hops || 0) || null,
    f: (x.noticed || []).map((s) => String(s).slice(0, 220)).slice(0, 6),
  };
  if (had && Object.entries(f).every(([k, v]) => JSON.stringify(had[k] ?? null) === JSON.stringify(v))) return null;
  return put('scr', `scr-${x.date}`, x.date, f);
}
