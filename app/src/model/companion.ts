// What Cadence and the laptop companion say to each other, as data. No network and no storage here (data/companion.ts).

import { addDays, isDate } from './dates';
import { put } from './more';
import type { Lock, Row } from './planner';
import type { Step } from './steps';
import type { Change, Flat, Item, World } from './types';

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
  lockInfo: { n: string; d: string }[];
  /** the subjects those locks belong to: no message about another one while they hold */
  lockSubjects: string[];
  /** exams and deadlines of the next four days, and the first thing planned tomorrow: for what the laptop says first */
  due?: { n: string; d: string }[];
  tomorrow?: string;
  /** names only, so that the laptop can tell what a window is about. It goes to this computer and nowhere else */
  subjects: { n: string; sh: string; topics: string[]; source?: string }[];
  prefs: LaptopPrefs;
}
/** What the student answered to "What is this?", by site or by program. */
export interface LaptopRule {
  m: 'site' | 'app';
  v: string;
  as:
    | 'study'
    | 'task'
    | 'fun'
    | 'tools'
    | 'private'
    | 'ignore'
    | 'problems'
    | 'building'
    | 'research'
    | 'side'
    | 'system'
    | 'messages';
  subject?: string;
  task?: string;
}
/** Every answer there is, in the order shown: one for each kind the companion measures. */
export const ANSWERS: [LaptopRule['as'], string][] = [
  ['study', 'Study'],
  ['problems', 'Practice problems'],
  ['building', 'Building (my own project)'],
  ['research', 'Research or reading'],
  ['task', 'A task'],
  ['side', 'Side work'],
  ['system', 'Claude and system'],
  ['messages', 'Messages'],
  ['tools', 'Tools'],
  ['fun', 'Fun'],
  ['private', 'Private'],
  ['ignore', 'Ignore'],
];
const SINCE_111: LaptopRule['as'][] = ['problems', 'research', 'side', 'system'];
/** Whether the companion of this version ('' when none was heard) understands the answer. */
export const understands = (as: LaptopRule['as'], version: string) =>
  !SINCE_111.includes(as) || (!!version && !newer('1.1.1', version));
/** The Codeforces handle Cadence already knows: the one followed in the Briefing, else one a milestone is read from. */
export const knownHandle = (followed: string, miles: { ref?: string | null }[]) =>
  followed.trim() || miles.find((m) => m.ref?.startsWith('cf:') && m.ref.length > 3)?.ref!.slice(3) || '';

/** Set in Cadence, on any device, and obeyed by the laptop. A field that was never set leaves the laptop's own. */
export interface LaptopPrefs {
  rules: LaptopRule[];
  /** "18:15-19:15" */
  quiet?: string[];
  /** minutes away before the message, and before the stop */
  nudge?: number;
  stop?: number;
  /** no message and no automatic start or stop until then (ms) */
  pauseUntil?: number;
}
export const ruleId = (m: string, v: string) => `lrule-${m}-${v}`;
export function laptopPrefs(setup: Record<string, Item> = {}): LaptopPrefs {
  const l = Object.values(setup).filter((x) => !x.del),
    s = l.find((x) => x.k === 'lset'),
    out: LaptopPrefs = {
      rules: l
        .filter((x) => x.k === 'lrule' && typeof x.v === 'string')
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((x) => ({
          m: x.m === 'app' ? 'app' : 'site',
          v: String(x.v),
          as: String(x.as) as LaptopRule['as'],
          subject: x.subject ? String(x.subject) : undefined,
          task: x.task ? String(x.task) : undefined,
        })),
    };
  if (Array.isArray(s?.q)) out.quiet = s.q.map(String);
  if (Number(s?.nu) > 0) out.nudge = Number(s!.nu);
  if (Number(s?.st) > 0) out.stop = Number(s!.st);
  if (Number(s?.pu) > 0) out.pauseUntil = Number(s!.pu);
  return out;
}
/** One stretch of the day: "minute|minutes|kind|off plan|task or subject". */
export interface Stretch {
  a: number;
  m: number;
  kind: string;
  off: boolean;
  label: string;
}
export const stretches = (l?: unknown): Stretch[] =>
  (Array.isArray(l) ? l : []).flatMap((x) => {
    const [a, m, kind, off, ...label] = String(x).split('|');
    return kind && Number(m) > 0
      ? [{ a: Number(a), m: Number(m), kind, off: off === '1', label: label.join('|') }]
      : [];
  });
/** "site:example.org|12" pairs, as what can be asked about. */
export const unknownOf = (l: [string, number][], rules: LaptopRule[]) =>
  l.flatMap(([n, min]) => {
    const i = n.indexOf(':'),
      m = n.slice(0, i) as 'site' | 'app',
      v = n.slice(i + 1);
    return (m === 'site' || m === 'app') && v && !rules.some((r) => r.m === m && r.v === v) ? [{ m, v, min }] : [];
  });
/** Whether the companion of this version can be talked to (the panel's messages, "Tell me", breaks). */
export const talks = (version: string) => !!version && !newer('1.2.0', version);
/** One message of the companion, or one line of the student's. */
export interface Bubble {
  id: string;
  at: number;
  who: 'me' | 'buddy';
  kind: string;
  text: string;
  /** what "Back to it" and "Start" open, when there is something */
  url: string;
  answered: string | null;
  choices: { id: string; label: string }[];
}
/** Whether version `a` is later than `b`. */
export function newer(a: string, b: string) {
  const x = a.trim().split('.').map(Number),
    y = b.trim().split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
export type Command = { id: string } & (
  | { type: 'start'; key: string }
  | { type: 'stop'; key: string; since: number; until: number; why?: 'asked' }
  /** `word`: the student said so, which is a tick and never "shown" */
  | { type: 'step'; key: string; step: string; name: string; word?: boolean }
  /** the answer to "Time is up", given on the laptop */
  | { type: 'end'; key: string; since: number; how: 'done' | 'more' | 'stop' }
  | { type: 'pause'; until: number }
  | { type: 'teach'; rule: LaptopRule }
  | { type: 'answered'; key: string; step: string }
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
  unknown?: Record<string, number>;
  timeline?: string[];
}

export function wirePlan(
  w: World,
  today: string,
  rows: Row[],
  steps: (r: Row) => Step[],
  clock: { key: string; since: number; planned: number } | null,
  locks: Lock[] = [],
  prefs: LaptopPrefs = { rules: [] },
  tomorrow = '',
): WirePlan {
  const until = addDays(today, 4),
    near = (d?: string | null) => !!d && d >= today && d <= until;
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
    lockInfo: locks.filter((l) => !l.ready).map((l) => ({ n: l.n, d: l.d })),
    lockSubjects: locks
      .filter((l) => !l.ready)
      .flatMap((l) => w.subs.find((s) => s.id === [...w.dated, ...w.tasks].find((e) => e.id === l.id)?.s)?.n || []),
    subjects: w.subs
      .filter((s) => !s.off)
      .map((s) => ({
        n: s.n,
        sh: s.sh,
        topics: w.tops
          .filter((t) => t.s === s.id && !t.d)
          .slice(0, 40)
          .map((t) => t.n),
        source: s.src || undefined,
      })),
    prefs,
    due: [...w.dated.filter((e) => near(e.d)), ...w.tasks.filter((t) => !t.d && !t.own && near(t.due))]
      .map((e) => ({ n: e.n, d: String('due' in e && e.due ? e.due : e.d) }))
      .sort((a, b) => a.d.localeCompare(b.d))
      .slice(0, 6),
    tomorrow: tomorrow || undefined,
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
    tl: (x.timeline || []).map((s) => String(s).slice(0, 90)).slice(0, 60),
    un: pairs(x.unknown, 8),
  };
  if (had && Object.entries(f).every(([k, v]) => JSON.stringify(had[k] ?? null) === JSON.stringify(v))) return null;
  // when it was measured, so that a phone can say how old it is. Written only when something changed
  return put('scr', `scr-${x.date}`, x.date, { ...f, at: Date.now() });
}
