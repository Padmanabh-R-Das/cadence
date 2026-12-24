// The mark of Cadence, alive: seven blocks in a C are the seven days of this week, Monday first.
// Days that counted are solid, today is lit, and today's block stands a little outside until the day counts. Then it slides in.
import { today, world } from '../data/store';
import { addDays, dayName, weekday } from '../model/dates';

const [INNER, OUTER, START, END, GAP, SOFT, OUT] = [22, 44, 42, 318, 7, 3.2, 8];
const W = (END - START - GAP * 6) / 7,
  rad = (a: number) => (a * Math.PI) / 180;
const at = (r: number, a: number) =>
  `${(48 + r * Math.cos(rad(a))).toFixed(2)} ${(52 - r * Math.sin(rad(a))).toFixed(2)}`;
/** One block of the ring, 0 to 6, from the top round to the bottom. */
function block(i: number) {
  const a0 = START + i * (W + GAP),
    a1 = a0 + W,
    ro = OUTER - SOFT,
    ri = INNER + SOFT,
    eo = (SOFT / ro) * (180 / Math.PI),
    ei = (SOFT / ri) * (180 / Math.PI);
  return `M${at(ro, a0 + eo)}A${ro} ${ro} 0 0 0 ${at(ro, a1 - eo)}L${at(ri, a1 - ei)}A${ri} ${ri} 0 0 1 ${at(ri, a0 + ei)}Z`;
}
const push = (i: number) => {
  const m = rad(START + i * (W + GAP) + W / 2);
  return `translate(${(OUT * Math.cos(m)).toFixed(2)}px, ${(-OUT * Math.sin(m)).toFixed(2)}px)`;
};
export const BLOCKS = Array.from({ length: 7 }, (_, i) => ({ d: block(i), out: push(i) }));

export function WeekRing({ size = 60 }: { size?: number }) {
  const t = today.value,
    monday = addDays(t, -((weekday(t) + 6) % 7)),
    w = world.value,
    done = new Set(w.did.map((x) => x.d));
  const days = BLOCKS.map((b, i) => {
    const d = addDays(monday, i),
      counted = done.has(d);
    return { ...b, d2: d, counted, kind: d === t ? 'today' : counted ? 'kept' : d < t ? 'past' : 'ahead' };
  });
  const kept = days.filter((x) => x.counted).map((x) => dayName(x.d2)),
    label = kept.length ? `This week counted: ${kept.join(', ')}` : 'This week';
  return (
    <a class="ring" href="#week" aria-label={`${label}. Open the week`}>
      <svg viewBox="-4 0 104 104" width={size} height={size} aria-hidden="true">
        {days.map((x, i) => (
          <path
            key={i}
            d={x.d}
            class={x.kind}
            style={{ transform: x.kind === 'today' && !x.counted ? x.out : 'none' }}
          />
        ))}
      </svg>
    </a>
  );
}
/** The same shape as a clock: blocks fill while a session runs. */
export function RunRing({ part }: { part: number }) {
  return (
    <svg class="runring" viewBox="-2 2 100 100" aria-hidden="true">
      {BLOCKS.map((b, i) => {
        const f = Math.max(0, Math.min(1, part * 7 - i));
        return <path key={i} d={b.d} style={{ opacity: 0.18 + 0.82 * f }} />;
      })}
    </svg>
  );
}
