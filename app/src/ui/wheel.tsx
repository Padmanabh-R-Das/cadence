// The day as one great wheel, with the student always at its top.
// It turns by dragging, by a sideways swipe, or with its arrows and the arrow keys. Work already done today stands where it was spent.
// Past midnight it simply goes on into tomorrow, so the whole week can be reached by turning.
import { computed, signal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { plan, minute } from '../data/plan';
import { today, world } from '../data/store';
import { addDays, clock, dayName, near, shortDate } from '../model/dates';
import { sittingsOn } from '../model/parts/log';
import type { Row } from '../model/planner';
import { at, block, calm, softOf } from './round';
import { ticking } from './sound';
import { sideways } from './sideways';
import { shownMinute, type Box } from '../model/sky';
import { phone } from './phone';
import { view } from './size';

export const DAY = 1440;
/** Minutes in one degree of the wheel. A phone sees less of the rim, so its hours stand closer: about five to each side. */
const minsPerDeg = () => (phone.value ? 20 / 3 : 4);
/** Minutes that the wheel is turned away from now. 0: it follows the time. */
export const turn = signal(0);
/** The five-minute step now at the top, counted from today 0:00. The words in the middle follow it. */
export const top = signal(0);

export interface Block {
  a: number;
  b: number;
  r: Row;
  d: string;
  day: number;
}
/** A made-up day for people who have no plan yet: the same wheel, before the first question is answered. */
export const sample = signal<{ now: number; l: Block[] } | null>(null);
const all = computed<Block[]>(() => {
  if (sample.value) return sample.value.l;
  return plan.value.days.slice(0, 8).flatMap((d, day) => {
    // The time really worked today stands where it was spent: each sitting of work stopped for now, and of work finished
    // in more than one sitting. The plan alone would show only what is left, at the hour it is planned for.
    const sat = day === 0 ? sittingsOn(world.value, d.d) : [],
      split = new Set(sat.filter((x) => x.done).map((x) => x.key)),
      own = (key: string) => d.rows.find((r) => r.key === key && r.type === 'session');
    return [
      ...d.rows.filter((r) => r.a >= 0 && r.b > r.a && !(r.done && split.has(r.key))),
      ...sat.map((x): Row => {
        const r = own(x.key);
        return {
          key: `${x.key}@${x.a}`,
          type: 'session',
          a: x.a,
          b: x.b,
          n: x.n,
          s: x.s ?? r?.s ?? null,
          kind: r?.kind ?? kindOf(x.key),
          done: true,
          sat: !x.done,
        };
      }),
    ]
      .sort((x, y) => x.a - y.a)
      .map((r) => ({ a: day * DAY + r.a, b: day * DAY + r.b, r, d: d.d, day }));
  });
});
const kindOf = (key: string): Row['kind'] =>
  key.startsWith('top:')
    ? 'learn'
    : key.startsWith('rec')
      ? 'recall'
      : key.startsWith('code:')
        ? 'code'
        : key.startsWith('again:')
          ? 'again'
          : key.startsWith('paper:')
            ? 'paper'
            : 'task';
export const blocks = () => all.value;
/** Work without a subject: what belongs together ("C++ basics, part 1" and "part 2") has one colour, on every page and every day. */
const HUES = [0, 1, 4, 5, 2, 7, 3];
export const hueOf = (n: string) => {
  const stem = n
    .toLowerCase()
    .replace(/[:(].*$|,? part \d+.*$|\d+/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join(' ');
  let h = 7;
  for (const c of stem) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `var(--s${HUES[h % HUES.length]})`;
};
export const colourOf = (r: Row) => {
  if (r.type === 'busy') return 'var(--rim)';
  if (sample.value) return `var(--s${r.s || 0})`;
  if (r.type === 'fixed') return r.ev?.k === 'exam' ? 'var(--late)' : 'var(--s1)';
  const s = world.value.subs.find((x) => x.id === r.s);
  if (s) return `var(--s${(s.c || 0) % 8})`;
  return r.kind === 'code' || r.kind === 'again' ? 'var(--s0)' : r.kind === 'task' ? hueOf(r.n) : 'var(--s4)';
};
/** What stands at the top: the block there, or the next one to come. */
export function atTop(t = top.value, turned = turn.value !== 0): Block | null {
  const l = blocks().filter((x) => x.r.type !== 'busy');
  if (!turned) {
    const open = l.filter((x) => x.day === 0 && x.r.type === 'session' && !x.r.done);
    return open.find((x) => x.r.running) || open[0] || l.find((x) => x.a > t) || null;
  }
  const l2 = blocks();
  return l2.find((x) => x.a <= t && t < x.b) || l2.find((x) => x.a >= t) || null;
}
export const dayWord = (m: number) => {
  const k = Math.floor(m / DAY),
    d = addDays(today.value, k),
    n = near(d, today.value);
  return n === 'today' ? 'Today' : n === 'tomorrow' ? 'Tomorrow' : k < 0 ? shortDate(d) : dayName(d);
};
const hourName = (h: number) => {
  const x = ((h % 24) + 24) % 24;
  return x === 0 ? '12 am' : x === 12 ? '12 pm' : String(x % 12);
};

/** The minute, counted as `top` is, whose sky and row are shown while the wheel is away from now. null: they show now.
 *  The rule is `shownMinute` in model/sky.ts. */
export const preview = signal<number | null>(null);
let held = false;
function show() {
  const p = shownMinute(now(), have, want, held, calm());
  if (p !== undefined) preview.value = p;
}
function hold(on: boolean) {
  held = on;
  if (!on) show();
}

// ── the turning itself lives outside of Preact: 60 pictures a second need no re-drawing, only one number
let want = 0,
  have = 0,
  raf = 0,
  back = 0;
const faces = new Set<(m: number) => void>();
const now = () => sample.value?.now ?? minute.value;
/** The minute under the needle, exactly. */
export const wheelMinute = () => now() + have;
/** Called on every picture of the wheel's turning, with that minute: what moves with the wheel draws itself from here. */
export function eachFrame(f: (m: number) => void) {
  faces.add(f);
  return () => void faces.delete(f);
}
function run() {
  raf = 0;
  const d = want - have;
  have = Math.abs(d) < 0.05 || calm() ? want : have + d * 0.24;
  const m = now() + have,
    step = Math.round(m / 5) * 5;
  if (step !== top.value) {
    if (turn.value || want) ticking(step % 60 === 0);
    top.value = step;
  }
  const t = Math.abs(have) < 0.5 && !want ? 0 : Math.round(have);
  if (t !== turn.value) turn.value = t;
  show();
  faces.forEach((f) => f(m));
  if (have !== want) raf = requestAnimationFrame(run);
}
/** Once the wheel was turned by hand, the line that explains it is gone for good. */
export const knows = signal(
  (() => {
    try {
      return localStorage.getItem('cadence-turned') === '1';
    } catch {
      return false;
    }
  })(),
);
function learnt() {
  if (knows.value) return;
  knows.value = true;
  try {
    localStorage.setItem('cadence-turned', '1');
  } catch {
    /* fine */
  }
}
const go = () => {
  if (!raf) raf = requestAnimationFrame(run);
};
export function turnBy(min: number) {
  const far = 7 * DAY - now() - 60;
  want = Math.max(-now(), Math.min(far, want + min));
  clearTimeout(back);
  go();
}
export const turnTo = (m: number) => turnBy(m - now() - want);
export function backToNow() {
  want = 0;
  go();
}
/** After letting go, the wheel settles on a whole step. */
function settle() {
  learnt();
  want = Math.round((now() + want) / 5) * 5 - now();
  if (Math.abs(want) < 8) want = 0;
  go();
}

/** What lies on the rim under a point of the screen: a piece of work with its times, or the bare hour. */
export let onRim: ((x: number, y: number) => string) | null = null;
export function Wheel({ size, band }: { size: number; band: number }) {
  const g = useRef<SVGSVGElement>(null),
    box = useRef<HTMLDivElement>(null),
    c = size / 2,
    R = c - band * 0.75,
    per = minsPerDeg(),
    // every hour has its number; on the narrowest phones every second one
    step2 = phone.value && view.value.w < 360 ? 120 : 60,
    // a short phone's words stand high: there the numbers sit close under the rim, above them
    close = phone.value && view.value.h <= 700;
  void minute.value;
  void sample.value;
  const middle = Math.round(top.value / 60) * 60, // drawn anew only when an hour has passed under the top
    p = plan.value;
  const cur = atTop();
  const drawn = useMemo(
    () =>
      blocks()
        .filter((x) => x.b > middle - 700 && x.a < middle + 700)
        .map((x) => {
          const pad = 0.16,
            a = x.a / per + pad,
            b = x.b / per - pad,
            busy = x.r.type === 'busy',
            at = !!cur && cur.a === x.a && cur.r.key === x.r.key && !busy,
            half = band * (busy ? 0.16 : at ? 0.5 : 0.36),
            paint = at ? 'var(--sun)' : busy ? 'var(--rim)' : colourOf(x.r);
          return (
            <path
              key={x.d + x.r.key + x.a}
              d={block(c, R - half, R + half, a, Math.max(b, a + 0.3), 5)}
              class="block"
              fill={paint}
              stroke={paint}
              stroke-width={softOf(R - half, R + half, a, Math.max(b, a + 0.3), 5) * 2}
              stroke-linejoin="round"
              opacity={x.r.done ? 0.35 : busy ? 0.7 : 1}
            />
          );
        }),
    [p, middle, size, band, per, world.value.subs, cur?.a, cur?.r.key],
  );
  const marks = useMemo(() => {
    const out = [],
      fs = Math.max(13, size / 92);
    // a laptop marks the quarters; a phone, with its hours closer, the halves
    for (let m = middle - 720; m < middle + 720; m += per > 4 ? 30 : 15) {
      const h = m % 60 === 0,
        r1 = R - band * (close ? 0.56 : 0.95),
        r0 = r1 - (h ? band * 0.32 : band * 0.16) * (close ? 0.5 : 1),
        [x, y] = at(c, r1, m / per),
        [u, v] = at(c, r0, m / per);
      out.push(
        <path
          key={m}
          d={`M${x.toFixed(1)} ${y.toFixed(1)}L${u.toFixed(1)} ${v.toFixed(1)}`}
          stroke="var(--rim)"
          stroke-width={h ? 1.6 : 1}
          opacity={h ? 1 : 0.7}
          stroke-linecap="round"
        />,
      );
      if (m % step2 === 0)
        out.push(
          <text
            key={`t${m}`}
            data-m={m}
            data-r={r0 - fs * (close ? 0.6 : 0.9)}
            data-w={hourName(m / 60).length * fs * 0.3}
            data-h={fs * 0.55}
            transform={`rotate(${m / per} ${c} ${c})`}
            x={c}
            y={c - r0 + fs * (close ? 0.95 : 1.25)}
            text-anchor="middle"
            font-size={fs}
            font-weight="500"
            fill="var(--soft)"
          >
            {hourName(m / 60)}
          </text>,
        );
    }
    return out;
  }, [middle, size, band, per, step2, close]);
  // Where the words of the middle and the numbers are. They are read once after the words change, not on every picture of
  // a turn: measuring in the middle of one makes the browser lay the page out again.
  const read = useRef<{ words: { left: number; right: number; top: number; bottom: number }[]; cx: number; cy: number; nums: SVGTextElement[] } | null>(null);
  const measure = (el: HTMLElement) => {
    const words = [...(el.closest('.stage')?.querySelectorAll('.centre .when, .centre h2 button, .centre h2:not(:has(button)), .centre .of, .centre .cd-face') || [])].map((w) => {
        const r = document.createRange();
        r.selectNodeContents(w);
        return r.getBoundingClientRect();
      }),
      at = el.getBoundingClientRect();
    return { words, cx: at.left + at.width / 2, cy: at.top + at.height / 2, nums: [...el.querySelectorAll<SVGTextElement>('text[data-m]')] };
  };
  /** On a phone a number that would stand under the words of the middle steps aside. Its tick stays. */
  const clearWords = (m: number) => {
    const el = box.current;
    if (!el || per === 4) return;
    const { words, cx, cy, nums } = (read.current ||= measure(el));
    nums.forEach((t) => {
      const d = t.dataset,
        a = ((Number(d.m) - m) / per) * (Math.PI / 180),
        x = cx + Number(d.r) * Math.sin(a),
        y = cy - Number(d.r) * Math.cos(a),
        s = Math.abs(Math.sin(a)),
        k = Math.abs(Math.cos(a)),
        hw = k * Number(d.w) + s * Number(d.h),
        hh = s * Number(d.w) + k * Number(d.h),
        under = words.some((w) => x + hw > w.left - 3 && x - hw < w.right + 3 && y + hh > w.top - 2 && y - hh < w.bottom + 2);
      const o = under ? '0' : '';
      if (t.style.opacity !== o) t.style.opacity = o;
    });
  };
  useEffect(() => {
    const f = (m: number) => {
      clearWords(m);
      if (g.current) g.current.style.transform = `rotate(${(-m / per).toFixed(3)}deg)`;
    };
    faces.add(f);
    f(now() + have);
    if (!raf) run();
    return () => {
      faces.delete(f);
    };
  }, [size, per]);
  // the words change after the wheel has moved, and arrive with a short motion of their own
  useEffect(() => {
    const again = () => {
        read.current = null;
        clearWords(now() + have);
      },
      a = requestAnimationFrame(again),
      b = setTimeout(again, 450),
      // the middle is redrawn on its own too (a title arriving, letters loading): the numbers are checked again then
      mid = box.current?.closest('.stage')?.querySelector('.centre'),
      sized = mid && typeof ResizeObserver === 'function' ? new ResizeObserver(again) : null;
    if (mid) sized?.observe(mid);
    return () => {
      sized?.disconnect();
      cancelAnimationFrame(a);
      clearTimeout(b);
    };
  });
  useEffect(() => go(), [minute.value, sample.value]);
  // the hands: pointer, wheel, keys
  useEffect(() => {
    const el = box.current!,
      stage = el.closest<HTMLElement>('.stage') || el;
    let id = -1,
      last = 0,
      moved = 0,
      v = 0,
      tm = 0;
    const angle = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return (Math.atan2(e.clientX - (r.left + r.width / 2), r.top + r.height / 2 - e.clientY) * 180) / Math.PI;
    };
    onRim = (x, y) => {
      const r = el.getBoundingClientRect(),
        dx = x - r.left - r.width / 2,
        dy = r.top + r.height / 2 - y;
      if (id !== -1 || Math.abs(Math.hypot(dx, dy) - R) > band * 0.6) return '';
      const m = now() + have + ((Math.atan2(dx, dy) * 180) / Math.PI) * per,
        b = blocks().find((k) => k.a <= m && m < k.b),
        time = (k: number) => clock(((Math.round(k) % DAY) + DAY) % DAY);
      return b
        ? `${b.r.n}. ${time(b.a)} to ${time(b.b)}${b.r.sat ? ', worked on, still open' : b.r.done ? ', done' : ''}`
        : `${dayWord(m)}, ${time(Math.round(m / 5) * 5)}: free. Tap to bring this hour to the top.`;
    };
    let lastX = 0,
      from = [0, 0],
      rim = false,
      swallow = false;
    const down = (e: PointerEvent) => {
      if (stage.classList.contains('on')) return; // while a task runs the wheel is put away
      if ((e.target as HTMLElement).closest('input,textarea,select') || e.button || !e.isPrimary) return;
      const r = el.getBoundingClientRect();
      rim = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) > R * 0.86;
      id = e.pointerId;
      last = angle(e);
      lastX = e.clientX;
      from = [e.clientX, e.clientY];
      moved = v = 0;
      swallow = false;
      tm = e.timeStamp;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      if (!swallow) {
        // a finger or a hand that moves up or down is scrolling or slipping: only a clear pull to the side takes the wheel
        const x = Math.abs(e.clientX - from[0]),
          y = Math.abs(e.clientY - from[1]);
        if (x < 6 && y < 6) return;
        if (e.pointerType === 'touch' ? x < y * 1.2 : !rim && x < y) return void (id = -1);
        last = angle(e);
        lastX = e.clientX;
        moved = 1;
      }
      const a = angle(e);
      // on the rim the hand holds the wheel itself; further in, a sideways swipe moves it
      let d = rim ? a - last : ((e.clientX - lastX) / R) * 57.3;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      moved += Math.abs(d);
      last = a;
      lastX = e.clientX;
      if (moved < 0.7) return;
      if (!swallow) {
        swallow = true; // the finger may have begun on a button: this is a turn, not a tap
        hold(true);
        stage.classList.add('held');
        try {
          stage.setPointerCapture(id);
        } catch {
          /* fine */
        }
      }
      v = 0.7 * v + 0.3 * ((-d * per) / Math.max(1, e.timeStamp - tm));
      tm = e.timeStamp;
      turnBy(-d * per);
    };
    const click = (e: MouseEvent) => {
      if (!swallow) return;
      swallow = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      stage.classList.remove('held');
      if (swallow) {
        if (e.timeStamp - tm > 80) v = 0;
        turnBy(calm() ? 0 : v * 90); // it runs on a little, like a real wheel (not with motion turned off)
        settle();
        hold(false);
      } else if (!(e.target as HTMLElement).closest('button,a')) {
        // a tap on the rim brings that hour to the top
        const r = el.getBoundingClientRect(),
          away = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
        if (Math.abs(away - R) < band) {
          const d = angle(e);
          turnBy(Math.round((d * per) / 15) * 15);
        }
      }
    };
    // Scrolling up and down belongs to the page. A clearly sideways swipe on a touchpad, or Shift + scroll with a mouse, turns the wheel.
    let rest = 0;
    const side = (e: WheelEvent) => {
      if (stage.classList.contains('on')) return;
      const m = sideways(e.deltaX, e.deltaY, e.deltaMode, e.ctrlKey, e.shiftKey);
      if (!m) return;
      e.preventDefault(); // also keeps the browser from going back a page on a sideways swipe
      hold(true);
      turnBy(m);
      clearTimeout(rest);
      rest = window.setTimeout(() => {
        settle();
        hold(false);
      }, 180);
    };
    stage.addEventListener('wheel', side, { passive: false });
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener('click', click, true);
    return () => {
      onRim = null;
      hold(false);
      clearTimeout(rest);
      stage.removeEventListener('wheel', side);
      stage.removeEventListener('pointerdown', down);
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerup', up);
      stage.removeEventListener('pointercancel', up);
      stage.removeEventListener('click', click, true);
    };
  }, [size, band, per]);
  const m = top.value;
  return (
    <div
      ref={box}
      class="wheel"
      style={{ width: `${size}px`, height: `${size}px` }}
      role="slider"
      tabIndex={0}
      aria-label="The day. Turn it with the arrow keys"
      aria-valuemin={0}
      aria-valuemax={7 * DAY}
      aria-valuenow={m}
      aria-valuetext={`${dayWord(m)}, ${clock(((m % DAY) + DAY) % DAY)}${atTop(m, true) ? `, ${atTop(m, true)!.r.n}` : ''}`}
      onKeyDown={(e) => {
        const k = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15, PageDown: 60, PageUp: -60 }[e.key];
        if (k) {
          e.preventDefault();
          turnBy(k);
        } else if (e.key === 'Home' || e.key === 'Escape') backToNow();
      }}
    >
      <svg ref={g} viewBox={`0 0 ${size} ${size}`} width={size} height={size} fill="none" aria-hidden="true">
        <circle class="band" cx={c} cy={c} r={R} stroke="var(--hole)" stroke-width={band} />
        {/* the edges of the glass band, drawn under the living sky only */}
        <circle class="edge" cx={c} cy={c} r={R + band / 2} />
        <circle class="edge" cx={c} cy={c} r={R - band / 2} />
        {marks}
        {drawn}
      </svg>
    </div>
  );
}

/** Where the names of the next blocks stand, in the stage's own coordinates: the sun and moon fade under them. */
export const labels = signal<Box[]>([]);
/** The next blocks, written outside the rim where they stand. */
export function Labels({
  size,
  left,
  topY,
  band,
  wide,
  onOpen,
}: {
  size: number;
  left: number;
  topY: number;
  band: number;
  wide: number;
  onOpen: (r: Row, d: string) => void;
}) {
  const m = top.value,
    c = size / 2,
    cur = atTop();
  let lastX = -999;
  const near2 = blocks()
    .filter((x) => x.r.type !== 'busy' && x !== cur && !(cur && x.r.key === cur.r.key && x.a === cur.a) && x.a >= m - 5)
    .slice(0, 5);
  const stood: Box[] = [];
  useEffect(() => {
    if (JSON.stringify(stood) !== JSON.stringify(labels.peek())) labels.value = stood;
  });
  useEffect(() => () => void (labels.value = []), []);
  return (
    <>
      {near2.map((x, i) => {
        const deg = ((x.a + x.b) / 2 - m) / 4;
        if (deg > 58 || deg < 5) return null;
        const [px, py] = at(c, c - band * 0.1, deg),
          X = left + px + 6,
          Y = topY + py - 5;
        // two names never lie over each other: the next one needs a name's width to the side, or the slope below it
        if (X + 130 > wide || (X - lastX < 190 && deg < 34) || X - lastX < 62) return null;
        lastX = X;
        const W = Math.min(deg < 34 ? 186 : 210, wide - X - 14);
        // as tall as its two or three lines; the words begin 7 px in
        stood.push({ x: X, y: Y - 60, w: W, h: 60 });
        return (
          <button
            type="button"
            onClick={() => onOpen(x.r, x.d)}
            key={x.d + x.r.key + i}
            class="tag"
            style={{ left: `${X}px`, top: `${Y}px`, width: `${W}px` }}
          >
            <b>{clock(x.r.a)}</b>
            <span>{x.r.sp && !x.r.done ? `${x.r.b - x.r.a} min left, ${x.r.sp} done` : `${x.r.b - x.r.a} min`}</span>
            <em>{x.r.n}</em>
          </button>
        );
      })}
    </>
  );
}
