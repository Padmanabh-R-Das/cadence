// Four weeks as one circle. Each ray is a day: its length is the time, its green end the part of it that was shown.
import { signal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { long, monthShort, shortDate } from '../model/dates';
import type { Ray, Rays } from '../model/parts/log';
import { at } from './round';

const STEP = 360 / 28;
const over = signal('');
const said = (x: Ray) =>
  `${shortDate(x.d)}${x.today ? ', today' : ''}: ${
    x.m
      ? `${long(x.m)}${x.shown ? `, ${long(x.shown)} of it shown` : ''}${x.late ? ', some of it filled in later' : ''}`
      : x.is === 'work'
        ? 'problems solved'
        : x.is === 'unknown'
          ? 'nothing known yet'
          : ''
  }${x.day ? `${x.is === 'work' ? ', ' : ''}${x.day === 'exam' ? 'exam day' : 'day off'}` : ''}`;
/** The part of a ring that belongs to one day. */
const wedge = (c: number, r0: number, r1: number, a: number) => {
  const h = STEP / 2 - 0.5,
    p = (r: number, d: number) => at(c, r, d).map((n) => n.toFixed(1)).join(' ');
  return `M${p(r0, a - h)}L${p(r1, a - h)}A${r1} ${r1} 0 0 1 ${p(r1, a + h)}L${p(r0, a + h)}A${r0} ${r0} 0 0 0 ${p(r0, a - h)}Z`;
}; // prettier-ignore

export function RayCircle({ r, size, picked, onPick }: { r: Rays; size: number; picked: string; onPick: (d: string) => void }) {
  const box = useRef<SVGSVGElement>(null),
    c = size / 2,
    big = size > 420,
    r0 = Math.round(size * (big ? 0.17 : 0.19)),
    r1 = c - (big ? 74 : 64),
    w = big ? 13 : 9.5,
    most = Math.max(240, ...r.days.map((x) => x.m)),
    look = r.days.find((x) => x.d === (over.value || picked)),
    here = Math.max(0, r.days.findIndex((x) => x.d === picked)),
    label = (d: string) => `${Number(d.slice(8))}\u00a0${monthShort(d)}`;
  const go = (i: number) => {
    const n = (i + 28) % 28;
    onPick(r.days[n].d);
    requestAnimationFrame(() => box.current?.querySelector<SVGElement>(`[data-i="${n}"]`)?.focus({ preventScroll: true }));
  };
  const centre = look
    ? [look.m ? long(look.m) : look.day === 'exam' ? 'Exam' : look.day === 'rest' ? 'Off' : look.is === 'work' ? 'Solved' : look.today ? 'Today' : 'Open', `${shortDate(look.d)}`]
    : [r.minutes ? long(r.minutes) : '4 weeks', r.minutes ? 'in four weeks' : 'nothing yet'];
  return (
    <div class="rays" style={{ width: `${size}px`, height: `${size}px` }}>
      <svg ref={box} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="group" aria-label={`Four weeks as rays. ${r.say} Use the arrow keys to go from day to day.`} onPointerLeave={() => (over.value = '')}>
        {r.days.map((x, i) => {
          const a = i * STEP,
            b = r0 + ((r1 - r0) * x.m) / most,
            end = Math.max(r0 + w * 0.6, b),
            g = x.m ? ((end - r0) * x.shown) / x.m : 0,
            [ex, ey] = at(c, x.m ? end + w : r0 + w / 2, a),
            line = (p: number, q: number) => {
              const [u, v] = at(c, p, a), [s, t] = at(c, q, a);
              return `M${u.toFixed(1)} ${v.toFixed(1)}L${s.toFixed(1)} ${t.toFixed(1)}`;
            };
          return (
            <g key={x.d} class={`ray ${x.d === picked ? 'on' : ''}`} data-i={i} role="button" aria-label={said(x)} aria-pressed={x.d === picked} tabindex={i === here ? 0 : -1}
              onClick={() => onPick(x.d)} onPointerEnter={(e) => e.pointerType === 'mouse' && (over.value = x.d)}
              onKeyDown={(e) => {
                const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                if (by) (e.preventDefault(), go(i + by));
                else if (e.key === 'Enter' || e.key === ' ') (e.preventDefault(), onPick(x.d));
              }}>
              <path class="wedge" d={wedge(c, r0 - 8, r1 + (big ? 21 : 16), a)} />
              {x.m > 0 && <path d={line(r0, end)} stroke="var(--sun)" stroke-width={w} stroke-linecap="round" />}
              {g > 0 && <path d={line(Math.max(r0, end - g), end)} stroke="var(--ok)" stroke-width={w} stroke-linecap="round" />}
              {x.late && <rect x={c - w / 2 - 2} y={c - end - w / 2 - 2} width={w + 4} height={end - r0 + w + 4} rx={w / 2 + 2} transform={`rotate(${a.toFixed(2)} ${c} ${c})`} fill="none" stroke="var(--text)" stroke-width="1.5" stroke-dasharray="3.500 3.500" />}
              {!x.m && x.is === 'work' && <circle cx={ex} cy={ey} r={w / 2} fill="var(--ok)" />}
              {x.day === 'exam' && <circle cx={ex} cy={ey} r={w * 0.4} fill="var(--plum)" />}
              {x.day === 'rest' && <circle cx={ex} cy={ey} r={w * 0.36} fill="var(--card)" stroke="var(--sky)" stroke-width="2.200" />}
              {x.is === 'unknown' && (x.today ? <circle cx={ex} cy={ey} r={w * 0.4} fill="var(--card)" stroke="var(--act)" stroke-width="2.200" /> : <circle cx={ex} cy={ey} r={w * 0.27} fill="var(--rim)" />)}
            </g>
          );
        })}
        {[0, 7, 14, 21].map((i) => {
          const [x, y] = at(c, c - (i % 14 ? 27 : 21), i * STEP);
          return <text key={i} x={x} y={y + 5} text-anchor="middle">{label(r.days[i].d)}</text>;
        })}
      </svg>
      <div class="rays-mid" style={{ width: `${2 * r0 - 26}px` }} aria-hidden="true">
        <b class={centre[0].length > 6 ? 'long' : ''}>{centre[0]}</b>
        <span>{centre[1]}</span>
      </div>
    </div>
  );
} // prettier-ignore
const Bar = ({ g, dash }: { g?: boolean; dash?: boolean }) => (
  <svg width="30" height="16" viewBox="0 0 30 16" aria-hidden="true">
    <path d="M7 8H23" stroke={g ? 'var(--ok)' : 'var(--sun)'} stroke-width="9" stroke-linecap="round" />
    {dash && <rect x="1" y="1.500" width="28" height="13" rx="6.500" fill="none" stroke="var(--on)" stroke-width="1.500" stroke-dasharray="3 3" />}
  </svg>
); // prettier-ignore
/** How to read the circle. Kinds of days that don't occur aren't explained. */
export function Key({ r }: { r: Rays }) {
  const has = (f: (x: Ray) => boolean) => r.days.some(f),
    dot = (fill: string, line?: string, s = 5) => (
      <svg width="30" height="16" viewBox="0 0 30 16" aria-hidden="true">
        <circle cx="15" cy="8" r={s} fill={fill} stroke={line} stroke-width={line ? 2.200 : 0} />
      </svg>
    ); // prettier-ignore
  return (
    <ul class="ray-key">
      <li><Bar /> Time you worked</li>
      <li><Bar g /> The part you showed</li>
      {has((x) => x.late) && <li><Bar dash /> Filled in later, counts in full</li>}
      {has((x) => x.day === 'exam') && <li>{dot('var(--plum)')} Exam day</li>}
      {has((x) => x.day === 'rest') && <li>{dot('var(--card)', 'var(--sky)')} Day off</li>}
      {has((x) => x.is === 'unknown') && <li>{dot('var(--on-soft)', undefined, 3.5)} Nothing known, not a failure</li>}
    </ul>
  );
} // prettier-ignore
