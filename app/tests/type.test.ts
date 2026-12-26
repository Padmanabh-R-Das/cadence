import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Two families (Inter for text, Fraunces for titles), four weights, and sizes only from the scale in :root. Without this the list grows again, one half pixel at a time.
const files = [
  'src/styles.css',
  ...readdirSync('src/ui')
    .filter((x) => x.endsWith('.css'))
    .map((x) => 'src/ui/' + x),
];
const css = files.map((f) => [f, readFileSync(f, 'utf8').replace(/@font-face\s*\{[^}]*\}/g, '')] as const);
it('takes every size and weight from the scale', () => {
  const odd: string[] = [];
  for (const [f, s] of css) {
    // the task at the top of the wheel and the welcome line are drawn larger than any text
    for (const m of s.matchAll(/font-size:\s*([\d.]+)px/g)) if (+m[1] < 36) odd.push(`${f} ${m[0]}`);
    for (const m of s.matchAll(/font:\s*\d{3}\s+([\d.]+)px/g)) if (+m[1] < 36) odd.push(`${f} ${m[0]}`);
    for (const m of s.matchAll(/font(?:-weight)?:\s*(\d{3})\b/g))
      if (!['400', '500', '600', '700'].includes(m[1])) odd.push(`${f} ${m[0]}`);
    if (/Bitter|Anek|Figtree|JetBrains/.test(s)) odd.push(f + ' names another font');
  }
  expect(odd).toEqual([]);
});
it('lets the page scroll under a finger: on a phone no list on a page holds the movement for itself', () => {
  const s = readFileSync('src/styles.css', 'utf8');
  for (const m of s.matchAll(/([^{}]*)\{[^{}]*overscroll-behavior:\s*contain[^{}]*\}/g)) expect(m[1]).toContain('.sheet');
}); // prettier-ignore
