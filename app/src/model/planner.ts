// The planner. One pure function: the same stored data and the same moment always give the same plan.
// It walks forward day by day, fills each day's free time by a few rules, and remembers what it has already placed.
// Nothing here touches the screen or the database, so every rule can be tested on its own.

import { addDays, gap, mins, up5, weekday } from './dates';
import type { Busy, Dated, Subject, Task, Topic, World } from './types';

export type Kind = 'learn' | 'recall' | 'revise' | 'paper' | 'task' | 'code' | 'again';

export interface Row {
  key: string;
  type: 'session' | 'busy' | 'fixed';
  a: number;
  b: number;
  n: string;
  /** one line on what to do, in plain words */
  how?: string;
  kind?: Kind;
  s?: string | null;
  /** ids of the topics, task or problem behind it */
  ref?: string[];
  url?: string | null;
  done?: boolean;
  running?: boolean;
  /** true for the one session that makes the day count */
  key1?: boolean;
  ev?: Dated;
}
export interface DayPlan {
  d: string;
  rows: Row[];
  sessions: number;
  spare: number;
  focus: Dated | null;
  off: boolean;
}
export interface Fit {
  ev: Dated;
  fits: boolean;
  left: Topic[];
  spare: number;
  need: number;
}
export interface Plan {
  today: string;
  days: DayPlan[];
  fits: Fit[];
  focus: Dated | null;
  missed: number;
  reduced: boolean;
}
export interface Problem {
  key: string;
  n: string;
  url: string;
}
export interface Now {
  today: string;
  minute: number;
  ms: number;
}

const RECALL_GAPS = [2, 5, 14, 30];
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Days until the next recall: never longer than about a third of the time left to the exam. */
export const recallGap = (stage: number, toExam: number | null) =>
  Math.min(RECALL_GAPS[clamp(stage, 0, 3)], toExam == null ? 99 : Math.max(1, Math.round(0.3 * toExam)));

/** Days kept for revision, fixed on the day the exam is added so that the window doesn't keep sliding away. */
export const revisionDays = (added: string, exam: string) => clamp(Math.round(0.3 * gap(added, exam)), 1, 10);

const HOW: Record<Kind, string> = {
  learn: 'Study it, then use the last 10 minutes with your notes closed.',
  recall: 'Close your notes and write what you remember. Solve one question. Then open them and correct it.',
  revise: 'Solve mixed questions from these topics against the clock.',
  paper: 'One timed paper, then fix every mistake.',
  task: '',
  code: 'Write it from scratch. If you are stuck for 25 minutes, look at one hint.',
  again: 'Solve it again without looking at your old answer.',
};

type Span = [number, number];

/** Free time on a day: the study windows, minus everything that takes time. */
export function freeSpans(w: World, d: string, from = 0): Span[] {
  const day = w.days.get(d);
  const off = isOffDay(w, d);
  let free = (off ? w.me.winOff : w.me.win).map((x) => {
    const [a, b] = x.split('-').map(mins);
    const e = b <= a ? b + 1440 : b;
    return (a < mins(w.me.flip) ? [a + 1440, e + 1440] : [a, e]) as Span;
  });
  const cut = (a: number, b: number) => {
    free = free.flatMap(
      ([x, y]) =>
        (b <= x || a >= y
          ? [[x, y]]
          : [
              [x, a],
              [b, y],
            ]
        ).filter(([p, q]) => q - p >= 10) as Span[],
    );
  };
  for (const x of busyOn(w, d)) cut(x.a, x.b);
  for (const x of day?.busy || []) {
    const m = x.match(/^(\d\d:\d\d)-(\d\d:\d\d)/);
    if (m) cut(mins(m[1]), Math.max(mins(m[2]), mins(m[1])));
  }
  for (const e of w.dated)
    if (e.d === d && e.st !== 'skip' && e.a) cut(mins(e.a) - (e.k === 'exam' ? 60 : 10), endOf(e) + 10);
  if (from > 0) cut(-1440, from);
  // study times that overlap count once
  return free
    .sort((p, q) => p[0] - q[0])
    .reduce<Span[]>((l, [a, b]) => {
      const p = l[l.length - 1];
      if (p && a <= p[1]) p[1] = Math.max(p[1], b);
      else l.push([a, b]);
      return l;
    }, []);
}
const endOf = (e: Dated) =>
  e.b ? (mins(e.b) <= mins(e.a!) ? mins(e.b) + 1440 : mins(e.b)) : mins(e.a!) + (e.k === 'exam' ? 180 : 60);
/** Days without classes: the usual ones, and every day of a vacation. */
const isOffDay = (w: World, d: string) => w.me.offDays.includes(weekday(d)) || onBreak(w, d);
const onBreak = (w: World, d: string) => w.dated.some((e) => e.k === 'break' && e.d <= d && (e.b || e.d) >= d);
const busyOn = (w: World, d: string) =>
  w.busy
    .filter(
      (x: Busy) =>
        x.days.includes(weekday(d)) &&
        (!x.from || x.from <= d) &&
        (!x.until || x.until >= d) &&
        !(x.t === 'class' && onBreak(w, d)),
    )
    .map((x) => ({
      key: x.id,
      n: x.n,
      a: mins(x.a),
      b: mins(x.b) <= mins(x.a) ? mins(x.b) + 1440 : mins(x.b),
      t: x.t,
    }));

/** How many sessions a day should hold. Planning 60% of free time leaves room for how long things really take. */
export function capacity(w: World, d: string, free: number) {
  const off = isOffDay(w, d),
    len = w.me.len;
  const asked = Math.max(1, Math.round((off ? w.me.capOff : w.me.cap) / len));
  const fits = Math.floor((0.6 * free) / len);
  return free < 20 ? 0 : Math.min(asked, Math.max(1, fits));
}

/** Whole days in a row, just before today, on which something was planned and nothing was done. */
export function missedDays(w: World, today: string) {
  let n = 0;
  for (let i = 1; i <= 30; i++) {
    const d = addDays(today, -i),
      day = w.days.get(d);
    if (d < w.me.made || w.did.some((x) => x.d === d) || day?.off) break;
    if (day && !day.pl?.length) continue;
    n++;
  }
  return n;
}

/** How many of today's sessions were put off. Their places stay empty: "Not today" never brings new work. */
export function putOff(keys: string[]) {
  const packed = new Set(
    keys
      .filter((k) => k.startsWith('rec:') && k.includes('+'))
      .flatMap((k) =>
        k
          .slice(4)
          .split('+')
          .map((id) => 'rec:' + id),
      ),
  );
  return keys.filter((k) => !packed.has(k)).length;
}
/** Minutes already spent today on a session that was stopped before its end. */
export const spentOn = (day: { sp?: string[] | null } | undefined, key: string) =>
  Number((day?.sp || []).find((x) => x.startsWith(key + '|'))?.slice(key.length + 1)) || 0;

interface SimTopic {
  t: Topic;
  left: number;
  d: string | null;
  r: number;
  rn: string | null;
  at: string | null;
}

export function makePlan(w: World, now: Now, problems: Problem[] = [], horizon = 0): Plan {
  const { me } = w,
    today = now.today,
    LEN = me.len;
  const subs = new Map<string, Subject>(w.subs.filter((s) => !s.off).map((s) => [s.id, s]));
  const credit = w.subs.length ? w.subs.reduce((n, s) => n + (s.cr || 3), 0) / w.subs.length : 3;
  const exams = w.dated
    .filter(
      (e) => e.k === 'exam' && e.st !== 'skip' && (e.d > today || (e.d === today && !(e.a && endOf(e) <= now.minute))),
    )
    .sort((a, b) => (a.d + a.id).localeCompare(b.d + b.id));
  const lastExam = exams.length ? exams[exams.length - 1].d : today;
  const days = clamp(Math.max(13, horizon, gap(today, lastExam)), 13, 150);
  const examOf = (s: string, d: string) => exams.find((e) => e.s === s && e.d >= d) || null;
  /** Subjects whose last exam is over. A quiz or a mid-semester exam doesn't end a subject. */
  const ended = new Set(
    w.dated
      .filter(
        (e) =>
          e.k === 'exam' &&
          e.d <= today &&
          e.s &&
          !e.cov &&
          !exams.includes(e) &&
          !/\b(quiz|mid|test|internals?|sessional|minor|unit|viva|cia|cat)\b/i.test(e.n),
      )
      .map((e) => e.s!),
  );
  // a mid-semester exam covers only the first topics
  const scope = (e: Dated | null, all: SimTopic[]) => (e?.cov && e.cov < all.length ? all.slice(0, e.cov) : all);
  const rev = (e: Dated) => Math.max(e.rv || 1, 1);
  const revisions = (part: SimTopic[]) => Math.max(1, Math.ceil(part.length / 3));
  /** The three topics of one revision session, weakest first. */
  const revisionSet = (part: SimTopic[], had: number) => {
    const total = revisions(part),
      k = had % total,
      weak = [...part].sort((a, b) => (a.left > 0 ? 0 : 1) - (b.left > 0 ? 0 : 1) || a.r - b.r || a.t.o - b.t.o);
    return [0, 1, 2].map((j) => weak[(k + j * total) % weak.length]).filter((x, j, l) => x && l.indexOf(x) === j);
  };
  const revisionName = (set: SimTopic[]) =>
    `Revise ${set[0].t.n}${set.length > 1 ? ` and\u00a0${set.length - 1}\u00a0more` : ''}`;

  // what the walk remembers
  const topics: SimTopic[] = w.tops
    .filter((t) => subs.has(t.s))
    .map((t) => ({
      t,
      left: t.d ? 0 : Math.max(1, (t.m || 1) - (t.x || 0)),
      d: t.d || null,
      r: t.r || 0,
      rn: t.rn || null,
      at: null,
    }));
  const bySub = new Map<string, SimTopic[]>();
  for (const x of topics) bySub.set(x.t.s, [...(bySub.get(x.t.s) || []), x]);
  const touched = new Map<string, string>();
  const subOf = new Map(w.tops.map((t) => [t.id, t.s]));
  for (const x of w.did)
    for (const s of x.t === 'recall'
      ? x.key
          .slice(4)
          .split('+')
          .map((id) => subOf.get(id))
      : [x.s])
      if (s && (touched.get(s) || '') < x.d) touched.set(s, x.d);
  const tasks = w.tasks.filter((t) => !t.d && !t.rep?.length).map((t) => ({ t, left: Math.max(5, t.m - (t.x || 0)) }));
  const revised = new Map<string, number>();
  for (const x of w.did)
    if (x.t === 'revise') {
      const id = x.key.split(':')[1];
      revised.set(id, (revised.get(id) || 0) + 1);
    }
  const papers = new Set(w.did.filter((x) => x.t === 'paper').map((x) => x.key.split(':')[1]));
  const again = [...w.probs.values()]
    .filter((p) => p.nx)
    .sort((a, b) => (a.nx! + a.id).localeCompare(b.nx! + b.id))
    .map((p) => ({ p, nx: p.nx as string | null }));
  let nextProblem = 0;
  const spareAt: number[] = [];
  const out: DayPlan[] = [];
  const missed = missedDays(w, today);
  const soon = exams.some((e) => gap(today, e.d) <= 7);
  const reduced = missed >= 2 && !soon;

  for (let i = 0; i <= days; i++) {
    const d = addDays(today, i),
      day = w.days.get(d),
      isToday = i === 0;
    const did = isToday ? w.did.filter((x) => x.d === d) : [];
    const cant = new Set(isToday ? w.cant.filter((x) => x.d === d).map((x) => x.key) : []);
    const rows: Row[] = [];
    for (const x of busyOn(w, d)) rows.push({ key: 'busy:' + x.key, type: 'busy', a: x.a, b: x.b, n: x.n });
    for (const x of day?.busy || []) {
      const m = x.match(/^(\d\d:\d\d)-(\d\d:\d\d) ?(.*)$/);
      if (m) rows.push({ key: 'busy:' + x, type: 'busy', a: mins(m[1]), b: mins(m[2]), n: m[3] || 'Busy' });
    }
    for (const e of w.dated)
      if (e.d === d && e.k !== 'break' && e.st !== 'skip')
        rows.push({
          key: 'fixed:' + e.id,
          type: 'fixed',
          a: e.a ? mins(e.a) : -1,
          b: e.a ? endOf(e) : -1,
          n: e.n,
          s: e.s,
          url: e.url,
          ev: e,
        });

    // a running session comes first, and the rest of today is planned after it
    let start = isToday ? Math.max(day?.an ?? 0, 0) : 0;
    const running =
      isToday && day?.ri && day.ra
        ? { key: day.ri, a: up5(now.minute - (now.ms - day.ra) / 6e4 - 4.9), m: day.rm || LEN }
        : null;
    if (running) start = Math.max(now.minute, running.a + running.m) + 10;
    const spans = freeSpans(w, d, start);
    const whole = freeSpans(w, d).reduce((n, [a, b]) => n + b - a, 0);
    let n = capacity(w, d, whole);

    // exam focus: in the last days before an exam only that exam's work is planned
    const near = exams.filter(
      (e) => e.s && bySub.has(e.s) && e.d > d && gap(d, e.d) <= Math.max(1, me.focus) && me.focus > 0,
    );
    const focus = near[0] || null;
    if (focus) {
      // more sessions than usual, but only as many as the work needs
      const need = near.reduce((k, e) => {
        const part = scope(e, bySub.get(e.s!)!);
        return (
          k +
          part.reduce((m, x) => m + x.left, 0) +
          Math.max(0, revisions(part) - (revised.get(e.id) || 0)) +
          (papers.has(e.id) ? 0 : 2)
        );
      }, 0);
      n = Math.min(8, Math.max(n, Math.min(Math.floor((0.6 * whole) / LEN), Math.ceil(need / gap(d, focus.d)))));
    }
    if (reduced)
      n = i === 0 && missed >= 7 ? Math.min(n, 1) : i === 0 || (missed >= 7 && i <= 3) ? Math.ceil(n / 2) : n;
    if (day?.lite) n = Math.min(n, 1);
    const skipped = putOff([...cant]);
    if (isToday) n = Math.max(n, day?.mo || 0);
    const off = !!day?.off;
    if (off) n = 0;

    const picked: Row[] = [];
    const count = new Map<string, number>();
    for (const x of did) if (x.s) count.set(x.s, (count.get(x.s) || 0) + 1);
    let lastRef = did.filter((x) => x.t === 'learn').pop()?.key || '';
    let room = Math.max(0, n - did.length - (running ? 1 : 0));
    const used = new Set(did.map((x) => x.key));
    const doneKinds = new Set(did.map((x) => x.t));
    const runRow = running ? take(running.key, running.m) : null;
    const put = (r: Omit<Row, 'type' | 'a' | 'b'> & { m: number }) => {
      picked.push({ ...r, type: 'session', a: 0, b: r.m });
      room--;
      if (r.s) {
        count.set(r.s, (count.get(r.s) || 0) + 1);
        touched.set(r.s, d);
      }
      if (r.kind === 'learn') lastRef = r.key;
    };
    const blocked = (key: string) => used.has(key) || picked.some((r) => r.key === key);

    // 1. repeating tasks, tasks fixed to this day, and tasks that can't wait any longer
    for (const t of w.tasks)
      if (t.rep?.includes(weekday(d)) && !off && (!t.from || t.from <= d) && (!t.until || t.until >= d)) {
        const key = `task:${t.id}:${d}`;
        if (!blocked(key) && !focus)
          put({ key, n: t.n, how: t.note || '', kind: 'task', s: t.s, ref: [t.id], url: t.url, m: t.m });
      }
    const taskRow = (x: { t: Task; left: number }) => {
      const m = Math.min(x.left, Math.max(LEN, x.left <= LEN * 1.4 ? x.left : 0)),
        done = Math.max(0, Math.round(x.t.m - x.left));
      return { key: `task:${x.t.id}:${done}`, n: taskName(x.t, done, LEN), m };
    };
    const doTask = (x: { t: Task; left: number }) => {
      const { key, n: name, m } = taskRow(x);
      if (blocked(key)) return false;
      put({
        key,
        n: name,
        how: x.t.note || x.t.steps?.[0] || '',
        kind: 'task',
        s: x.t.s,
        ref: [x.t.id],
        url: x.t.url,
        m,
      });
      x.left -= m;
      return true;
    };
    const taskDays = (t: Task) => (t.due ? Math.max(0, gap(d, t.due) - 1) : 14);
    // a long task gets a fair share of each day until it is due, not all of the first days
    const ofTask = (id: string) => (key: string) => key.startsWith(`task:${id}:`);
    const taskCount = (id: string) =>
      [...used, ...picked.map((r) => r.key)].filter((k, i, l) => ofTask(id)(k) && l.indexOf(k) === i).length;
    const share = new Map(
      tasks.map((x) => {
        // measured from the morning, so that finishing one session doesn't change the rest of the day
        const spent = did.filter((y) => ofTask(x.t.id)(y.key)).reduce((n, y) => n + y.m, 0);
        const left = isToday ? Math.max(5, x.t.m - (x.t.x || 0)) + spent : x.left;
        return [x.t.id, Math.max(1, Math.ceil(Math.ceil(left / LEN) / Math.max(1, taskDays(x.t))))];
      }),
    );
    if (!off)
      for (const x of [...tasks].sort(
        (a, b) => (a.t.due || '9').localeCompare(b.t.due || '9') || a.t.id.localeCompare(b.t.id),
      )) {
        const t = x.t;
        if (x.left <= 0 || (t.from && t.from > d && !(t.pd && t.pd <= d))) continue;
        const pinned = t.pd ? t.pd <= d : false;
        if (t.pd && !pinned) continue;
        const R = Math.ceil(x.left / LEN),
          D = taskDays(t),
          urgent = !!t.due && t.due >= today && R >= Math.max(1, D),
          late = !!t.due && t.due < today;
        if (pinned || urgent || late) {
          let k = 0;
          while (x.left > 0 && k++ < (D <= 0 ? 6 : 2) && (room > 0 || pinned || D <= 1)) if (!doTask(x)) break;
        }
      }

    const cramming = focus ? (near.map((e) => e.s).filter(Boolean) as string[]) : null;
    const phase = (s: string): { e: Dated | null; inRev: boolean } => {
      const e = examOf(s, d);
      return { e, inRev: !!e && gap(d, e.d) <= Math.max(rev(e), focus?.id === e.id ? me.focus : 0) };
    };

    // 2. one recall pack: up to three topics that are due, from different subjects where possible
    const recall = () => {
      const due = topics
        .filter(
          (x) =>
            x.rn &&
            x.rn <= d &&
            !x.left &&
            (!cramming || cramming.includes(x.t.s)) &&
            !(phase(x.t.s).inRev && !cramming) &&
            !(ended.has(x.t.s) && !examOf(x.t.s, d)) &&
            !did.some((y) => y.t === 'recall' && y.key.includes(x.t.id)),
        )
        .sort((a, b) => a.rn!.localeCompare(b.rn!) || a.t.id.localeCompare(b.t.id));
      const pack: SimTopic[] = [];
      for (const x of due) if (pack.length < 3 && !pack.some((y) => y.t.s === x.t.s)) pack.push(x);
      for (const x of due) if (pack.length < 3 && !pack.includes(x)) pack.push(x);
      if (!pack.length) return false;
      const key = 'rec:' + pack.map((x) => x.t.id).join('+');
      if (blocked(key)) return false;
      put({
        key,
        n: pack.length > 1 ? `Recall ${pack.length} topics` : `Recall ${pack[0].t.n}`,
        how: HOW.recall,
        kind: 'recall',
        s: pack.length === 1 ? pack[0].t.s : null,
        ref: pack.map((x) => x.t.id),
        m: 15 * pack.length,
      });
      for (const x of pack) {
        x.r++;
        const e = examOf(x.t.s, d);
        x.rn = x.r > 3 ? null : addDays(d, recallGap(x.r, e ? gap(d, e.d) : null));
        touched.set(x.t.s, d);
      }
      return true;
    };

    // 3. study: the subject whose remaining work is largest for the days it has left goes first
    /** 0: the usual limits. 1: a second session of a long task may fill what is left. 2: more was asked for, so no limits. */
    const learn = (more: 0 | 1 | 2 = 0) => {
      type C = { score: number; tie: string; go: () => boolean };
      const list: C[] = [];
      for (const [s, all] of bySub) {
        if (cramming && !cramming.includes(s)) continue;
        const sub = subs.get(s)!,
          { e, inRev } = phase(s);
        if (!e && ended.has(s) && !all.some((x) => x.t.pd === d)) continue;
        if (!cramming && more < 2 && (count.get(s) || 0) >= 2) continue; // no more than two of one subject a day, unless more was asked for
        const can = (l: SimTopic[]) =>
          l.filter(
            (x) =>
              x.left > 0 &&
              !(x.t.pd && x.t.pd > d) &&
              !(cant.has('top:' + x.t.id) && picked.some((r) => r.ref?.[0] === x.t.id)),
          );
        const part = scope(e, all),
          inside = can(part),
          open = inside.length ? inside : can(all),
          ahead = !inside.length;
        const C = clamp((sub.cr || 3) / credit, 0.5, 1.5),
          F = 0.8 + 0.2 * ((sub.hard || 2) - 1),
          G = 0.1 * Math.min(7, touched.get(s) ? gap(touched.get(s)!, d) : 7);
        if (e && inRev) {
          const total = revisions(part),
            had = revised.get(e.id) || 0,
            D = gap(d, e.d),
            last = D === 1;
          const boost = cramming && e.d === focus!.d ? 100 : cramming ? 20 : 3;
          if (last && !papers.has(e.id) && !blocked(`paper:${e.id}`))
            list.push({
              score: boost + 9,
              tie: e.d + s,
              go: () => {
                put({
                  key: `paper:${e.id}`,
                  n: `${e.n}: one timed paper`,
                  how: HOW.paper,
                  kind: 'paper',
                  s,
                  ref: [],
                  m: LEN * 2,
                });
                papers.add(e.id);
                return true;
              },
            });
          else if (had < total || ((last || cramming) && !inside.length)) {
            let at = had;
            while (at < had + 8 && blocked(`rev:${e.id}:${at}`)) at++; // put off, or already in today: take the next three
            const set = revisionSet(part, at),
              key = `rev:${e.id}:${at}`;
            if (
              set.length &&
              !blocked(key) &&
              picked.filter((r) => r.key.startsWith(`rev:${e.id}:`)).length < total &&
              !(last && had >= total + 2 && !cramming)
            )
              list.push({
                score: boost + (total - had) / Math.max(1, D),
                tie: e.d + s,
                go: () => {
                  put({
                    key,
                    n: revisionName(set),
                    how: HOW.revise,
                    kind: 'revise',
                    s,
                    ref: set.map((x) => x.t.id),
                    m: LEN,
                  });
                  revised.set(e.id, had + 1);
                  return true;
                },
              });
          }
          if ((had < total && open.length) || (ahead && focus)) continue; // new topics wait until every topic has been revised once
        }
        const next =
          open.find((x) => x.t.pd === d) || open.find((x) => 'top:' + x.t.id !== lastRef.split('#')[0]) || open[0];
        if (!next) continue;
        const R = open.reduce((m, x) => m + x.left, 0),
          D = e && !ahead ? Math.max(1, gap(d, e.d) - rev(e)) : 90;
        const key = `top:${next.t.id}#${(next.t.m || 1) - next.left}`;
        if (blocked(key)) continue;
        list.push({
          score: (next.t.pd === d ? 50 : 0) + (cramming ? 10 : 0) + (R / D) * C * F + G,
          tie: (e?.d || '9') + s,
          go: () => {
            put({
              key,
              n: partName(next.t, (next.t.m || 1) - next.left),
              how: HOW.learn,
              kind: 'learn',
              s,
              ref: [next.t.id],
              m: LEN,
            });
            next.left--;
            if (!next.left) {
              next.d = d;
              next.at = d;
              next.r = 0;
              const x = examOf(s, d);
              next.rn = addDays(d, recallGap(0, x ? gap(d, x.d) : null));
            }
            return true;
          },
        });
      }
      for (const x of tasks)
        if (x.left > 0 && !x.t.pd && (!x.t.from || x.t.from <= d) && !cramming) {
          const { key } = taskRow(x);
          if (blocked(key) || (more < 2 && taskCount(x.t.id) >= Math.max(more ? 2 : 1, share.get(x.t.id)!))) continue;
          const D = Math.max(1, taskDays(x.t));
          list.push({
            score: Math.ceil(x.left / LEN) / D + 0.3,
            tie: (x.t.due || '9') + x.t.id,
            go: () => doTask(x),
          });
        }
      list.sort((a, b) => b.score - a.score || a.tie.localeCompare(b.tie));
      return list.length ? list[0].go() : false;
    };

    // 4. coding practice: one problem a day, an old one first when it is due
    const code = () => {
      if (
        me.practice === 'off' ||
        focus ||
        (typeof me.nocode === 'string' && d < me.nocode) ||
        doneKinds.has('code') ||
        doneKinds.has('again')
      )
        return false;
      const old = again.find((x) => x.nx && x.nx <= d);
      if (old) {
        put({
          key: 'again:' + old.p.id,
          n: `Solve again: ${old.p.n2 || old.p.id}`,
          how: HOW.again,
          kind: 'again',
          ref: [old.p.id],
          url: (old.p.url as string) || null,
          m: 25,
        });
        old.nx = null;
        return true;
      }
      const p = problems[nextProblem];
      if (!p) return false;
      put({ key: 'code:' + p.key, n: p.n, how: HOW.code, kind: 'code', ref: [p.key], url: p.url, m: LEN });
      nextProblem++;
      return true;
    };

    if (!off) {
      const planned = did.length + (running ? 1 : 0) + picked.length + room,
        turn = gap(me.made, d);
      const hadRecall = doneKinds.has('recall'),
        hadCode = doneKinds.has('code') || doneKinds.has('again');
      const codeOn = me.practice !== 'off' && !focus && !(typeof me.nocode === 'string' && d < me.nocode);
      const had = hadRecall || hadCode;
      if (planned >= 4) {
        // a full day: one recall, study, one problem
        if (room > 0 && !hadRecall) recall();
        const keep = codeOn && !hadCode ? 1 : 0;
        while (room > keep && learn());
        if (room > 0 && !hadCode) code();
      } else if (planned >= 2) {
        // two or three sessions: study first, and one place shared by recall and coding on alternate days
        if (!had && room > 0 && (room > 1 || doneKinds.has('learn') || doneKinds.has('revise'))) {
          if (turn % 2 === 0) {
            if (!recall()) code();
          } else if (!code()) recall();
        }
      } else if (planned === 1 && room > 0) {
        // study, recall, study, coding
        if (turn % 4 === 1) recall();
        else if (turn % 4 === 3) code();
      }
      while (room > 0 && learn(1));
      while (room > 0 && isToday && !!day?.mo && learn(2));
      if (codeOn && room > 0 && !hadCode && !picked.some((r) => r.kind === 'code' || r.kind === 'again')) code();
      if (room > 0 && !hadRecall && !picked.some((r) => r.kind === 'recall')) recall();
      // "Not today": the day is planned as before and only that session goes, so its place stays empty
      if (cant.size) {
        const put = (r: Row) =>
          r.kind === 'learn'
            ? cant.has('top:' + r.ref![0])
            : r.kind === 'code' || r.kind === 'again'
              ? cant.has('code')
              : r.kind === 'recall'
                ? r.ref!.some((id) => cant.has('rec:' + id))
                : cant.has(r.key);
        const gone = picked.filter(put);
        for (let k = picked.length - 1; k >= 0 && gone.length < skipped; k--)
          if (!gone.includes(picked[k]) && picked[k].kind !== 'task') gone.push(picked[k]);
        for (const r of gone) {
          giveBack(r);
          picked.splice(picked.indexOf(r), 1);
        }
      }
      // the session that makes the day count comes first: study before a recall or a problem
      const rank = (r: Row) =>
        r.kind === 'task'
          ? 0
          : planned >= 4
            ? r.kind === 'recall'
              ? 1
              : r.kind === 'code' || r.kind === 'again'
                ? 3
                : 2
            : r.kind === 'recall' || r.kind === 'code' || r.kind === 'again'
              ? 3
              : 2;
      picked.sort((x, y) => rank(x) - rank(y));
    }

    // put the chosen sessions on the clock: 10 minutes between them, half an hour after every third
    const fixedTime = (r: Row) => {
      const t = r.kind === 'task' && w.tasks.find((x) => x.id === r.ref![0]);
      return t && t.pt && (t.pd === d || t.rep) ? mins(t.pt) : null;
    };
    const placed: Row[] = [];
    let open = spans.map((x) => [...x] as Span);
    for (const r of picked) {
      const t = fixedTime(r);
      if (t == null) continue;
      const m = r.b;
      r.a = Math.max(t, 0);
      r.b = r.a + m;
      placed.push(r);
      open = open.flatMap(
        ([x, y]) =>
          (r.b <= x || r.a >= y
            ? [[x, y]]
            : [
                [x, r.a - 5],
                [r.b + 5, y],
              ]
          ).filter(([p, q]) => q - p >= 10) as Span[],
      );
    }
    if (isToday) {
      for (const r of picked) r.b = Math.max(10, r.b - spentOn(day, r.key)); // stopped earlier: only the rest is left
      if (day?.mo && !open.some(([a, b]) => b - a >= LEN))
        open.push([Math.max(start, now.minute), Math.max(start, now.minute) + 180]); // one more session was asked for after the study time
    }
    let since = did.length % 3;
    const over: Row[] = [];
    for (const r of picked) {
      if (placed.includes(r)) continue;
      const m = day?.lite ? Math.min(20, r.b) : r.b;
      let at = open.findIndex(([a, b]) => b - up5(a) >= m);
      if (at < 0) at = open.findIndex(([a, b]) => b - up5(a) >= Math.max(15, m * 0.6));
      if (at < 0) {
        over.push(r);
        continue;
      }
      const a = up5(open[at][0]);
      r.a = a;
      r.b = Math.min(a + m, open[at][1]);
      placed.push(r);
      since = (since + 1) % 3;
      const rest = open[at][1];
      open[at][0] = r.b + (since === 0 ? 30 : 10);
      if (open[at][0] >= rest) open.splice(at, 1); // full
    }
    // no clock time left for it: hand it back so that a later day takes it
    for (const r of over) giveBack(r);
    placed.sort((a, b) => a.a - b.a);
    if (running && runRow) placed.unshift({ ...runRow, a: running.a, b: running.a + running.m, running: true });
    for (const x of did)
      rows.push({
        key: x.key,
        type: 'session',
        a: mins(x.a) - x.m + (mins(x.a) < mins(me.flip) ? 1440 : 0),
        b: mins(x.a) + (mins(x.a) < mins(me.flip) ? 1440 : 0),
        n: x.n,
        s: x.s,
        kind: x.t as Kind,
        done: true,
      });
    rows.push(...placed);
    rows.sort((a, b) => a.a - b.a || a.b - b.b);
    const first = rows.find((r) => r.type === 'session');
    if (first) first.key1 = true;
    const sessions = placed.length + did.length;
    const spare = Math.max(0, n - sessions);
    spareAt.push(off ? 0 : spare);
    out.push({ d, rows, sessions, spare, focus, off });

    function giveBack(r: Row) {
      if (r.kind === 'learn') {
        const x = topics.find((y) => y.t.id === r.ref![0])!;
        x.left++;
        x.d = x.t.d || null;
        x.rn = null;
      } else if (r.kind === 'recall')
        for (const id of r.ref!) {
          const x = topics.find((y) => y.t.id === id)!;
          x.r = Math.max(0, x.r - 1);
          x.rn = addDays(d, 1);
        }
      else if (r.kind === 'revise') {
        const id = r.key.split(':')[1];
        revised.set(id, (revised.get(id) || 1) - 1);
      } else if (r.kind === 'paper') papers.delete(r.key.split(':')[1]);
      else if (r.kind === 'task') {
        const x = tasks.find((y) => y.t.id === r.ref![0]);
        if (x) x.left += r.b;
      } else if (r.kind === 'code') nextProblem--;
      else if (r.kind === 'again') {
        const x = again.find((y) => y.p.id === r.ref![0]);
        if (x) x.nx = addDays(d, 1);
      }
    }
    /** The running session as a row. It also counts as done for the rest of the plan, so that it isn't planned a second time. */
    function take(key: string, m: number): Row {
      const [kind, rest] = [key.split(':')[0], key.slice(key.indexOf(':') + 1)],
        base = { key, type: 'session' as const, a: 0, b: 0 };
      const mark = (s: string | null | undefined, k: Kind) => {
        used.add(key);
        doneKinds.add(k);
        if (k === 'learn') lastRef = key;
        if (s) {
          count.set(s, (count.get(s) || 0) + 1);
          touched.set(s, d);
        }
      };
      const until = (s: string) => {
        const e = examOf(s, d);
        return e ? gap(d, e.d) : null;
      };
      if (kind === 'top') {
        const x = topics.find((y) => y.t.id === rest.split('#')[0]);
        mark(x?.t.s, 'learn');
        if (x && x.left > 0 && !--x.left) {
          x.d = d;
          x.r = 0;
          x.rn = addDays(d, recallGap(0, until(x.t.s)));
        }
        return {
          ...base,
          n: x ? partName(x.t, Number(rest.split('#')[1]) || 0) : 'Study',
          s: x?.t.s,
          kind: 'learn',
          ref: x ? [x.t.id] : [],
          how: HOW.learn,
        };
      }
      if (kind === 'rec') {
        const pack = rest
          .split('+')
          .map((id) => topics.find((y) => y.t.id === id))
          .filter((x): x is SimTopic => !!x);
        mark(null, 'recall');
        for (const x of pack) {
          x.r++;
          x.rn = x.r > 3 ? null : addDays(d, recallGap(x.r, until(x.t.s)));
          touched.set(x.t.s, d);
        }
        return {
          ...base,
          n: pack.length === 1 ? `Recall ${pack[0].t.n}` : `Recall ${pack.length} topics`,
          kind: 'recall',
          ref: pack.map((x) => x.t.id),
          how: HOW.recall,
        };
      }
      if (kind === 'rev' || kind === 'paper') {
        const e = w.dated.find((x) => x.id === rest.split(':')[0]),
          part = e?.s ? scope(e, bySub.get(e.s) || []) : [],
          had = Number(rest.split(':')[1]) || 0,
          set = kind === 'rev' && part.length ? revisionSet(part, had) : [];
        mark(e?.s, kind === 'rev' ? 'revise' : 'paper');
        if (e) {
          if (kind === 'rev') revised.set(e.id, had + 1);
          else papers.add(e.id);
        }
        return {
          ...base,
          n: set.length ? revisionName(set) : `${e?.n || 'Exam'}: one timed paper`,
          s: e?.s,
          kind: kind === 'rev' ? 'revise' : 'paper',
          ref: set.map((x) => x.t.id),
          how: HOW[kind === 'rev' ? 'revise' : 'paper'],
        };
      }
      if (kind === 'task') {
        const [id, done] = rest.split(':'),
          t = w.tasks.find((x) => x.id === id),
          x = tasks.find((y) => y.t.id === id);
        mark(t?.s, 'task');
        if (x) x.left = Math.max(0, x.left - m - spentOn(day, key));
        return {
          ...base,
          n: t ? (t.rep?.length ? t.n : taskName(t, Number(done) || 0, LEN)) : 'Task',
          s: t?.s,
          kind: 'task',
          ref: t ? [t.id] : [],
          how: t?.note || t?.steps?.[0] || '',
          url: t?.url,
        };
      }
      const old = again.find((x) => x.p.id === rest),
        p = problems.find((x) => x.key === rest),
        o = w.probs.get(rest);
      mark(null, kind === 'again' ? 'again' : 'code');
      if (kind === 'again') {
        if (old) old.nx = null;
      } else if (problems[nextProblem]?.key === rest) nextProblem++;
      return {
        ...base,
        n: kind === 'again' ? `Solve again: ${o?.n2 || rest}` : p?.n || 'Coding practice',
        kind: kind === 'again' ? 'again' : 'code',
        ref: [rest],
        url: p?.url || (o?.url as string),
        how: HOW[kind === 'again' ? 'again' : 'code'],
      };
    }
  }

  // does everything fit before each exam?
  const fits: Fit[] = exams
    .filter((e) => e.s && bySub.has(e.s))
    .map((e) => {
      const all = scope(e, bySub.get(e.s!)!),
        left = all.filter((x) => x.left > 0 || (x.at != null && x.at >= e.d)).map((x) => x.t);
      const span = clamp(gap(today, e.d), 0, spareAt.length);
      return {
        ev: e,
        left,
        fits: !left.length,
        spare: spareAt.slice(0, span).reduce((a, b) => a + b, 0) * LEN,
        need: all.reduce((n, x) => n + (x.t.d ? 0 : Math.max(1, (x.t.m || 1) - (x.t.x || 0))), 0) * LEN,
      };
    });
  return { today, days: out, fits, focus: out[0].focus, missed, reduced };
}

/** A topic that takes two sessions says which one this is, so that the same name on two days isn't a puzzle. */
const partName = (t: Topic, done: number) => ((t.m || 1) > 1 ? `${t.n}, part\u00a0${done + 1}` : t.n);
/** A long task is planned in parts, and each says which one it is. */
const taskName = (t: Task, done: number, len: number) =>
  t.m > len * 1.4 ? `${t.n}, part\u00a0${Math.floor((done + 5) / len) + 1}` : t.n;

/** Everything that was planned since the last open day and wasn't done, and the day each one moved to. */
export function whatMoved(w: World, plan: Plan): { n: string; to: string }[] {
  const past = [...w.days.values()]
      .filter((x) => x.d < plan.today && x.pl?.length)
      .sort((a, b) => b.d.localeCompare(a.d))[0],
    since = past ? gap(past.d, plan.today) : 0;
  if (!past || since > 30) return [];
  // Cadence wasn't opened on the days in between, so ask the planner what they would have held
  const between =
    since > 1
      ? makePlan(w, { today: past.d, minute: 0, ms: 0 })
          .days.slice(1, since)
          .flatMap((x) => x.rows.filter((r) => r.type === 'session').map((r) => ({ key: r.key, n: r.n })))
      : [];
  const lines = [
    ...past.pl!.map((x) => ({ key: x.slice(0, x.indexOf('|')), n: x.slice(x.indexOf('|') + 1) })),
    ...between,
  ];
  const base = (key: string) => key.split('#')[0].split(':').slice(0, 2).join(':');
  const did = new Set(w.did.filter((x) => x.d >= past.d).map((x) => x.key)),
    seen = new Set<string>(),
    out: { n: string; to: string }[] = [];
  for (const { key, n } of lines) {
    if (did.has(key) || seen.has(base(key)) || /^(code|again|rec|rev|paper)/.test(key)) continue;
    const day = plan.days.find((x) => x.rows.some((r) => r.type === 'session' && !r.done && base(r.key) === base(key)));
    if (day) {
      seen.add(base(key));
      out.push({ n, to: day.d });
    }
  }
  return out;
}
