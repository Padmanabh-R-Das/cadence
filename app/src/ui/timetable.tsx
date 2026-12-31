// The student's timetable: what repeats every week, drawn as seven days, entered by hand or pasted, and changed one by one.
import { phone } from './phone';
import { signal } from '@preact/signals';
import { change, newId, today, world } from '../data/store';
import { clock, isDate, long, mins, shortDate, weekday } from '../model/dates';
import { readTimetable } from '../model/parts/timetable';
import type { Busy, Flat } from '../model/types';
import { clashes, merged, pairId } from '../model/clash';
import { setMe } from '../data/actions';
import { DayPick } from './forms';
import { Btn, Chips, closeSheet, Field, openSheet, say, val } from './kit';

const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];
export const daysSay = (l: number[]) => {
  const x = ORDER.filter((d) => l.includes(d));
  return x.length === 7 ? 'Every day' : x.join() === '1,2,3,4,5' ? 'Monday to Friday' : x.map((d) => D[d]).join(', ');
};
const inkOf = (x: Busy) => {
  const s = world.value.subs.find((y) => y.id === x.s);
  return s
    ? `var(--s${(s.c || 0) % 8})`
    : x.t === 'class'
      ? 'var(--sky)'
      : x.t === 'meal'
        ? 'var(--teal)'
        : 'var(--plum)';
};
const live = () => world.value.busy.filter((x) => !isDate(x.until) || x.until >= today.value);

/** Seven days from early morning to midnight. Pale gold is study time, the bars are what repeats. */
export function WeekGrid() {
  const me = world.value.me,
    l = live(),
    all = [...me.win, ...me.winOff].flatMap((x) => x.split('-').map(mins)).concat(l.map((x) => mins(x.a))),
    A = Math.max(0, Math.min(480, Math.floor(Math.min(...all.filter((x) => x >= 180), 480) / 60) * 60)),
    B = 1440,
    at = (m: number) => `${(100 * (Math.min(B, Math.max(A, m)) - A)) / (B - A)}%`,
    bar = (a: number, b: number) => ({ left: at(a), width: `calc(${at(b <= a ? B : b)} - ${at(a)})` }),
    marks = (phone.value ? [6, 12, 18] : [6, 9, 12, 15, 18, 21]).filter((h) => h * 60 >= A);
  return (
    <div class="tt">
      <div class="tt-top" aria-hidden="true">
        {marks.map((h) => (
          <span key={h} style={{ left: at(h * 60) }}>
            {h % 12 || 12} {h < 12 ? 'am' : 'pm'}
          </span>
        ))}
      </div>
      {ORDER.map((d) => {
        const mine = l.filter((x) => x.days.includes(d)),
          win = me.offDays.includes(d) ? me.winOff : me.win;
        return (
          <div
            class={`tt-row ${d === weekday(today.value) ? 'is' : ''}`}
            key={d}
            role="img"
            aria-label={`${D[d]}: ${mine.map((x) => `${x.n} ${clock(mins(x.a))} to ${clock(mins(x.b))}`).join(', ') || 'nothing fixed'}. Study time ${win
              .map((x) =>
                x
                  .split('-')
                  .map((y) => clock(mins(y)))
                  .join(' to '),
              )
              .join(', ')}`}
          >
            <b>{D[d]}</b>
            <div>
              {win.map((x) => {
                const [a, b] = x.split('-').map(mins);
                return <i key={x} class="study" style={bar(a, b)} />;
              })}
              {mine.map((x) => (
                <i
                  key={x.id}
                  style={{ ...bar(mins(x.a), mins(x.b)), '--c': inkOf(x) }}
                  title={`${x.n}, ${clock(mins(x.a))} to ${clock(mins(x.b))}`}
                />
              ))}
            </div>
          </div>
        );
      })}
      <p class="tt-key hint">
        <span>
          <i class="study" /> study time
        </span>
        <span>
          <i style={{ '--c': 'var(--sky)' }} /> classes
        </span>
        <span>
          <i style={{ '--c': 'var(--teal)' }} /> meals
        </span>
        <span>
          <i style={{ '--c': 'var(--plum)' }} /> other
        </span>
      </p>
    </div>
  );
}

/** Everything that repeats, each with one tap to change it. */
/** Two fixed blocks on top of each other: said gently, with the three ways out. Nothing is changed without a tap. */
function Clashes({ l }: { l: Busy[] }) {
  const kept = (world.value.me.okClash as string[] | null) || [],
    c = clashes(l, kept)[0];
  if (!c) return null;
  const both = merged(c),
    when = `${clock(c.from % 1440)} to ${clock(c.to % 1440)}`;
  return (
    <div class="notice tt-clash" role="status">
      <span>
        <b>{c.a.n}</b> and <b>{c.b.n}</b> overlap on {daysSay(c.days)}, {when}. Study is kept out of both either way.
      </span>
      <div class="row keep">
        <Btn tight onClick={() => setMe({ okClash: [...kept, pairId(c.a, c.b)] }, 'Both kept')}>
          Keep both
        </Btn>
        {both && (
          <Btn
            tight
            onClick={() =>
              change(
                [
                  { b: 'setup', id: c.a.id, f: { a: both.a, b: both.b } },
                  { b: 'setup', id: c.b.id, f: { del: 1 } },
                ],
                `Merged into ${c.a.n}, ${clock(mins(both.a))} to ${clock(mins(both.b))}`,
              )
            }
          >
            Merge
          </Btn>
        )}
        <Btn tight onClick={() => openFixed(c.b)}>
          Change one
        </Btn>
      </div>
    </div>
  );
}
export function FixedList() {
  const l = live().sort((x, y) => mins(x.a) - mins(y.a));
  return (
    <>
      <Clashes l={l} />
      {l.length > 0 && (
        <ul class="tt-list">
          {l.map((x) => (
            <li key={x.id}>
              <button type="button" class="tt-one" style={{ '--c': inkOf(x) }} onClick={() => openFixed(x)}>
                <i />
                <span>
                  <b>{x.n}</b>
                  <small>
                    {daysSay(x.days)}, {clock(mins(x.a))} to {clock(mins(x.b))}
                    {isDate(x.until) ? `, until ${shortDate(x.until)}` : ''}
                    {x.url ? '. Has a link to join' : ''}
                  </small>
                </span>
                <em>Change</em>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!l.length && (
        <p class="none">Nothing here yet. Add your classes once, and study is never planned on top of them.</p>
      )}
      <div class="row">
        <Btn tight onClick={() => openFixed(null)}>
          Add one
        </Btn>
        <Btn tight onClick={openPaste}>
          Paste my timetable
        </Btn>
      </div>
    </>
  );
}

const draft = signal<{
  n: string;
  t: string;
  days: number[];
  a: string;
  b: string;
  s: string;
  url: string;
  until: string;
}>({ n: '', t: 'class', days: [], a: '', b: '', s: '', url: '', until: '' });
export function openFixed(x: Busy | null) {
  draft.value = x
    ? {
        n: x.n,
        t: x.t === 'class' || x.t === 'meal' ? x.t : 'other',
        days: [...x.days],
        a: x.a,
        b: x.b,
        s: String(x.s || ''),
        url: String(x.url || ''),
        until: String(x.until || ''),
      }
    : { n: '', t: 'class', days: [1, 2, 3, 4, 5], a: '09:00', b: '10:00', s: '', url: '', until: '' };
  openSheet(x ? x.n : 'Something that repeats', () => <FixedForm x={x} />);
}
function FixedForm({ x }: { x: Busy | null }) {
  const f = draft.value,
    set = (y: Partial<typeof f>) => (draft.value = { ...f, ...y }),
    subs = world.value.subs.filter((s) => !s.off),
    m = (mins(f.b || '0:0') - mins(f.a || '0:0') + 1440) % 1440;
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!f.days.length) return say('Choose at least one day.');
        if (!f.a || !f.b || f.a === f.b || m > 960) return say('It has to end after it starts.');
        const link = f.url.trim() && !/^https?:\/\//i.test(f.url.trim()) ? 'https://' + f.url.trim() : f.url.trim();
        if (link && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(link)) return say("That link doesn't look right.");
        const sub = f.t === 'class' ? subs.find((s) => s.id === f.s) : null,
          n = f.n.trim() || sub?.n || { class: 'Classes', meal: 'Meal', other: 'Busy' }[f.t as 'class'],
          v: Record<string, Flat> = {
            k: 'busy',
            n: n.slice(0, 40),
            t: f.t,
            days: f.days,
            a: f.a,
            b: f.b,
            s: sub?.id || null,
            url: link || null,
            until: f.until || null,
          };
        change([{ b: 'setup', id: x?.id || newId('b'), f: v }], x ? `Changed: ${n}` : `Added ${n}`);
        closeSheet();
      }}
    >
      <Chips
        label="What kind"
        options={[
          ['class', 'Class or lab'],
          ['meal', 'Meal'],
          ['other', 'Something else'],
        ]}
        value={f.t}
        onPick={(t) => set({ t })}
      />
      {f.t === 'class' && subs.length > 0 && (
        <div class="field">
          <span>Subject, if it is only one</span>
          <Chips
            label="Subject"
            options={subs.map((s) => [s.id, s.sh.length > 1 ? s.sh : s.n])}
            value={f.s || null}
            onPick={(s) => set({ s: s === f.s ? '' : s })}
          />
        </div>
      )}
      <Field label="Name">
        <input
          class="in"
          value={f.n}
          maxLength={40}
          placeholder={
            subs.find((s) => s.id === f.s)?.n ||
            { class: 'Classes', meal: 'Dinner', other: 'Gym, bus, a club' }[f.t as 'class']
          }
          onInput={(e) => set({ n: val(e) })}
        />
      </Field>
      <div class="field">
        <span>Every week on</span>
        <DayPick value={f.days} onPick={(days) => set({ days })} />
      </div>
      <div class="two">
        <Field label="From">
          <input class="in" type="time" value={f.a} onChange={(e) => set({ a: val(e) })} />
        </Field>
        <Field label="To">
          <input class="in" type="time" value={f.b} onChange={(e) => set({ b: val(e) })} />
        </Field>
      </div>
      {f.t !== 'meal' && (
        <Field label="Link to join, if it is online">
          <input
            class="in"
            inputMode="url"
            value={f.url}
            maxLength={300}
            placeholder="https://"
            onInput={(e) => set({ url: val(e) })}
          />
        </Field>
      )}
      <Field
        label="Only until (optional)"
        hint="For a class that ends before the others. Leave it empty if it goes on."
      >
        <input class="in" type="date" min={today.value} value={f.until} onChange={(e) => set({ until: val(e) })} />
      </Field>
      <Btn kind="main" type="submit" wide>
        {x ? 'Save' : 'Add it'}
      </Btn>
      {x && (
        <Btn
          kind="warn"
          wide
          onClick={() => {
            closeSheet();
            change([{ b: 'setup', id: x.id, f: { del: 1 } }], `Removed ${x.n}`);
          }}
        >
          Remove it
        </Btn>
      )}
    </form>
  );
}

const text = signal('');
export function openPaste() {
  text.value = '';
  openSheet('Paste your timetable', () => <Paste />);
}
function Paste() {
  const { got, left } = readTimetable(text.value),
    w = world.value,
    sum = got.reduce((a, x) => a + x.days.length * ((mins(x.b) - mins(x.a) + 1440) % 1440), 0);
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!got.length) return say('Write a day and two times, like "Mon 9-10 DBMS".');
        change(
          got.map((x) => {
            const s =
              x.t === 'class' &&
              w.subs.find((y) => [y.n, y.sh].some((z) => z && z.toLowerCase() === x.n.toLowerCase()));
            return {
              b: 'setup',
              id: newId('b'),
              f: { k: 'busy', n: x.n, days: x.days, a: x.a, b: x.b, t: x.t, s: s ? s.id : null },
            };
          }),
          got.length === 1 ? `Added ${got[0].n}` : `Added ${got.length} fixed hours`,
        );
        closeSheet();
      }}
    >
      <p class="soft">
        One class on a line: the day, the time and its name. You can also write a day alone and the classes under it.
      </p>
      <Field label="Your timetable">
        <textarea
          class="in"
          style={{ minHeight: '190px' }}
          maxLength={6000}
          value={text.value}
          placeholder={'Mon Wed Fri 9-10 DBMS\nTue 2-5 pm DSA lab\nMonday to Friday 1-2 Lunch'}
          onInput={(e) => (text.value = val(e))}
        />
      </Field>
      {got.length > 0 && (
        <div class="say">
          <b>Cadence read this, {long(sum)} a week:</b>
          <ul class="wk-cost">
            {got.map((x) => (
              <li key={x.n + x.a + x.b}>
                {x.n}: {daysSay(x.days)}, {clock(mins(x.a))} to {clock(mins(x.b))}
              </li>
            ))}
          </ul>
        </div>
      )}
      {left.length > 0 && (
        <p class="say">
          <b>Not understood, so not added:</b> {left.slice(0, 5).join('; ')}
          {left.length > 5 ? ` and ${left.length - 5} more` : ''}. Each line needs a day and two times.
        </p>
      )}
      <Btn kind="main" type="submit" wide>
        {got.length ? `Add ${got.length === 1 ? 'this' : `these ${got.length}`}` : 'Add'}
      </Btn>
    </form>
  );
}
