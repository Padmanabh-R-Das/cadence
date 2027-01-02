// One day: what it holds and why, and everything that can be different about it.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { minute, plan, planned } from '../data/plan';
import { run } from '../data/parts';
import { newId, today, world } from '../data/store';
import { clock, dayName, long, longDate, mins, up5, weekday } from '../model/dates';
import {
  cancelClass,
  changedDay,
  dayOff,
  giveTimeBack,
  lighterDay,
  repeatTime,
  takeTime,
  usualDay,
  weekView,
  type DayView,
} from '../model/parts/week';
import type { DayPlan, Row } from '../model/planner';
import { Arc, Big, Ray, Ring, Word } from './dials';
import { DayPick, openExam } from './forms';
import { Btn, Chips, Field, Icon, openSheet, say, subName, val } from './kit';
import { canMove, openMove, ringRows } from './move';
import { openRow } from './today';
import { colourOf } from './wheel';

const anchor = () => up5(minute.value);
export const viewOf = (d: string): { x: DayPlan; v: DayView } | null => {
  const x = plan.value.days.find((y) => y.d === d),
    v = x && weekView(plan.value, planned.value, d).days[0];
  return x && v ? { x, v } : null;
};
export function openDay(d: string) {
  reset(d);
  openSheet(longDate(d), () => <DayPage d={d} />);
}

const form = signal({ d: '', a: '', b: '', n: '', to: '' }), // empty: a filled time would look like a setting already made
  every = signal<{ line: string; days: number[] } | null>(null);
const reset = (d: string) => {
  form.value = { d, a: '', b: '', n: '', to: '' };
  every.value = null;
};

const Line = ({ r, d, v }: { r: Row; d: string; v: DayView }) => {
  const b = v.blocks.find((y) => y.key === r.key && y.a === r.a),
    isClass = b?.kind === 'class',
    fixed = r.type === 'busy',
    main = (
      <>
        <b class={r.done ? 'was' : ''}>{r.n}</b>
        <small>
          {fixed
            ? `until ${clock(r.b)}`
            : r.type === 'fixed'
              ? (r.ev?.k === 'exam' ? 'Exam' : r.ev?.k === 'contest' ? 'Contest' : 'Event') +
                (r.a < 0 ? ', no time given yet' : `, until ${clock(r.b)}`)
              : `${long(r.b - r.a)}${r.done ? ', done' : ''}${r.s && !r.n.includes(subName(r.s)) ? `, ${subName(r.s)}` : ''}`}
        </small>
        {!r.done && r.why && <small class="why">{r.why}</small>}
      </>
    );
  return (
    <li class={`wk-line ${fixed ? 'quiet' : ''}`} style={{ '--c': colourOf(r) }}>
      <span class="at">{r.a < 0 ? 'All day' : clock(r.a)}</span>
      {fixed ? (
        <span class="what">{main}</span>
      ) : (
        <button type="button" class="what" onClick={() => (r.type === 'fixed' ? openExam(r.ev!) : openRow(r, d))}>
          {main}
        </button>
      )}
      <span class="do">
        {b?.url && !r.done && r.type !== 'session' && (
          <a class="btn tight" href={b.url} target="_blank" rel="noopener">
            Join
          </a>
        )}
        {isClass && (
          <Btn
            tight
            label={`Cancel ${r.n} on this day only`}
            onClick={() => run(cancelClass(world.value, r.key.slice(5), d, true, today.value, anchor()))}
          >
            Cancel it
          </Btn>
        )}
        {canMove(r) && (
          <Btn tight label={`Move ${r.n}`} onClick={() => openMove(r, d)}>
            Move it
          </Btn>
        )}
      </span>
    </li>
  );
};

/** The large ring of a day, with hours that can be read at this size. */
const Hours24 = ({ rows, now }: { rows: ReturnType<typeof ringRows>; now: number }) => (
  <>
    <Ring r={36} w={8.5} />
    {rows.map((x, i) => (
      <g key={i} opacity={x.done ? 0.45 : 1}>
        <Arc a={x.a / 4 + 0.4} b={x.b / 4 - 0.4} r={36} w={x.quiet ? 3.6 : 8.5} c={x.c} />
      </g>
    ))}
    {now >= 0 && <Ray a={now / 4} r0={29} r1={42} w={1.8} c="var(--late)" />}
    {(
      [
        [0, '12 am'],
        [90, '6'],
        [180, '12 pm'],
        [270, '6'],
      ] as [number, string][]
    ).map(([a, t]) => (
      <Word key={a} a={a} r={45.5} s={7.6}>
        {t}
      </Word>
    ))}
  </>
);
/** after: what stands right under the day's list, before what can be different about the day. */
export function DayPage({ d, head, after }: { d: string; head?: boolean; after?: ComponentChildren }) {
  const o = viewOf(d);
  if (form.value.d !== d) queueMicrotask(() => form.value.d !== d && reset(d));
  if (!o)
    return <p class="soft">The plan doesn't reach this day yet. Exams and dates on it already stand in Dates ahead.</p>;
  const { x, v } = o,
    w = world.value,
    f = form.value,
    set = (y: Partial<typeof f>) => (form.value = { ...f, ...y }),
    lines = w.days.get(d)?.busy || [],
    m = v.plan + v.did,
    T = today.value;
  return (
    <div class="stack wk-day">
      <div class="wk-head">
        <Big
          size={176}
          label={`${longDate(d)} in 24 hours`}
          a={v.off ? 'Off' : m ? long(m).replace(' min', ' m') : 'Free'}
          b={v.off ? 'no study' : v.did ? `${long(v.did)} done` : 'of study'}
        >
          <Hours24 rows={ringRows(x.rows)} now={d === T ? minute.value : -1} />
        </Big>
        <div>
          {head && <h2>{longDate(d)}</h2>}
          <p class="what">{v.why}</p>
          {!v.off && (
            <p class="hint">
              {v.free >= 15
                ? `${long(Math.floor(v.free / 5) * 5)} of your study time stay free.`
                : 'Your study time is full.'}
            </p>
          )}
        </div>
      </div>
      <ol class="wk-lines" aria-label="What this day holds">
        {x.rows.map((r) => (
          <Line key={r.key + r.a} r={r} d={d} v={v} />
        ))}
        {v.gone.map((g) => (
          <li class="wk-line quiet" key={g.id}>
            <span class="at">Cancelled</span>
            <span class="what">
              <b class="was">{g.n}</b>
              <small>Only on this day</small>
            </span>
            <span class="do">
              <Btn tight onClick={() => run(cancelClass(w, g.id, d, false, T, anchor()))}>
                It takes place
              </Btn>
            </span>
          </li>
        ))}
      </ol>
      {!x.rows.length && !v.gone.length && <p class="none">Nothing stands on this day yet.</p>}
      {after}
      <section class="stack tight">
        <div class="row apart">
          <h3>What kind of day is it?</h3>
          {changedDay(w, d) && (
            <button type="button" class="mini-btn" onClick={() => run(usualDay(w, d, T, anchor()))}>
              My usual day back
            </button>
          )}
        </div>
        <Chips
          label="Kind of day"
          options={[
            ['usual', 'Usual'],
            ['lite', 'Light'],
            ['off', 'Day off'],
          ]}
          value={v.off ? 'off' : v.lite ? 'lite' : 'usual'}
          onPick={(k) => {
            if (k === 'off') return v.off ? undefined : run(dayOff(d, true, T));
            if (v.off)
              run({
                changes: [...dayOff(d, false, T).changes, ...lighterDay(d, k === 'lite', T, anchor()).changes],
                say: k === 'lite' ? 'A light day' : `Studying on ${dayName(d)}`,
              });
            else if ((k === 'lite') !== v.lite) run(lighterDay(d, k === 'lite', T, anchor()));
          }}
        />
        <p class="hint">
          {v.off
            ? 'No study. The work has moved on, and nothing counts as missed.'
            : v.lite
              ? 'One short session, and only what is due.'
              : 'Light is one short session and what is due. A day off moves everything on.'}
        </p>
        {v.off && (
          <form
            class="wk-inline"
            onSubmit={(e) => {
              e.preventDefault();
              if (!f.to || f.to <= d) return say('Choose the last day off.');
              run(dayOff(d, true, T, f.to));
            }}
          >
            <Field label="Off until (several days)">
              <input class="in" type="date" min={d} value={f.to} onChange={(e) => set({ to: val(e) })} />
            </Field>
            <Btn type="submit">Take them off</Btn>
          </form>
        )}
      </section>
      {!v.off && (
        <form
          class="stack tight"
          onSubmit={(e) => {
            e.preventDefault();
            if (!f.a || !f.b) return say('Write from when to when you are busy.');
            const a = takeTime(w, d, f.a, f.b, f.n, T, anchor());
            if (!a.changes.length || (mins(f.b) < mins(f.a) && mins(f.b) > 300))
              return say('It has to end after it starts.');
            run(a);
            set({ n: '' });
          }}
        >
          <h3>Busy for some hours?</h3>
          <div class="two">
            <Field label="From">
              <input class="in" type="time" required value={f.a} onChange={(e) => val(e) && set({ a: val(e) })} />
            </Field>
            <Field label="To">
              <input class="in" type="time" required value={f.b} onChange={(e) => val(e) && set({ b: val(e) })} />
            </Field>
          </div>
          <Field label="With what (optional)">
            <input
              class="in"
              maxLength={40}
              value={f.n}
              placeholder="Football match"
              onInput={(e) => set({ n: val(e) })}
            />
          </Field>
          <Btn type="submit" wide>
            Keep these hours free of study
          </Btn>
        </form>
      )}
      {lines.length > 0 && (
        <ul class="wk-lines">
          {lines.map((l) => {
            const n = l.slice(12) || 'Busy',
              open = every.value?.line === l;
            return (
              <li key={l} class="wk-busy">
                <div class="row apart keep">
                  <span class="grow">
                    <b>{n}</b>
                    <br />
                    <small class="soft">
                      {clock(mins(l.slice(0, 5)))} to {clock(mins(l.slice(6, 11)))}, only on this day
                    </small>
                  </span>
                  <Btn tight kind="bare" onClick={() => (every.value = open ? null : { line: l, days: [weekday(d)] })}>
                    Repeat
                  </Btn>
                  <button
                    type="button"
                    class="icon"
                    aria-label={`${n}: these hours are free again`}
                    onClick={() => run(giveTimeBack(w, d, l, T, anchor()))}
                  >
                    <Icon n="close" size={18} />
                  </button>
                </div>
                {open && (
                  <div class="stack tight">
                    <b>Every week on</b>
                    <DayPick value={every.value!.days} onPick={(days) => (every.value = { line: l, days })} />
                    <Btn
                      wide
                      onClick={() => {
                        if (!every.value!.days.length) return say('Choose at least one day.');
                        run(repeatTime(w, d, l, every.value!.days, newId('b'), T));
                        every.value = null;
                      }}
                    >
                      Repeat it every week
                    </Btn>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
