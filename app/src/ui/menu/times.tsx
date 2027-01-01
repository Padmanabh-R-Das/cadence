// When the student can study: the timetable, study hours, how much, vacations and the days kept before an exam.
import { signal } from '@preact/signals';
import { setMe } from '../../data/actions';
import { plan } from '../../data/plan';
import { change, newId, today, world } from '../../data/store';
import { clock, long, mins, shortDate } from '../../model/dates';
import { DayPick } from '../forms';
import { Btn, Chips, Field, Icon, openSheet, say, val } from '../kit';
import { FixedList, WeekGrid } from '../timetable';
import '../week.css';

export const openTimes = () => openSheet('Study times', () => <Times />);
const HRS: [number, string][] = [
  [60, '1 h'],
  [90, '1 h 30 min'],
  [120, '2 h'],
  [180, '3 h'],
  [240, '4 h'],
  [300, '5 h'],
  [360, '6 h'],
];
const opts = (x: number) =>
  HRS.some(([h]) => h === x) ? HRS : [...HRS, [x, long(x)] as [number, string]].sort((a, b) => a[0] - b[0]);
/** When the hours a student chose don't fit into their free time, it is said here and not hidden. */
export const tooMuch = () => {
  const x = plan.value.days.slice(1, 8).filter((d) => d.capped);
  return x.length ? { n: x.length, asked: x[0].capped!.asked, fits: x[0].capped!.fits } : null;
};
export function Times() {
  const me = world.value.me,
    c = tooMuch();
  return (
    <div class="stack big times">
      <section class="stack tight">
        <h3>Your week</h3>
        <p class="soft">Study is planned only in the gold hours, and never on top of the bars.</p>
        <WeekGrid />
        <FixedList />
      </section>
      <section class="stack">
        <div>
          <h3>When you study</h3>
          <p class="soft">These are the hours Cadence may use. It leaves the rest of the day alone.</p>
        </div>
        <Windows title="On class days" k="win" />
        <Windows title="On days without classes" k="winOff" />
        <div class="field">
          <span>Breaks between blocks</span>
          <Chips
            label="Breaks between blocks"
            options={[
              ['std', '5 min, and 15 after 2 h of work'],
              ['long', '10 min, 30 every 2 h'],
              ['none', 'None'],
            ]}
            value={me.brk === 'long' || me.brk === 'none' ? (me.brk as string) : 'std'}
            onPick={(brk) => setMe({ brk: brk === 'std' ? null : brk }, 'Saved')}
          />
          <small class="soft">Cadence keeps these minutes free after each block, and the wheel shows them as gaps.</small>
        </div>
        <div class="field">
          <span>Which days have no classes?</span>
          <DayPick value={me.offDays} onPick={(offDays) => setMe({ offDays }, 'Saved')} />
        </div>
      </section>
      <section class="stack">
        <div>
          <h3>How much you study</h3>
          <p class="soft">This is the most Cadence plans for a day. Less is planned when less is needed.</p>
        </div>
        <div class="field">
          <span>On a class day</span>
          <Chips
            label="Hours on a class day"
            options={opts(me.cap)}
            value={me.cap}
            onPick={(cap) => setMe({ cap }, 'Saved')}
          />
        </div>
        <div class="field">
          <span>On a day without classes</span>
          <Chips
            label="Hours on a day without classes"
            options={opts(me.capOff)}
            value={me.capOff}
            onPick={(capOff) => setMe({ capOff }, 'Saved')}
          />
        </div>
        {c && (
          <p class="say">
            You chose {long(c.asked)}, but on {c.n === 1 ? 'one day' : `${c.n} days`} of the next week only{' '}
            {long(c.fits)} fit into your study hours. Add a time above, or choose less.
          </p>
        )}
        <div class="field">
          <span>One session lasts</span>
          <Chips
            label="Session length"
            options={[
              [25, '25 min'],
              [45, '45 min'],
              [60, '60 min'],
            ]}
            value={me.len}
            onPick={(len) => setMe({ len }, 'Saved')}
          />
        </div>
      </section>
      <section class="stack tight">
        <h3>Days kept for one exam</h3>
        <p class="soft">
          In the last days before an exam only that exam is planned. Say Ready on the subject, and the other work comes
          back.
        </p>
        <Chips
          label="Days kept before an exam"
          options={[
            [0, 'None'],
            [2, '2 days'],
            [3, '3 days'],
            [4, '4 days'],
            [6, '6 days'],
          ]}
          value={me.focus}
          onPick={(focus) => setMe({ focus }, 'Saved')}
        />
      </section>
      <Vacation />
    </div>
  );
}
function Windows({ title, k }: { title: string; k: 'win' | 'winOff' }) {
  const l = world.value.me[k],
    put = (v: string[]) => setMe({ [k]: v }, 'Saved'),
    free = () => {
      // the next pair of hours that isn't used yet
      for (const a of [16, 18, 20, 6, 10, 14])
        if (!l.some((x) => mins(x.slice(0, 5)) < (a + 2) * 60 && mins(x.slice(6)) > a * 60))
          return `${String(a).padStart(2, '0')}:00-${a + 2 < 10 ? '0' : ''}${a + 2}:00`;
      return '05:00-06:00';
    };
  return (
    <div class="stack tight">
      <b>{title}</b>
      {l.map((x, i) => {
        const [a, b] = x.split('-');
        return (
          <div class="row keep" key={i}>
            <input
              class="in"
              type="time"
              aria-label={`${title}, from`}
              value={a}
              onChange={(e) => val(e) && val(e) !== b && put(l.map((y, j) => (j === i ? `${val(e)}-${b}` : y)))}
            />
            <span>to</span>
            <input
              class="in"
              type="time"
              aria-label={`${title}, to`}
              value={b}
              onChange={(e) => val(e) && val(e) !== a && put(l.map((y, j) => (j === i ? `${a}-${val(e)}` : y)))}
            />
            <button
              type="button"
              class="icon"
              aria-label={`Remove ${clock(mins(a))} to ${clock(mins(b))}`}
              disabled={l.length < 2}
              style={{ opacity: l.length < 2 ? 0.35 : 1 }}
              onClick={() => put(l.filter((_, j) => j !== i))}
            >
              <Icon n="close" size={18} />
            </button>
          </div>
        );
      })}
      {l.length < 5 && (
        <div>
          <button
            type="button"
            class="mini-btn"
            style={{ marginLeft: '-8px', minHeight: '40px' }}
            onClick={() => put([...l, free()])}
          >
            Add a time
          </button>
        </div>
      )}
    </div>
  );
}
const trip = signal({ d: '', b: '' });
function Vacation() {
  const v = trip.value,
    l = world.value.dated.filter((e) => e.k === 'break' && (e.b || e.d) >= today.value);
  return (
    <section class="stack tight">
      <h3>Vacation</h3>
      <p class="soft">Classes are paused, and your study times are those of a day without classes.</p>
      {l.length > 0 && (
        <ul class="list">
          {l.map((e) => (
            <li key={e.id} class="row apart keep">
              <span class="grow">
                <b>{e.n}</b>
                <br />
                <small class="soft">
                  {e.b && e.b !== e.d ? `${shortDate(e.d)} to ${shortDate(e.b)}` : shortDate(e.d)}
                </small>
              </span>
              <button
                type="button"
                class="icon"
                aria-label={`Remove ${e.n}`}
                onClick={() => change([{ b: 'events', id: e.id, f: { del: 1 } }], `Removed ${e.n}`)}
              >
                <Icon n="close" size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        class="stack tight"
        onSubmit={(e) => {
          e.preventDefault();
          if (!v.d || !v.b || v.b < v.d) return say('Choose the first and the last day.');
          change(
            [{ b: 'events', id: newId('e'), f: { k: 'break', n: 'Vacation', d: v.d, b: v.b } }],
            `Vacation until ${shortDate(v.b)}`,
          );
          trip.value = { d: '', b: '' };
        }}
      >
        <div class="two">
          <Field label="First day">
            <input class="in" type="date" value={v.d} onChange={(e) => (trip.value = { ...v, d: val(e) })} />
          </Field>
          <Field label="Last day">
            <input
              class="in"
              type="date"
              min={v.d || today.value}
              value={v.b}
              onChange={(e) => (trip.value = { ...v, b: val(e) })}
            />
          </Field>
        </div>
        <Btn type="submit" wide>
          Add a vacation
        </Btn>
      </form>
    </section>
  );
}
