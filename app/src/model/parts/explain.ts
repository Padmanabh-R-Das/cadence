// "Explain this step" and "Where this comes from": which catalog step a star is, what to ask the student's own AI when it is
// none, how old a source may be, and which catalog paths stand behind each ready road. Nothing is guessed beyond the words.
import type { Catalog, CatalogArea, CatalogPath, CatalogStep } from '../../content/catalog';
import { gap } from '../dates';

export interface Found {
  area: CatalogArea;
  path: CatalogPath;
  step: CatalogStep;
  /** found by its name, not remembered from the day it was added */
  byName: boolean;
}
export const plainName = (n: string) =>
  n
    .toLowerCase()
    .replace(/[^a-z0-9₹]+/g, ' ')
    .trim();
/** Words that say nothing about what a step is. */
const EMPTY = new Set(
  'a an and or the of in on to for with by at from your my one two is be it as into up out do done'.split(' '),
);
const words = (n: string) =>
  new Set(
    plainName(n)
      .split(' ')
      .filter((w) => w && !EMPTY.has(w))
      .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w)),
  );
/** A step's name as a key that survives steps being added or reordered in the catalog. */
export const stepKey = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** The step a star remembers: "areaId/pathId/stepKey" (a number there is read as a position, for safety). */
export function catalogStepAt(cat: string | null | undefined, catalog: Catalog): Found | null {
  const [a, p, k] = (cat || '').split('/'),
    area = catalog.areas.find((x) => x.id === a),
    path = area?.paths.find((x) => x.id === p),
    step = !k ? undefined : /^\d+$/.test(k) ? path?.steps[Number(k)] : path?.steps.find((x) => stepKey(x.n) === k);
  return area && path && step ? { area, path, step, byName: false } : null;
}
/** For a star that remembers none: a step of its own area with the same name, or with most of the same words. */
export function catalogStepFor(name: string, areaId: string, catalog: Catalog): Found | null {
  const area = catalog.areas.find((x) => x.id === areaId);
  if (!area) return null;
  const all = area.paths.flatMap((path) => path.steps.map((step) => ({ area, path, step, byName: true }))),
    same = all.find((x) => plainName(x.step.n) === plainName(name));
  if (same) return same;
  const mine = words(name);
  let best: Found | null = null,
    most = 0;
  for (const x of all) {
    const theirs = words(x.step.n),
      both = [...mine].filter((w) => theirs.has(w)).length,
      // of two with as many of the star's words, the one with less besides them
      score = both + both / (theirs.size || 1);
    if (both >= 2 && both >= 0.6 * mine.size && score > most) [best, most] = [x, score];
  }
  return best;
}
/** What the student copies to their own AI, for a step the catalog does not know. */
export function explainPrompt(
  star: { n: string; by?: string | null },
  goalName: string,
  areaName: string,
): string {
  return `Please explain one step of my study plan. I am a student and can give it 1 to 2 hours a day.

Step: ${star.n}
${star.by ? `Its date on my plan: ${star.by}\n` : ''}Area: ${areaName}
My goal: ${goalName || 'none set for this step'}

Tell me:
1. What it is, in plain words.
2. Why it leads to my goal. If it does NOT lead there, say so plainly, and say what would.
3. How to do it, ending with a "Done:" line that I can check myself.
4. A realistic time estimate at 1 to 2 hours a day.
5. Two free video resources, official courses first.
6. The sources you rely on, each with its link.

Say what you are not sure of, and never make up a link.`;
}
/** A source not looked at for over half a year may say something that has changed. */
export const stale = (checked: string, today: string) => gap(checked, today) > 180;
/** The catalog paths behind each ready road. Higher studies, research and an own product have none that fits. */
export const AIM_PATHS: Record<string, string[]> = {
  internship: ['career/intern'],
  placement: ['career/placement'],
  gate: ['career/gate'],
  open: ['oss/gsoc', 'oss/first', 'oss/mentorships'],
};
