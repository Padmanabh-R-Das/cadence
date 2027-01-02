// The first look around: a few short cards, each beside the thing it explains. Shown once, skipped with one tap, found again in the menu.
import { pick } from './pick';
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { opened } from './book';
import { Btn, sheets } from './kit';
import { phone, showPart } from './phone';
import { calm } from './round';
import { world } from '../data/store';
import { running } from './live';

interface Stop {
  at: string;
  t: string;
  s: string;
  round?: boolean;
  /** On a phone, which shows one part of a page at a time: the part that has to be shown for it, and of which page. */
  part?: string;
  page?: string;
  /** What the card must never cover besides its target, such as the title it talks about. */
  clear?: string;
  /** The card stands under this, so that it stays free to tap: Go on, after a first session. */
  under?: string;
  /** A stop that waits for the student to do it: it goes on by itself once this is true, and has no Next. */
  wait?: () => boolean;
}
/** How many tasks there were when the first steps began, so that "add one" knows when one was added. */
let tasksAtStart = 0;
const TOURS: Record<string, Stop[]> = {
  day: [
    { at: '.needle', clear: '.centre h2, .centre .row.go', t: 'This is your day', s: 'The wheel is your day, and you are always at the top. Drag it to look ahead: past midnight comes tomorrow, and Back to now brings you home.' },
    { at: '.row.go', t: 'One thing at a time', s: 'What stands here is what to do next. Start now turns the wheel into the clock of that hour.' },
    { part: 'day', at: '.day-panel > header', t: 'The same day as a list', s: 'Tick what is done, or tap a line to move it or to see its steps. Each line says why it stands there.' },
    { part: 'parts', at: '.book .page', t: 'The rest is below', s: 'Dates, doubts, what changed, why this task is first. Tap a name and its page opens. You choose which parts stay.' },
  ],
  // offered after a first session, never over a running countdown
  hour: [
    { at: '.centre .when', under: '.centre .row.go', t: 'Two rings, two truths', s: 'In the clock, the outer ring was time, which never closes a task. The inner ring has one piece for each step, and only the steps close it.' },
    { at: '.row.go, .centre', under: '.centre .row.go', t: 'Tap, then show', s: 'In the clock, tap a step when it is done. Show it, with three answers or three lines, and its piece turns green. Back to the day keeps the clock small while you work.' },
  ],
  // the first five minutes, by doing: each card waits for the thing it asks for
  first: [
    { at: '.side-add, .add-btn', t: 'Add one real thing', s: 'Something you have to do this week: a lab record, an assignment, a form. Write it in one line; Cadence finds it a place in your days.', wait: () => world.value.tasks.length > tasksAtStart },
    { at: '.row.go', t: 'Start it', s: 'Start now turns the wheel into the clock of this hour. The time is kept while it runs.', wait: () => !!running.value },
    { at: '.did-row', t: 'Tick one step', s: 'Tap a step when it is done. That is your word, and its piece of the inner ring turns gold.', wait: () => !!document.querySelector('.did-row.l1, .did-row.l2') },
    { at: 'a[href="#log"], .tabs button.tab', t: 'See where it went', s: 'Stop the clock whenever you like. The Log keeps every sitting, on the day it happened. Open it from here.', wait: () => location.hash === '#log' },
    { at: '.log-days, .log-top', t: 'Your days, kept', s: 'Each day shows what it became. Nothing is held against a day off or an exam day.' },
  ],
  week: [
    { at: '.wk-title, .ph-switch', t: 'Seven days at once', s: 'The same plan as Today, for the whole week. Drag a task to another day and the rest makes room.' },
    { at: '.wk-cols', t: 'Each day, and how full it is', s: 'Tap a day to change it: a day off, a busy evening, one more session. Cadence plans the week again around it.' },
    { page: 'week', part: 'week', at: '.wk-under', t: 'What is behind the plan', s: 'Work you missed, what was left out on purpose, your timetable and the dates ahead. Nothing here is lost; it is placed again.' },
  ],
  subjects: [
    { at: '.sj-head, .sj-h', t: 'One page for each subject', s: 'Its topics in order, its next exam, and how well you know each topic. Tap a topic to mark it or to see when it comes back.' },
    { at: '.sj-sec', t: 'Exams and mistakes', s: 'Add the exam date and Cadence plans backwards from it. Mistakes that repeat are kept here, so they come back before the exam.' },
  ],
  practice: [
    { at: '.pr-head, .ph-switch', t: 'Your tracks', s: 'Striver A2Z, Codeforces, LeetCode, CSES and USACO. Say how far you are on each, and the next problem is the right one.' },
    { at: '.pr-book', t: 'Today, and what comes back', s: 'One problem a day in order, the ones to try again from a blank file, your mistake notebook and the contests ahead.' },
  ],
  roadmap: [
    { page: 'road', part: 'time', at: '.road-kind, .tl', t: 'Where it leads', s: 'The star map shows your goal and what has to come first. The timeline shows when. Both are drawn from the same steps.' },
    { page: 'road', part: 'map', at: '.road-page .sm, .road-book', t: 'Pick a road', s: 'An internship, GATE, a job, your own product. Take a ready road with your own dates, or write a goal in your own words.' },
  ],
  log: [
    { at: '.log-days', t: 'What the days became', s: 'Four weeks at a glance: hours, and work you can show. A grey day is only unknown, never a failure.' },
    { at: '.log-right, .spread, .ph-switch', t: 'Look back, and fill in', s: 'Look up any day, add work you did without the clock, and write one line about it. A report to share is at the end.' },
  ],
  briefing: [
    { at: '.mo-head', t: 'One page each morning', s: 'Where things stand, what waits for you, and what is near. It is written from your own plan, nothing else.' },
    { at: '.br-two, .mo-sec', t: 'Deadlines and what moved', s: 'The next dates in order, and what the plan moved since yesterday, with the reason.' },
  ],
  research: [
    { at: '.mo-head', t: 'Findings, each with one step', s: 'Something worth knowing, why it matters and the one thing to do with it. Your AI can add them for you.' },
  ],
  anchor: [
    { at: '.mo-head', t: 'Beside your degree', s: 'Health, languages, arts, earning: areas of your own, each with pages you write. They never crowd your study plan.' },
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
/** is a guided tip showing? What else floats waits for it. */
export const touring = () => !!on.value;
/** Leaving a part closes its cards (they would point at nothing), without counting them as seen: they come back next visit. */
export function leftFor(tab: string) {
  const x = on.value;
  if (x && x.id !== tab && !['day', 'hour', 'first'].includes(x.id)) on.value = null;
}
export function offerTour(id: string) {
  if (!TOURS[id] || on.value || running.value || read().includes(id)) return;
  if (id === 'first') tasksAtStart = world.value.tasks.length;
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
function end(skipped = false) {
  const id = on.value?.id;
  on.value = null;
  if (!id) return;
  // the week's cards end on the day list, as the first look at Today does, not on the part the last card showed
  if (id === 'week') showPart('week', 'day');
  try {
    localStorage.setItem(KEY, [...new Set([...read(), id])].filter(Boolean).join(','));
  } catch {
    /* fine */
  }
  // after the look at the day, the first five minutes by doing (not when the student chose to skip)
  if (id === 'day' && !skipped) setTimeout(() => offerTour('first'), 400);
}
const next = () => {
  const x = on.value;
  if (!x) return;
  if (x.i + 1 < TOURS[x.id].length) on.value = { id: x.id, i: x.i + 1 };
  else end();
};
export function Tour() {
  const x = on.value;
  // a stop that waits for the student is checked even while a sheet (like Add) is open over it
  useEffect(() => {
    const w = x && TOURS[x.id][x.i]?.wait;
    if (!w) return;
    const t = setInterval(() => w() && next(), 400);
    return () => clearInterval(t);
  }, [x?.id, x?.i]);
  // One introduction at a time: no card over a running countdown, and while one shows, the notices and cards of the page
  // wait out of sight (styles.css)
  const shows = !!x && !sheets.value.length && !running.value;
  // Go on was tapped straight past the cards about the clock: they were seen
  useEffect(() => {
    if (x?.id === 'hour' && running.value) end(true);
  }, [x?.id, !!running.value]);
  useEffect(() => {
    document.body.classList.toggle('touring', shows);
    return () => document.body.classList.remove('touring');
  }, [shows]);
  return shows ? <Card key={x!.id + x!.i} id={x!.id} i={x!.i} /> : null;
}
function Card({ id, i }: { id: string; i: number }) {
  const l = TOURS[id],
    s = l[i],
    card = useRef<HTMLDivElement>(null),
    [p, set] = useState<{ x: number; y: number; w: number; h: number; cx: number; cy: number } | null>(null);
  useLayoutEffect(() => {
    let late = !(phone.value && s.part), // the part may still be on its way
      misses = 0,
      again: ReturnType<typeof setTimeout> | 0 = 0;
    if (!late) showPart(s.page || 'today', s.part!);
    const place = () => {
      const el = pick(s.at),
        c = card.current;
      if (!el && !late) return;
      // what it points at may still be drawing (the clock after Start, a part after a tap): look again for a few seconds
      // before passing over the card
      if ((!el || !c) && misses++ < (s.wait ? 12 : 2)) return void (again ||= setTimeout(() => ((again = 0), place()), 300));
      if (!el || !c) return on.value && (i + 1 < l.length ? (on.value = { id, i: i + 1 }) : end());
      const W = innerWidth,
        H = innerHeight,
        whole = el.getBoundingClientRect(),
        // a whole part is too tall for a card to sit beside it: point at its beginning instead
        r = whole.height > H * 0.5 && !s.round ? { left: whole.left, right: whole.right, width: whole.width, top: whole.top, height: 140, bottom: whole.top + 140 } : whole,
        gap = 14,
        top = Math.max(6, r.top - 8),
        low = Math.min(H - 6, r.bottom + 8),
        ch = c.offsetHeight,
        cw = c.offsetWidth;
      // Places to try, in order: below, above, right, left, then the bottom of the screen. A place is taken only if the card
      // fits the screen and covers neither what it points at nor what the stop asks to keep clear (like the task's title).
      const clear = [s.clear, s.under].filter(Boolean).join(),
        keep = [r, ...(clear ? [...document.querySelectorAll<HTMLElement>(clear)].map((x) => x.getBoundingClientRect()) : [])],
        mid = (w: number) => Math.min(W - w - 12, Math.max(12, r.left + r.width / 2 - w / 2)),
        below = s.under ? document.querySelector(s.under)?.getBoundingClientRect() : undefined,
        tries: [number, number][] = [
          // under the buttons first, then over the words of the middle, so that Go on is never covered
          ...(below?.width
            ? ([
                [mid(cw), below.bottom + gap],
                [mid(cw), below.top - gap - ch],
              ] as [number, number][])
            : []),
          [mid(cw), low + gap],
          [mid(cw), top - gap - ch],
          [r.right + gap + 8, Math.max(12, Math.min(H - ch - 12, r.top))],
          [r.left - gap - 8 - cw, Math.max(12, Math.min(H - ch - 12, r.top))],
          [Math.max(12, W - cw - 24), H - ch - 24],
          [12, H - ch - 24],
        ],
        hits = (x: number, y: number) =>
          keep.some((k) => k.width && !(x + cw <= k.left || x >= k.right || y + ch <= k.top || y >= k.bottom)),
        fits = (x: number, y: number) => x >= 8 && y >= 8 && x + cw <= W - 8 && y + ch <= H - 8,
        [cx, cy] = tries.find(([x, y]) => fits(x, y) && !hits(x, y)) || tries.find(([x, y]) => fits(x, y)) || [12, H - ch - 24];
      set({ x: Math.max(4, r.left - 8), y: top, w: Math.min(W - 8, r.width + 16), h: low - top, cx, cy });
    };
    const bring = () => {
      const el = pick(s.at);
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
      if (again) clearTimeout(again);
      removeEventListener('resize', place);
      removeEventListener('scroll', place);
    };
  }, []);
  useEffect(() => {
    card.current?.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === 'Escape' && end(true);
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  const last = i + 1 === l.length;
  return (
    <div class={`tour ${s.wait || s.under ? 'doing' : ''} ${s.under ? 'soft-spot' : ''}`} role="dialog" aria-label={s.t}>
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
            {(!last || s.wait) && (
              <Btn kind="bare" tight onClick={() => end(true)}>
                Skip
              </Btn>
            )}
            {s.wait ? (
              <span class="soft" aria-live="polite">Waiting for you</span>
            ) : (
              <Btn kind="main" tight onClick={() => (last ? end() : (on.value = { id, i: i + 1 }))}>
                {last ? 'Begin' : 'Next'}
              </Btn>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
