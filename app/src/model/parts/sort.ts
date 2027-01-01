// Which step of the road a task belongs to. Cadence only proposes: nothing is linked until the student says so. The guess is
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

export function proposals(w: World, parts: Parts, stars: Star[], today: string): Proposal[] {
  const open = openSteps(stars);
  if (!open.length) return [];
  const steps = open.map((s) => ({ s, words: wordsOf(s.n), area: domainOf(s, headOf(s, parts)) })),
    since = addDays(today, -60),
    out: (Proposal & { score: number; d: string; done: number })[] = [];
  for (const t of w.tasks) {
    if (t.way || t.nw || t.del || (t.d ? t.d < since : t.until && t.until < today)) continue;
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

type Named = { id: string; n: string };
const put = (t: Named, f: Record<string, string | number | null>, say: string): Act =>
  act([{ b: 'tasks', id: t.id, f }], say);
export const linkTask = (t: Named, star: Named, fin = false): Act =>
  put(t, { way: star.id, fin: fin ? 1 : null, nw: null }, `${t.n} is part of ${star.n}`);
export const unlinkTask = (t: Named): Act => put(t, { way: null, fin: null }, `${t.n} is on its own again`);
export const notOnRoad = (t: Named): Act => put(t, { way: null, fin: null, nw: 1 }, `${t.n} is part of no road`);
export const setFinishes = (t: Named, on: boolean): Act =>
  put(t, { fin: on ? 1 : null }, on ? `Finishing ${t.n} completes its step` : `${t.n} only counts toward its step`);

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
