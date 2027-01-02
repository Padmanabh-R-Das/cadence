// The one card of a step, shown when a pointer rests on it or the keyboard reaches it: what it is, why it matters for
// the goal, how far it is, what comes next, the check on it with its source, and what can be done. A tap or a click opens
// the whole of it (About, in roadmap-map.tsx).
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { parts } from '../data/parts';
import { checks } from '../data/road';
import { domainOf } from '../model/parts/domains';
import { ahead, type Star } from '../model/parts/stars';
import { Btn } from './kit';
import { dayWord, go } from './roadmap-bits';
import { inWords, openExplain } from './roadmap-explain';
import { openStep } from './roadmap-forms';
import './roadmap-card.css';

const HUES = [0, 4, 2, 1, 5, 7, 3, 6];
/** The colour of the nth road, the same on the star map, the timeline and the list. */
export const ink = (c: number) => `var(--s${HUES[c % HUES.length]})`;
export const KIND = { goal: 'A goal', mile: 'A milestone', rung: 'A step', exam: 'An exam' };
export const LIT: Record<Star['is'], string> = {
  done: 'Reached',
  next: 'Open to you now',
  later: 'Waits for what comes before',
  missed: 'Its day has passed. Choose how to go on',
};
/** The checks that stand on one star: on the step they would move, otherwise on their goal. */
export const checksOf = (id: string, onMap: (id: string) => boolean = () => true) =>
  checks.value.filter((v) => (v.fix?.step && onMap(v.fix.step) ? v.fix.step : v.goal) === id);
export const goalOf = (s: Star, all: Star[]) => {
  if (s.k === 'goal') return s;
  const on = ahead(all, s.id);
  return all.find((x) => x.k === 'goal' && on.has(x.id)) || all.find((x) => x.k === 'goal' && x.id === s.g);
};
export function explainStar(s: Star, all: Star[]) {
  const goal = s.k === 'goal' ? '' : goalOf(s, all)?.n || '',
    line = goal || parts.value.ladders.find((x) => x.id === s.g)?.n || (s.k === 'goal' ? s.n : '');
  openExplain({ id: s.id, n: s.n, by: s.by, area: domainOf(s, line), goal });
}
export const openStar = (s: Star) =>
  s.k === 'rung' ? go('ladder', s.g) : s.k !== 'exam' ? go(s.k, s.id) : undefined;

/** Where the pointer rests, after a short wait, so that the card does not flicker as the pointer crosses the map. */
export function useHover() {
  const [at, set] = useState<{ id: string; r: DOMRect } | null>(null),
    t = useRef(0);
  const plan = (x: { id: string; r: DOMRect } | null, ms: number) => {
    clearTimeout(t.current);
    t.current = window.setTimeout(() => set(x), ms);
  };
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && set(null);
    addEventListener('keydown', esc);
    return () => (clearTimeout(t.current), removeEventListener('keydown', esc));
  }, []);
  return {
    at,
    close: () => plan(null, 0),
    /** at once, for a tap */
    open: (id: string, el: Element) => (clearTimeout(t.current), set({ id, r: el.getBoundingClientRect() })),
    keep: () => clearTimeout(t.current),
    leave: () => plan(null, 220),
    props: (id: string) => ({
      onPointerEnter: (e: PointerEvent) =>
        e.pointerType === 'mouse' && plan({ id, r: (e.currentTarget as Element).getBoundingClientRect() }, 280),
      onPointerLeave: () => plan(null, 220),
      onFocus: (e: FocusEvent) => {
        const el = e.currentTarget as Element;
        if (el.matches(':focus-visible')) plan({ id, r: el.getBoundingClientRect() }, 60);
      },
      onBlur: () => plan(null, 220),
    }),
  };
}

/** Puts a card beside what it belongs to, never past an edge of the window. */
function useBeside(el: { current: HTMLDivElement | null }, r: DOMRect) {
  useLayoutEffect(() => {
    const c = el.current!,
      host = c.offsetParent!.getBoundingClientRect(),
      W = c.offsetWidth,
      H = c.offsetHeight,
      vw = document.documentElement.clientWidth,
      x = r.right + 12 + W < vw ? r.right + 12 : Math.max(8, r.left - W - 12),
      y = Math.max(8, Math.min(r.top - 8, innerHeight - H - 8));
    c.style.left = `${x - host.left}px`;
    c.style.top = `${y - host.top}px`;
    c.style.visibility = 'visible';
  });
}

/** What a crowded stretch of the timeline holds, in the same card. */
export function ListCard({ l, r, keep, leave, pick }: { l: { id: string; n: string; when: string }[]; r: DOMRect; keep: () => void; leave: () => void; pick: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  useBeside(el, r);
  return (
    <div class="mt-card" ref={el} role="group" aria-label={`${l.length} more`} onPointerEnter={keep} onPointerLeave={leave} onFocusIn={keep} onFocusOut={leave}>
      <ul class="mt-list">
        {l.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => pick(x.id)}>
              <b>{x.n}</b>
              <small>{x.when}</small>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HoverCard({ s, all, r, keep, leave, close }: { s: Star; all: Star[]; r: DOMRect; keep: () => void; leave: () => void; close: () => void }) {
  const el = useRef<HTMLDivElement>(null),
    by = new Map(all.map((x) => [x.id, x])),
    goal = goalOf(s, all),
    opens = all.filter((x) => x.needs.includes(s.id)),
    waits = s.needs.map((x) => by.get(x)!).filter((x) => x && x.is !== 'done'),
    before = all.filter((x) => x.k !== 'goal' && ahead(all, x.id).has(s.id)),
    part = s.k === 'goal' && before.length ? before.filter((x) => x.is === 'done').length / before.length : s.part;
  useBeside(el, r);
  return (
    <div class="mt-card" ref={el} role="group" aria-label={s.n} onPointerEnter={keep} onPointerLeave={leave} onFocusIn={keep} onFocusOut={leave}>
      <small>{[s.seed ? 'A road you could take' : KIND[s.k], s.by && dayWord(s.by)].filter(Boolean).join(' · ')}</small>
      <b>{s.n}</b>
      <p>
        {s.k === 'goal'
          ? before.length ? `${before.length} steps lead here.` : 'No step leads here yet.'
          : goal ? `Leads to “${goal.n}”.` : opens.length ? `Opens the way to “${opens[0].n}”.` : 'On no goal yet.'}
      </p>
      {s.k !== 'exam' && (
        <div class="mt-bar" role="img" aria-label={`${Math.round(part * 100)}% done`}>
          <i style={{ width: `${part * 100}%` }} />
          <span>{s.k === 'goal' && before.length ? `${before.filter((x) => x.is === 'done').length} of ${before.length}` : `${Math.round(part * 100)}%`}</span>
        </div>
      )}
      <p class={`mt-next ${s.is}`}>
        {s.is === 'done' ? (opens[0] ? `Next: ${opens[0].n}` : 'Reached') : waits[0] ? `First: ${waits[0].n}` : LIT[s.is]}
      </p>
      {!s.seed &&
        checksOf(s.id).map((v) => (
          <p class={`mt-check ${v.level}`} key={v.id}>
            {v.claim}
            {v.src && (
              <small>
                <a href={v.src.url} target="_blank" rel="noopener noreferrer">{v.src.org}</a>, checked {inWords(v.src.checked)}
              </small>
            )}
          </p>
        ))}
      {!s.seed && s.k !== 'exam' && (
        <div class="mt-acts">
          <Btn tight onClick={() => (close(), explainStar(s, all))}>Explain</Btn>
          {s.k !== 'goal' && s.is !== 'done' && <Btn tight onClick={() => (close(), openStep(s.id, s.n))}>Add to plan</Btn>}
          <Btn tight onClick={() => (close(), openStar(s))}>Open</Btn>
        </div>
      )}
    </div>
  );
} // prettier-ignore
