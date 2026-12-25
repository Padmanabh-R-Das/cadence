// Putting a topic or a task on another day. What it would change is worked out first and shown, and only then it is done.
import { signal } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import { minute, plan, problems } from '../data/plan';
import { run } from '../data/parts';
import { tick, today, world } from '../data/store';
import { addDays, dayShort, gap, isDate, long, longDate, near } from '../model/dates';
import { moveWarning, moveWork, preview, refOf, selfKey } from '../model/parts/week';
import type { Row } from '../model/planner';
import { Btn, closeSheet, Field, openSheet, val } from './kit';
import { colourOf } from './wheel';
import { DayRing } from './dials';

/** Minutes of study a day holds, finished work included. */
export const studyMin = (l: Row[]) => l.filter((r) => r.type === 'session').reduce((a, r) => a + r.b - r.a, 0);
export const ringRows = (l: Row[]) =>
  l.filter((r) => r.a >= 0).map((r) => ({ a: r.a, b: r.b, c: colourOf(r), quiet: r.type === 'busy', done: r.done }));
/** "Tuesday", "Today", "Mon 11 Jan" */
export const dayWord = (d: string) => {
  const x = near(d, today.value);
  return x[0].toUpperCase() + x.slice(1);
};
export const nowNow = () => ({ today: today.value, minute: minute.value, ms: tick.value });
export const canMove = (r: Row) => !!refOf(r, world.value);

const to = signal<string | null>(null);
/** Opens the page for moving. With a day chosen already (after a drag), it shows at once what that would change. */
export function openMove(r: Row, from: string, day: string | null = null) {
  to.value = day;
  openSheet('Move it to another day', () => <Move r={r} from={from} />);
}
function Move({ r, from }: { r: Row; from: string }) {
  const d = to.value,
    w = world.value,
    ref = refOf(r, w);
  const cost = useMemo(
    () => (d && ref ? preview(w, nowNow(), problems.value, moveWork(w, ref, d, today.value), selfKey(ref)) : null),
    [d, w],
  );
  if (!ref)
    return <p class="soft">This one has a day of its own: it comes back exactly when you would begin to forget it.</p>;
  const warn = d ? moveWarning(w, ref, d) : '',
    bad = cost?.fits.some((f) => !f.now);
  return (
    <div class="stack">
      <div>
        <h3>{r.n}</h3>
        <p class="soft">
          {long(r.b - r.a)}, planned for {near(from, today.value)} until now. Choose a day, and Cadence shows what
          changes before anything is moved.
        </p>
      </div>
      <div class="wk-pick" role="group" aria-label="Choose a day">
        {plan.value.days.slice(0, 14).map((x) => {
          const m = studyMin(x.rows);
          return (
            <button
              type="button"
              key={x.d}
              class={x.d === d ? 'on' : ''}
              aria-pressed={x.d === d}
              disabled={x.d === from}
              aria-label={`${longDate(x.d)}, ${x.off ? 'day off' : m ? long(m) : 'free'}${x.d === from ? ', it is here now' : ''}`}
              onClick={() => (to.value = x.d)}
            >
              <span>{x.d === today.value ? 'Today' : dayShort(x.d)}</span>
              <svg width="42" height="42" viewBox="0 0 100 100" aria-hidden="true">
                <DayRing rows={ringRows(x.rows)} now={-1} />
                <text x="50" y="61" text-anchor="middle" font-size="33" font-weight="700" fill="currentColor">
                  {Number(x.d.slice(8))}
                </text>
              </svg>
              <small>{x.d === from ? 'Here' : x.off ? 'Off' : m ? `${Math.round(m / 6) / 10} h` : 'Free'}</small>
            </button>
          );
        })}
      </div>
      <Field label="Or a later day">
        <input
          class="in"
          type="date"
          min={today.value}
          max={addDays(today.value, 365)}
          value={d && gap(today.value, d) > 13 ? d : ''}
          onChange={(e) => {
            const v = val(e);
            if (isDate(v) && v >= today.value) to.value = v;
          }}
        />
      </Field>
      {d && cost && (
        <>
          <div class={`say ${bad || warn ? 'wk-warn' : ''}`} role="status">
            <b>What that changes</b>
            <ul class="wk-cost">
              {warn && <li>{warn}</li>}
              {cost.say.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
          <Btn
            kind="main"
            wide
            onClick={() => {
              closeSheet(true);
              run(cost.do);
            }}
          >
            {warn || bad ? 'Move it anyway' : 'Move it'} to {near(d, today.value)}
          </Btn>
        </>
      )}
    </div>
  );
}
