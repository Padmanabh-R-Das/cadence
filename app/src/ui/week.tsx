import { plan } from '../data/plan';
import { change, today, world } from '../data/store';
import { saveDated } from '../data/actions';
import { clock, gap, inDays, mins, monthShort, shortDate, toDate, dayShort } from '../model/dates';
import type { DayPlan } from '../model/planner';
import { openAdd, openExam, openTask } from './forms';
import { Btn, closeSheet, Icon, openSheet, tint } from './kit';
import { openDay, openRow } from './today';

function DayCard({ d }: { d: DayPlan }) {
  const rows = d.rows.filter((r) => r.type !== 'busy'),
    is = d.d === today.value;
  return (
    <li class={`day ${is ? 'is' : ''}`}>
      <button type="button" class="d" aria-label={`Change ${shortDate(d.d)}`} onClick={() => openDay(d.d)}>
        <small>{is ? 'Today' : dayShort(d.d)}</small>
        <b>{toDate(d.d).getDate()}</b>
      </button>
      <div>
        {d.off ? (
          <p class="soft">Day off</p>
        ) : rows.length ? (
          rows.map((r) => (
            <button
              type="button"
              key={r.key + r.a}
              class={`item ${r.type === 'fixed' ? 'fixed' : ''} ${r.done ? 'soft' : ''}`}
              style={tint(r.s)}
              onClick={() => openRow(r, d.d)}
            >
              <span class="dot" />
              <span class="n">
                {r.n}
                {r.done ? <span class="vh"> (done)</span> : null}
              </span>
              <span class="w">{r.done ? 'Done' : r.a < 0 ? 'All day' : clock(r.a)}</span>
            </button>
          ))
        ) : (
          <p class="soft">Free</p>
        )}
      </div>
    </li>
  );
}

function Ahead() {
  const w = world.value,
    t = today.value,
    p = plan.value;
  const list = [
    ...w.dated
      .filter((e) => e.d >= t && e.k !== 'break' && e.st !== 'skip')
      .map((e) => ({ d: e.d, n: e.n, s: e.s, at: e.a, e, t: null })),
    ...w.tasks
      .filter((x) => x.due && x.due >= t && !x.d && !x.rep)
      .map((x) => ({ d: x.due!, n: x.n, s: x.s, at: x.dt, e: null, t: x })),
  ].sort((a, b) => a.d.localeCompare(b.d));
  if (!list.length) return <p class="empty">No exams or deadlines yet.</p>;
  return (
    <ul class="list">
      {list.map((x) => {
        const f = x.e && p.fits.find((y) => y.ev.id === x.e!.id);
        return (
          <li key={(x.e || x.t)!.id}>
            <button
              type="button"
              class="entry"
              style={tint(x.s)}
              onClick={() => (x.e ? openExam(x.e) : openTask(x.t!))}
            >
              <span class="leaf" aria-hidden="true">
                <small>{monthShort(x.d)}</small>
                <b>{toDate(x.d).getDate()}</b>
              </span>
              <span class="grow">
                <b>{x.n}</b>
                <small class="soft">
                  {shortDate(x.d)}
                  {x.at ? `, ${clock(mins(x.at))}` : ''}
                  {gap(t, x.d) > 1 ? `, ${inDays(gap(t, x.d))}` : ''}
                  {x.t ? '. Due' : ''}
                </small>
                {f && !f.fits && (
                  <small class="late">
                    {f.left.length === 1 ? 'One topic does not fit yet' : 'Some topics do not fit yet'}
                  </small>
                )}
              </span>
              <Icon n="on" size={18} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function Week() {
  return (
    <>
      <div class="card week-card">
        <ol class="days grid7" aria-label="The next seven days">
          {plan.value.days.slice(0, 7).map((d) => (
            <DayCard key={d.d} d={d} />
          ))}
        </ol>
      </div>
      <div class="head">
        <h2>Exams and deadlines</h2>
        <Btn tight onClick={() => openAdd({ kind: 'exam' })}>
          Add
        </Btn>
      </div>
      {guesses().length > 0 && (
        <div class="notice">
          <span>{guesses().length === 1 ? 'One exam date is a guess.' : 'Some exam dates are guesses.'}</span>
          <Btn kind="bare" tight onClick={() => openSheet('Exam dates', () => <Guesses />)}>
            Set exam dates
          </Btn>
        </div>
      )}
      <div class="card">
        <Ahead />
      </div>
    </>
  );
}

const guesses = () => world.value.dated.filter((e) => e.k === 'exam' && e.gs && e.d >= today.value);
function Guesses() {
  const l = guesses();
  return (
    <div class="stack">
      <p class="soft">Cadence spaced these out from the first exam day. Correct them when the timetable is out.</p>
      {l.map((e) => (
        <label class="field" key={e.id}>
          <span>{e.n}</span>
          <input
            class="in"
            type="date"
            min={today.value}
            value={e.d}
            onChange={(x) => {
              const v = (x.target as HTMLInputElement).value;
              if (v >= today.value) saveDated(e, { d: v, gs: null }, `${e.n}: ${shortDate(v)}`);
            }}
          />
        </label>
      ))}
      {l.length ? (
        <Btn
          wide
          kind="main"
          onClick={() => {
            closeSheet(true);
            change(
              l.map((e) => ({ b: 'events', id: e.id, f: { gs: null } })),
              'Exam dates confirmed',
            );
          }}
        >
          {l.length === 1 ? 'This date is right' : 'These dates are right'}
        </Btn>
      ) : (
        <p>All dates are set.</p>
      )}
    </div>
  );
}
