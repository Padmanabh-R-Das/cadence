// What is different on a phone. A laptop shows a page's parts beside each other; a phone shows one part at a time, and a switch
// under the title says which. Every page that uses it keeps its choice until Cadence is closed.
import { computed, effect, signal } from '@preact/signals';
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

/**
 * A page inside a page (a part of Today, a milestone) is one step in the phone's history, so the back button closes it.
 * `close` may leave another page of the same kind open; then that one becomes the step.
 */
export function innerPage(key: string, open: () => boolean, close: () => void) {
  const here = () => (history.state as { page?: string } | null)?.page === key,
    push = () => history.pushState({ page: key }, '');
  let was = false;
  effect(() => {
    const now = open();
    if (now === was) return;
    was = now;
    if (!phone.peek()) return;
    if (now) push();
    else if (here()) history.back();
  });
  addEventListener('popstate', () => {
    if (!phone.peek()) return;
    if (open() && !here()) {
      close();
      if (open()) push();
    } else if (!open() && here()) history.back(); // its page was closed meanwhile: go past the empty step
  });
}
