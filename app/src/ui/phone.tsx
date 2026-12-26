// What is different on a phone. A laptop shows a page's parts beside each other; a phone shows one part at a time, and a switch
// under the title says which. Every page that uses it keeps its choice until Cadence is closed.
import { computed, signal } from '@preact/signals';
import { view } from './size';

export const phone = computed(() => view.value.w < 760);

/** One of a few views, on every screen size. */
export const Seg = ({
  l,
  v,
  set,
  say,
}: {
  l: [string, string][];
  v: string;
  set: (v: string) => void;
  say: string;
}) => (
  <div class="seg" role="group" aria-label={say}>
    {l.map(([k, n]) => (
      <button type="button" key={k} aria-pressed={v === k} onClick={() => set(k)}>
        {n}
      </button>
    ))}
  </div>
);

const picked = signal<Record<string, string>>({});
/** The part of a page that a phone shows now. The first one, until another is chosen. */
export const partOf = (page: string, l: [string, string][]) => {
  const v = picked.value[page];
  return l.some(([k]) => k === v) ? v : l[0][0];
};
export const showPart = (page: string, k: string) => (picked.value = { ...picked.value, [page]: k });
/** The switch itself. It stays under the title while the page scrolls, and a new part begins at its own beginning. */
export const PageSwitch = ({ page, l, say }: { page: string; l: [string, string][]; say: string }) => (
  <div class="ph-switch">
    <Seg
      l={l}
      v={partOf(page, l)}
      say={say}
      set={(k) => {
        const el = document.querySelector('.ph-switch') as HTMLElement | null,
          up = el ? el.offsetTop - parseFloat(getComputedStyle(el).top) : 0;
        showPart(page, k);
        if (scrollY > up) scrollTo({ top: Math.max(0, up), behavior: 'instant' });
      }}
    />
  </div>
);
