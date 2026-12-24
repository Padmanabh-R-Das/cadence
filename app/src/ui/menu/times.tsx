// When the student can study: windows, minutes, classes, vacations and exam focus.
import { signal } from '@preact/signals';
import { setMe } from '../../data/actions';
import { change, newId, today, world } from '../../data/store';
import { clock, long, mins, shortDate } from '../../model/dates';
import { DayPick } from '../forms';
import { Btn, Chips, Field, Icon, say, val } from '../kit';

export function Times() {
  const me = world.value.me,
    hrs: [number, string][] = [
      [60, '1 h'],
      [90, '1 h 30 min'],
      [120, '2 h'],
      [180, '3 h'],
      [240, '4 h'],
      [300, '5 h'],
      [360, '6 h'],
    ],
    opts = (x: number) =>
      hrs.some(([h]) => h === x) ? hrs : [...hrs, [x, long(x)] as [number, string]].sort((a, b) => a[0] - b[0]);
  return (
    <div class="stack big">
      <Windows title="On class days" k="win" />
      <div class="field">
        <span>How much on a class day</span>
        <Chips
          label="Minutes on a class day"
          options={opts(me.cap)}
          value={me.cap}
          onPick={(cap) => setMe({ cap }, 'Saved')}
        />
      </div>
      <Windows title="On days without classes" k="winOff" />
      <div class="field">
        <span>How much on those days</span>
        <Chips
          label="Minutes on a day without classes"
          options={opts(me.capOff)}
          value={me.capOff}
          onPick={(capOff) => setMe({ capOff }, 'Saved')}
        />
      </div>
      <div class="field">
        <span>Which days have no classes</span>
        <DayPick value={me.offDays} onPick={(offDays) => setMe({ offDays }, 'Saved')} />
      </div>
      <Weekly />
      <Vacation />
      <div class="field">
        <span>Before an exam, plan only that exam for the last</span>
        <Chips
          label="Exam focus"
          options={[
            [0, 'Never'],
            [2, '2 days'],
            [3, '3 days'],
            [4, '4 days'],
            [6, '6 days'],
          ]}
          value={me.focus}
          onPick={(focus) => setMe({ focus }, 'Saved')}
        />
      </div>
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
    </div>
  );
}
function Windows({ title, k }: { title: string; k: 'win' | 'winOff' }) {
  const l = world.value.me[k],
    put = (v: string[]) => setMe({ [k]: v }, 'Saved');
  return (
    <div class="stack tight">
      <h3>{title}</h3>
      {l.map((x, i) => {
        const [a, b] = x.split('-');
        return (
          <div class="row keep" key={i}>
            <input
              class="in"
              type="time"
              aria-label="From"
              value={a}
              onChange={(e) => val(e) && put(l.map((y, j) => (j === i ? `${val(e)}-${b}` : y)))}
            />
            <span>to</span>
            <input
              class="in"
              type="time"
              aria-label="To"
              value={b}
              onChange={(e) => val(e) && val(e) !== a && put(l.map((y, j) => (j === i ? `${a}-${val(e)}` : y)))}
            />
            <button
              type="button"
              class="icon"
              aria-label={`Remove ${clock(mins(a))}`}
              disabled={l.length < 2}
              onClick={() => put(l.filter((_, j) => j !== i))}
            >
              <Icon n="close" size={18} />
            </button>
          </div>
        );
      })}
      {l.length < 5 && (
        <div>
          <Btn kind="bare" tight onClick={() => put([...l, '16:00-18:00'])}>
            Add a time
          </Btn>
        </div>
      )}
    </div>
  );
}
const nb = signal({ n: '', days: [1, 2, 3, 4, 5] as number[], a: '09:00', b: '16:00' });
function Weekly() {
  const x = nb.value,
    D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return (
    <div class="stack tight">
      <h3>Classes and other fixed hours</h3>
      <p class="soft">Study is never planned on top of these.</p>
      <ul class="list">
        {world.value.busy.map((y) => (
          <li key={y.id} class="row apart keep">
            <span class="grow">
              <b>{y.n}</b>
              <br />
              <small class="soft">
                {y.days.length === 7 ? 'Every day' : y.days.map((d) => D[d]).join(', ')}, {clock(mins(y.a))} to{' '}
                {clock(mins(y.b))}
              </small>
            </span>
            <button
              type="button"
              class="icon"
              aria-label={`Remove ${y.n}`}
              onClick={() => change([{ b: 'setup', id: y.id, f: { del: 1 } }], `Removed ${y.n}`)}
            >
              <Icon n="close" size={18} />
            </button>
          </li>
        ))}
      </ul>
      <details>
        <summary style={{ padding: '10px 0', fontWeight: 650, cursor: 'pointer', color: 'var(--act)' }}>
          Add fixed hours
        </summary>
        <form
          class="stack tight"
          onSubmit={(e) => {
            e.preventDefault();
            if (!x.days.length) return say('Choose at least one day.');
            if (x.a === x.b) return say('It has to end after it starts.');
            change(
              [
                {
                  b: 'setup',
                  id: newId('b'),
                  f: {
                    k: 'busy',
                    n: x.n.trim() || 'Classes',
                    days: x.days,
                    a: x.a,
                    b: x.b,
                    t: /class|lab|lecture/i.test(x.n || 'class') ? 'class' : 'other',
                  },
                },
              ],
              'Added',
            );
            nb.value = { ...x, n: '' };
          }}
        >
          <Field label="Name">
            <input
              class="in"
              value={x.n}
              maxLength={40}
              placeholder="Classes"
              onInput={(e) => {
                nb.value = { ...x, n: val(e) };
              }}
            />
          </Field>
          <DayPick
            value={x.days}
            onPick={(days) => {
              nb.value = { ...x, days };
            }}
          />
          <div class="two">
            <Field label="From">
              <input
                class="in"
                type="time"
                value={x.a}
                onChange={(e) => {
                  nb.value = { ...x, a: val(e) };
                }}
              />
            </Field>
            <Field label="To">
              <input
                class="in"
                type="time"
                value={x.b}
                onChange={(e) => {
                  nb.value = { ...x, b: val(e) };
                }}
              />
            </Field>
          </div>
          <Btn type="submit" wide>
            Add
          </Btn>
        </form>
      </details>
    </div>
  );
}
const trip = signal({ d: '', b: '' });
function Vacation() {
  const v = trip.value,
    l = world.value.dated.filter((e) => e.k === 'break' && (e.b || e.d) >= today.value);
  return (
    <div class="stack tight">
      <h3>Vacation</h3>
      <p class="soft">No classes. Your study times are those of a day without classes.</p>
      <ul class="list">
        {l.map((e) => (
          <li key={e.id} class="row apart keep">
            <span class="grow">
              {shortDate(e.d)} to {shortDate(e.b || e.d)}
            </span>
            <button
              type="button"
              class="icon"
              aria-label="Remove this vacation"
              onClick={() => change([{ b: 'events', id: e.id, f: { del: 1 } }], 'Vacation removed')}
            >
              <Icon n="close" size={18} />
            </button>
          </li>
        ))}
      </ul>
      {!l.length && (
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
              <input
                class="in"
                type="date"
                value={v.d}
                onChange={(e) => {
                  trip.value = { ...v, d: val(e) };
                }}
              />
            </Field>
            <Field label="Last day">
              <input
                class="in"
                type="date"
                min={today.value}
                value={v.b}
                onChange={(e) => {
                  trip.value = { ...v, b: val(e) };
                }}
              />
            </Field>
          </div>
          <Btn type="submit" wide>
            Add vacation
          </Btn>
        </form>
      )}
    </div>
  );
}
