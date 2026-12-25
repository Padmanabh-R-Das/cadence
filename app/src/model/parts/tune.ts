// Making Cadence one's own: which parts of a page are shown, folded or hidden, and in which order.
// Only differences from the usual page are stored, so a part that is added to Cadence later shows up for everyone.
// Hiding never loses anything: hidden parts are listed at the end of the page's own settings, and one tap brings them back.

import type { Change, World } from '../types';
import { act, nothing, type Act } from './shared';

export type Page = 'today' | 'week' | 'subjects' | 'practice' | 'roadmap' | 'log';
export type Shape = 'show' | 'fold' | 'hide';
export interface PartDef {
  id: string;
  n: string;
  /** it may be folded, but not hidden, because the page makes no sense without it */
  must?: boolean;
}
export const PAGES: Record<Page, PartDef[]> = {
  today: [
    { id: 'wheel', n: 'The day and its clock', must: true },
    { id: 'call', n: 'The call for today' },
    { id: 'fill', n: 'Fill in the last two days' },
    { id: 'days', n: 'Days left' },
    { id: 'problems', n: "Today's problems" },
    { id: 'changes', n: 'What changed' },
    { id: 'yours', n: 'Only you can do' },
    { id: 'doubts', n: 'Doubts' },
    { id: 'inbox', n: 'Notes to sort' },
  ],
  week: [
    { id: 'days', n: 'The next seven days', must: true },
    { id: 'fits', n: 'Does it fit?' },
    { id: 'aim', n: 'What this week is for' },
    { id: 'load', n: 'How full this week is' },
    { id: 'hours', n: 'Your timetable' },
    { id: 'later', n: 'Dates ahead' },
    { id: 'weeks', n: 'The weeks after this one' },
    { id: 'missed', n: 'Work you missed' },
    { id: 'out', n: 'Left out on purpose' },
  ],
  subjects: [
    { id: 'rings', n: 'All subjects', must: true },
    { id: 'topics', n: 'The topics of one subject', must: true },
    { id: 'fits', n: 'Does it fit?' },
    { id: 'doubts', n: 'Doubts' },
    { id: 'paused', n: 'Paused subjects' },
  ],
  practice: [
    { id: 'today', n: "Today's problems", must: true },
    { id: 'map', n: 'Step map', must: true },
    { id: 'back', n: 'Comes back' },
    { id: 'mistakes', n: 'Mistake notebook' },
    { id: 'code', n: 'Code check' },
    { id: 'weak', n: 'Still weak' },
    { id: 'contests', n: 'Contests ahead' },
  ],
  roadmap: [
    { id: 'road', n: 'The long road', must: true },
    { id: 'miles', n: 'Milestones' },
    { id: 'phase', n: 'This phase' },
    { id: 'ladders', n: 'Ladders' },
    { id: 'events', n: 'Did you go?' },
  ],
  log: [
    { id: 'rays', n: 'The days', must: true },
    { id: 'look', n: 'Look up a day', must: true },
    { id: 'line', n: 'In your own words' },
    { id: 'showed', n: 'What you showed' },
    { id: 'week', n: 'Last week' },
    { id: 'changed', n: 'What changed' },
    { id: 'share', n: 'A report to share' },
  ],
};

export interface PartView extends PartDef {
  shape: Shape;
}
export interface PageView {
  /** in the student's order, without the hidden ones */
  parts: PartView[];
  hidden: PartView[];
  /** everything in order, for the settings of the page */
  all: PartView[];
  /** nothing was changed on this page */
  usual: boolean;
}
const field = (p: Page) => 'pg_' + p;
/** The stored list holds "id" or "id:fold" or "id:hide", in the student's order. */
function stored(w: World, page: Page): { id: string; shape: Shape }[] {
  const l = w.me[field(page)],
    known = new Map(PAGES[page].map((x) => [x.id, x])),
    seen = new Set<string>();
  return (Array.isArray(l) ? (l as unknown[]) : []).flatMap((x) => {
    const [id, s] = String(x).split(':'),
      def = known.get(id);
    if (!def || seen.has(id)) return [];
    seen.add(id);
    return [
      {
        id,
        shape: s === 'fold' ? ('fold' as const) : s === 'hide' && !def.must ? ('hide' as const) : ('show' as const),
      },
    ];
  });
}
export function pageView(w: World, page: Page): PageView {
  const mine = stored(w, page),
    defs = PAGES[page],
    all = mine.map((x): PartView => ({ ...defs.find((d) => d.id === x.id)!, shape: x.shape }));
  // a part this device doesn't find in the list is new: it goes behind the part it usually follows
  defs.forEach((d, i) => {
    if (all.some((x) => x.id === d.id)) return;
    const before = defs
      .slice(0, i)
      .reverse()
      .find((y) => all.some((x) => x.id === y.id));
    all.splice(before ? all.findIndex((x) => x.id === before.id) + 1 : 0, 0, { ...d, shape: 'show' });
  });
  return {
    all,
    parts: all.filter((x) => x.shape !== 'hide'),
    hidden: all.filter((x) => x.shape === 'hide'),
    usual: !mine.length,
  };
}
const save = (page: Page, all: PartView[]): Change => {
  const same = all.every((x, i) => x.shape === 'show' && x.id === PAGES[page][i].id);
  return {
    b: 'setup',
    id: 'me',
    f: { k: 'me', [field(page)]: same ? null : all.map((x) => (x.shape === 'show' ? x.id : `${x.id}:${x.shape}`)) },
  };
};
export function shapePart(w: World, page: Page, id: string, shape: Shape): Act {
  const v = pageView(w, page),
    x = v.all.find((y) => y.id === id);
  if (!x || x.shape === shape || (x.must && shape === 'hide')) return nothing;
  return act(
    [
      save(
        page,
        v.all.map((y) => (y.id === id ? { ...y, shape } : y)),
      ),
    ],
    shape === 'hide'
      ? `Hidden: ${x.n}. It is kept, and one tap brings it back.`
      : shape === 'fold'
        ? `Folded: ${x.n}`
        : `Shown: ${x.n}`,
  );
}
/** Puts a part at this place, counted from 0 among the parts that are shown. */
export function placePart(w: World, page: Page, id: string, at: number): Act {
  const v = pageView(w, page),
    x = v.parts.find((y) => y.id === id);
  if (!x) return nothing;
  const rest = v.parts.filter((y) => y.id !== id),
    i = Math.max(0, Math.min(rest.length, at)),
    order = [...rest.slice(0, i), x, ...rest.slice(i)];
  if (order.every((y, j) => y.id === v.parts[j].id)) return nothing;
  return act([save(page, [...order, ...v.hidden])], `Moved: ${x.n}`);
}
export const usualPage = (w: World, page: Page): Act =>
  pageView(w, page).usual
    ? nothing
    : act([{ b: 'setup', id: 'me', f: { k: 'me', [field(page)]: null } }], 'The usual page is back');
