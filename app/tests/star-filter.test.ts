import { beforeEach, describe, expect, it } from 'vitest';

// the phone's size is read from the window when it loads; the test has no window size, so give it a laptop's
const g = globalThis as Record<string, unknown>;
g.innerWidth ??= 1200;
g.innerHeight ??= 800;
const { chosen, isWhole, layer, only, resetAll, tap, toggled, undoFilter, whole } = await import('../src/ui/roadmap-filter');

beforeEach(() => resetAll());

describe('the star map filters', () => {
  it('tapping the chip that is on turns it off; another chip replaces it', () => {
    expect(toggled({ only: '', layer: '' }, 'only', 'g1')).toEqual({ only: 'g1', layer: '' });
    expect(toggled({ only: 'g1', layer: '' }, 'only', 'g1')).toEqual({ only: '', layer: '' });
    expect(toggled({ only: 'g1', layer: '' }, 'only', 'g2')).toEqual({ only: 'g2', layer: '' });
  });
  it('the whole map is the filter with nothing picked', () => {
    expect(whole({ only: '', layer: '' })).toBe(true);
    expect(whole({ only: 'g1', layer: '' })).toBe(false);
    expect(whole({ only: '', layer: 'dsa' })).toBe(false);
  });
  it('tapping a goal turns it on, and tapping it again turns it off', () => {
    tap('only', 'g1');
    expect(only.value).toBe('g1');
    expect(isWhole()).toBe(false);
    tap('only', 'g1');
    expect(only.value).toBe('');
    expect(isWhole()).toBe(true);
  });
  it('tapping an area keeps the goal', () => {
    tap('only', 'g1');
    tap('layer', 'dsa');
    expect(only.value).toBe('g1');
    expect(layer.value).toBe('dsa');
  });
  it('tapping a goal or an area clears the chosen star', () => {
    chosen.value = 'some-star';
    tap('layer', 'dsa');
    expect(chosen.value).toBe('');
  });
  it('undo goes back one step, and an empty history resets everything', () => {
    tap('only', 'g1');
    tap('layer', 'dsa');
    undoFilter();
    expect(only.value).toBe('g1');
    expect(layer.value).toBe('');
    undoFilter();
    expect(isWhole()).toBe(true);
    undoFilter();
    expect(isWhole()).toBe(true);
  });
  it('resetAll clears every filter and the history', () => {
    tap('only', 'g1');
    tap('layer', 'dsa');
    resetAll();
    expect(only.value).toBe('');
    expect(layer.value).toBe('');
    expect(chosen.value).toBe('');
    undoFilter();
    expect(isWhole()).toBe(true);
  });
});
