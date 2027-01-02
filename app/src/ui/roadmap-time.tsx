// The timeline. On a wide screen: months across the top, one lane for every road, each step a dot on its day with its name
// beside it, goals as flags, and a line through today. On a phone: a list, month by month. It is drawn from the same roads
// and filters as the star map (model/parts/timeline.ts works out the positions).
import { useEffect, useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { phases, theRoad } from '../data/road';
import { today, world } from '../data/store';
import { addDays, gap } from '../model/dates';
import { byMonth, chips, daysIn, pack, span, ticks, type When } from '../model/parts/timeline';
import { linesOf } from '../model/parts/sky';
import type { Star } from '../model/parts/stars';
import { openExam } from './forms';
import { dayWord, go, monthWord } from './roadmap-bits';
import { checksOf, HoverCard, ink, KIND, ListCard, useHover } from './roadmap-card';
import { yearName } from './roadmap-road';
import type { DrawingProps } from './roadmap-sky';
import { useZoom } from './roadmap-zoom';
import './roadmap-time.css';

/** the width of the lane names, of a mark's name, and the height of one line of it; a lane has three rows at most */
const NAME = 148,
  LABEL = 140,
  LINE = 17,
  ROWS = 3,
  MORE = 52;

/** What stands on the timeline: the course itself first, then every road that is drawn. */
function read(p: DrawingProps): { items: When[]; lanes: { id: string; n: string }[] } {
  const t = today.value,
    r = theRoad.value,
    items: When[] = [],
    lanes = [{ id: '', n: 'Your course' }];
  if (r) {
    for (const x of phases.value)
      items.push({ id: `phase:${x.id}`, lane: '', d: x.a, to: x.b, k: 'phase', n: x.n, done: x.is === 'past' });
    for (const y of r.years.filter((y) => y.i > 1))
      items.push({ id: `year:${y.i}`, lane: '', d: y.a, k: 'year', n: `${yearName(y.i)} begins`, done: y.a <= t });
    items.push({ id: 'end', lane: '', d: r.end, k: 'end', n: 'Graduation' });
  }
  for (const e of world.value.dated)
    if (e.k !== 'exam' && e.st !== 'skip') items.push({ id: e.id, lane: '', d: e.d, k: 'event', n: e.n, done: e.d < t });
  // the road with the nearest open step stands first, so that what comes soon is in sight
  const next = (b: (typeof p.roads)[number]) => b.all.filter((x) => x.is !== 'done' && x.by).map((x) => x.by!).sort()[0] || b.star?.by || '9'; // prettier-ignore
  for (const b of [...p.roads].sort((a, c) => next(a).localeCompare(next(c)))) {
    // exams are part of the course
    const lane = b.id === 'exams' ? '' : b.id || 'none';
    if (lane) lanes.push({ id: lane, n: b.n || 'Steps with no goal' });
    for (const s of [...b.all.filter((x) => x.k !== 'goal'), ...(b.star ? [b.star] : [])])
      items.push({ id: s.id, lane, d: (s.is === 'done' && s.on) || s.by, k: s.k, n: s.n, done: s.is === 'done', late: s.is === 'missed' }); // prettier-ignore
  }
  return { items, lanes };
}

/** What a tap on a mark that is no step opens. */
function openOther(x: When) {
  const id = x.id.split(':')[1];
  if (x.k === 'phase') return go('phase', id);
  if (x.k === 'year') return go('year', id);
  if (x.k === 'end') return go('year', String(theRoad.value!.years.length));
  const e = world.value.dated.find((y) => y.id === x.id);
  if (e) openExam(e);
}

interface Props extends DrawingProps {
  zoom: number;
  whole: () => void;
  phone: boolean;
}
export function TimeLine(p: Props) {
  const t = today.value,
    r = theRoad.value,
    hover = useHover(),
    by = new Map(p.all.map((s) => [s.id, s])),
    { items, lanes } = useMemo(() => read(p), [p.roads, phases.value, r, world.value.dated, t]),
    laneInk = (id: string) => (id ? ink(p.hue(id === 'none' ? '' : id)) : 'var(--sky)'),
    tap = (x: When) => (hover.close(), by.has(x.id) ? p.pick(x.id) : openOther(x)),
    dim = (x: When) => !!p.keep && by.has(x.id) && !p.keep.has(x.id);
  const say = (x: When, s?: Star) => {
    const marks = s && !s.seed ? checksOf(s.id, (id) => by.has(id)) : [];
    return [
      x.n,
      s ? KIND[s.k] : x.k === 'event' ? 'Event' : x.k === 'phase' ? 'A phase' : '',
      x.d ? dayWord(x.d) + (x.to ? ` to ${dayWord(x.to)}` : '') : 'Not dated yet',
      x.done ? 'Done' : x.late ? 'Its day has passed' : '',
      s?.seed ? 'A road you could take' : '',
      ...marks.map((v) => `Check: ${v.claim}`),
      s && p.late.has(s.id) ? 'A task is planned after its date' : '',
    ].filter(Boolean).join('. ');
  }; // prettier-ignore
  const attrs = (x: When) => {
    const s = by.get(x.id);
    return {
      type: 'button' as const,
      'data-id': x.id,
      'data-card': s ? '' : undefined,
      'aria-label': say(x, s),
      onClick: () => tap(x),
      ...(s ? hover.props(x.id) : {}),
    };
  };
  const warn = (x: When) => {
    const s = by.get(x.id);
    return s && !s.seed && (x.late || p.late.has(x.id) || checksOf(x.id, (id) => by.has(id)).length > 0);
  };
  const shown = hover.at && by.get(hover.at.id);
  const card = shown && hover.at && <HoverCard s={shown} all={p.all} r={hover.at.r} keep={hover.keep} leave={hover.leave} close={hover.close} />; // prettier-ignore
  return p.phone ? (
    <div class="tl">
      <List p={p} items={items} lanes={lanes} attrs={attrs} laneInk={laneInk} dim={dim} warn={warn} />
      {card}
    </div>
  ) : (
    <div class="tl">
      <Lanes p={p} items={items} lanes={lanes} attrs={attrs} laneInk={laneInk} dim={dim} warn={warn} hover={hover} tap={tap} />
      {card}
    </div>
  );
} // prettier-ignore

interface Part {
  p: Props;
  items: When[];
  lanes: { id: string; n: string }[];
  attrs: (x: When) => Record<string, unknown>;
  laneInk: (id: string) => string;
  dim: (x: When) => boolean;
  warn: (x: When) => unknown;
}
interface Across extends Part {
  hover: ReturnType<typeof useHover>;
  tap: (x: When) => void;
}

// ── across, with a lane for every road ───────────────────────────────────
function Lanes({ p, items, lanes, attrs, laneInk, dim, warn, hover, tap }: Across) {
  const [width, setWidth] = useState(0),
    t = today.value,
    { box, inner } = useZoom({ z: 1, set: () => {}, min: 1, max: 1 }),
    r = theRoad.value;
  useEffect(() => {
    const read = () => box.current && setWidth(box.current.clientWidth),
      see = new ResizeObserver(read);
    read();
    see.observe(box.current!);
    return () => see.disconnect();
  }, []);
  const { from, to } = span(items, t, { from: r?.from, to: r?.to }),
    all = gap(from, to),
    days = daysIn(p.zoom, all),
    // the last names need room after their day
    ppd = Math.max(0.05, (width - NAME - (p.zoom > 1 ? 16 : LABEL)) / days),
    x = (d: string) => gap(from, d) * ppd,
    track = all * ppd + LABEL,
    now = x(t),
    marks = ticks(from, to, ppd),
    // it opens at today, with a little of what lies behind
    start = p.zoom > 1 ? Math.max(0, now - (width - NAME) * 0.08) : 0,
    edge = start + width - NAME;
  useLayoutEffect(() => {
    if (width) box.current!.scrollLeft = start;
  }, [width, p.zoom]);
  const rows = lanes.map((lane) => {
    const mine = items.filter((i) => i.lane === lane.id && i.d),
      at = mine.map((i) => {
        const dot = x(i.d!),
          long = i.k === 'phase' ? Math.max(8, x(i.to!) - dot) : 0,
          w = i.k === 'phase' ? Math.max(long, LABEL) : LABEL,
          // a name that would run past the window's edge or the axis ends at its day instead
          flip = dot >= LABEL && ((dot <= edge && dot + LABEL - 9 > edge) || dot + LABEL - 9 > track),
          left = flip ? dot - LABEL + (long ? 0 : 9) : long ? dot : dot - 9;
        return { i, dot, long, left, w: flip && long ? LABEL + long : w, flip, lines: linesOf(i.n, w - 26, 7.6) };
      }),
      row = pack(at.map((m) => ({ a: m.left, b: m.left + m.w, first: m.i.k === 'goal' || m.i.k === 'end' })), 6, ROWS),
      tall: number[] = [];
    at.forEach((m, k) => row[k] >= 0 && (tall[row[k]] = Math.max(tall[row[k]] || 0, m.lines * LINE + 40)));
    const top = tall.map((_, k) => 6 + tall.slice(0, k).reduce((a, b) => a + b, 0)),
      under = 6 + tall.reduce((a, b) => a + b, 0),
      over = at.filter((_, k) => row[k] < 0),
      more = chips(over.map((m) => m.dot), MORE).map((c) => ({ x: c.x - 9, l: c.of.map((k) => over[k].i) }));
    return { lane, h: Math.max(48, under + 6 + (more.length ? 32 : 0)), under, more, at: at.flatMap((m, k) => (row[k] < 0 ? [] : [{ ...m, y: top[row[k]] }])) };
  }).filter((l) => l.at.length); // prettier-ignore
  const crowd = rows.flatMap((r) => r.more.map((m) => ({ id: `more:${r.lane.id}:${m.l[0].id}`, l: m.l }))).find((m) => m.id === hover.at?.id); // prettier-ignore
  const undated = items.filter((i) => !i.d);
  return (
    <>
      <div class="tl-box" ref={box} tabIndex={0} role="group" aria-label="Your roads by date. Arrows move along the time">
        <div ref={inner} class="tl-in" style={{ width: `${NAME + track}px` }}>
          <div class="tl-axis" aria-hidden="true">
            <span class="tl-name" />
            <div class="tl-track">
              {marks.map((m, i) => (
                <span key={m.d} class={`tl-mon ${m.year || !i ? 'year' : ''}`} style={{ left: `${m.x}px` }}>
                  {(m.year || !i) && <b>{m.d.slice(0, 4)}</b>}
                  {monthWord(m.d).slice(0, 3)}
                </span>
              ))}
              <span class="tl-today" style={{ left: `${now}px` }}>Today</span>
            </div>
          </div>
          <div class="tl-lanes">
            <div class="tl-grid" aria-hidden="true" style={{ left: `${NAME}px` }}>
              {marks.map((m) => <i key={m.d} class={m.year ? 'year' : ''} style={{ left: `${m.x}px` }} />)}
              <i class="now" style={{ left: `${now}px` }} />
            </div>
            {rows.map(({ lane, h, at, more, under }) => (
              <div class="tl-lane" key={lane.id} style={{ height: `${h}px`, '--c': laneInk(lane.id) }}>
                <b class="tl-name">{lane.n}</b>
                <div class="tl-track">
                  {at.map((m) => (
                    <button key={m.i.id} {...attrs(m.i)} class={`tl-mark ${m.flip ? 'flip' : ''} ${m.i.k} ${m.i.done ? 'done' : ''} ${m.i.late ? 'late' : ''} ${dim(m.i) ? 'dim' : ''}`} style={{ left: `${m.left}px`, top: `${m.y}px`, width: `${m.w}px` }}>
                      {m.i.k === 'phase' ? <i class="tl-bar" style={{ width: `${m.long}px` }} /> : <i class="tl-dot" aria-hidden="true">{m.i.done ? '✓' : warn(m.i) ? '!' : ''}</i>}
                      <span>{m.i.n}</span>
                      <small>{dayWord(m.i.d!)}</small>
                    </button>
                  ))}
                  {more.map((m) => {
                    const id = `more:${lane.id}:${m.l[0].id}`;
                    return (
                      <button type="button" key={id} class={`tl-more ${m.l.every(dim) ? 'dim' : ''}`} style={{ left: `${m.x}px`, top: `${under}px` }} aria-expanded={hover.at?.id === id}
                        aria-label={`${m.l.length} more around ${dayWord(m.l[0].d!)}`} {...hover.props(id)} onClick={(e) => hover.open(id, e.currentTarget)}>
                        +{m.l.length}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {crowd && <ListCard l={crowd.l.map((i) => ({ id: i.id, n: i.n, when: dayWord(i.d!) }))} r={hover.at!.r} keep={hover.keep} leave={hover.leave} pick={(id) => tap(crowd.l.find((i) => i.id === id)!)} />}
      {undated.length > 0 && (
        <div class="tl-undated">
          <h3>Not dated yet</h3>
          <ul>
            {undated.map((i) => (
              <li key={i.id} style={{ '--c': laneInk(i.lane) }}>
                <button {...attrs(i)} class={dim(i) ? 'dim' : ''}>{i.n}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
} // prettier-ignore

// ── down, month by month ─────────────────────────────────────────────────
function List({ p, items, lanes, attrs, laneInk, dim, warn }: Part) {
  const [early, setEarly] = useState(false),
    t = today.value,
    until = p.zoom > 1 ? addDays(t, daysIn(p.zoom, 0)) : '9',
    past = (i: When) => (i.to || i.d!) < t && !(i.late && !i.done),
    dated = items.filter((i) => i.d),
    behind = dated.filter(past),
    beyond = dated.filter((i) => i.d! > until),
    { months } = byMonth(dated.filter((i) => (early || !past(i)) && i.d! <= until)),
    undated = items.filter((i) => !i.d),
    name = (id: string) => lanes.find((l) => l.id === id)?.n || '',
    mark = months.flatMap((m) => m.items).find((i) => i.d! >= t);
  const Row = ({ i }: { i: When }) => (
    <li style={{ '--c': laneInk(i.lane) }}>
      <button {...attrs(i)} class={`tl-row ${i.k} ${i.done ? 'done' : ''} ${i.late ? 'late' : ''} ${dim(i) ? 'dim' : ''}`}>
        <i class="tl-dot" aria-hidden="true">{i.done ? '✓' : warn(i) ? '!' : ''}</i>
        <span>
          <b>{i.n}</b>
          <small>{[i.d ? dayWord(i.d) + (i.to ? ` to ${dayWord(i.to)}` : '') : '', name(i.lane)].filter(Boolean).join(' · ')}</small>
        </span>
      </button>
    </li>
  ); // prettier-ignore
  const Today = () => <li class="tl-here">Today, {dayWord(t)}</li>;
  return (
    <div class="tl-list">
      {behind.length > 0 && (
        <button type="button" class="mini-btn" aria-expanded={early} onClick={() => setEarly(!early)}>
          {early ? 'Hide what is behind' : `${behind.length} earlier`}
        </button>
      )}
      {!mark && <ul><Today /></ul>}
      {months.map((m) => (
        <section key={m.m}>
          <h3>{monthWord(`${m.m}-01`)}</h3>
          <ul>
            {m.items.flatMap((i) => [...(i === mark ? [<Today key="today" />] : []), <Row key={i.id} i={i} />])}
          </ul>
        </section>
      ))}
      {beyond.length > 0 && (
        <button type="button" class="mini-btn" onClick={p.whole}>{`${beyond.length} later: show the whole course`}</button>
      )}
      {undated.length > 0 && (
        <section>
          <h3>Not dated yet</h3>
          <ul>{undated.map((i) => <Row key={i.id} i={i} />)}</ul>
        </section>
      )}
    </div>
  );
} // prettier-ignore
