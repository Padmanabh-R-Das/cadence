// Four weeks, a bar for each day: its height is the time, its green top the part of it that was shown.
import { useRef } from 'preact/hooks';
import { long, monthShort, shortDate } from '../model/dates';
import type { Ray, Rays } from '../model/parts/log';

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
const FULL = 140; // the height of the drawing
/** Four weeks from left to right, a bar for each day. On a phone the weeks stand closer. */
export function DayBars({ r, picked, onPick }: { r: Rays; picked: string; onPick: (d: string) => void }) {
  const box = useRef<HTMLDivElement>(null),
    most = Math.max(120, ...r.days.map((x) => x.m)),
    top = Math.ceil(most / 120) * 120,
    here = Math.max(
      0,
      r.days.findIndex((x) => x.d === picked),
    ),
    // before the first record the chart is small, so that "Look up a day" is not below an empty drawing
    HOURS = r.days.some((x) => x.m > 0) ? FULL : 80;
  // a tap or a drag anywhere on the drawing takes the nearest day: the bars are narrow, the drawing is not
  const from = useRef<[number, number] | null>(null),
    near = (x: number) => {
      const l = [...(box.current?.querySelectorAll<HTMLElement>('[data-i]') || [])],
        best = l.map((b) => {
          const q = b.getBoundingClientRect();
          return [Math.abs(q.left + q.width / 2 - x), Number(b.dataset.i)];
        }).sort((a, b) => a[0] - b[0])[0];
      if (best && r.days[best[1]].d !== picked) onPick(r.days[best[1]].d);
    };
  const go = (i: number) => {
    const n = (i + 28) % 28;
    onPick(r.days[n].d);
    requestAnimationFrame(() =>
      box.current?.querySelector<HTMLElement>(`[data-i="${n}"]`)?.focus({ preventScroll: true }),
    );
  };
  return (
    <div
      class="dbs"
      ref={box}
      role="group"
      aria-label={`Four weeks, one bar for each day. ${r.say} Use the arrow keys to go from day to day.`}
    >
      <div class="dbs-lines" aria-hidden="true" style={{ height: `${HOURS}px` }}>
        <span>{top / 60} h</span>
        <span>{top / 120} h</span>
      </div>
      <div
        class="dbs-days"
        onPointerDown={(e) => (from.current = [e.clientX, e.clientY])}
        onPointerMove={(e) => {
          // sideways is a look along the days; up and down stays the page's
          const f = from.current;
          if (f && Math.abs(e.clientX - f[0]) > 8 && Math.abs(e.clientX - f[0]) > Math.abs(e.clientY - f[1])) near(e.clientX);
        }}
        onPointerUp={(e) => {
          const f = from.current;
          from.current = null;
          if (f && Math.hypot(e.clientX - f[0], e.clientY - f[1]) < 10 && !(e.target as HTMLElement).closest('[data-i]')) near(e.clientX);
        }}
        onPointerCancel={() => (from.current = null)}
      >
        {r.days.map((x, i) => {
          const h = x.m ? Math.max(5, (x.m / top) * HOURS) : 0,
            g = x.m ? (h * x.shown) / x.m : 0;
          return (
            <button
              type="button"
              key={x.d}
              data-i={i}
              class={`db ${x.d === picked ? 'on' : ''} ${x.today ? 'is' : ''} ${i % 7 === 0 ? 'wk' : ''}`}
              title={said(x)}
              aria-label={said(x)}
              aria-pressed={x.d === picked}
              tabIndex={i === here ? 0 : -1}
              onClick={() => onPick(x.d)}
              onKeyDown={(e) => {
                const by = { ArrowRight: 1, ArrowDown: 7, ArrowLeft: -1, ArrowUp: -7 }[e.key];
                if (by) (e.preventDefault(), go(i + by));
              }}
            >
              <span class="col" style={{ height: `${HOURS}px` }}>
                {x.m > 0 ? (
                  <i class={x.late ? 'late' : ''} style={{ height: `${h}px` }}>
                    {g > 0 && <u style={{ height: `${g}px` }} />}
                  </i>
                ) : (
                  <em class={x.is === 'work' ? 'solved' : x.day || x.is} />
                )}
              </span>
              <small>{Number(x.d.slice(8))}</small>
              {(i === 0 ||
                (i > 3 && x.d.endsWith('-01')) ||
                (i === 7 && r.days[0].d.slice(0, 7) !== x.d.slice(0, 7))) && (
                <small class="mo">{monthShort(x.d)}</small>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
const Bar = ({ g, dash }: { g?: boolean; dash?: boolean }) => (
  <svg width="30" height="16" viewBox="0 0 30 16" aria-hidden="true">
    <path d="M7 8H23" stroke={g ? 'var(--ok)' : 'var(--sun)'} stroke-width="9" stroke-linecap="round" />
    {dash && <rect x="1" y="1.500" width="28" height="13" rx="6.500" fill="none" stroke="var(--on)" stroke-width="1.500" stroke-dasharray="3 3" />}
  </svg>
); // prettier-ignore
/** How to read the bars. Kinds of days that don't occur aren't explained. */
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
      {has((x) => x.day === 'rest') && <li>{dot('var(--paper)', 'var(--sky)')} Day off</li>}
      {has((x) => x.is === 'unknown') && <li>{dot('var(--on-soft)', undefined, 3.5)} Nothing known, not a failure</li>}
    </ul>
  );
} // prettier-ignore
