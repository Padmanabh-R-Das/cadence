// Writes src/content/catalog-index.ts, the small part of the catalog that is there from the first page.
// Run it after every change of src/content/catalog.json: npm run catalog
import { readFileSync, writeFileSync } from 'node:fs';

const at = (f) => new URL(`../src/content/${f}`, import.meta.url);
const { areas } = JSON.parse(readFileSync(at('catalog.json'), 'utf8'));
const first = (steps) => {
  let days = 0;
  return steps.slice(0, 3).map((s) => [s.n, (days += s.days)]);
};
const rows = areas.map((a) => ({
  id: a.id,
  n: a.n,
  what: a.what,
  cs2023: a.cs2023,
  paths: a.paths.map((p) => ({ id: p.id, n: p.n, for: p.for, first: first(p.steps) })),
}));
writeFileSync(
  at('catalog-index.ts'),
  `// Written by scripts/catalog-index.mjs from catalog.json. Do not edit by hand: run npm run catalog.

export interface AreaIndex {
  id: string;
  n: string;
  what: string;
  cs2023: string[];
  /** first: the first three steps, each with how many days from the start */
  paths: { id: string; n: string; for: string; first: [string, number][] }[];
}
export const CATALOG_INDEX: AreaIndex[] = [
${rows.map((r) => `  ${JSON.stringify(r)},`).join('\n')}
];
`,
);
