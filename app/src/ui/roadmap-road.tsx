// The whole road at one look: what lies behind drawn short, today, and everything that is still ahead in its true distance.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { goals, theRoad, years } from '../data/road';
import { today } from '../data/store';
import { gap } from '../model/dates';
import type { Road as RoadData } from '../model/parts/roadmap';
import { dayWord, go, inkAt, monthWord } from './roadmap-bits';
import { lanes, place, type Box, type Mark, type Measure } from './roadmap-lay';

const NTH = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh'];
export const yearName = (i: number) => (i === years.value && i > 1 ? 'Final year' : `${NTH[i - 1] || i} year`);

/** Where a place on the course stands on the screen. The part behind is short, so that the part ahead has room. */
export function shape(r: RoadData, w: number, h: number) {
  const phone = w < 760,
    left = phone ? 14 : 24,
    right = w - (phone ? 16 : 26),
    size = right - left,
    // a first year stands at the very beginning, a final year a little further in
    here = phone ? 34 + 34 * r.now : 62 + 150 * r.now;
  const x = (at: number) =>
      left +
      (at <= r.now
        ? r.now
          ? (here * at) / r.now
          : here
        : here + ((size - here) * (at - r.now)) / Math.max(0.0001, 1 - r.now)),
    base = h - (phone ? 72 : 92),
    rise = base - (phone ? 40 : 50),
    y = (px: number) =>
      base -
      rise * Math.sin(Math.PI * Math.min(1, 0.05 + ((px - left) / size) * 0.97) * 0.6) +
      rise * Math.sin(Math.PI * 0.05 * 0.6);
  return { x, y, left, right, phone };
}
const path = (y: (x: number) => number, a: number, b: number, off = 0) => {
  const l: string[] = [];
  for (let x = a; x < b; x += 5) l.push(`${x.toFixed(1)} ${(y(x) + off).toFixed(1)}`);
  return `M${[...l, `${b.toFixed(1)} ${(y(b) + off).toFixed(1)}`].join('L')}`;
};
let pen: CanvasRenderingContext2D | null = null;
const size: Measure = (t, bold) => {
  pen ||= document.createElement('canvas').getContext('2d');
  if (!pen) return t.length * 8;
  pen.font = bold ? '680 16px Anek' : '450 14.5px Anek';
  return pen.measureText(t).width;
};

export interface Sketch {
  r: RoadData;
  goals: { id: string; n: string; by: string | null; reached: string | null }[];
}
/** Draws the student's own road, or the sketch of one that isn't taken yet. */
export function Road({ top, sketch }: { top: Box | null; sketch?: Sketch | null }) {
  const box = useRef<HTMLDivElement>(null),
    [at, set] = useState({ w: 0, h: 0, fonts: 0 });
  useEffect(() => {
    const read = () =>
        box.current &&
        set((o) =>
          o.w === box.current!.clientWidth && o.h === box.current!.clientHeight
            ? o
            : { ...o, w: box.current!.clientWidth, h: box.current!.clientHeight },
        ),
      see = new ResizeObserver(read);
    read();
    see.observe(box.current!);
    void document.fonts?.ready.then(() => set((o) => ({ ...o, fonts: 1 })));
    return () => see.disconnect();
  }, []);
  const r = sketch?.r || theRoad.value,
    g = sketch?.goals || goals.value,
    t = today.value,
    { w, h } = at;
  const drawn = useMemo(() => {
    if (!r || !w || !h) return null;
    const s = shape(r, w, h),
      place1 = (d: string) => s.x(Math.max(0, Math.min(1, gap(r.from, d) / Math.max(1, gap(r.from, r.to) + 1)))),
      now = s.x(r.now),
      rNow = s.phone ? 15 : 24;
    const years = r.years.filter((y) => y.i > 1 && y.at > 0),
      dated = g.filter((x) => x.by && !x.reached),
      seen = r.phases.filter((p) => p.is !== 'past');
    const marks: Mark[] = [
      { id: 'now', x: now, r: rNow, title: 'Now', sub: r.phase?.n || '', side: 'down', pri: 0 },
      { id: 'end', x: s.x(r.endAt), r: 10, title: 'Graduation', sub: monthWord(r.end), side: 'down', pri: 1 },
      ...dated.map((x): Mark => ({
        id: `goal:${x.id}`,
        x: place1(x.by!),
        r: 11,
        title: x.n,
        sub: dayWord(x.by!),
        side: 'up',
        pri: x.by! < t ? 9 : 3,
      })),
      ...years
        .filter((y) => y.is === 'ahead')
        .map((y): Mark => ({
          id: `year:${y.i}`,
          x: s.x(y.at),
          r: 9,
          title: monthWord(y.a),
          sub: s.phone ? '' : `${yearName(y.i)} begins`,
          side: 'down',
          pri: 2,
        })),
      ...seen
        .filter((p) => p.id !== r.phase?.id)
        .map((p): Mark => {
          const a = Math.max(now, s.x(p.at)),
            b = s.x(p.to);
          return { id: `phase:${p.id}`, x: (a + b) / 2, r: 4, title: p.n, sub: '', side: 'up', pri: 5 };
        }),
    ];
    const lane = lanes(r.phases),
      deep = seen
        .map((p) => ({ a: Math.max(now, s.x(p.at)) - 6, b: s.x(p.to) + 6, d: lane[r.phases.indexOf(p)] * 9 }))
        .filter((x) => x.d);
    const words = place(marks, {
      under: (x) => Math.max(0, ...deep.filter((q) => x >= q.a && x <= q.b).map((q) => q.d)),
      w,
      h,
      most: s.phone ? 104 : 142,
      y: s.y,
      taken: top ? [top] : [],
      size,
    });
    return { s, now, rNow, years, dated, seen, words, marks, place1 };
  }, [r, g, w, h, top?.w, top?.h, at.fonts, t]);
  if (!r) return null;
  const say = `The road of your course, from ${monthWord(r.from)} to graduation in ${monthWord(r.end)}. Today is day ${r.day} of ${r.days}.`;
  const tap = (k: Parameters<typeof go>[0], x: string) => !sketch && go(k, x);
  const open = (id: string) => {
    if (sketch) return;
    const [k, x] = id.split(':');
    if (k === 'now')
      return r.phase ? go('phase', r.phase.id) : go('year', String(r.years.find((y) => y.is === 'now')?.i || 1));
    if (k === 'end') return go('year', String(r.years.length));
    go(k as 'goal', x);
  };
  const lane = lanes(r.phases),
    ink = (id: string) => inkAt(r.phases.findIndex((p) => p.id === id));
  return (
    <div class={`road ${sketch ? 'sketch' : ''}`} ref={box}>
      {drawn && (
        <>
          <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={say}>
            <path d={path(drawn.s.y, drawn.s.left, drawn.s.right)} class="road-way" />
            {drawn.seen.map((p) => {
              const a = Math.max(drawn.now, drawn.s.x(p.at)),
                b = Math.max(a + 6, drawn.s.x(p.to)),
                off = lane[r.phases.indexOf(p)] * 9;
              return (
                <g key={p.id} class="road-tap" onClick={() => tap('phase', p.id)}>
                  <title>{p.n}</title>
                  <path
                    d={path(drawn.s.y, a + 3, b - 3, off)}
                    stroke={ink(p.id)}
                    stroke-width="6"
                    stroke-linecap="round"
                    fill="none"
                  />
                  <path d={path(drawn.s.y, a + 3, b - 3, off)} stroke="transparent" stroke-width="16" fill="none" />
                </g>
              );
            })}
            <path
              d={path(drawn.s.y, drawn.s.left, drawn.now)}
              stroke="var(--sun)"
              stroke-width="7"
              stroke-linecap="round"
              fill="none"
            />
            {drawn.years.map((y) => {
              const x = drawn.s.x(y.at);
              return y.is === 'ahead' ? (
                <g key={y.i} class="road-tap" onClick={() => tap('year', String(y.i))}>
                  <title>{`${yearName(y.i)}, from ${monthWord(y.a)}`}</title>
                  <circle cx={x} cy={drawn.s.y(x)} r="9.5" class="road-year" />
                </g>
              ) : (
                <circle key={y.i} cx={x} cy={drawn.s.y(x)} r="3" fill="var(--on-sun)" />
              );
            })}
            {r.dots
              .filter((d) => d.d > t)
              .map((d, i) => {
                const x = drawn.s.x(d.at);
                return (
                  <circle key={i} cx={x} cy={drawn.s.y(x)} r="3.6" class={`road-dot ${d.kind}`}>
                    <title>{`${d.n}, ${dayWord(d.d)}`}</title>
                  </circle>
                );
              })}
            <circle cx={drawn.s.x(r.endAt)} cy={drawn.s.y(drawn.s.x(r.endAt))} r="10" class="road-end" />
            {drawn.dated.map((x) => {
              const px = drawn.place1(x.by!);
              return (
                <g key={x.id} class="road-tap" onClick={() => tap('goal', x.id)}>
                  <title>{`${x.n}, ${dayWord(x.by!)}`}</title>
                  <circle cx={px} cy={drawn.s.y(px)} r="11" class="road-goal" />
                  <circle cx={px} cy={drawn.s.y(px)} r="4.5" fill="var(--sun)" />
                </g>
              );
            })}
            <circle cx={drawn.now} cy={drawn.s.y(drawn.now)} r={drawn.rNow * 2.1} fill="url(#road-glow)" />
            <circle cx={drawn.now} cy={drawn.s.y(drawn.now)} r={drawn.rNow} fill="var(--sun)" />
            <defs>
              <radialGradient id="road-glow">
                <stop offset="35%" stop-color="var(--sun)" stop-opacity=".38" />
                <stop offset="100%" stop-color="var(--sun)" stop-opacity="0" />
              </radialGradient>
            </defs>
            {drawn.words.map(
              (p) =>
                p.lead && (
                  <path
                    key={p.id}
                    d={`M${drawn.marks.find((m) => m.id === p.id)!.x} ${p.lead[0]}V${p.lead[1]}`}
                    class="road-lead"
                  />
                ),
            )}
          </svg>
          {drawn.words.map((p) => (
            <button
              type="button"
              key={p.id}
              id={`road-${p.id.replace(':', '-')}`}
              class={`road-word ${p.id.split(':')[0]}`}
              style={{
                left: `${p.x}px`,
                top: `${p.y}px`,
                width: `${p.w}px`,
                height: `${p.h}px`,
                ...(p.id.startsWith('phase') ? { '--c': ink(p.id.slice(6)) } : {}),
              }}
              disabled={!!sketch}
              onClick={() => open(p.id)}
            >
              {p.title.map((x) => (
                <b key={x}>{x}</b>
              ))}
              {p.sub.map((x) => (
                <span key={x}>{x}</span>
              ))}
            </button>
          ))}
        </>
      )}
    </div>
  );
}
