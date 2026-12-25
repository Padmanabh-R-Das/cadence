// The small and the large dial of every part of the day. Each is drawn from that part's own facts: nothing here is decoration.
// All are 100 wide. The small one is read at a glance beside the name, the large one is explained in words next to it.
import type { ComponentChildren } from 'preact';
import { arc, at } from './round';

const f = (x: number) => x.toFixed(2);
export const Ring = ({ r = 41, w = 11, c = 'var(--hole)' }) => (
  <circle cx="50" cy="50" r={r} fill="none" stroke={c} stroke-width={w} />
);
export const Arc = ({
  a,
  b,
  r = 41,
  w = 11,
  c,
  round,
  dash,
}: {
  a: number;
  b: number;
  r?: number;
  w?: number;
  c: string;
  round?: boolean;
  dash?: string;
}) => (
  <path
    d={arc(50, r, a, Math.max(a + 0.5, b))}
    fill="none"
    stroke={c}
    stroke-width={w}
    stroke-linecap={round ? 'round' : 'butt'}
    stroke-dasharray={dash}
  />
);
export const Dot = ({
  a,
  r = 41,
  s = 6,
  c,
  hollow,
  children,
}: {
  a: number;
  r?: number;
  s?: number;
  c: string;
  hollow?: boolean;
  children?: ComponentChildren;
}) => {
  const [x, y] = at(50, r, a);
  return (
    <>
      <circle
        cx={f(x)}
        cy={f(y)}
        r={hollow ? s - 0.9 : s}
        fill={hollow ? 'var(--card)' : c}
        stroke={hollow ? c : 'none'}
        stroke-width={hollow ? 1.8 : 0}
      />
      {children != null && (
        <text
          x={f(x)}
          y={f(y + s * 0.38)}
          text-anchor="middle"
          font-size={s * 1.08}
          font-weight="700"
          fill={hollow ? c : 'var(--card)'}
        >
          {children}
        </text>
      )}
    </>
  );
};
export const Ray = ({ a, r0, r1, w, c }: { a: number; r0: number; r1: number; w: number; c: string }) => {
  const [x, y] = at(50, r0, a),
    [u, v] = at(50, r1, a);
  return <path d={`M${f(x)} ${f(y)}L${f(u)} ${f(v)}`} stroke={c} stroke-width={w} stroke-linecap="round" />;
};
export const Word = ({
  a,
  r,
  s = 5,
  c = 'var(--soft)',
  b,
  children,
}: {
  a: number;
  r: number;
  s?: number;
  c?: string;
  b?: boolean;
  children: ComponentChildren;
}) => {
  const [x, y] = at(50, r, a);
  return (
    <text x={f(x)} y={f(y + s * 0.35)} text-anchor="middle" font-size={s} font-weight={b ? 700 : 560} fill={c}>
      {children}
    </text>
  );
};
export const Small = ({ children }: { children: ComponentChildren }) => (
  <svg width="44" height="44" viewBox="0 0 100 100" aria-hidden="true">
    {children}
  </svg>
);
export const Big = ({
  children,
  a,
  b,
  label,
  size = 252,
}: {
  children: ComponentChildren;
  a?: string;
  b?: string;
  label: string;
  size?: number;
}) => (
  <div class="bigdial" style={{ width: `${size}px`, height: `${size}px` }}>
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={label}>
      {children}
    </svg>
    <div>
      {a && <b class={a.length > 7 ? 'long' : ''}>{a}</b>}
      {b && <span>{b}</span>}
    </div>
  </div>
);

// ── the day in 24 hours, midnight at the top
export const DayRing = ({
  rows,
  now,
  big,
}: {
  rows: { a: number; b: number; c: string; quiet?: boolean; done?: boolean }[];
  now: number;
  big?: boolean;
}) => {
  const w = big ? 7 : 12,
    r = big ? 38 : 41;
  return (
    <>
      <Ring r={r} w={w} />
      {rows.map((x, i) => (
        <g key={i} opacity={x.done ? 0.45 : 1}>
          <Arc a={x.a / 4 + 0.4} b={x.b / 4 - 0.4} r={r} w={x.quiet ? w * 0.5 : w} c={x.c} />
        </g>
      ))}
      {now >= 0 && <Ray a={now / 4} r0={big ? 29.5 : 31} r1={big ? 43 : 48} w={big ? 1.5 : 4} c="var(--late)" />}
      {big &&
        [
          [0, '12 am'],
          [6, '6'],
          [12, '12 pm'],
          [18, '6'],
        ].map(([h, t]) => (
          <Word key={h} a={(h as number) * 15} r={47.2} s={4.3}>
            {t}
          </Word>
        ))}
    </>
  );
};
/** The next thirty days as one turn. Every date is a bead with the days left written in it; the arc runs to the nearest. */
export const Dates = ({ l, big }: { l: { n: number; c: string }[]; big?: boolean }) => {
  const near = l.filter((x) => x.n <= 30),
    first = near[0],
    r = big ? 41 : 39,
    size = big ? 6.6 : 11;
  const rows: number[] = [];
  near.forEach((x, i) => {
    const clash = (row: number) =>
      near.some((y, j) => j < i && rows[j] === row && Math.abs(y.n - x.n) * 12 * (row ? 0.68 : 1) < (big ? 19 : 34));
    rows.push(!clash(0) ? 0 : !clash(1) && big ? 1 : -1);
  });
  return (
    <>
      <Ring r={r} w={big ? 3 : 7} />
      {big && Array.from({ length: 30 }, (_, i) => <Dot key={i} a={i * 12} r={r} s={0.7} c="var(--card)" />)}
      {first && <Arc a={0} b={first.n * 12} r={r} w={big ? 3 : 7} c={first.c} />}
      <Ray a={0} r0={r - (big ? 5 : 9)} r1={r + (big ? 5 : 9)} w={big ? 1.6 : 5} c="var(--text)" />
      {near.slice(0, big ? 8 : 3).map((x, i) =>
        rows[i] < 0 ? null : (
          <Dot key={i} a={x.n * 12} r={rows[i] ? r - 14 : r} s={size} c={x.c}>
            {big ? x.n : null}
          </Dot>
        ),
      )}
    </>
  );
};
/** Seven rays, as long as the hours each day holds. */
export const WeekRays = ({ l, big }: { l: { m: number; c: string; n: string; now?: boolean }[]; big?: boolean }) => {
  const most = Math.max(240, ...l.map((x) => x.m)),
    r0 = big ? 24.5 : 12;
  return (
    <>
      {l.map((x, i) => {
        const a = (i * 360) / 7;
        return (
          <g key={i}>
            <Ray a={a} r0={r0} r1={big ? 40 : 45} w={big ? 5.4 : 9} c="var(--hole)" />
            {x.m > 0 && <Ray a={a} r0={r0} r1={r0 + ((big ? 15.5 : 33) * x.m) / most} w={big ? 5.4 : 9} c={x.c} />}
            {big && (
              <Word a={a} r={46.6} s={4.8} b={x.now} c={x.now ? 'var(--act)' : 'var(--soft)'}>
                {x.n}
              </Word>
            )}
          </g>
        );
      })}
    </>
  );
};
/** Equal pieces, each filled as far as it has come. */
export const Pieces = ({ l, big }: { l: { f: number; c: string; dash?: boolean }[]; big?: boolean }) => {
  const n = Math.max(1, l.length),
    g = n > 1 ? Math.min(6, 60 / n) : 0,
    w = big ? 7 : 12,
    r = big ? 43 : 41;
  return (
    <>
      {l.length ? (
        l.map((x, i) => {
          const a = (i * 360) / n + g / 2,
            b = ((i + 1) * 360) / n - g / 2;
          return (
            <g key={i}>
              <Arc a={a} b={b} r={r} w={w} c="var(--hole)" />
              {x.f > 0 && (
                <Arc
                  a={a}
                  b={a + (b - a) * Math.min(1, x.f)}
                  r={r}
                  w={w}
                  c={x.c}
                  dash={x.dash ? (big ? '2 1.4' : '4 3') : undefined}
                />
              )}
            </g>
          );
        })
      ) : (
        <Ring r={r} w={w} />
      )}
    </>
  );
};
/** From outside in: all that waits, what fits today, what is due, and the one that is first. */
export const Sieve = ({ l, big }: { l: number[]; big?: boolean }) => {
  const most = Math.max(1, l[0]),
    c = ['var(--rim)', 'var(--sky)', 'var(--plum)'];
  return (
    <>
      {[0, 1, 2].map((i) => {
        const r = (big ? 44 : 43) - i * (big ? 7 : 13),
          part = Math.max(l[i] ? 0.06 : 0, Math.sqrt((l[i] || 0) / most));
        return (
          <g key={i}>
            <Ring r={r} w={big ? 4 : 8} />
            {part > 0 && <Arc a={-180 * part} b={180 * part} r={r} w={big ? 4 : 8} c={c[i]} />}
          </g>
        );
      })}
      <circle cx="50" cy={big ? 27.5 : 50} r={big ? 0 : 7} fill="var(--sun)" />
    </>
  );
};
export const Marks = ({ n, c, mark, big }: { n: number; c: string; mark: string; big?: boolean }) => (
  <>
    <Ring r={big ? 42 : 41} w={big ? 4 : 7} />
    {Array.from({ length: Math.min(n, big ? 9 : 3) }, (_, i) => (
      <Dot key={i} a={(i * 360) / Math.min(n, big ? 9 : 3)} r={big ? 42 : 41} s={big ? 6 : 13} c={c}>
        {mark}
      </Dot>
    ))}
    {!big && !n && (
      <text x="50" y="60" text-anchor="middle" font-size="30" font-weight="700" fill="var(--faint)">
        {mark}
      </text>
    )}
  </>
);
export const Voice = ({ big }: { big?: boolean }) => (
  <>
    <Ring r={big ? 43 : 41} w={big ? 3 : 7} />
    {[7, 15, 22, 11, 5].map((h, i) => (
      <path
        key={i}
        d={`M${34 + i * 8} ${50 - h}V${50 + h}`}
        stroke="var(--sun)"
        stroke-width="4.400"
        stroke-linecap="round"
      />
    ))}
  </>
);
