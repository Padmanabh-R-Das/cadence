// The living sky behind every page. It is drawn once a minute from the clock and never animates.
import { useEffect, useState } from 'preact/hooks';
import { minute } from '../data/plan';
import { nightOf, orbAt, orbX, skyAt, skyCss, stars } from '../model/sky';
import { DESK, folded, panelWidth, view } from './size';

/** Where it is seen: on Today and beside the running clock the sun is at full strength; elsewhere it stays faint. */
export type Where = 'day' | 'live' | 'other';
export function Sky({ dark, at = 'other', quiet }: { dark: boolean; at?: Where; quiet?: boolean }) {
  const m = minute.value,
    now = view.value,
    [size, setSize] = useState(now);
  // A window being dragged sends many sizes: the stars are placed again when it rests. A keyboard that opens only takes
  // height away: the sky keeps its size and its stars.
  useEffect(() => {
    const t = setTimeout(() => setSize((old) => (old.w === now.w && now.h < old.h ? old : now)), 200);
    return () => clearTimeout(t);
  }, [now.w, now.h]);
  useEffect(() => {
    const top = skyAt(m, dark)[0];
    document.documentElement.style.setProperty('--sky-top', top);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', top);
  }, [m, dark]);
  const { w, h } = size,
    hour = m / 60,
    night = nightOf(hour),
    desk = w >= DESK,
    left = desk ? (folded.value || at === 'live' ? 64 : 244) : 0,
    page = w - left,
    o = orbAt(hour, w, desk ? 24 : w >= 760 ? 92 : 66),
    // on Today the arc keeps clear of the column, the day's panel and the needle; beside the clock, of its two panels;
    // elsewhere it stays in the stretch of a page's head where no title stands
    x =
      at === 'day'
        ? desk
          ? orbX(hour, left + 60, w - panelWidth(page) - 60, left + 28 + (page - 76 - panelWidth(page)) / 2, 68)
          : orbX(hour, 30, w - 30, w / 2, 68)
        : at === 'live'
          ? desk
            ? orbX(hour, left + 360, w - 360, left + page / 2, 68)
            : orbX(hour, 24, w - 24, w / 2, Math.min(112, w * 0.28))
          : desk
            ? orbX(hour, left + page * 0.5, left + page * 0.62, null, 0)
            : orbX(hour, w * 0.5, w * 0.58, null, 0),
    // Words stand higher than the arc goes: elsewhere it is held at the very top (on a phone behind the bar, between the title
    // and the buttons), and over a laptop's wheel, where the next blocks are named, it is drawn flatter
    y = at === 'other' ? 12 : desk && at === 'day' ? 14 + (o.y - 24) * 0.3 : o.y;
  return (
    <div class={`skyl ${at === 'other' ? 'far' : ''}`} aria-hidden="true" style={{ background: skyCss(m, dark) }}>
      {/* a quiet sky during a session: its colour stays, and nothing in it */}
      {!quiet &&
        dark &&
        night > 0 &&
        stars(w, h, Math.round(w / 16)).map((s, i) => (
          <i
            key={i}
            style={{ left: `${s.x}px`, top: `${s.y}px`, width: `${s.size}px`, height: `${s.size}px`, opacity: +(night * s.light).toFixed(2) }}
          />
        ))}
      {!quiet && <b class={o.up ? 'sun' : 'moon'} style={{ left: `${Math.round(x - (o.up ? 17 : 13))}px`, top: `${Math.round(y + (o.up ? 0 : 4))}px` }} />}
    </div>
  );
}
