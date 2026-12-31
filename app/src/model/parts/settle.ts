// Settling in: for the first seven days, one small real thing a day, shown as a row on Today. It can be done, or put away for
// good, and it never stands in the way of the plan. Some are seen as done from the data itself.
import { gap } from '../dates';
import type { World } from '../types';

export interface Settle {
  id: string;
  /** what to do, in one line */
  n: string;
  /** why it helps */
  why: string;
  /** where it is done: a part of Cadence, or a sheet */
  go: 'today' | 'ai' | 'dates' | 'roadmap' | 'practice' | 'week' | 'briefing';
}
export const DAYS: Settle[] = [
  { id: 's1', n: 'Finish one sitting with the clock', why: 'Start the first task, tick its steps and stop. Cadence learns how long things really take you.', go: 'today' },
  { id: 's2', n: 'Connect your own AI', why: 'Let ChatGPT, Gemini or Claude read your plan as text and suggest changes. No key, nothing it can break.', go: 'ai' },
  { id: 's3', n: 'Add your next exam', why: 'With a date, the plan works backwards from it and revision comes on time.', go: 'dates' },
  { id: 's4', n: 'Open the star map', why: 'Pick where the next years lead: an internship, GATE, your own product. The plan keeps that road in sight.', go: 'roadmap' },
  { id: 's5', n: 'Solve today’s practice problem', why: 'One problem a day, in order, and the ones you struggled with come back.', go: 'practice' },
  { id: 's6', n: 'Look at your week', why: 'Drag a task to another day and see the rest make room.', go: 'week' },
  { id: 's7', n: 'Read your morning briefing', why: 'One page: where things stand, what waits, what is near. Read it first each day.', go: 'briefing' },
]; // prettier-ignore

/** Which day of settling in it is: 1 on the day the plan was made, up to 7. 0 after that, or when it was put away. */
export function settleDay(w: World, today: string): number {
  if (w.me.stlOff || !w.me.made) return 0;
  const n = gap(String(w.me.made), today) + 1;
  return n >= 1 && n <= 7 ? n : 0;
}
/** Done by the student's word, or seen in the data. */
export function settled(w: World, id: string): boolean {
  if (((w.me.stl as string[] | null) || []).includes(id)) return true;
  if (id === 's1') return w.did.length > 0;
  if (id === 's3') return w.dated.some((e) => e.k === 'exam' && e.st !== 'skip');
  if (id === 's4') return w.goals.length > 0;
  if (id === 's5') return [...w.probs.values()].some((p) => !p.pre);
  return false;
}
/** The row to show today: the first thing not yet done among the days so far, so a missed day is not lost. */
export function settleNow(w: World, today: string): (Settle & { day: number }) | null {
  const n = settleDay(w, today);
  if (!n) return null;
  const x = DAYS.slice(0, n).find((d) => !settled(w, d.id));
  return x ? { ...x, day: n } : null;
}

/**
 * The parts of Today in the first week: six that matter from the first day, and the rest arriving with the days of settling
 * in, so day one is not a wall of sixteen. null means all of them. Nothing is removed: the rest are listed, each with a line.
 */
export const CORE = ['dates', 'week', 'known', 'why', 'doubts', 'inbox'];
const COMES: Record<number, string[]> = {
  1: ['floor', 'track'],
  2: ['poc', 'tell', 'changed'],
  3: ['results'],
  5: ['code', 'contests'],
  6: ['fill'],
  7: ['you'],
};
export function partsOn(w: World, today: string): Set<string> | null {
  const n = settleDay(w, today);
  if (!n || Array.isArray(w.me.hid)) return null; // after the first week, or once the student chose their own parts
  return new Set([...CORE, ...Object.entries(COMES).flatMap(([d, l]) => (Number(d) < n ? l : []))]);
}
