// The first look around: a few short cards, each beside the thing it explains. Shown once, skipped with one tap, found again in the menu.
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { opened } from './book';
import { Btn, sheets } from './kit';
import { phone, showPart } from './phone';
import { calm } from './round';

interface Stop {
  at: string;
  t: string;
  s: string;
  round?: boolean;
  /** On a phone: the part of Today that has to be shown for it. */
  part?: 'day' | 'parts';
}
const TOURS: Record<string, Stop[]> = {
  day: [
    { at: '.needle', t: 'This is your day', s: 'One turn is 24 hours, and you are always at the top. Drag it to look ahead: past midnight comes tomorrow, and Back to now brings you home.' },
    { at: '.row.go', t: 'One thing at a time', s: 'What stands here is what to do next. Start now turns the wheel into the clock of that hour.' },
    { part: 'day', at: '.day-panel > header', t: 'The same day as a list', s: 'Tick what is done, or tap a line to move it or to see its steps. Each line says why it stands there.' },
    { part: 'parts', at: '.book .page', t: 'The rest is below', s: 'Dates, doubts, what changed, why this task is first. Tap a name and its page opens. You choose which parts stay.' },
  ],
  hour: [
    { at: '.clock', t: 'Two rings, two truths', s: 'The outer ring is time. The inner ring has one piece for each step, and only that one closes a task.', round: true },
    { at: '.did-row', t: 'Tap, then show', s: 'Tap a step when it is done: that is your word, and its piece turns gold. Show it, with three answers or three lines, and it turns green.' },
    { at: '.did-add', t: 'Make the steps yours', s: 'Add your own here. With Change you rename, reorder or remove any step. They all count.' },
    { at: '.hour-tools', t: 'Keep it in sight', s: 'Back to the day makes the clock small in a corner. On a laptop it can also stay on top of every other window.' },
  ],
}; // prettier-ignore
const KEY = 'cadence-seen';
const read = () => {
  try {
    return (localStorage.getItem(KEY) || '').split(',');
  } catch {
    return Object.keys(TOURS); // where nothing can be remembered, it would come back every time
  }
};
const on = signal<{ id: string; i: number } | null>(null);
export function offerTour(id: string) {
  if (on.value || read().includes(id)) return;
  on.value = { id, i: 0 };
}
export const replayTours = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* fine */
  }
  opened.value = ''; // an open part would pull the page down to itself
  scrollTo({ top: 0, behavior: 'instant' });
  on.value = { id: 'day', i: 0 };
};
function end() {
  const id = on.value?.id;
  on.value = null;
  if (!id) return;
  try {
    localStorage.setItem(KEY, [...new Set([...read(), id])].filter(Boolean).join(','));
  } catch {
    /* fine */
  }
}
export function Tour() {
  const x = on.value;
  return x && !sheets.value.length ? <Card key={x.id + x.i} id={x.id} i={x.i} /> : null;
}
function Card({ id, i }: { id: string; i: number }) {
  const l = TOURS[id],
    s = l[i],
    card = useRef<HTMLDivElement>(null),
    [p, set] = useState<{ x: number; y: number; w: number; h: number; cx: number; cy: number } | null>(null);
  useLayoutEffect(() => {
    let late = !(phone.value && s.part); // the part may still be on its way
    if (!late) showPart('today', s.part!);
    const place = () => {
      const el = document.querySelector<HTMLElement>(s.at),
        c = card.current;
      if (!el && !late) return;
      if (!el || !c) return on.value && (i + 1 < l.length ? (on.value = { id, i: i + 1 }) : end());
      const r = el.getBoundingClientRect(),
        W = innerWidth,
        H = innerHeight,
        gap = 14,
        top = Math.max(6, r.top - 8),
        low = Math.min(H - 6, r.bottom + 8),
        ch = c.offsetHeight,
        cw = c.offsetWidth;
      const below = low + gap + ch < H - 8,
        above = top - gap - ch > 8,
        right = r.right + gap + cw < W - 8;
      const cx =
          below || above
            ? Math.min(W - cw - 12, Math.max(12, r.left + r.width / 2 - cw / 2))
            : right
              ? r.right + gap + 8
              : Math.max(12, Math.min(W - cw - 12, r.left + r.width / 2 - cw / 2)),
        cy = below
          ? low + gap
          : above
            ? top - gap - ch
            : right
              ? Math.max(12, Math.min(H - ch - 12, r.top))
              : H - ch - 90;
      set({ x: Math.max(4, r.left - 8), y: top, w: Math.min(W - 8, r.width + 16), h: low - top, cx, cy });
    };
    const bring = () => {
      const el = document.querySelector<HTMLElement>(s.at);
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.top > innerHeight * 0.72) scrollBy({ top: r.top - innerHeight * 0.4, behavior: 'auto' });
    };
    bring();
    place();
    const t = setTimeout(
      () => {
        late = true;
        bring();
        place();
      },
      calm() ? 60 : 420,
    ); // once the clock has taken its place
    addEventListener('resize', place);
    addEventListener('scroll', place, { passive: true });
    return () => {
      clearTimeout(t);
      removeEventListener('resize', place);
      removeEventListener('scroll', place);
    };
  }, []);
  useEffect(() => {
    card.current?.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === 'Escape' && end();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  const last = i + 1 === l.length;
  return (
    <div class="tour" role="dialog" aria-label={s.t}>
      {p && (
        <i
          class={`spot ${s.round && p.h > 60 ? 'round' : ''}`}
          style={{ left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.h}px` }}
        />
      )}
      <div class="tour-card" ref={card} style={p ? { left: `${p.cx}px`, top: `${p.cy}px` } : { opacity: 0 }}>
        <h2>{s.t}</h2>
        <p>{s.s}</p>
        <div class="row apart keep">
          <span class="tour-dots" aria-label={`${i + 1} of ${l.length}`}>
            {l.map((_, k) => (
              <i key={k} class={k === i ? 'at' : ''} />
            ))}
          </span>
          <span class="row keep" style={{ gap: '4px' }}>
            {!last && (
              <Btn kind="bare" tight onClick={end}>
                Skip
              </Btn>
            )}
            <Btn kind="main" tight onClick={() => (last ? end() : (on.value = { id, i: i + 1 }))}>
              {last ? 'Begin' : 'Next'}
            </Btn>
          </span>
        </div>
      </div>
    </div>
  );
}
