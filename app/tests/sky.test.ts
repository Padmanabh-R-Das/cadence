import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { colourAt, DARK, LIGHT, nightOf, orbAt, orbX, skyAt, skyCss, stars } from '../src/model/sky';
import { DEFAULT_ME } from '../src/data/store';
import { lookName, quietSky } from '../src/model/look';

const lum = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

describe('the sky', () => {
  it('is a stop at its hour and between two stops in between', () => {
    expect(skyAt(7 * 60, false)).toEqual(LIGHT[2].slice(1));
    expect(skyAt(0, true)).toEqual(DARK[0].slice(1));
    expect(skyAt(1440, true)).toEqual(skyAt(0, true));
    expect(skyAt(6 * 60, false)[0]).toBe('#99b6eb');
  });
  it('turns to night slowly', () => {
    expect([12, 7, 18, 22, 2].map(nightOf)).toEqual([0, 0, 0, 1, 1]);
    expect(nightOf(19.25)).toBeCloseTo(0.5);
  });
  it('has the sun by day and the moon by night, on an arc highest in the middle', () => {
    expect(orbAt(12.25, 1000, 24)).toEqual({ x: 500, y: 24, up: true });
    expect(orbAt(5.5, 1000, 24)).toMatchObject({ x: 80, y: 68 });
    expect(orbAt(22, 1000, 24).up).toBe(false);
  });
  it('scatters its stars: the same each time, and never on a step or a line', () => {
    const l = stars(390, 844, 40);
    expect(stars(390, 844, 40)).toEqual(l);
    expect(new Set(l.slice(1).map((s, i) => `${s.x - l[i].x},${s.y - l[i].y}`)).size).toBe(39);
    // no line through two stars passes within 2 px of two more (that would read as a dotted line)
    let most = 0;
    for (let i = 0; i < l.length; i++)
      for (let j = i + 1; j < l.length; j++) {
        const dx = l[j].x - l[i].x,
          dy = l[j].y - l[i].y,
          len = Math.hypot(dx, dy) || 1;
        most = Math.max(most, l.filter((p) => Math.abs(dx * (p.y - l[i].y) - dy * (p.x - l[i].x)) / len < 2).length);
      }
    expect(most).toBeLessThan(6);
  });
  // every colour a small word can have on the bare sky, as styles.css has it under the living sky
  const css = readFileSync('src/styles.css', 'utf8');
  const tokens = (dark: boolean) => {
    const head = dark ? ":root[data-look='living'][data-theme='dark'] {" : ":root[data-look='living'] {",
      block = css.slice(css.indexOf(head), css.indexOf('\n}', css.indexOf(head))),
      own = dark ? { text: '#efeeea' } : { text: '#1c1c1a' };
    return {
      ...own,
      ...Object.fromEntries(
        [...block.matchAll(/--(soft|faint|now|act|late|ok): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]),
      ),
    };
  };
  it.each([false, true])('keeps every word on the sky readable at all 96 quarter hours (dark: %s)', (dark) => {
    const inks = tokens(dark);
    expect(Object.keys(inks)).toHaveLength(7);
    // text scrolls, so any height is typical: from the head of the page down to where the bar or the edge begins
    for (const [name, ink] of Object.entries(inks))
      for (let q = 0; q < 96; q++)
        for (let y = 0; y <= 0.92; y += 0.04) {
          const r = ratio(ink, colourAt(q * 15, dark, y));
          if (r < 4.5) expect.fail(`${name} ${ink} at ${q / 4} h, height ${y.toFixed(2)}: ${r.toFixed(2)}`);
        }
  });
  // a phone's tabs and dock are the column's glass, laid over the sky at the foot of the screen (phone.css, --nav and --sky-low)
  it.each([false, true])('keeps the words of the tabs readable on the foot of the sky (dark: %s)', (dark) => {
    const head = dark ? ":root[data-look='living'][data-theme='dark'] {" : ":root[data-look='living'] {",
      block = css.slice(css.indexOf(head), css.indexOf('\n}', css.indexOf(head))),
      [r, g, b, a] = block.match(/--glass-side: rgb\((\d+) (\d+) (\d+) \/ \.(\d+)\)/)!.slice(1);
    const inks = tokens(dark);
    for (let q = 0; q < 96; q++) {
      const sky = colourAt(q * 15, dark, 0.94),
        nav =
          '#' +
          [r, g, b]
            .map((v, i) => {
              const under = parseInt(sky.slice(1 + i * 2, 3 + i * 2), 16);
              return Math.round(Number(`0.${a}`) * Number(v) + (1 - Number(`0.${a}`)) * under)
                .toString(16)
                .padStart(2, '0');
            })
            .join('');
      for (const name of ['text', 'soft'] as const)
        expect(ratio(inks[name as keyof typeof inks], nav)).toBeGreaterThanOrEqual(4.5);
    }
  });
  // the roadmap check card sits on the veil, which is nearly solid: its words are read against the veil over the sky
  const veilOver = (dark: boolean, sky: string) => {
    const head = dark ? ":root[data-look='living'][data-theme='dark'] {" : ":root[data-look='living'] {",
      block = css.slice(css.indexOf(head), css.indexOf('\n}', css.indexOf(head))),
      m = block.match(/--veil: rgb\((\d+) (\d+) (\d+) \/ \.(\d+)\)/);
    const [r, g, b, a] = [m![1], m![2], m![3], m![4]].map(Number);
    const alpha = a / 100;
    const mix = (v: number, i: number) =>
      Math.round(alpha * v + (1 - alpha) * parseInt(sky.slice(1 + 2 * i, 3 + 2 * i), 16));
    return `#${[mix(r, 0), mix(g, 1), mix(b, 2)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  };
  it.each([false, true])(
    'keeps the check card words readable on the veil at all 96 quarter hours (dark: %s)',
    (dark) => {
      const inks = tokens(dark);
      expect(Object.keys(inks)).toEqual(expect.arrayContaining(['text', 'soft', 'act']));
      for (const name of ['text', 'soft', 'act'])
        for (let q = 0; q < 96; q++)
          for (let y = 0; y <= 0.92; y += 0.04) {
            const bg = veilOver(dark, colourAt(q * 15, dark, y));
            const r = ratio((inks as Record<string, string>)[name], bg);
            if (r < 4.5) expect.fail(`check card ${name} at ${q / 4} h, height ${y.toFixed(2)}: ${r.toFixed(2)}`);
          }
    },
  );
  it('writes the wheel hour labels in the soft ink that is tested above', () => {
    const wheel = readFileSync('src/ui/wheel.tsx', 'utf8');
    expect(wheel).toMatch(/fill="var\(--soft\)"\s*>\s*\{hourName\(m \/ 60\)\}/);
    expect(wheel).not.toMatch(/fill="var\(--faint\)"\s*>\s*\{hourName/);
  });
  it('keeps the sun off the needle', () => {
    for (let q = 0; q < 96; q++) expect(Math.abs(orbX(q / 4, 30, 360, 195, 68) - 195)).toBeGreaterThanOrEqual(68);
    expect(orbX(12.25, 0, 100, null, 0)).toBeCloseTo(50);
  });
  it('is the same before the first paint as in the app', () => {
    const code = readFileSync('public/theme.js', 'utf8');
    const boot = (theme: string, look: string, h: number, m: number) => {
      const set: Record<string, string> = {},
        root = {
          dataset: {} as Record<string, string>,
          style: { setProperty: (k: string, v: string) => (set[k] = v) },
        };
      new Function('localStorage', 'document', 'matchMedia', 'Date', code)(
        { getItem: (k: string) => (k === 'cadence-theme' ? theme : look) },
        { documentElement: root },
        () => ({ matches: false }),
        class {
          getHours = () => h;
          getMinutes = () => m;
        },
      );
      return { ...root.dataset, css: set['--boot-sky'] };
    };
    for (const [h, m] of [
      [0, 0],
      [6, 30],
      [12, 30],
      [18, 45],
      [23, 59],
    ])
      for (const dark of [false, true])
        expect(boot(dark ? 'dark' : 'light', '', h, m).css).toBe(skyCss(h * 60 + m, dark));
    expect(boot('light', 'plain', 9, 0)).toEqual({ theme: 'light', look: 'plain', css: undefined });
  });
  it('is the look unless plain was chosen, and an earlier "calm" still reads as plain', () => {
    expect(lookName(DEFAULT_ME)).toBe('living');
    expect(lookName({ look: 'plain' })).toBe('plain');
    expect(lookName({ look: 'living', sky: 'calm' })).toBe('living');
    expect(lookName({ sky: 'calm' })).toBe('plain');
    expect(lookName({ sky: 'living' })).toBe('living');
    expect(lookName({ look: 'a-look-from-later' })).toBe('living');
  });
  it('keeps the sky full during a session unless quiet was chosen', () => {
    expect([quietSky(DEFAULT_ME), quietSky({ quiet: 0 }), quietSky({ quiet: 1 })]).toEqual([false, false, true]);
  });
});
