// Which step of the road a task belongs to. Cadence sorts a task by itself only when it is sure, and writes nothing. The guess is
// read from words that are really there (the task's name, its subject, the step's name and area), and each proposal says why.

import { addDays, gap } from '../dates';
import type { Task, World } from '../types';
import { areaName, domainOf } from './domains';
import { finishers } from './roadmap';
import { act, type Act } from './shared';
import type { Star } from './stars';
import type { Parts } from './types';

export interface Proposal {
  task: string;
  /** the step proposed, or nothing when no step matches well enough */
  star: string | null;
  area: string;
  why: string;
  /** other steps worth offering, the best first */
  picks: string[];
  /** sure enough to sort it without asking: two words agree, or one word and the area, and no other step does as well */
  sure: boolean;
}
/** Words that say nothing about what a task is about. */
const SMALL = new Set(
  'a an and the of to in on at by for from with or my your its this that is be it one two first next last all every each some more new step done do get make finish complete start begin learn practice practise study revise revision solve read watch write work task session day week about'.split(
    ' ',
  ),
);
/** The words of a name that carry its meaning, plurals made singular. */
const wordsOf = (n: string) =>
  new Set(
    (n.toLowerCase().match(/[\p{L}\p{N}₹+]+/gu) || [])
      .filter((x) => x.length > 1 && !SMALL.has(x))
      .map((x) =>
        x.length > 4 && x.endsWith('ies')
          ? x.slice(0, -3) + 'y'
          : x.length > 3 && /[^s]s$/.test(x)
            ? x.slice(0, -1)
            : x,
      )
      .filter((x) => !SMALL.has(x)),
  );
/** The steps a task can be part of: the student's own milestones and ladder steps that are still open. */
export const openSteps = (stars: Star[]) =>
  stars.filter((s) => (s.k === 'mile' || s.k === 'rung') && !s.seed && s.is !== 'done');
/** The name of the goal or ladder a step stands under. */
export const headOf = (s: Star, parts: Parts) =>
  parts.goals.find((g) => g.id === s.g)?.n || parts.ladders.find((l) => l.id === s.g)?.n || 'Other steps';
/** A tick on a step means something only where no number decides it. */
export const canFinish = (id: string, parts: Parts) =>
  parts.miles.some((m) => m.id === id && m.src === 'yes') || parts.rungs.some((r) => r.id === id);

export function proposals(w: World, parts: Parts, stars: Star[], today: string, all = false): Proposal[] {
  const open = openSteps(stars);
  if (!open.length) return [];
  const known = knownSteps(parts);
  const steps = open.map((s) => ({ s, words: wordsOf(s.n), area: domainOf(s, headOf(s, parts)) })),
    since = addDays(today, -60),
    out: (Proposal & { score: number; d: string; done: number })[] = [];
  for (const t of w.tasks) {
    // a link to a step that is no longer anywhere is no link: the task is sorted afresh
    if ((t.way && known.has(t.way)) || t.nw || t.del || (t.d ? !all && t.d < since : t.until && t.until < today)) continue;
    const sub = w.subs.find((x) => x.id === t.s),
      mine = wordsOf(t.n),
      subject = wordsOf(`${sub?.n || ''} ${sub?.sh || ''}`),
      // a habit, or plain study of a subject, is offered only where two of its words agree
      routine = !!t.rep?.length || (!!sub && [...mine].every((x) => subject.has(x))),
      area = domainOf({ n: `${t.n} ${sub?.n || ''}` }),
      d = t.d || t.pd || t.due || today;
    // a habit that feeds a counted milestone ("60 problems solved alone") is already counted by its number: not offered
    const ranked = steps
      .filter((x) => !routine || canFinish(x.s.id, parts))
      .map((x) => {
        const same = [...mine].filter((y) => x.words.has(y)).length,
          sameArea = area !== 'other' && x.area === area;
        return { ...x, same, sameArea, score: same * 2 + +sameArea + +(!!x.s.by && d <= x.s.by) };
      })
      .sort((a, b) => b.score - a.score || b.same - a.same || (a.s.by || '9').localeCompare(b.s.by || '9'));
    const best = ranked.find((x) => x.score >= 3 && x.same >= (routine ? 2 : 1));
    if (!best && routine) continue;
    const sure =
      !!best &&
      (best.same >= 2 || best.sameArea) &&
      !ranked.some((x) => x !== best && x.same >= best.same && +x.sameArea >= +best.sameArea);
    const near = ranked.filter((x) => x !== best && (x.same || x.sameArea)).slice(0, 3);
    out.push({
      task: t.id,
      star: best?.s.id ?? null,
      area: best ? best.area : area,
      why: best
        ? `Its words match “${best.s.n}”${best.sameArea ? ` and it is in ${areaName(area)}` : ''}.`
        : area !== 'other'
          ? `Looks like ${areaName(area)}, but no step of yours matches.`
          : 'No step of yours matches its words.',
      picks: near.map((x) => x.s.id),
      sure,
      score: best?.score ?? 0,
      d,
      done: t.d ? 1 : 0,
    });
  }
  // the surest first, then what is still ahead, the nearest first
  return out
    .sort(
      (a, b) =>
        b.score - a.score ||
        +!!b.picks.length - +!!a.picks.length ||
        a.done - b.done ||
        a.d.localeCompare(b.d) ||
        a.task.localeCompare(b.task),
    )
    .map(({ score: _s, d: _d, done: _n, ...p }) => p);
}

/** Every step a task may point at, also one that is let go or reached. */
export const knownSteps = (parts: Parts) => new Set([...parts.miles, ...parts.rungs].map((x) => x.id));
/** Two tasks of one name in one subject are the same work: an answer for one holds for the others. */
export const sameWork = (t: { n: string; s?: string | null }) =>
  `${t.s || ''}|${(t.n.toLowerCase().match(/[\p{L}\p{N}₹+]+/gu) || []).join(' ')}`;

export interface Sorting {
  /** where Cadence put a task by itself. Nothing of this is written: every device works out the same from the same plan. */
  auto: Map<string, { way: string; why: string }>;
  /** the ones it is not sure of, each with the others of the same name */
  ask: (Proposal & { also: string[] })[];
}
/**
 * Every task under its step. The student's own word (`way`, `nw`) always wins; where they said nothing Cadence sorts the
 * task only when it is sure, and asks about the open ones it is not sure of. A sorted task never finishes a step by itself.
 */
export function sorting(w: World, parts: Parts, stars: Star[], today: string): Sorting {
  const auto = new Map<string, { way: string; why: string }>(),
    ask = new Map<string, Proposal & { also: string[] }>(),
    known = knownSteps(parts),
    open = new Set(openSteps(stars).map((s) => s.id)),
    task = new Map(w.tasks.map((t) => [t.id, t])),
    said = new Map<string, { way?: string; nw?: boolean; n?: string }>();
  for (const t of w.tasks)
    if (!t.del && t.way && known.has(t.way)) said.set(sameWork(t), { way: t.way, n: t.n });
    else if (!t.del && t.nw) said.set(sameWork(t), { nw: true });
  // the same name as one the student has answered for: the same answer
  for (const t of w.tasks) {
    if (t.del || t.nw || (t.way && known.has(t.way))) continue;
    const x = said.get(sameWork(t));
    if (x?.way && open.has(x.way)) auto.set(t.id, { way: x.way, why: `You put “${x.n}” there.` });
  }
  const recent = addDays(today, -60);
  for (const p of proposals(w, parts, stars, today, true)) {
    const t = task.get(p.task)!,
      key = sameWork(t);
    if (auto.has(t.id) || said.get(key)?.nw) continue;
    if (p.sure && p.star) auto.set(t.id, { way: p.star, why: p.why });
    // a finished task, and one that matches nothing at all, is not worth a question
    else if (!t.d && (p.star || p.picks.length) && (t.d || '9') > recent) {
      const had = ask.get(key);
      if (had) had.also.push(t.id);
      else ask.set(key, { ...p, also: [] });
    }
  }
  return { auto, ask: [...ask.values()] };
}
/** The plan as the road reads it: the sorted tasks stand under their steps. */
export const sortedWorld = (w: World, s: Sorting): World =>
  s.auto.size
    ? { ...w, tasks: w.tasks.map((t) => (s.auto.has(t.id) ? { ...t, way: s.auto.get(t.id)!.way, fin: null } : t)) }
    : w;

type Named = { id: string; n: string };
const put = (t: Named, f: Record<string, string | number | null>, say: string): Act =>
  act([{ b: 'tasks', id: t.id, f }], say);
export const linkTask = (t: Named, star: Named, fin = false): Act =>
  put(t, { way: star.id, fin: fin ? 1 : null, nw: null }, `${t.n} is part of ${star.n}`);
export const unlinkTask = (t: Named): Act => put(t, { way: null, fin: null }, `${t.n} is on its own again`);
export const notOnRoad = (t: Named): Act => put(t, { way: null, fin: null, nw: 1 }, `${t.n} is part of no road`);
/** `way` too: on a task that Cadence sorted, the student's tick also makes the place their own. */
export const setFinishes = (t: Named & { way?: string | null }, on: boolean): Act =>
  put(
    t,
    { fin: on ? 1 : null, ...(t.way ? { way: t.way } : {}) },
    on ? `Finishing ${t.n} completes its step` : `${t.n} only counts toward its step`,
  );
/** One answer for every task of the same name, in one step with one undo. */
export const answerAll = (l: Named[], f: { way: string | null; nw: 1 | null }, say: string): Act =>
  act(
    l.map((t) => ({ b: 'tasks', id: t.id, f: { ...f, fin: null } })),
    say,
  );

/** "Open it again" for a step that a task closed: the tasks stay done, they only no longer finish it. */
export const openByTask = (w: World, step: Named): Act =>
  act(
    finishers(w, step.id).map((t) => ({ b: 'tasks', id: t.id, f: { fin: null } })),
    `Open again: ${step.n}`,
  );

export interface Clash {
  task: Task;
  /** the day the task stands on, after the step's own */
  day: string;
  /** where the task can go: the day before the step's date, never before today. Null when that date has passed. */
  to: string | null;
}
/** Tasks of a step that are planned, or else due, after the step's date. */
export const clashes = (w: World, id: string, by: string | null, today: string): Clash[] =>
  !by
    ? []
    : w.tasks.flatMap((t) => {
        const day = t.way === id && !t.d && !t.del && !t.rep?.length ? t.pd || t.due : null;
        if (!day || day <= by) return [];
        const before = addDays(by, -1);
        return [{ task: t, day, to: gap(today, by) < 0 ? null : before < today ? today : before }];
      });
export const moveBefore = (c: Clash, to: string): Act =>
  act(
    [{ b: 'tasks', id: c.task.id, f: { pd: to, ...(c.task.from && c.task.from > to ? { from: null } : {}) } }],
    `Moved: ${c.task.n}`,
  );
