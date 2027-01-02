// The timeline: time runs downward, today is marked, and each road is its own line that leaves the trunk and joins it
// again at its goal. It zooms from years to days, and the closer it is the more it says: goals, then milestones, then
// steps, then the tasks planned for a day. Positions are in model/parts/timeline.ts; only what is near the window is drawn.
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { map, roadWorld, stars, theRoad } from '../data/road';
import { today, world } from '../data/store';
import { toDate } from '../model/dates';
import { clampPpd, lay, levelOf, MAX_PPD, MIN_PPD, ticks, type Card, type When } from '../model/parts/timeline';
import type { Star } from '../model/parts/stars';
import { openExam, openTask } from './forms';
import { openSheet } from './kit';
import { dayWord, monthWord } from './roadmap-bits';
import { goalOf, HoverCard, KIND, openStar, useHover } from './roadmap-card';
import { ink } from './roadmap-metro';
import { useZoom } from './roadmap-zoom';
import './roadmap-time.css';

const zoom = signal(5);
const RAIL = 11;

interface Lane {
  id: string;
  n: string;
}
function read(): { items: When[]; lanes: Lane[] } {
  const t = today.value,
    roads = map.value.filter((b) => b.id !== 'exams'),
    lanes: Lane[] = [{ id: '', n: 'Days and exams' }, ...roads.filter((b) => b.id).map((b) => ({ id: b.id, n: b.n }))],
    laneOf = new Map<string, string>(),
    items: When[] = [];
  for (const b of roads) for (const s of [...b.all, ...(b.star ? [b.star] : [])]) laneOf.set(s.id, b.id);
  for (const s of stars.value) {
    const d = (s.is === 'done' && s.on) || s.by;
    if (d)
      items.push({ id: s.id, lane: s.k === 'exam' ? '' : laneOf.get(s.id) || '', d, k: s.k, n: s.n, done: s.is === 'done', late: s.is === 'missed' }); // prettier-ignore
  }
  const w = roadWorld.value;
  for (const x of w.tasks) {
    const d = x.d || x.pd || x.due;
    if (d && !x.del && !x.rep?.length)
      items.push({ id: x.id, lane: (x.way && laneOf.get(x.way)) || '', d, k: 'task', n: x.n, done: !!x.d, late: !x.d && !!x.due && x.due < t }); // prettier-ignore
  }
  for (const e of world.value.dated)
    if (e.k !== 'exam' && e.st !== 'skip') items.push({ id: e.id, lane: '', d: e.d, k: 'event', n: e.n, done: e.d < t });
  return { items, lanes };
}

export function TimeLine() {
  const box = useRef<HTMLDivElement>(null),
    [size, setSize] = useState({ w: 0, h: 600 }),
    [top, setTop] = useState(0),
    ppd = zoom.value,
    hover = useHover(),
    t = today.value,
    z = useZoom({ z: ppd, set: (x) => (zoom.value = x), min: MIN_PPD, max: MAX_PPD, axis: 'y', pad: 28 });
  useEffect(() => {
    const el = z.box.current!,
      read = () => setSize({ w: el.clientWidth, h: el.clientHeight }),
      see = new ResizeObserver(read);
    read();
    see.observe(el);
    return () => see.disconnect();
  }, []);
  box.current = z.box.current;
  const { items, lanes } = useMemo(read, [stars.value, roadWorld.value, t]),
    wide = size.w >= 820,
    // on a wide screen every road has its column; on a narrow one the lines run side by side at the left
    used = lanes.filter((l) => !l.id || items.some((x) => x.lane === l.id)),
    nth = (id: string) => Math.max(0, used.findIndex((l) => l.id === id)),
    AXIS = wide ? 64 : 44,
    colW = wide ? Math.max(176, Math.floor((size.w - AXIS - 8) / used.length)) : 0,
    rails = AXIS + used.length * RAIL + 6,
    cardW = wide ? colW - 28 : Math.max(150, size.w - rails - 10),
    width = wide ? AXIS + colW * used.length : size.w,
    laneX = (i: number) => (wide ? AXIS + i * colW + 10 : AXIS + 6 + i * RAIL),
    r = theRoad.value,
    L = useMemo(
      () => lay(items, t, ppd, (id) => (wide ? nth(id) : 0), cardW, { from: r?.from, to: r?.to }),
      [items, t, ppd, wide, cardW, used.length, r?.from, r?.to],
    ),
    nowY = L.yOf(t),
    head = wide ? 34 : 0;
  // it opens at today, with a little of what lies behind
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (!size.w || placed.current) return;
    placed.current = true;
    z.box.current!.scrollTop = nowY - size.h * 0.2;
    setTop(z.box.current!.scrollTop);
  }, [size.w]);
  useLayoutEffect(() => setTop(z.box.current!.scrollTop), [ppd]);
  const from = Math.max(0, Math.floor(top / 300) * 300 - 600),
    to = from + size.h + 1500,
    seen = L.cards.filter((c) => c.y + c.h >= from && c.y <= to),
    marks = ticks(L.from, ppd, from, Math.min(to, L.h)),
    byStar = new Map(stars.value.map((s) => [s.id, s])),
    // each road's line: from where it leaves the trunk to its goal, where it joins again
    lines = used.slice(1).map((l, i) => {
      const mine = items.filter((x) => x.lane === l.id),
        goal = mine.find((x) => x.k === 'goal'),
        first = mine.reduce((a, x) => (x.d < a ? x.d : a), t),
        start = Math.max(8, L.yOf(first) - 36),
        end = goal ? L.yOf(goal.d) : L.h - 20;
      return { id: l.id, n: l.n, i: i + 1, x: laneX(i + 1), start, end: Math.max(end, start + 60), joins: !!goal };
    });
  const go = (y: number) =>
    z.box.current!.scrollTo({ top: y - size.h * 0.2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const tap = (x: When) => {
    hover.close();
    const s = byStar.get(x.id);
    if (s) return s.k === 'exam' ? exam(x.id) : openStar(s);
    if (x.k === 'task') {
      const task = world.value.tasks.find((y) => y.id === x.id);
      if (task) openTask(task);
    } else exam(x.id);
  };
  const exam = (id: string) => {
    const e = world.value.dated.find((y) => y.id === id);
    if (e) openExam(e);
  };
  /** a folded crowd opens by coming closer; where that can't, as a list */
  const unfold = (c: Card) =>
    ppd < 48
      ? z.zoomTo(ppd * 2.6, undefined, c.at - z.box.current!.scrollTop)
      : openSheet(dayWord(c.items[0].d), () => (
          <ul class="tl-crowd">
            {c.items.map((x) => (
              <li key={x.id}>
                <button type="button" onClick={() => tap(x)}><b>{x.n}</b><small>{dayWord(x.d)}</small></button>
              </li>
            ))}
          </ul>
        ));
  const sub = (x: When) => {
    const s = byStar.get(x.id);
    if (x.k === 'task') return x.done ? 'Done' : 'Planned task';
    if (x.k === 'event') return 'Event';
    return s ? [KIND[s.k].replace(/^An? /, ''), s.part > 0 && s.is !== 'done' ? `${Math.round(s.part * 100)}%` : ''].filter(Boolean).join(' · ') : '';
  };
  const tickWord = (d: string, k: string) =>
    k === 'year' ? d.slice(0, 4) : k === 'month' ? monthWord(d).split(' ')[0].slice(0, 3) : String(toDate(d).getDate());
  const away = !size.w ? 0 : nowY < top + head ? -1 : nowY > top + size.h ? 1 : 0,
    shown = hover.at && byStar.get(hover.at.id);
  const merge = (x: number, y: number, down: boolean) => {
    const a = laneX(0);
    return down ? `M${a} ${y}C${a} ${y + 18} ${x} ${y + 10} ${x} ${y + 30}` : `M${x} ${y}C${x} ${y + 20} ${a} ${y + 12} ${a} ${y + 30}`;
  };
  return (
    <div class={`tl page ${wide ? 'wide' : ''}`}>
      <div class="tl-top">
        <div class="tl-zoom" role="group" aria-label="Zoom the timeline">
          <button type="button" aria-label="Zoom out" disabled={ppd <= MIN_PPD} onClick={() => z.zoomTo(clampPpd(ppd / 2.2))}>−</button>
          <output aria-live="polite">{levelOf(ppd)}</output>
          <button type="button" aria-label="Zoom in" disabled={ppd >= MAX_PPD} onClick={() => z.zoomTo(clampPpd(ppd * 2.2))}>+</button>
        </div>
        <button type="button" class="chip" onClick={() => go(nowY)}>{away < 0 ? '↑ ' : away > 0 ? '↓ ' : ''}Today</button>
        {r && <small class="soft">Graduation {monthWord(r.end)}</small>}
      </div>
      <div class="tl-box" ref={z.box} tabIndex={0} role="group" aria-label="Your roads by date. Plus and minus zoom" onScroll={(e) => (setTop(e.currentTarget.scrollTop), hover.at && hover.close())}>
        {wide && (
          <div class="tl-heads" style={{ width: `${width}px` }}>
            {used.map((l, i) => (
              <b key={l.id} style={{ left: `${laneX(i) - 4}px`, width: `${colW - 8}px`, '--c': i ? ink(i - 1) : 'var(--sun)' }} title={l.n}>{l.n}</b>
            ))}
          </div>
        )}
        <div ref={z.inner} class="tl-in" style={{ height: `${L.h}px`, width: `${width}px` }}>
          {marks.map((m) => (
            <div key={m.d} class={`tl-tick ${m.k}`} style={{ transform: `translateY(${m.y}px)` }}>
              <span style={{ width: `${AXIS - 8}px` }}>{tickWord(m.d, m.k)}</span>
            </div>
          ))}
          <i class="tl-trunk" style={{ left: `${laneX(0) - 2}px`, height: `${L.h}px` }} />
          {lines.map((l) => {
            const a = l.start + 30,
              walked = Math.max(a, Math.min(l.end, nowY));
            return (
              <div key={l.id} style={{ '--c': ink(l.i - 1) }} title={l.n}>
                <i class="tl-line walked" style={{ left: `${l.x - 2}px`, top: `${a}px`, height: `${Math.max(0, walked - a)}px` }} />
                <i class="tl-line" style={{ left: `${l.x - 2}px`, top: `${walked}px`, height: `${Math.max(0, l.end - walked)}px` }} />
                <svg class="tl-fork" aria-hidden="true">
                  <path d={merge(l.x, l.start, true)} />
                  {l.joins && <path d={merge(l.x, l.end, false)} />}
                </svg>
              </div>
            );
          })}
          <div class="tl-now" style={{ transform: `translateY(${nowY}px)` }}><span>Today</span></div>
          {seen.map((c) => {
            const x = c.items[0],
              i = nth(x.lane),
              left = wide ? laneX(c.col) + 14 : rails,
              s = byStar.get(x.id),
              g = s && s.k !== 'goal' ? goalOf(s, stars.value) : undefined;
            return (
              <div key={c.id} style={{ '--c': i ? ink(i - 1) : 'var(--sun)' }}>
                <i class={`tl-bead ${x.k} ${x.done ? 'done' : ''}`} style={{ left: `${laneX(i) - 5}px`, top: `${c.at - 5}px` }} />
                <svg class="tl-tie" aria-hidden="true"><path d={`M${laneX(i) + 5} ${c.at}C${left - 6} ${c.at} ${laneX(i) + 10} ${c.y + 16} ${left} ${c.y + 16}`} /></svg>
                <div class={`tl-card ${x.k} ${x.done ? 'done' : ''} ${x.late ? 'late' : ''}`} style={{ left: `${left}px`, top: `${c.y}px`, width: `${cardW}px`, height: `${c.h}px` }}>
                  <button type="button" class="tl-main" data-id={x.id} data-card={s ? '' : undefined} onClick={() => tap(x)} {...(s ? hover.props(x.id) : {})}
                    aria-label={`${x.n}. ${sub(x)}, ${dayWord(x.d)}${x.late ? ', late' : ''}${g ? `. Leads to ${g.n}` : ''}`}>
                    <b>{x.k === 'goal' ? '★ ' : ''}{x.n}</b>
                    <small>{dayWord(x.d)} · {sub(x)}</small>
                  </button>
                  {c.items.length > 1 && (
                    <button type="button" class="tl-more" aria-label={`${c.items.length - 1} more around ${dayWord(x.d)}: come closer`} onClick={() => unfold(c)}>+{c.items.length - 1} more</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {shown && hover.at && <HoverCard s={shown as Star} all={stars.value} r={hover.at.r} keep={hover.keep} leave={hover.leave} close={hover.close} />}
      {!items.length && <p class="none">Nothing has a date yet. A goal with its first step draws the first line.</p>}
    </div>
  );
} // prettier-ignore
