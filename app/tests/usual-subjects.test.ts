// Without a college, every branch and semester offers an honest list, and says where it comes from.
import { expect, it } from 'vitest';
import branches from '../src/content/branches.json';
import { subjectsFor, USUAL_SOURCE } from '../src/content';

it('each branch and semester has a list, and a source note', () => {
  expect(USUAL_SOURCE).toMatch(/AICTE/);
  for (const g of branches) for (const b of g.list) for (let sem = 1; sem <= b.len * 2; sem++) expect(subjectsFor(b.id, sem).likely.length).toBeGreaterThan(0);
});
it("AI and Data Science, 2nd semester: the whole first year, and next year's first subjects as maybe", () => {
  const l = subjectsFor('ai', 2);
  expect(l.whole).toBe(true);
  expect(l.likely).toEqual(expect.arrayContaining(['Programming', 'Calculus', 'Probability']));
  expect(l.rest).toEqual(expect.arrayContaining(['Data Structures']));
  expect(subjectsFor('ai', 1).likely).toEqual(l.likely); // the same core, since colleges split it differently
});
