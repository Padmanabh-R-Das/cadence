// The small and the large bar of every part of the day. Each is drawn from that part's own facts: nothing here is decoration.
// A place is given in degrees from 0 to 360 and by a radius from 0 to 50, as on the wheel, and is drawn here on a straight line:
// degrees run from left to right, a larger radius lies higher. The wheel itself is the only round thing in Cadence.
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useLayoutEffect, useRef, useState } from 'preact/hooks';

/** The width of the bar in pixels, and whether it is the large one. */
const Scale = createContext({ w: 44, big: false });
const f = (x: number) => x.toFixed(2);
const useScale = () => {
  const { w, big } = useContext(Scale);
  return {
    w,
    big,
    x: (a: number) => (Math.max(0, Math.min(360, a)) / 360) * w,
    y: (r: number) => (big ? (47 - r) * 2.3 : 22 + (41 - r) * 0.42),
    thick: (n: number) => (big ? Math.min(12, Math.max(2, n * 1.5)) : Math.min(6, Math.max(2, n * 0.5))),
  };
};
export const Ring = ({ r = 41, w = 11, c = 'var(--hole)' }) => <Arc a={0} b={360} r={r} w={w} c={c} />;
export const Arc = ({
  a,
  b,
  r = 41,
  w = 11,
  c,
  dash,
}: {
  a: number;
  b: number;
  r?: number;
  w?: number;
  c: string;
  dash?: string;
}) => {
  const k = useScale(),
    h = k.thick(w),
    x = k.x(a),
    wide = Math.max(1.5, k.x(b) - x);
  return dash ? (
    <path
      d={`M${f(x)} ${f(k.y(r))}h${f(wide)}`}
      stroke={c}
      stroke-width={h}
      stroke-dasharray={k.big ? '5 4' : '3 2'}
      fill="none"
    />
  ) : (
    <rect x={f(x)} y={f(k.y(r) - h / 2)} width={f(wide)} height={h} rx={Math.min(3, h / 2, wide / 2)} fill={c} />
  );
};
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
  const k = useScale();
  if (!r) return null; // what stood in the middle of a circle is said beside the bar
  const size = k.big ? Math.max(3, s * 1.75) : Math.max(2.5, Math.min(4, s * 0.36)),
    x = Math.max(size, Math.min(k.w - size, k.x(a))),
    y = k.y(r);
  return (
    <>
      <circle
        cx={f(x)}
        cy={f(y)}
        r={hollow ? size - 1 : size}
        fill={hollow ? 'var(--paper)' : c}
        stroke={hollow ? c : 'var(--paper)'}
        stroke-width={hollow ? 2 : k.big ? 1.5 : 1}
      />
      {children != null && k.big && (
        <text
          x={f(x)}
          y={f(y + 4)}
          text-anchor="middle"
          font-size="11.500"
          font-weight="700"
          fill={hollow ? c : 'var(--paper)'}
        >
          {children}
        </text>
      )}
    </>
  );
};
export const Ray = ({ a, r0, r1, w, c }: { a: number; r0: number; r1: number; w: number; c: string }) => {
  const k = useScale(),
    wide = k.big ? Math.min(28, Math.max(2, w * 1.9)) : Math.min(4, Math.max(1.5, w * 0.42)),
    x = Math.max(wide / 2, Math.min(k.w - wide / 2, k.x(a))),
    y = (r: number) => (k.big ? k.y(r) : 32 - (r / 50) * 22);
  return (
    <rect
      x={f(x - wide / 2)}
      y={f(y(r1))}
      width={f(wide)}
      height={f(Math.max(2, y(r0) - y(r1)))}
      rx={Math.min(3, wide / 2)}
      fill={c}
    />
  );
};
export const Word = ({
  a,
  r,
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
  const k = useScale(),
    x = k.x(a),
    side = x < 12 ? 'start' : x > k.w - 12 ? 'end' : 'middle';
  return (
    <text x={f(x)} y={f(k.y(r) + 4)} text-anchor={side} font-size="12" font-weight={b ? 700 : 500} fill={c}>
      {children}
    </text>
  );
};
export const Small = ({ children }: { children: ComponentChildren }) => (
  <svg class="bar44" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
    <Scale.Provider value={{ w: 44, big: false }}>{children}</Scale.Provider>
  </svg>
);
/** The one number of a part, what it counts, and the bar it was read from. */
export const Big = ({
  children,
  a,
  b,
  label,
}: {
  children: ComponentChildren;
  a?: string;
  b?: string;
  label: string;
  size?: number;
}) => {
  const box = useRef<HTMLDivElement>(null),
    svg = useRef<SVGSVGElement>(null),
    [w, setW] = useState(320),
    [v, setV] = useState([0, 40]);
  useLayoutEffect(() => {
    const see = new ResizeObserver(() => box.current && setW(Math.max(180, Math.floor(box.current.clientWidth))));
    see.observe(box.current!);
    return () => see.disconnect();
  }, []);
  // as high as what is drawn in it
  useLayoutEffect(() => {
    const r = svg.current!.getBBox(),
      y = Math.floor(r.y) - 2,
      h = Math.ceil(r.height) + 4;
    if (r.height && (Math.abs(v[0] - y) > 1 || Math.abs(v[1] - h) > 1)) setV([y, h]);
  });
  return (
    <div class="bigbar" ref={box}>
      {a && (
        <p>
          <b>{a}</b> {b && <span>{b}</span>}
        </p>
      )}
      <svg ref={svg} width={w} height={v[1]} viewBox={`0 ${v[0]} ${w} ${v[1]}`} role="img" aria-label={label}>
        <Scale.Provider value={{ w, big: true }}>{children}</Scale.Provider>
      </svg>
    </div>
  );
};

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
      {big && Array.from({ length: 30 }, (_, i) => <Dot key={i} a={i * 12} r={r} s={0.7} c="var(--paper)" />)}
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
        const a = ((i + 0.5) * 360) / 7;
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
            {part > 0 && <Arc a={0} b={360 * part} r={r} w={big ? 4 : 8} c={c[i]} />}
          </g>
        );
      })}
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
  </>
);
/** Five strokes of a voice. */
export const Voice = ({ big }: { big?: boolean }) => (
  <>
    {[7, 15, 22, 11, 5].map((h, i) => (
      <Ray
        key={i}
        a={big ? 12 + i * 14 : 60 + i * 60}
        r0={big ? 36 - h / 2 : 25 - h}
        r1={big ? 36 + h / 2 : 25 + h}
        w={big ? 3 : 7}
        c="var(--act)"
      />
    ))}
  </>
);
