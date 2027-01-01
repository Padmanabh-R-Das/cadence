// The filters of the star map: which goal or road is shown (`only`), which area is lit (`layer`), and one way back through them.
import { signal } from '@preact/signals';
import { innerPage } from './phone';

export const chosen = signal(''),
  only = signal(''),
  /** the area of computer science the map shows clearly; the other stars fade */
  layer = signal('');

export interface Filter { only: string; layer: string }
/** pure: the next filter after tapping a chip. Tapping the chip that is on turns it off. */
export function toggled(cur: Filter, key: 'only' | 'layer', id: string): Filter {
  return { ...cur, [key]: cur[key] === id ? '' : id };
}
export const whole = (f: Filter) => !f.only && !f.layer;

/** the filters before each tap, newest last */
const past = signal<Filter[]>([]);
const apply = (f: Filter) => {
  only.value = f.only;
  layer.value = f.layer;
  chosen.value = '';
};

export function tap(key: 'only' | 'layer', id: string) {
  past.value = [...past.value, { only: only.value, layer: layer.value }];
  apply(toggled({ only: only.value, layer: layer.value }, key, id));
  chosen.value = '';
}
export function resetAll() {
  past.value = [];
  apply({ only: '', layer: '' });
}
export function undoFilter() {
  const s = past.value;
  if (!s.length) return resetAll();
  past.value = s.slice(0, -1);
  apply(s[s.length - 1]);
}
export const isWhole = () => whole({ only: only.value, layer: layer.value });

// the phone's back button takes off the last filter before it leaves the map
if (typeof window !== 'undefined') innerPage('starfilter', () => !isWhole(), undoFilter);
