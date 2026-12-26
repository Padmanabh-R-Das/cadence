import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync('src/ui/phone.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
it('keeps the rules of the phone on the phone', () => {
  const odd = [...css.matchAll(/([^{}]+)\{/g)]
    .flatMap((m) => m[1].split(/,(?![^(]*\))/))
    .map((x) => x.trim())
    .filter((x) => x && !x.startsWith('@') && !/\.ph\b|\.ph-/.test(x));
  expect(odd).toEqual([]);
});
it('never lets the wheel slide through the clock on a phone', () => {
  expect(css).toMatch(/\.app\.ph \.stage\.on \.deep\s*\{\s*display: none/);
});
