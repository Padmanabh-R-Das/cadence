// The star map as a metro map (positions in model/parts/metro.ts): every road under its name, its lines branching and
// merging from left to right, progress as rings, checks as marks on the stations themselves. It scrolls and zooms in its
// own box; zoomed out only the roads and goals keep their names, zoomed in each station says more.
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { metro, pathOf, type Road, type Side } from '../model/parts/metro';
import type { Star } from '../model/parts/stars';
import { Icon } from './kit';
import { dayWord } from './roadmap-bits';
import { checksOf, HoverCard, KIND, LIT, useHover } from './roadmap-card';
import { useZoom } from './roadmap-zoom';
import './roadmap-metro.css';

const HUES = [0, 4, 2, 1, 5, 7, 3, 6];
export const ink = (c: number) => `var(--s${HUES[c % HUES.length]})`;
export const mapZoom = signal(1);

export interface MetroProps {
  roads: Road[];
  sides: Side[];
  shared: [string, string][];
  all: Star[];
  /** the station where the student stands */
  here: string;
  at: string;
  late: Set<string>;
  keep: Set<string> | null;
  phone: boolean;
  /** the colour of a road: its place among all of them, so that a filter does not repaint it */
  hue: (road: string) => number;
  pick: (id: string) => void;
  open: (road: Road) => void;
  side: (s: Side) => void;
}
export function Metro(p: MetroProps) {
  const [width, setWidth] = useState(0),
    z = mapZoom.value,
    hover = useHover(),
    { box, inner, zoomTo } = useZoom({ z, set: (x) => (mapZoom.value = x), min: 0.5, max: 2, axis: 'xy' });
  useEffect(() => {
    const read = () => box.current && setWidth(box.current.clientWidth),
      see = new ResizeObserver(read);
    read();
    see.observe(box.current!);
    return () => see.disconnect();
  }, []);
  const m = useMemo(
    () => metro(p.roads, p.sides, p.shared, p.phone ? { cw: 148, head: Math.max(220, width - 44) } : { cw: 188, head: 520 }),
    [p.roads, p.sides, p.shared, p.phone, width],
  );
  const by = new Map(p.all.map((s) => [s.id, s])),
    onMap = (id: string) => m.stations.some((s) => s.id === id);
  // the first look: where the student stands is in sight, with its road's name above it
  const stands = m.stations.find((s) => s.id === p.here);
  useLayoutEffect(() => {
    const b = box.current!;
    if (!stands || !width) return;
    const head = m.heads.find((h) => h.id === stands.road)!;
    b.scrollTop = (stands.y + 90) * z > b.clientHeight ? head.y * z : 0;
    b.scrollLeft = (stands.x + 150) * z > b.clientWidth ? (stands.x - 160) * z : 0;
    slide();
  }, [p.here, width, p.roads.map((r) => r.id).join()]);
  /** the names of the roads stay at the left edge while the map is moved sideways */
  function slide() {
    const b = box.current!;
    b.style.setProperty('--sx', `${b.scrollLeft / mapZoom.value}px`);
  }
  useLayoutEffect(slide, [z]);
  const shown = hover.at && by.get(hover.at.id);
  return (
    <div class="mt">
      <div class={`mt-box ${z < 0.75 ? 'far' : z >= 1.3 ? 'near' : ''}`} ref={box} tabIndex={0} role="group" aria-label="Map of your goals and their steps. Plus and minus zoom" onScroll={() => (slide(), hover.at && hover.close())}>
        <div ref={inner} class="mt-space" style={{ width: `${m.w * z}px`, height: `${m.h * z}px` }}>
          <div class="mt-canvas" style={{ width: `${m.w}px`, height: `${m.h}px`, transform: `scale(${z})` }}>
            <svg width={m.w} height={m.h} aria-hidden="true">
              <path class="mt-trunk" d={`M${m.trunk.x} ${m.trunk.y0}V${m.trunk.y1}`} />
              {m.edges.map((e) => {
                const done = by.get(e.b)?.is === 'done' && (!e.a || by.get(e.a)?.is === 'done');
                return <path key={`${e.a}>${e.b}`} class={`mt-e ${e.kind} ${done ? 'done' : ''} ${p.roads[e.road]?.seed ? 'seed' : ''}`} d={pathOf(e.pts)} style={{ '--c': ink(p.hue(p.roads[e.road]?.id || '')) }} />;
              })}
              <circle class="mt-today" cx={m.trunk.x} cy={m.trunk.y0} r="6" />
            </svg>
            {m.heads.map((h) => {
              const r = p.roads.find((x) => x.id === h.id)!,
                real = r.stars.filter((s) => s.k !== 'exam'),
                lit = real.filter((s) => s.is === 'done').length,
                off = r.seed ? 0 : checksOf(r.goal?.id || '\0', onMap).length + r.stars.reduce((n, s) => n + checksOf(s.id, onMap).length, 0),
                w = p.phone ? Math.max(220, width - 44) : 520;
              return (
                <div class="mt-head" key={h.id} style={{ top: `${h.y}px`, height: `${h.h}px`, maxWidth: `${w}px`, '--c': ink(p.hue(h.id)) }}>
                  <button type="button" class={r.seed ? 'seed' : ''} onClick={() => p.open(r)}>
                    <i class="mt-ring" style={{ '--p': real.length ? (lit / real.length) * 100 : 0 }} aria-hidden="true" />
                    <b>{h.n}</b>
                    <small>{[real.length ? `${lit}/${real.length}` : '', r.goal?.by && dayWord(r.goal.by), r.seed && 'idea', off && `${off} ${off === 1 ? 'check' : 'checks'}`].filter(Boolean).join(' · ')}</small>
                  </button>
                </div>
              );
            })}
            {m.stations.map((st) => {
              const s = by.get(st.id),
                here = st.id === p.here,
                marks = s && !s.seed ? checksOf(st.id, onMap) : [],
                level = marks.some((v) => v.level === 'off') ? 'off' : marks.length ? 'risk' : p.late.has(st.id) ? 'risk' : '',
                side = st.k === 'side' ? p.sides.find((x) => x.id === st.id)! : null,
                pct = s ? Math.round(s.part * 100) : 0;
              return (
                <button
                  type="button"
                  key={st.id}
                  data-id={st.id}
                  data-card={s ? '' : undefined}
                  class={`mt-n ${st.k} s-${s?.is || 'side'} ${s?.seed ? 'seed' : ''} ${st.id === p.at ? 'at' : ''} ${here ? 'here' : ''} ${p.keep && s && !p.keep.has(s.id) ? 'dim' : ''}`}
                  style={{ left: `${st.box.x}px`, top: `${st.y - 14}px`, width: `${st.box.w}px`, height: `${st.box.h + 28}px`, '--c': ink(p.hue(st.road)), '--p': pct }}
                  aria-label={side ? `Side track you could add: ${side.n}` : `${s!.n}. ${KIND[s!.k]}. ${s!.seed ? 'A road you could take' : LIT[s!.is]}${s!.by ? `, ${dayWord(s!.by)}` : ''}${pct && s!.is !== 'done' ? `, ${pct}% done` : ''}${marks.map((v) => `. Check: ${v.claim}`).join('')}${p.late.has(st.id) ? '. A task is planned after its date' : ''}${here ? '. You are here' : ''}`}
                  onClick={() => (hover.close(), side ? p.side(side) : p.pick(st.id))}
                  {...(s ? hover.props(st.id) : {})}
                >
                  <i class="mt-dot" aria-hidden="true">{s?.is === 'done' ? '✓' : side ? '+' : s?.k === 'goal' ? '★' : ''}</i>
                  {level && <i class={`mt-warn ${level}`} aria-hidden="true">!</i>}
                  {here && <em class="mt-here">You are here</em>}
                  <span>
                    <b>{st.n}</b>
                    <small>{side ? 'Side track' : [s!.by && dayWord(s!.by)].filter(Boolean).join('')}{s && pct > 0 && pct < 100 && <u> · {pct}%</u>}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div class="mt-zoom" role="group" aria-label="Zoom the map">
        <button type="button" aria-label="Zoom out" disabled={z <= 0.5} onClick={() => zoomTo(z / 1.35)}>−</button>
        <button type="button" aria-label="Fit the map" onClick={() => zoomTo(Math.min(1, Math.max(0.5, width / m.w)))}><Icon n="grow" size={16} />Fit</button>
        <button type="button" aria-label="Zoom in" disabled={z >= 2} onClick={() => zoomTo(z * 1.35)}>+</button>
      </div>
      {shown && hover.at && <HoverCard s={shown} all={p.all} r={hover.at.r} keep={hover.keep} leave={hover.leave} close={hover.close} />}
    </div>
  );
} // prettier-ignore
