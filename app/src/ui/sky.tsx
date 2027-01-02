// The living sky behind every page. At rest it is drawn once a minute from the clock and never animates. While the wheel is
// away from now it shows the hour under the needle (wheel.tsx, `preview`), and moves with the wheel picture by picture.
//
// While it moves nothing is drawn again that can be faded or slid instead, which a phone does without painting:
// - the colour is two layers, the sky of the whole hour before and the one after, and the second is faded over the first;
// - the sun and the moon are moved with `transform`, each on its own arc;
// - the stars are made once, and fade together.
import { computed } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { eachFrame, labels, preview, wheelMinute } from './wheel';
import { calm } from './round';
import { minute } from '../data/plan';
import { arcX, clearOf, colourAt, nightOf, orbs, pastNeedle, skyAt, skyCss, stars } from '../model/sky';
import { DESK, folded, panelWidth, view } from './size';

/** Where it is seen: on Today and beside the running clock the sun is at full strength; elsewhere it stays faint. */
export type Where = 'day' | 'live' | 'other';
/** Only a change between the present and another hour redraws the component; the turning itself does not. */
const away = computed(() => preview.value !== null);
/** What was last written to each piece: a picture of the turning wheel writes only what changed, and reads nothing back. */
const written = new WeakMap<HTMLElement, Record<string, string>>();
const put = (el: HTMLElement | null, k: 'background' | 'opacity' | 'transform' | 'visibility', v: string) => {
  if (!el) return;
  let w = written.get(el);
  if (!w) written.set(el, (w = {}));
  if (w[k] !== v) el.style[k] = w[k] = v;
};
const painted = new Map<string, string>();
/** The colour of a whole hour, written out once. */
const hourSky = (h: number, dark: boolean) => {
  const key = `${h % 24}${dark}`;
  let c = painted.get(key);
  if (!c) painted.set(key, (c = skyCss((h % 24) * 60, dark)));
  return c;
};

export function Sky({ dark, at = 'other', quiet }: { dark: boolean; at?: Where; quiet?: boolean }) {
  const present = minute.value,
    now = view.value,
    [size, setSize] = useState(now),
    still = calm(),
    turned = at === 'day' && away.value,
    // with motion turned off the sky goes to the previewed hour in one step, and does not follow the wheel in between
    m = !turned ? present : still ? preview.value! : wheelMinute(),
    names = labels.value;
  // A window being dragged sends many sizes: the stars are placed again when it rests. A keyboard that opens only takes
  // height away: the sky keeps its size and its stars.
  useEffect(() => {
    const t = setTimeout(() => setSize((old) => (old.w === now.w && now.h < old.h ? old : now)), 200);
    return () => clearTimeout(t);
  }, [now.w, now.h]);
  useEffect(() => {
    // the colour behind the words and of the browser's bar stays the present's: setting it restyles the whole page
    const top = skyAt(present, dark)[0];
    document.documentElement.style.setProperty('--sky-top', top);
    // and the sky at the foot of the screen, under a phone's tabs
    document.documentElement.style.setProperty('--sky-low', colourAt(present, dark, 0.94));
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', top);
  }, [present, dark]);
  const { w, h } = size,
    desk = w >= DESK,
    left = desk ? (folded.value || at === 'live' ? 64 : 244) : 0,
    page = w - left,
    // on Today the arc keeps clear of the column, the day's panel and the needle; beside the clock, of its two panels;
    // elsewhere it stays in the stretch of a page's head where no title stands
    [lo, hi, needle, gap]: [number, number, number | null, number] =
      at === 'day'
        ? desk
          ? [left + 60, w - panelWidth(page) - 60, left + 28 + (page - 76 - panelWidth(page)) / 2, 68]
          : [30, w - 30, w / 2, 68]
        : at === 'live'
          ? desk
            ? [left + 360, w - 360, left + page / 2, 68]
            : [24, w - 24, w / 2, Math.min(112, w * 0.28)]
          : desk
            ? [left + page * 0.5, left + page * 0.62, null, 0]
            : [w * 0.5, w * 0.58, null, 0],
    top = desk ? 24 : w >= 760 ? 92 : 66,
    // names of the next blocks stand over the wheel on a wider screen; the stage begins beside the column, under the bar
    words = at === 'day' ? names.map((b) => ({ ...b, x: b.x + left, y: b.y + (desk ? 0 : 56) })) : [];
  const low = useRef<HTMLDivElement>(null),
    up = useRef<HTMLDivElement>(null),
    sun = useRef<HTMLElement>(null),
    moon = useRef<HTMLElement>(null),
    night = useRef<HTMLDivElement>(null);
  const draw = (m: number) => {
    // The sky's stops stand on whole hours and run straight between them, so the next hour's sky faded over this hour's is
    // exactly the sky of the minute. The even hour is always the lower layer: only the one out of sight is painted anew.
    const hour = m / 60,
      k = Math.floor(hour),
      f = hour - k,
      even = k % 2 === 0;
    put(low.current, 'background', hourSky(even ? k : k + 1, dark));
    put(up.current, 'background', hourSky(even ? k + 1 : k, dark));
    put(up.current, 'opacity', (even ? f : 1 - f).toFixed(3));
    const o = orbs(hour),
      dim = nightOf(hour);
    put(night.current, 'opacity', dim.toFixed(2));
    put(night.current, 'visibility', dim ? 'visible' : 'hidden');
    (
      [
        [sun.current, o.sun, 17, 17],
        [moon.current, o.moon, 13, 17],
      ] as const
    ).forEach(([el, { t, a }, r, drop]) => {
      // the one that isn't seen is left where it was
      if (!a) return put(el, 'opacity', '0.000');
      const x = arcX(t, lo, hi, needle, gap),
        arc = 44 * (1 - Math.sin(Math.PI * t)),
        // Words stand higher than the arc goes: elsewhere it is held at the very top (on a phone behind the bar, between the
        // title and the buttons), and over a laptop's wheel, where the next blocks are named, it is drawn flatter
        y = at === 'other' ? 12 : desk && at === 'day' ? 14 + (top - 24 + arc) * 0.3 : top + arc,
        shown = a * pastNeedle(t, lo, hi, needle, gap) * clearOf(x, y + drop, r, words) * (at === 'other' ? 0.35 : 1);
      put(el, 'transform', `translate3d(${(x - r).toFixed(1)}px, ${(y + drop - r).toFixed(1)}px, 0)`);
      put(el, 'opacity', shown.toFixed(3));
    });
  };
  const drawn = useRef(draw);
  drawn.current = draw;
  useLayoutEffect(() => draw(m));
  // the wheel calls this on every picture it draws
  useEffect(() => {
    if (at !== 'day') return;
    return eachFrame((m) => {
      if (!calm()) drawn.current(m);
    });
  }, [at]);
  const dots = useMemo(
    () =>
      stars(w, h, Math.round(w / 16)).map((s, i) => (
        <i key={i} style={{ left: `${s.x}px`, top: `${s.y}px`, width: `${s.size}px`, height: `${s.size}px`, opacity: +s.light.toFixed(2) }} />
      )),
    [w, h],
  );
  // with motion turned off a jump of the sky is softened: the sky that was fades away over the new one
  const last = useRef({ m, paint: '' }),
    was = useRef(''),
    paint = still ? skyCss(m, dark) : '',
    jumped = still && Math.abs(last.current.m - m) > 1;
  if (jumped) was.current = last.current.paint;
  last.current = { m, paint };
  useLayoutEffect(() => {
    // the sun or moon arrives at its new place with the same short fade
    if (jumped) for (const el of [sun.current, moon.current]) el?.animate?.({ opacity: [0, el.style.opacity] }, 350);
  });
  return (
    <div class="skyl" aria-hidden="true">
      <div class="sk" ref={low} />
      <div class="sk up" ref={up} />
      {still && was.current && <div key={was.current} class="sky-was" style={{ background: was.current }} />}
      {/* a quiet sky during a session: its colour stays, and nothing in it */}
      {!quiet && dark && (
        <div class="stars" ref={night}>
          {dots}
        </div>
      )}
      {!quiet && <b class="sun" ref={sun} />}
      {!quiet && <b class="moon" ref={moon} />}
    </div>
  );
}
