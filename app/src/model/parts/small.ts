// The small lists around the day: work that was done and never marked, doubts, notes to sort, things only the student can
// do, and contests with their preparation.

import { addDays, dayOf, gap, hhmm, isDate, minuteOf, near, shortDate } from '../dates';
import { recallGap } from '../planner';
import type { Change, Dated, Flat, World } from '../types';
import { answer, markOf, nextProblems, type How, type Prob, type TrackDef } from './practice';
import { act, count, logOf, nothing, readKey, readLine, restDays, words, type Act } from './shared';
import type { Doubt, Parts, Thought, Yours } from './types';

// ── filling in the last two days ─────────────────────────────────────────
export interface Gap {
  d: string;
  key: string;
  n: string;
  kind: ReturnType<typeof readKey>['kind'];
  /** minutes it was planned for, as a first guess the student can change */
  m: number;
}
/**
 * What was planned on the last two days and has no answer yet. Days off and exam days are left out, and so is everything
 * that was done or answered in the meantime. Nothing older is ever asked.
 */
export function toFillIn(w: World, today: string): Gap[] {
  const out: Gap[] = [],
    base = (k: string) => k.split('#')[0].split(':').slice(0, 2).join(':'),
    exams = new Set(w.dated.filter((e) => e.k === 'exam' && e.st !== 'skip').map((e) => e.d));
  for (const d of [addDays(today, -1), addDays(today, -2)]) {
    const day = w.days.get(d);
    if (!day?.pl?.length || day.off || exams.has(d)) continue;
    const did = new Set(w.did.filter((x) => x.d >= d).map((x) => base(x.key))),
      cant = new Set(w.cant.filter((x) => x.d === d).map((x) => base(x.key)));
    for (const x of day.pl) {
      const { key, n } = readLine(x),
        k = readKey(key),
        id = k.ids[0];
      if (did.has(base(key)) || cant.has(base(key)) || !n) continue;
      if (k.kind === 'learn' && (!w.tops.some((t) => t.id === id) || w.tops.find((t) => t.id === id)!.d)) continue;
      if (k.kind === 'task' && !w.tasks.some((t) => t.id === id && !t.d)) continue;
      if ((k.kind === 'code' || k.kind === 'again') && (cant.has('code') || (w.probs.get(id)?.d || '') >= d)) continue;
      const m =
        k.kind === 'recall'
          ? 15 * k.ids.length
          : k.kind === 'task'
            ? Math.min(w.me.len, w.tasks.find((t) => t.id === id)!.m)
            : w.me.len;
      out.push({ d, key, n, kind: k.kind, m });
    }
  }
  return out;
}
/**
 * "I did it" for one of the last days. It counts in full, on the day it was done, and is marked as filled in later.
 * A coding problem needs the answer alone, with help or not yet, so the screen asks that with answer() as well.
 */
export function fillIn(w: World, g: Gap, m: number, today: string): Act {
  const k = readKey(g.key),
    // a problem only answered counts no time; anything else counts at least a few minutes
    spent = m <= 0 && (k.kind === 'code' || k.kind === 'again') ? 0 : Math.max(5, Math.min(300, Math.round(m))),
    out: Change[] = [];
  const top = (id: string) => w.tops.find((t) => t.id === id),
    exam = (s: string) => {
      const e = w.dated.find((x) => x.k === 'exam' && x.s === s && x.d >= g.d && x.st !== 'skip');
      return e ? gap(g.d, e.d) : null;
    };
  const t = k.kind === 'learn' ? top(k.ids[0]) : k.kind === 'recall' && k.ids.length === 1 ? top(k.ids[0]) : undefined,
    task = k.kind === 'task' ? w.tasks.find((x) => x.id === k.ids[0]) : undefined;
  out.push({
    b: logOf(g.d),
    id: `${g.d}:${g.key}`,
    // the hour isn't known: "lt", the day it was filled in, says so
    f: {
      k: 'did',
      d: g.d,
      key: g.key,
      n: g.n,
      s: t?.s || task?.s || null,
      m: spent,
      a: '23:59',
      t: k.kind === 'other' ? 'task' : k.kind,
      lt: today,
      del: null,
    },
  });
  if (k.kind === 'learn' && t && !t.d) {
    const x = (t.x || 0) + 1,
      whole = x >= (t.m || 1),
      next = addDays(g.d, recallGap(0, exam(t.s)));
    out.push({
      b: 'study',
      id: t.id,
      f: { x, pd: null, ...(whole ? { d: g.d, r: 0, rn: next < today ? today : next } : {}) },
    });
  }
  if (k.kind === 'recall')
    for (const id of k.ids) {
      const y = top(id);
      if (!y || !y.d) continue;
      const stage = (y.r || 0) + 1,
        next = addDays(g.d, recallGap(stage, exam(y.s)));
      out.push({ b: 'study', id, f: { r: stage, rn: stage > 3 ? null : next < today ? today : next } });
    }
  if (task && !task.rep?.length) {
    const x = (task.x || 0) + spent;
    out.push({ b: 'tasks', id: task.id, f: x >= task.m - 4 ? { x, d: g.d } : { x, pd: null } });
  }
  return act(out, `Filled in for ${near(g.d, today)}: ${g.n}`);
}
/** The same for a coding problem, with the answer that decides when it comes back. */
export function fillSolved(w: World, g: Gap, m: number, how: How, today: string): Act {
  const id = readKey(g.key).ids[0],
    p = w.probs.get(id),
    n = g.n.replace(/^Solve again: /, ''),
    a = answer(w, { key: id, n, url: String(p?.url || '') }, how, g.d);
  // without a known address the stored one stays as it is
  for (const c of a.changes) if (!c.f.url) delete c.f.url;
  const f = fillIn(w, g, m, today);
  return act([...f.changes, ...a.changes], f.say);
}
/** What the student's AI reported as done and no task was found for. */
export const reported = (id: string, n: string, today: string): Change => ({
  b: 'tasks',
  id,
  f: { k: 'thought', n: words(n), d: today, rep: 1 },
});
/** Open tasks that a report may mean, those that share most of its words first. */
export function meant(w: World, n: string, max = 4): World['tasks'] {
  const of = (x: string) => new Set(x.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []),
    said = of(n);
  return w.tasks
    .filter((t) => !t.d && !t.rep?.length)
    .map((t) => ({ t, k: [...of(t.n)].filter((x) => said.has(x)).length }))
    .sort((a, b) => b.k - a.k || (a.t.due || '9').localeCompare(b.t.due || '9'))
    .slice(0, max)
    .map((x) => x.t);
}
/** "It was this one": the task is finished on the day it was reported, and the report goes. */
export const itWas = (x: Thought, t: { id: string; n: string }): Act =>
  act(
    [
      { b: 'tasks', id: t.id, f: { d: x.d } },
      { b: 'tasks', id: x.id, f: { del: 1 } },
    ],
    `Done: ${t.n}`,
  );

/** "No" is a complete answer. It is asked once, and nothing is held against anyone. */
export const notDone = (g: Gap): Act =>
  act(
    [{ b: logOf(g.d), id: `${g.d}:x:${g.key}`, f: { k: 'cant', d: g.d, key: g.key, del: null } }],
    'All right. It is planned again.',
  );
/** Work that was never planned, on any past day. */
export function addPast(d: string, n: string, m: number, s: string | null, id: string, today: string): Act {
  if (!isDate(d) || d >= today || !words(n) || !(m >= 1)) return nothing;
  return act(
    [
      {
        b: logOf(d),
        id: `${d}:own:${id}`,
        f: {
          k: 'did',
          d,
          key: 'own:' + id,
          n: words(n),
          s,
          m: Math.min(720, Math.round(m)),
          a: '23:59',
          t: 'task',
          lt: today,
        },
      },
    ],
    `Added to ${near(d, today)}: ${words(n)}`,
  );
}

/** Takes away work that was added by hand to a past day. Only such lines can go: the rest is the record itself. */
export const dropPast = (d: string, x: { key: string; n: string }): Act =>
  x.key.startsWith('own:') ? act([{ b: logOf(d), id: `${d}:${x.key}`, f: { del: 1 } }], `Removed ${x.n}`) : nothing;

// ── doubts ───────────────────────────────────────────────────────────────
export interface DoubtLine extends Doubt {
  /** days it has been waiting */
  wait: number;
  subject: string;
}
/** Open doubts, the oldest first, and the settled ones, the newest first. With a subject only that one's. */
export function doubts(
  w: World,
  parts: Parts,
  today: string,
  s: string | null = null,
): { open: DoubtLine[]; settled: DoubtLine[]; say: string } {
  const name = new Map(w.subs.map((x) => [x.id, x.n])),
    l = parts.doubts
      .filter((x) => !s || x.s === s)
      .map((x): DoubtLine => ({ ...x, wait: Math.max(0, gap(x.d, today)), subject: name.get(x.s || '') || '' }));
  const open = l.filter((x) => !x.ad),
    old = open.filter((x) => x.wait >= 7).length;
  return {
    open,
    settled: l.filter((x) => x.ad).sort((a, b) => (a.ad! < b.ad! ? 1 : -1)),
    say: !open.length
      ? 'No open doubts.'
      : old
        ? `${count(old, 'doubt')} ${old === 1 ? 'has' : 'have'} been waiting for a week or more. Ask someone tomorrow.`
        : `${count(open.length, 'open doubt')}.`,
  };
}
export const addDoubt = (
  id: string,
  n: string,
  today: string,
  s: string | null = null,
  ref: string | null = null,
): Act =>
  words(n)
    ? act([{ b: 'tasks', id, f: { k: 'doubt', n: words(n, 280), d: today, s, ref } }], 'Kept. Go on with your work.')
    : nothing;
export const settleDoubt = (x: { id: string; n: string }, answer: string, today: string): Act =>
  act([{ b: 'tasks', id: x.id, f: { ad: today, a: words(answer, 400) || null } }], 'Settled');
export const reopenDoubt = (x: { id: string }): Act => act([{ b: 'tasks', id: x.id, f: { ad: null } }], 'Open again');

// ── notes to sort, and things only the student can do ────────────────────
export const addThought = (id: string, n: string, today: string): Act =>
  words(n) ? act([{ b: 'tasks', id, f: { k: 'thought', n: words(n, 280), d: today } }], 'Kept for later') : nothing;
/** Turns a note into a task, a doubt, or something only the student can do. The same row changes its kind, so nothing is lost. */
export function sortThought(
  x: Thought,
  as: 'task' | 'doubt' | 'you',
  o: { m?: number; due?: string | null; s?: string | null } = {},
): Act {
  const f: Record<string, Flat> =
    as === 'task'
      ? { k: 'task', d: null, m: o.m || 30, due: isDate(o.due) ? o.due : null, s: o.s || null }
      : as === 'doubt'
        ? { k: 'doubt', s: o.s || null }
        : { k: 'you', by: isDate(o.due) ? o.due : null };
  return act(
    [{ b: 'tasks', id: x.id, f: { ...f, n: x.n } }],
    as === 'task' ? `Now a task: ${x.n}` : as === 'doubt' ? 'Now a doubt' : `Only you can do it: ${x.n}`,
  );
}
export const drop = (x: { id: string; n: string }): Act =>
  act([{ b: 'tasks', id: x.id, f: { del: 1 } }], `Removed ${x.n}`);

export interface YoursLine extends Yours {
  /** days left, negative when its day has passed. Null without a day. */
  left: number | null;
  say: string;
}
export const onlyYou = (parts: Parts, today: string): YoursLine[] =>
  parts.yours
    .filter((x) => !x.dd)
    .map((x) => {
      const left = isDate(x.by) ? gap(today, x.by) : null;
      return {
        ...x,
        left,
        say:
          left == null
            ? ''
            : left < 0
              ? `Its day was ${shortDate(x.by!)}`
              : left === 0
                ? 'Today'
                : `By ${near(x.by!, today)}`,
      };
    });
export const addYours = (id: string, n: string, by: string | null = null, why = ''): Act =>
  words(n)
    ? act(
        [{ b: 'tasks', id, f: { k: 'you', n: words(n), by: isDate(by) ? by : null, why: words(why, 200) || null } }],
        `Added ${words(n)}`,
      )
    : nothing;
export const yoursDone = (x: { id: string; n: string }, today: string, on = true): Act =>
  act([{ b: 'tasks', id: x.id, f: { dd: on ? today : null } }], on ? `Done: ${x.n}` : `Open again: ${x.n}`);

// ── contests ─────────────────────────────────────────────────────────────
/** One row of public/data/contests.json, made by scripts/fetch-contests.mjs. */
export interface Contest {
  p: string;
  id: string;
  name: string;
  start: string;
  dur: number;
  url: string;
  rated: boolean;
  div: string | number;
}
const SITE: Record<string, string> = {
  cf: 'Codeforces',
  lc: 'LeetCode',
  cc: 'CodeChef',
  ac: 'AtCoder',
  hr: 'HackerRank',
};
export interface ContestLine {
  id: string;
  n: string;
  site: string;
  url: string;
  d: string;
  /** "HH:MM" in the student's time */
  a: string;
  b: string;
  m: number;
  rated: boolean;
  /** made for beginners */
  easy: boolean;
  state: 'booked' | 'skipped' | 'open';
  /** why it can't be booked, or should be given up. Null when nothing speaks against it. */
  clash: string | null;
}
const rowId = (id: string) => 'con-' + id;
/** What speaks against a contest: an exam that day or within the days kept for one, a day off, or a class at that hour. */
function clashOf(w: World, d: string, a: string, b: string): { hard: string | null; soft: string | null } {
  const e = w.dated.find(
    (x) => x.k === 'exam' && x.st !== 'skip' && x.d >= d && gap(d, x.d) <= Math.max(1, w.me.focus),
  );
  if (e)
    return { hard: gap(d, e.d) ? `Too close to ${e.n}, ${shortDate(e.d)}.` : `${e.n} is on that day.`, soft: null };
  if (w.days.get(d)?.off) return { hard: null, soft: 'That is a day off.' };
  const wd = new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8))).getDay(),
    end = b <= a ? '24:00' : b,
    x = w.busy.find(
      (y) =>
        y.days.includes(wd) &&
        y.a < end &&
        y.b > a &&
        !(isDate(y.from) && y.from > d) &&
        !(isDate(y.until) && y.until < d) &&
        !((w.days.get(d)?.nc as string[]) || []).includes(y.id),
    );
  return { hard: null, soft: x ? `${x.n} is at that hour.` : null };
}
/** Rounds of the next 14 days, in the student's own time. Damaged rows are left out. */
export function contests(l: Contest[], w: World, now: number, today: string, days = 14): ContestLine[] {
  const have = new Map(w.dated.map((e) => [e.id, e]));
  return l
    .flatMap((c): (ContestLine & { t: number })[] => {
      const t = Date.parse(c?.start);
      if (!c?.id || !c.name || !/^https:\/\//.test(c.url || '') || !(t > now) || !(c.dur > 0)) return [];
      const at = new Date(t),
        d = dayOf(at, '00:00');
      if (gap(today, d) > days) return [];
      const a = hhmm(minuteOf(at, '00:00')),
        b = hhmm((minuteOf(at, '00:00') + Math.min(c.dur, 720)) % 1440),
        e = have.get(rowId(c.id)),
        x = clashOf(w, d, a, b);
      return [
        {
          id: c.id,
          n: c.name.slice(0, 90),
          site: SITE[c.p] || c.p,
          url: c.url,
          d,
          a,
          b,
          m: c.dur,
          rated: !!c.rated,
          easy:
            c.div === 4 ||
            c.div === 3 ||
            c.div === 'abc' ||
            c.div === 'starters' ||
            c.div === 'weekly' ||
            c.div === 'biweekly',
          state: e ? (e.st === 'skip' ? 'skipped' : 'booked') : 'open',
          clash: x.hard || x.soft,
          t,
        },
      ];
    })
    .sort((x, y) => x.t - y.t || (x.id < y.id ? -1 : 1))
    .map(({ t: _, ...x }) => (void _, x));
}
/**
 * Books a round, with 45 minutes at its level the day before and 40 minutes on what was missed the day after. Preparation
 * never lands on a day that belongs to an exam or on a day off. A round close to an exam isn't booked at all.
 */
export function bookContest(w: World, c: ContestLine, today: string): Act {
  if (clashOf(w, c.d, c.a, c.b).hard || c.state === 'booked') return nothing;
  const id = rowId(c.id),
    rest = restDays(w),
    out: Change[] = [
      {
        b: 'events',
        id,
        f: { k: 'contest', n: c.n, d: c.d, a: c.a, b: c.b, url: c.url, st: null, went: null, came: null, del: null },
      },
    ],
    free = (d: string) => d >= today && !rest.has(d),
    prep = (part: string, d: string, n: string, m: number, note: string) => {
      if (free(d))
        out.push({
          b: 'tasks',
          id: `${id}-${part}`,
          f: {
            k: 'task',
            n,
            m,
            pd: d,
            due: null,
            d: null,
            x: null,
            note,
            url: part === 'after' ? c.url : null,
            con: id,
            del: null,
          },
        });
    };
  prep(
    'before',
    addDays(c.d, -1),
    `Get ready for ${c.n}`.slice(0, 140),
    45,
    'Two problems at the level of the round, against the clock.',
  );
  prep(
    'after',
    addDays(c.d, 1),
    `Solve what you missed in ${c.n}`.slice(0, 140),
    40,
    'Take the first problem you did not get. Read its explanation only after 25 minutes.',
  );
  return act(out, `Booked: ${c.n}, ${near(c.d, today)}`);
}
const prepOf = (w: World, id: string): Change[] =>
  w.tasks.filter((t) => t.con === id && !t.d).map((t) => ({ b: 'tasks', id: t.id, f: { del: 1 } }));
/** Not this one. Its preparation goes too. */
export const skipContest = (w: World, c: ContestLine): Act =>
  act(
    [
      {
        b: 'events',
        id: rowId(c.id),
        f: { k: 'contest', n: c.n, d: c.d, a: c.a, b: c.b, url: c.url, st: 'skip', del: null },
      },
      ...prepOf(w, rowId(c.id)),
    ],
    `Skipped: ${c.n}`,
  );
/** Booked rounds that an exam has come too close to since. Each brings the tap that gives it up. */
export function contestClashes(w: World, today: string): { e: Dated; why: string; do: Act }[] {
  return w.dated
    .filter((e) => e.k === 'contest' && e.st !== 'skip' && e.d >= today)
    .flatMap((e) => {
      const why = clashOf(w, e.d, e.a || '00:00', e.b || '23:59').hard;
      return why
        ? [{ e, why, do: act([{ b: 'events', id: e.id, f: { st: 'skip' } }, ...prepOf(w, e.id)], `Skipped: ${e.n}`) }]
        : [];
    });
}
/** Two problems to try before a round, from the student's own level. */
export function warmUp(defs: TrackDef[], w: World, parts: Parts, today: string): Prob[] {
  const cf = defs.find((d) => d.id === 'cf');
  if (!cf) return [];
  // the ladder is used for this even when the track itself is off
  const all: Parts = {
      ...parts,
      tracks: new Map([['cf', { ...(parts.tracks.get('cf') || { id: 'track-cf', k: 'track' }), on: 1 }]]),
    },
    me = w.me.practice === 'off' ? { ...w, me: { ...w.me, practice: 'a2z' } } : w;
  return nextProblems([cf], me, all, today, 2).filter((x) => markOf(w.probs.get(x.key)) === 'new');
}
