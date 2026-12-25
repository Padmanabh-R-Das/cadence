// What a student does with subjects and topics by hand: units, the order, saying what is known already, marks of papers,
// and courses beside the degree that run at the student's own pace. What the work itself shows is in show.ts.

import { addDays, gap, isDate, long } from '../dates';
import { makePlan, type Now } from '../planner';
import { FORGET, stateOf, type Known, type Proved, type State } from '../show';
import type { Change, Flat, Topic, World } from '../types';
import { act, count, logOf, nothing, words, type Act } from './shared';

const study = (id: string, f: Record<string, Flat>): Change => ({ b: 'study', id, f });
export const topicsIn = (w: World, s: string) => w.tops.filter((t) => t.s === s) as Known[];

// ── units ────────────────────────────────────────────────────────────────
export interface Unit {
  n: string | null;
  l: Known[];
}
/** The topics in their order, with a heading wherever the unit changes. */
export function unitsOf(tops: Known[]): Unit[] {
  const out: Unit[] = [];
  for (const t of tops) {
    const n = t.un || null,
      last = out[out.length - 1];
    if (last && last.n === n) last.l.push(t);
    else out.push({ n, l: [t] });
  }
  return out;
}
export interface NewTopic {
  u: string | null;
  n: string;
  m: number;
  /** the lines of an official syllabus inside it */
  in?: string[];
}
const HEAD = /^[\s•*\-–#]*(unit|module|chapter|section|part|block)\s*[-–.:]?\s*(\d+|[IVX]+)\b\s*[-–:.)]*\s*(.*)$/i;
/** Reads a pasted syllabus and keeps its units. `read` turns plain lines into topics. */
export function readUnits(text: string, read: (x: string) => [string, number][]): NewTopic[] {
  const parts: { u: string | null; name: string; body: string[] }[] = [{ u: null, name: '', body: [] }];
  for (const raw of text.split('\n')) {
    const m = raw.trim().match(HEAD);
    if (!m) {
      parts[parts.length - 1].body.push(raw);
      continue;
    }
    const label = `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2].toUpperCase()}`,
      rest = m[3].replace(/[([]?\b\d+\s*(hours?|hrs?|lectures?|periods?|marks?|%)\b\.?[)\]]?/gi, '').trim(),
      cut = rest.match(/^([^:,;]{3,70}):\s*(\S.*)$/),
      several = /[,;]/.test(cut ? cut[2] : rest);
    parts.push({
      u: cut ? `${label}: ${cut[1].trim()}` : label,
      name: cut || several ? '' : rest,
      body: cut ? [cut[2]] : several ? [rest] : [],
    });
  }
  const out: NewTopic[] = [];
  for (const p of parts) {
    const l = read(p.body.join('\n'));
    // "Unit 2: Trees" with nothing under it is a topic itself, and with lines under it a heading
    if (!l.length && p.name) out.push({ u: p.u, n: p.name.slice(0, 90), m: 1 });
    else out.push(...l.map(([n, m]) => ({ u: p.name && p.u ? `${p.u}: ${p.name}`.slice(0, 80) : p.u, n, m })));
  }
  return out.slice(0, 120);
}
export const topicRows = (s: string, l: NewTopic[], from: number, id: () => string): Change[] =>
  l.map((t, i) => study(id(), { k: 'top', s, n: t.n, m: t.m, o: from + i, un: t.u, ...(t.in ? { in: t.in } : {}) }));

// ── what is known already ────────────────────────────────────────────────
const WORD: Record<1 | 2 | 3, number> = { 1: 20, 2: 35, 3: 55 };
/** The day a topic that was studied before Cadence comes back: two a day, so that saying it never makes a flood. */
function nextFree(w: World, today: string) {
  const used = new Map<string, number>();
  for (const t of w.tops) if (t.rn && t.rn > today) used.set(t.rn, (used.get(t.rn) || 0) + 1);
  return () => {
    let d = addDays(today, 1);
    while ((used.get(d) || 0) >= 2) d = addDays(d, 1);
    used.set(d, (used.get(d) || 0) + 1);
    return d;
  };
}
/** "I know this already." It counts as the student's word, and a short check comes back for it. */
export function markKnown(w: World, ids: string[], st: 1 | 2 | 3, today: string): Act {
  const back = nextFree(w, today),
    was = addDays(today, -7),
    l = w.tops.filter((t) => ids.includes(t.id));
  const changes = l
    .filter((t) => stateOf(t as Known) !== st || !t.d)
    .map((t) => {
      const k = t as Known;
      return study(t.id, {
        ...FORGET,
        st,
        pf: 0,
        d: t.d || was,
        x: t.m || 1,
        fd: k.fd || was,
        ld: k.ld || was,
        sure: WORD[st],
        r: st - 1,
        rn: back(),
        pd: null,
        pt: null,
      });
    });
  if (!changes.length) return nothing;
  const how = { 1: 'Studied', 2: 'Practised', 3: 'You can do it alone' }[st];
  return act(
    changes,
    l.length === 1
      ? `${how}, on your word: ${l[0].n}`
      : `${count(changes.length, 'topic')} kept as known, on your word`,
  );
}
/** All topics up to this one that aren't started yet, itself included. */
export const upTo = (w: World, t: Topic) => {
  const l = topicsIn(w, t.s),
    at = l.findIndex((x) => x.id === t.id);
  return l
    .slice(0, at + 1)
    .filter((x) => stateOf(x) === 0 || !x.d)
    .map((x) => x.id);
};
/** "Not learnt after all": it goes back into the plan as new. */
export function markNew(w: World, ids: string[]): Act {
  const l = w.tops.filter((t) => ids.includes(t.id) && stateOf(t as Known));
  return l.length
    ? act(
        l.map((t) => study(t.id, { ...FORGET, d: null, x: null, r: null, rn: null })),
        l.length === 1 ? `Not learnt yet: ${l[0].n}` : `${count(l.length, 'topic')} back to not started`,
      )
    : nothing;
}
/** Sets several subjects at once: for each, how many of its first topics are studied. One change for the student in mid-semester. */
export function setFar(w: World, far: Record<string, number>, today: string): Act {
  const on: string[] = [],
    off: string[] = [];
  for (const [s, n] of Object.entries(far))
    topicsIn(w, s).forEach((t, i) => (i < n ? !t.d && on.push(t.id) : stateOf(t) && !t.pf && off.push(t.id)));
  const l = [...markKnown(w, on, 1, today).changes, ...markNew(w, off).changes];
  return l.length ? act(l, 'Your plan now starts from where you are') : nothing;
}

// ── order ────────────────────────────────────────────────────────────────
/** Puts a topic at this place, counted from 0. It joins the unit it lands in. */
export function placeTopic(w: World, id: string, to: number): Act {
  const t = w.tops.find((x) => x.id === id) as Known | undefined;
  if (!t) return nothing;
  const l = topicsIn(w, t.s),
    from = l.indexOf(t),
    at = Math.max(0, Math.min(l.length - 1, to));
  if (from === at) return nothing;
  const rest = l.filter((x) => x !== t),
    near = [rest[at - 1], rest[at]].filter(Boolean),
    u = near.some((x) => (x.un || null) === (t.un || null)) ? t.un || null : near[0]?.un || null;
  rest.splice(at, 0, t);
  return act(
    rest.flatMap((x, i) =>
      x === t
        ? [study(x.id, { o: i, ...(u !== (t.un || null) ? { un: u } : {}) })]
        : x.o !== i
          ? [study(x.id, { o: i })]
          : [],
    ),
    `Moved ${at < from ? 'up' : 'down'}: ${t.n}`,
  );
}

// ── marks of written papers ──────────────────────────────────────────────
export interface Paper {
  id: string;
  n: string;
  d: string;
  got: number;
  of: number;
}
export const papersOf = (w: World, s: string): Paper[] =>
  (w.did as Proved[])
    .flatMap((x) => {
      const m = x.t === 'paper' && x.s === s && /^(\d+(?:\.\d+)?)\/(\d+)$/.exec(x.mk || '');
      return m ? [{ id: x.id, n: x.n, d: x.d, got: Number(m[1]), of: Number(m[2]) }] : [];
    })
    .sort((a, b) => b.d.localeCompare(a.d));
/** Marks of a paper written in class or at home. They stand on the day it was written. */
export function addMarks(x: { s: string; n: string; d: string; got: number; of: number }, id: string): Act {
  if (!isDate(x.d) || !(x.of > 0) || !(x.got >= 0) || x.got > x.of || x.of > 1000) return nothing;
  const n = words(x.n, 90) || 'Paper',
    of = Math.round(x.of);
  return act(
    [
      {
        b: logOf(x.d),
        id: `${x.d}:mark:${id}`,
        f: {
          k: 'did',
          d: x.d,
          key: `mark:${id}`,
          n,
          s: x.s,
          m: 0,
          a: '12:00',
          t: 'paper',
          mk: `${Math.round(x.got * 10) / 10}/${of}`,
        },
      },
    ],
    `${n}: ${Math.round(x.got * 10) / 10} of ${of}`,
  );
}

// ── courses at the student's own pace ────────────────────────────────────
export interface Course {
  /** sessions and minutes that are left */
  left: number;
  need: number;
  /** minutes a week the plan gives it, on the way to its end */
  week: number;
  /** the day the last topic is learnt, or null when that is more than half a year away */
  ends: string | null;
  /** it ends after the day the student needs it by */
  late: boolean;
  say: string;
}
/** When a course will end, walked through the real plan and not divided out. */
export function courseOf(w: World, now: Now, s: string, days = 183): Course {
  const x = w.subs.find((y) => y.id === s),
    open = topicsIn(w, s).filter((t) => !t.d),
    left = open.reduce((n, t) => n + Math.max(1, (t.m || 1) - (t.x || 0)), 0),
    none = { left, need: left * w.me.len, week: 0, ends: null, late: false };
  if (!x || !topicsIn(w, s).length) return { ...none, say: 'It has no topics yet.' };
  if (!left) return { ...none, say: 'Every topic was studied.' };
  if (x.off) return { ...none, say: 'It is paused, so it has no end yet.' };
  const p = makePlan(w, now, [], days),
    mine = p.days.flatMap((d) =>
      d.rows.filter((r) => r.kind === 'learn' && r.s === s && !r.done).map((r) => ({ d: d.d, m: r.b - r.a })),
    ),
    ends = mine.length >= left ? mine[left - 1].d : null,
    // over the whole way, not over the first days: a week that has just begun would make it look like more
    week = Math.min(
      x.pw ? x.pw * w.me.len : Infinity,
      mine.reduce((n, r) => n + r.m, 0) / Math.max(1, (gap(now.today, ends || p.days[p.days.length - 1].d) + 1) / 7),
    ),
    late = !!x.need && (!ends || ends > x.need);
  const month = (d: string) =>
    `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(d.slice(5, 7)) - 1]}${d.slice(0, 4) !== now.today.slice(0, 4) ? ` ${d.slice(0, 4)}` : ''}`;
  const when = ends
    ? gap(now.today, ends) < 21
      ? `on ${Number(ends.slice(8))} ${month(ends)}`
      : `in ${month(ends)}`
    : '';
  return {
    left,
    need: left * w.me.len,
    week,
    ends,
    late,
    say: `${ends ? `At this pace it ends ${when}` : 'At this pace it takes more than half a year'}${late ? ', later than you need it' : ''}. ${long(left * w.me.len)} are left${week ? `, and the plan gives it about ${long(Math.round(week / 5) * 5)} a week` : ''}.`,
  };
}
export type { State };
