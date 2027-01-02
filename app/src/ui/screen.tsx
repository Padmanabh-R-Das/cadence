// The minutes at a screen, as the student's own tracker measured them. Kept apart from study time: being at a screen is not yet work.
import { signal } from '@preact/signals';
import { Fragment } from 'preact';
import { more } from '../data/more';
import { long, shortDate } from '../model/dates';
import { pairs, type Screen } from '../model/more';
import './more.css';

const INK: Record<string, string> = {
  Study: 'var(--ok)',
  Problems: 'var(--sky)',
  Research: 'var(--teal)',
  Building: 'var(--sun)',
  'Side work': 'var(--sun)',
  'Claude and system': 'var(--plum)',
  Fun: 'var(--late)',
};
const ink = (n: string) => INK[n] || 'var(--edge)';
const Bars = ({ l }: { l: [string, number][] }) => {
  const most = Math.max(1, ...l.map((x) => x[1]));
  return (
    <ul class="sc-bars">
      {l.map(([n, m]) => (
        <li key={n}>
          <span>{n}</span>
          <i>
            <u style={{ width: `${(m / most) * 100}%`, background: ink(n) }} />
          </i>
          <b>{long(Math.round(m))}</b>
        </li>
      ))}
    </ul>
  );
};
export const ScreenDay = ({ x, all }: { x: Screen; all?: boolean }) => (
  <div class="sc-day">
    <p>
      <b class="count-big">{long(x.m)}</b>{' '}
      <span class="soft">
        {x.best ? `Longest stretch ${long(x.best)}. ` : ''}
        {x.hops ? `${x.hops} changes an hour.` : ''}
        {x.dr ? ` ${long(x.dr)} away from what was planned.` : ''}
      </span>
    </p>
    <Bars l={pairs(x.ki).slice(0, all ? 12 : 5)} />
    {all && pairs(x.su).length > 0 && (
      <>
        <h4>By subject</h4>
        <Bars l={pairs(x.su)} />
      </>
    )}
    {all && pairs(x.si).length > 0 && (
      <>
        <h4>Where</h4>
        <Bars l={pairs(x.si).slice(0, 8)} />
      </>
    )}
    {all &&
      (
        [
          ['On your tasks', x.ta],
          ['Apps', x.ap],
          ['Files', x.fi],
        ] as const
      ).map(
        ([h, l]) =>
          pairs(l).length > 0 && (
            <Fragment key={h}>
              <h4>{h}</h4>
              <Bars l={pairs(l).slice(0, 8)} />
            </Fragment>
          ),
      )}
    {all && !!x.f?.length && (
      <>
        <h4>What stood out</h4>
        <ul class="sc-say">
          {x.f.map((y) => (
            <li key={y}>{y}</li>
          ))}
        </ul>
      </>
    )}
  </div>
);
const at = signal('');
/** In the Log: the last three weeks, a bar for each day, and one of them in full. Nothing without a tracker. */
export function ScreenTime() {
  const l = more.value.screens.slice(0, 21).reverse();
  if (!l.length) return null;
  const x = l.find((y) => y.d === at.value) || l[l.length - 1],
    most = Math.max(60, ...l.map((y) => y.m));
  return (
    <section class="panel sc" aria-label="Time at a screen">
      <header>
        <h2>Time at a screen</h2>
        <small class="soft">From your own tracker. It is not counted as study.</small>
      </header>
      <div class="sc-two">
        <div class="sc-days" role="group" aria-label="Days">
          {l.map((y) => {
            const k = pairs(y.ki),
              good = k.filter(([n]) => /^(Study|Problems|Research)$/.test(n)).reduce((a, z) => a + z[1], 0);
            return (
              <button
                type="button"
                key={y.d}
                class={y.d === x.d ? 'on' : ''}
                aria-pressed={y.d === x.d}
                aria-label={`${shortDate(y.d)}: ${long(y.m)}, ${long(Math.round(good))} of it study`}
                onClick={() => (at.value = y.d)}
              >
                <span>
                  <i style={{ height: `${(y.m / most) * 100}%` }}>
                    <u style={{ height: `${Math.min(100, (good / Math.max(1, y.m)) * 100)}%` }} />
                  </i>
                </span>
                <small>{Number(y.d.slice(8))}</small>
              </button>
            );
          })}
        </div>
        <div>
          <h3>{shortDate(x.d)}</h3>
          <ScreenDay x={x} all />
        </div>
      </div>
    </section>
  );
}
