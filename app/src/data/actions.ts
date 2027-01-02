// Everything a student can do, as plain functions. Each one turns an intention into a list of changes.

import { shortOf } from '../content';
import type { TopicRow } from '../content/colleges';
import { addDays, clock, gap, hhmm, mins, minuteOf, near, shortDate, up5 } from '../model/dates';
import type { Parsed } from '../model/parse';
import { lateSince } from '../model/day';
import { putOff, readyChange, recallGap, revisionDays, spentOn, type Plan, type Row } from '../model/planner';
import { answer, type How } from '../model/parts/practice';
import type { Change, Dated, Flat, Task } from '../model/types';
import { change, logOf, newId, tick, today, world } from './store';

const nowMin = () => minuteOf(new Date(), world.value.me.flip);
const anchor = () => up5(nowMin());
export const dayChange = (d: string, f: Record<string, Flat>): Change => ({
  b: logOf(d),
  id: d,
  f: { k: 'day', d, ...f },
});
const nextExam = (s?: string | null) =>
  world.value.dated.find((e) => e.k === 'exam' && e.s === s && e.d >= today.value && e.st !== 'skip');
const toExam = (s?: string | null) => {
  const e = nextExam(s);
  return e ? gap(today.value, e.d) : null;
};

/** The first look at a day: remember what was planned, so that tomorrow can say what moved. */
export function beginDay(plan: Plan) {
  const d = plan.today,
    day = world.value.days.get(d);
  if (day?.pl) return;
  const rows = plan.days[0].rows.filter((r) => r.type === 'session' && !r.done);
  const late = lateSince(world.value, d).map((t) => t.id);
  change([
    dayChange(d, {
      an: day?.an ?? anchor(),
      pl: rows.map((r) => `${r.key}|${r.n}`.slice(0, 160)),
      pa: rows.map((r) => `${r.key}|${Math.round(r.a)}|${Math.round(r.b)}`),
      pn: plan.days[0].places,
      ...(late.length ? { la: late } : {}),
    }),
  ]);
}
export const reanchor = () => change([dayChange(today.value, { an: anchor() })]);

export function start(r: Row) {
  change([dayChange(today.value, { ri: r.key, ra: Date.now(), rm: r.b - r.a })]);
  tick.value = Date.now();
}
/** Stops the running session. The minutes already spent are kept, so that only the rest is planned. */
export function pause() {
  const day = world.value.days.get(today.value);
  if (!day?.ri) return;
  const now = day.ra ? Math.round((Date.now() - day.ra) / 6e4) : 0,
    whole = spentOn(day, day.ri) + Math.min(now, (day.rm || 45) - 10);
  change(
    [
      dayChange(today.value, {
        ri: null,
        ra: null,
        rm: null,
        an: anchor(),
        ...(now >= 3
          ? { sp: [...(day.sp || []).filter((x) => !x.startsWith(day.ri + '|')), `${day.ri}|${whole}`] }
          : {}),
      }),
    ],
    now >= 3 ? 'Stopped. The rest is still in today' : '',
  );
}
export function moreTime(m = 10) {
  const day = world.value.days.get(today.value);
  if (day?.ri) change([dayChange(today.value, { rm: (day.rm || 45) + m })]);
}

export type Recalled = 'most' | 'half' | 'blank';
export interface Outcome {
  recalled?: Record<string, Recalled>;
  help?: boolean;
  notDone?: boolean;
}

export function finish(r: Row, o: Outcome = {}) {
  const w = world.value,
    d = today.value,
    day = w.days.get(d),
    out: Change[] = [];
  const before = spentOn(day, r.key),
    spent =
      before + (r.running && day?.ra ? Math.max(5, Math.min(240, Math.round((Date.now() - day.ra) / 6e4))) : r.b - r.a);
  out.push({
    b: logOf(d),
    id: `${d}:${r.key}`,
    f: {
      k: 'did',
      d,
      key: r.key,
      n: r.n,
      s: r.s || null,
      m: spent,
      pm: before + (r.running ? day?.rm || r.b - r.a : r.b - r.a),
      a: hhmm(nowMin()),
      t: r.kind || 'task',
    },
  });
  if (r.kind === 'learn') {
    const t = w.tops.find((x) => x.id === r.ref![0]);
    if (t) {
      const x = (t.x || 0) + 1,
        whole = x >= (t.m || 1) && !o.notDone;
      out.push({
        b: 'study',
        id: t.id,
        f: {
          x: o.notDone && x >= (t.m || 1) ? t.x || 0 : x,
          pd: null,
          pt: null,
          ...(whole ? { d, r: 0, rn: addDays(d, recallGap(0, toExam(t.s))) } : {}),
        },
      });
    }
  }
  if (r.kind === 'recall')
    for (const id of r.ref || []) {
      const t = w.tops.find((x) => x.id === id);
      if (!t) continue;
      const how = o.recalled?.[id] || 'most',
        late = t.rn ? gap(t.rn, d) : 0,
        was = late > 2 * recallGap(t.r || 0, null) ? 0 : t.r || 0;
      if (how === 'blank')
        out.push({ b: 'study', id, f: { d: null, x: Math.max(0, (t.m || 1) - 1), r: null, rn: null } });
      else {
        const stage = how === 'most' ? was + 1 : was;
        out.push({ b: 'study', id, f: { r: stage, rn: stage > 3 ? null : addDays(d, recallGap(stage, toExam(t.s))) } });
      }
    }
  if (r.kind === 'task') {
    const t = w.tasks.find((x) => x.id === r.ref![0]);
    if (t && !t.rep?.length) {
      const x = (t.x || 0) + before + (r.b - r.a),
        whole = x >= t.m - 4 && !o.notDone;
      out.push({ b: 'tasks', id: t.id, f: whole ? { d, x } : { x: Math.min(x, t.m - 10), pd: null, pt: null } });
    }
  }
  if (r.kind === 'code' || r.kind === 'again')
    out.push(solved(r.ref![0], r.n.replace(/^Solve again: /, ''), r.url || null, o.help ? 'help' : 'alone'));
  out.push(dayChange(d, { an: anchor(), ...(day?.ri === r.key ? { ri: null, ra: null, rm: null } : {}) }));
  change(out, 'Done: ' + r.n);
}

/** One rule for every place where a problem is answered: see answer() in src/model/parts/practice.ts. */
export const solved = (key: string, n: string, url: string | null, how: How): Change =>
  answer(world.value, { key, n, url: url || '' }, how, today.value).changes[0];

export function cantToday(r: Row) {
  const d = today.value,
    day = world.value.days.get(d),
    key = r.kind === 'learn' ? 'top:' + r.ref![0] : r.kind === 'code' || r.kind === 'again' ? 'code' : r.key;
  const out: Change[] = [{ b: logOf(d), id: `${d}:x:${key}`, f: { k: 'cant', d, key } }];
  if (r.kind === 'recall')
    for (const id of r.ref || [])
      out.push({ b: logOf(d), id: `${d}:x:rec:${id}`, f: { k: 'cant', d, key: 'rec:' + id } });
  const t = r.kind === 'task' && world.value.tasks.find((x) => x.id === r.ref![0]);
  if (t && t.pd && !t.rep) out.push({ b: 'tasks', id: t.id, f: { pd: addDays(d, 1) } });
  if (day?.ri === r.key) out.push(dayChange(d, { ri: null, ra: null, rm: null, an: anchor() }));
  change(out, 'Not today: ' + r.n);
}
/** Puts a topic or a task on one day, and at one time if the student wants that. */
export function moveTo(r: Row, d: string, at: string | null = null, also: Record<string, Flat> = {}) {
  const id = r.ref![0],
    isTask = r.kind === 'task',
    out: Change[] = [{ b: isTask ? 'tasks' : 'study', id, f: { pd: d, pt: at, ...also } }];
  if (d > today.value)
    out.push({
      b: logOf(today.value),
      id: `${today.value}:x:${isTask ? r.key : 'top:' + id}`,
      f: { k: 'cant', d: today.value, key: isTask ? r.key : 'top:' + id },
    });
  change(out, `Moved to ${near(d, today.value)}: ${r.n}`);
}

export const oneMore = () => {
  const d = today.value,
    w = world.value,
    mine = (l: { d: string }[]) => l.filter((x) => x.d === d);
  change([
    dayChange(d, {
      mo: mine(w.did).length + putOff((mine(w.cant) as typeof w.cant).map((x) => x.key)) + 1,
      an: anchor(),
    }),
  ]);
};
export const lighter = (d: string, on: boolean) =>
  change(
    [dayChange(d, { lite: on ? 1 : null, ...(d === today.value ? { an: anchor() } : {}) })],
    on ? `Light day ${near(d, today.value)}` : 'Back to the usual plan',
  );
export const dayOff = (d: string, on: boolean, to?: string | null) => {
  const days = Array.from({ length: Math.min(60, Math.max(0, gap(d, to || d))) + 1 }, (_, i) => addDays(d, i));
  change(
    days.map((x) => dayChange(x, { off: on ? 1 : null })),
    !on
      ? `Studying ${near(d, today.value)}`
      : days.length > 1
        ? `${days.length} days off, from ${shortDate(d)}`
        : `Day off ${near(d, today.value)}`,
  );
};

export function busyOnce(d: string, a: string, b: string, n: string) {
  const old = world.value.days.get(d)?.busy || [];
  change(
    [dayChange(d, { busy: [...old, `${a}-${b} ${n}`.slice(0, 80)], ...(d === today.value ? { an: anchor() } : {}) })],
    `No study ${near(d, today.value)}, ${clock(mins(a))} to ${clock(mins(b))}`,
  );
}

// ── subjects, topics, exams, tasks ───────────────────────────────────────
export const freeColour = (used: number[]) => {
  for (let i = 0; i < 8; i++) if (!used.includes(i)) return i;
  return used.length % 8;
};
export function subjectChanges(
  n: string,
  /** name and sessions, and from an official syllabus also the unit and the lines inside */
  topics: TopicRow[],
  o: {
    /** where the topics come from: "official", "general" or nothing when the student wrote them */
    from?: string | null;
    code?: string;
    exam?: string;
    examName?: string;
    cov?: number | null;
    cr?: number;
    order: number;
    colour: number;
    ids?: string[];
  },
): Change[] {
  const id = newId('s'),
    out: Change[] = [
      {
        b: 'study',
        id,
        f: {
          k: 'sub',
          n: n.trim().slice(0, 60),
          sh: shortOf(n),
          c: o.colour,
          cr: o.cr || 3,
          hard: 2,
          o: o.order,
          ...(o.from ? { lst: o.from } : {}), // `src` is what the student studies from
          ...(o.code ? { code: o.code } : {}),
        },
      },
    ];
  topics.forEach(([t, m, unit, inside], i) =>
    out.push({
      b: 'study',
      id: newId('t'),
      f: {
        k: 'top',
        s: id,
        n: t.slice(0, 90),
        m,
        o: i,
        ...(unit ? { un: unit } : {}),
        ...(inside ? { in: inside } : {}),
      },
    }),
  );
  if (o.exam) out.push(examChange(o.examName || `${n} exam`, id, o.exam));
  return out;
}
export const examChange = (
  n: string,
  s: string | null,
  d: string,
  a: string | null = null,
  b: string | null = null,
  k = 'exam',
  url: string | null = null,
): Change => ({
  b: 'events',
  id: newId('e'),
  f: { k, n: n.slice(0, 90), s, d, a, b, url, ...(k === 'exam' ? { rv: revisionDays(today.value, d) } : {}) },
});
export function addSubject(n: string, topics: [string, number][], exam?: string) {
  const subs = world.value.subs;
  change(
    subjectChanges(n, topics, {
      exam,
      order: subs.length ? Math.max(...subs.map((s) => s.o || 0)) + 1 : 0,
      colour: freeColour(subs.map((s) => s.c)),
    }),
    `Added ${n}`,
  );
}
/** Reads a pasted syllabus. "Unit 1: Trees, Graphs, Hashing (8 hours)" gives three topics; "Trees | 2" is one that needs two sessions.
 *  Lists that are already clean (from a classmate or an AI) are taken line by line. */
export function readTopics(text: string, clean = false): [string, number][] {
  const out: string[] = [];
  for (let l of text.split('\n')) {
    l = l.trim();
    if (!clean) {
      if (
        /^[\s•*\-–\d.)(]*(text ?books?|references?|reference books?|suggested (books|reading)|further reading|e-?resources|course (outcomes?|objectives?))\b/i.test(
          l,
        )
      ) {
        if (/^[^:]*:?\s*$/.test(l) && /book|refer|read|resource/i.test(l)) break;
        continue;
      }
      l = l
        .replace(/^[\s•*\-–]*(unit|module|chapter|section)\s*[-–.:]?\s*(\d+|[IVX]+)\b\s*[-–:.)]*\s*/i, '')
        .replace(/[([]?\b\d+\s*(hours?|hrs?|lectures?|periods?|marks?|%)\b\.?[)\]]?/gi, '');
    }
    l = l.replace(/^[\s•*\-–]*(\d+[.)]\s*)*/, '').trim();
    const split = !clean && !/\|/.test(l) && (l.match(/[,;]/g) || []).length >= (l.length > 60 ? 1 : 2);
    // a full stop before a capital ends a topic too (written without looking back, which older iPhones can't read)
    out.push(
      ...(split
        ? l.replace(/([a-z)])\.\s+(?=[A-Z])/g, '$1\n').split(/[,;](?![^(]*\))|\n/)
        : clean
          ? [l]
          : l.split(';')),
    );
  }
  return out
    .map((x) =>
      x
        .replace(/^(and|&)\s+/i, '')
        .replace(/[\s.,:;–-]+$/, '')
        .trim(),
    )
    .filter((x) => x.length > 1 && /\p{L}/u.test(x))
    .slice(0, 80)
    .map((x) => {
      const y = x.match(/^(.*?)\s*\|\s*([1-4])$/),
        n = (y ? y[1] : x).slice(0, 90);
      return [n[0].toUpperCase() + n.slice(1), y ? +y[2] : 1];
    });
}
export function addTopics(s: string, topics: [string, number][]) {
  const last = Math.max(-1, ...world.value.tops.filter((t) => t.s === s).map((t) => t.o || 0));
  change(
    topics.map(([n, m], i) => ({ b: 'study', id: newId('t'), f: { k: 'top', s, n, m, o: last + 1 + i } })),
    topics.length === 1 ? 'Added ' + topics[0][0] : 'Topics added',
  );
}
export const editTopic = (id: string, f: Record<string, Flat>, label = '') => change([{ b: 'study', id, f }], label);
export function tickTopic(id: string, on: boolean) {
  const t = world.value.tops.find((x) => x.id === id);
  if (!t) return;
  change(
    [
      {
        b: 'study',
        id,
        f: on
          ? { d: today.value, x: t.m || 1, r: 0, rn: addDays(today.value, recallGap(0, toExam(t.s))) }
          : { d: null, x: null, r: null, rn: null },
      },
    ],
    on ? `Learnt: ${t.n}` : `Not learnt yet: ${t.n}`,
  );
}
export function removeSubject(id: string) {
  const w = world.value,
    s = w.subs.find((x) => x.id === id);
  change(
    [
      { b: 'study', id, f: { del: 1 } },
      ...w.tops.filter((t) => t.s === id).map((t) => ({ b: 'study', id: t.id, f: { del: 1 } })),
      ...w.dated.filter((e) => e.s === id && e.d >= today.value).map((e) => ({ b: 'events', id: e.id, f: { del: 1 } })),
      ...w.tasks.filter((t) => t.s === id && !t.d).map((t) => ({ b: 'tasks', id: t.id, f: { s: null } })),
    ],
    `Removed ${s?.n || 'subject'}`,
  );
}
export const removeItem = (b: string, id: string, n: string) => change([{ b, id, f: { del: 1 } }], `Removed ${n}`);
export const taskChange = (t: Partial<Task> & { n: string }): Change => ({
  b: 'tasks',
  id: newId('k'),
  f: { k: 'task', m: 45, ...t, n: t.n.slice(0, 140) },
});
export const saveTask = (id: string, f: Record<string, Flat>, label = 'Saved') =>
  change([{ b: 'tasks', id, f }], label);
export const saveDated = (e: Dated, f: Record<string, Flat>, label = 'Saved') =>
  change(
    [
      {
        b: 'events',
        id: e.id,
        f: { ...f, ...(f.d && e.k === 'exam' && f.d !== e.d ? { rv: revisionDays(today.value, String(f.d)) } : {}) },
      },
    ],
    label,
  );
export const setMe = (f: Record<string, Flat>, label = '') =>
  change([{ b: 'setup', id: 'me', f: { k: 'me', ...f } }], label);

/** "Ready": the lock before this exam or this deadline is lifted, or put back. */
export const setReady = (x: Dated | Task, on: boolean) =>
  change([readyChange(x, on)], on ? `Ready for ${x.n}. The other work is back` : `Not ready yet: ${x.n}`);

/** Saves what the quick-add line understood. */
export function addParsed(p: Parsed) {
  const d = p.d || today.value;
  if (p.kind === 'off') return dayOff(d, true, p.to);
  if (p.kind === 'break')
    return change(
      [{ b: 'events', id: newId('e'), f: { k: 'break', n: p.n, d, b: p.to || d } }],
      `No classes ${near(d, today.value)}`,
    );
  if (p.kind === 'busy') {
    if (p.rep)
      return change(
        [
          {
            b: 'setup',
            id: newId('b'),
            f: {
              k: 'busy',
              n: p.n,
              days: p.rep,
              a: p.a || '09:00',
              b: p.b || '10:00',
              t: /class/i.test(p.n) ? 'class' : 'other',
            },
          },
        ],
        `Added ${p.n} every week`,
      );
    return busyOnce(d, p.a || '09:00', p.b || '10:00', p.n);
  }
  if (p.kind === 'exam') {
    const x = examChange(p.n, p.s, d, p.a, p.b);
    if (p.to && p.to > d) x.f.to = p.to; // "mid sems 4 to 9 jan": a stretch of exams, whose papers come later
    return change([x], `Added ${p.n}, ${near(d, today.value)}`);
  }
  if (p.kind === 'event')
    return change(
      Array.from({ length: Math.min(13, Math.max(0, gap(d, p.to || d))) + 1 }, (_, i) =>
        examChange(p.n, p.s, addDays(d, i), p.a, p.b, 'event'),
      ),
      `Added ${p.n}, ${near(d, today.value)}`,
    );
  change(
    [
      taskChange({
        n: p.n,
        s: p.s,
        m: p.m || 45,
        // "call home at 8" is done on that day, "submit the record by Friday" is due on it
        due: p.rep || p.pin ? null : p.d,
        own: !p.rep && !p.pin && p.d && p.own ? 1 : null,
        dt: p.rep || p.pin ? null : p.a,
        pd: p.pin ? p.d : null,
        rep: p.rep,
        pt: p.rep || p.pin ? p.a : null,
        ...(p.way ? { way: p.way, fin: p.fin && !p.rep ? 1 : null } : {}),
      }),
    ],
    p.d ? `Added ${p.n}, ${p.pin ? '' : p.own ? 'aimed for ' : 'due '}${near(d, today.value)}` : `Added ${p.n}`,
  );
}
