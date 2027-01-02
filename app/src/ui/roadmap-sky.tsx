// The star map as a night sky (positions in model/parts/sky.ts): every road is a constellation, its steps are stars joined
// in the order they have to come, and the goal is the brightest of them. A reached star is lit, the next ones pulse, later
// ones are faint. The sky is drawn once: it scrolls and zooms in its own box, and zoomed far out only the next stars and
// the goals keep their names.
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { sky, type Con } from '../model/parts/sky';
import type { Branch, Star } from '../model/parts/stars';
import { Icon } from './kit';
import { dayWord } from './roadmap-bits';
import { checksOf, HoverCard, ink, KIND, LIT, useHover } from './roadmap-card';
import { useZoom } from './roadmap-zoom';
import './roadmap-sky.css';

/** how close the student has come; 0: not said, a wide screen sees the whole sky where it can still be read */
const skyZoom = signal(0);
/** the height the sky's box may take on a wide screen */
const tall = () => Math.min(innerHeight * 0.72, 760);
const MIN = 0.3,
  MAX = 2;

export interface DrawingProps {
  /** the roads that are drawn */
  roads: Branch[];
  all: Star[];
  /** the star where the student stands */
  here: string;
  at: string;
  late: Set<string>;
  /** the stars of the chosen area: the others fade */
  keep: Set<string> | null;
  /** the colour of a road: its place among all of them, so that a filter does not repaint it */
  hue: (road: string) => number;
  pick: (id: string) => void;
}
export function Sky(p: DrawingProps) {
  const [width, setWidth] = useState(0),
    hover = useHover(),
    own = useRef(1),
    { box, inner, zoomTo } = useZoom({ z: skyZoom.value || own.current, set: (x) => (skyZoom.value = x), min: MIN, max: MAX });
  useEffect(() => {
    const read = () => box.current && setWidth(box.current.clientWidth),
      see = new ResizeObserver(read);
    read();
    see.observe(box.current!);
    return () => see.disconnect();
  }, []);
  const m = useMemo(() => {
    const cons: Con[] = p.roads.map((b) => {
      const own = b.all.filter((x) => x.k !== 'goal');
      return {
        id: b.id,
        n: b.n || 'Steps with no goal',
        goal: b.star,
        // exams wait for nothing, but stand in one line by their dates
        stars: b.id === 'exams' ? [...own].sort((a, c) => (a.by || '9').localeCompare(c.by || '9')).map((s, i, l) => ({ ...s, needs: i ? [l[i - 1].id] : [] })) : own,
      };
    });
    return sky(cons, width || 320, tall());
  }, [p.roads, width]);
  const whole = Math.min(1, (width || m.w) / m.w, tall() / Math.max(1, m.h));
  own.current = (width || 320) >= 560 && whole >= 0.65 ? whole : 1;
  const z = skyZoom.value || own.current;
  const by = new Map(p.all.map((s) => [s.id, s])),
    stands = m.stars.find((s) => s.id === p.here);
  // the first look: the star where the student stands is in sight
  useLayoutEffect(() => {
    const b = box.current!;
    if (!width || !stands) return;
    b.scrollTop = (stands.y + 110) * z > b.clientHeight ? stands.y * z - b.clientHeight / 2 : 0;
    b.scrollLeft = stands.x * z - b.clientWidth / 2;
  }, [p.here, width, p.roads.map((r) => r.id).join()]);
  const fit = () => {
    const b = box.current!;
    zoomTo(Math.max(MIN, Math.min(1, b.clientWidth / m.w, tall() / m.h)));
    b.scrollTop = b.scrollLeft = 0;
  };
  const shown = hover.at && by.get(hover.at.id);
  return (
    <div class="skm">
      <div class="skm-zoom" role="group" aria-label="Zoom the map">
        <button type="button" aria-label="Zoom out" disabled={z <= MIN} onClick={() => zoomTo(z / 1.35)}>−</button>
        <button type="button" aria-label="Fit the whole sky" onClick={fit}><Icon n="grow" size={16} />Fit</button>
        <button type="button" aria-label="Zoom in" disabled={z >= MAX} onClick={() => zoomTo(z * 1.35)}>+</button>
      </div>
      <div class={`skm-box ${z < 0.55 ? 'far' : ''}`} style={{ '--fs': `${Math.min(20, Math.max(13, 12 / z)).toFixed(1)}px` }} ref={box} tabIndex={0} role="group" aria-label="Star map of your goals and their steps. Arrows move, plus and minus zoom" onScroll={() => hover.at && hover.close()}>
        <div ref={inner} class="skm-space" style={{ width: `${m.w * z}px`, height: `${m.h * z}px` }}>
          <div class="skm-canvas" style={{ width: `${m.w}px`, height: `${m.h}px`, transform: `scale(${z})` }}>
            <svg width={m.w} height={m.h} aria-hidden="true">
              {m.lines.map((l) => {
                const a = m.stars.find((s) => s.id === l.a)!,
                  b = m.stars.find((s) => s.id === l.b)!,
                  done = by.get(l.a)?.is === 'done' && by.get(l.b)?.is === 'done';
                return <line key={`${l.a}>${l.b}`} class={`skm-line ${done ? 'done' : ''} ${a.con !== b.con ? 'far' : ''} ${p.keep && !(p.keep.has(l.a) && p.keep.has(l.b)) ? 'dim' : ''}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} style={{ '--c': ink(p.hue(b.con)) }} />;
              })}
            </svg>
            {m.patches.map((c) => {
              const r = p.roads.find((x) => x.id === c.id)!,
                real = r.all.filter((s) => s.k !== 'exam' && s.k !== 'goal'),
                lit = real.filter((s) => s.is === 'done').length;
              return (
                <div class="skm-con" key={c.id} style={{ left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.head}px`, '--c': ink(p.hue(c.id)) }}>
                  <b>{c.n}</b>
                  <small>{[r.seed && 'A road you could take', real.length ? `${lit} of ${real.length} lit` : c.id === 'exams' ? '' : 'no step yet'].filter(Boolean).join(' · ')}</small>
                </div>
              );
            })}
            {m.stars.map((at) => {
              const s = by.get(at.id);
              if (!s) return null;
              const marks = s.seed ? [] : checksOf(s.id, (id) => by.has(id)),
                warn = marks.some((v) => v.level === 'off') ? 'off' : marks.length || p.late.has(s.id) ? 'risk' : '',
                here = s.id === p.here,
                pct = Math.round(s.part * 100);
              return (
                <button
                  type="button"
                  key={s.id}
                  data-id={s.id}
                  data-card=""
                  class={`skm-star k-${s.k} s-${s.is} ${s.seed ? 'seed' : ''} ${s.id === p.at ? 'at' : ''} ${here ? 'here' : ''} ${p.keep && !p.keep.has(s.id) ? 'dim' : ''}`}
                  style={{ left: `${at.name.x}px`, top: `${at.y - 16}px`, width: `${at.name.w}px`, height: `${at.name.h + 32}px`, '--c': ink(p.hue(at.con)) }}
                  aria-label={`${s.n}. ${KIND[s.k]}. ${s.seed ? 'A road you could take' : LIT[s.is]}${s.by ? `, ${dayWord(s.by)}` : ''}${pct && s.is !== 'done' ? `, ${pct}% done` : ''}${marks.map((v) => `. Check: ${v.claim}`).join('')}${p.late.has(s.id) ? '. A task is planned after its date' : ''}${here ? '. You are here' : ''}`}
                  onClick={() => (hover.close(), p.pick(s.id))}
                  {...hover.props(s.id)}
                >
                  <i class="skm-dot" aria-hidden="true" />
                  {warn && <i class={`skm-warn ${warn}`} aria-hidden="true">!</i>}
                  {here && <em class="skm-here">You are here</em>}
                  <span>{s.n}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {shown && hover.at && <HoverCard s={shown} all={p.all} r={hover.at.r} keep={hover.keep} leave={hover.leave} close={hover.close} />}
    </div>
  );
} // prettier-ignore
