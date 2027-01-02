// "What moved": for each task where it was, where it is now and why, as the planner knows it (model/movedwhy.ts gives the
// reasons as data; the words are made here). "Change" picks another slot, or sets a rule that stays with the task.
import './moved.css';
import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { moveTo } from '../data/actions';
import { minute, moved, plan, planned } from '../data/plan';
import { change, today, world } from '../data/store';
import { addDays, clock, isDate, mins, near, shortDate } from '../model/dates';
import type { Moved } from '../model/day';
import { itemAt, rowAt, whyMoved, type Here, type Left } from '../model/movedwhy';
import { dayFacts } from '../model/planner';
import { barredBy, readRule, rulesOf, ruleText, withoutRule, withRule, type Rule, type RuleKind } from '../model/taskrules';
import { Btn, Chips, Field, openSheet, val } from './kit';

const day = (d: string) => near(d, today.value);
const Day = (d: string) => day(d).replace(/^./, (c) => c.toUpperCase());
const at = (hhmm: string) => clock(mins(hhmm));
const DAYS = { off: 'days off', class: 'class days', exam: 'exam days' };

export function ruleWords(s: string): string {
  const r = readRule(s);
  if (!r) return '';
  if (r.k === 'after') return `not before ${at(r.v)}`;
  if (r.k === 'on') return `keep on ${shortDate(r.v)}`;
  if (r.k === 'before') return `before ${shortDate(r.v)}`;
  if (r.k === 'not') return `not on ${DAYS[r.v]}`;
  return `with ${world.value.tasks.find((t) => t.id === r.v)?.n || 'another task'}`;
}
export function sayLeft(x: Left): string {
  switch (x.id) {
    case 'rule':
      return `Your rule: ${ruleWords(x.rule)}.`;
    case 'not-today':
      return 'You said “Not today”.';
    case 'day-off':
      return `${Day(x.d)} is a day off.`;
    case 'busy':
      return `${clock(x.a)} is ${x.n}.`;
    case 'missed-day':
      return `Not done ${day(x.d)}.`;
    case 'time-passed':
      return `${clock(x.a)} went by.`;
    case 'ran-over':
      return `${x.n} ran over into it.`;
    case 'full':
      return `${Day(x.d)} was full.`;
    case 'taken':
      return `${clock(x.a)} went to ${x.n}.`;
    case 'outside':
      return `${clock(x.a)} is outside your study times.`;
    default:
      return 'The day was planned again.';
  }
}
export function sayHere(x: Here): string {
  switch (x.id) {
    case 'rule':
      return `Your rule: ${ruleWords(x.rule)}.`;
    case 'chosen-day':
      return 'You chose this day.';
    case 'chosen-time':
      return 'You set this hour.';
    case 'repeats':
      return 'It repeats on this day.';
    case 'overdue':
      return 'It is overdue, so it goes first.';
    case 'due':
      return `Due ${day(x.d)}.`;
    case 'before-exam':
      return `Before ${x.n || 'the exam'}, ${day(x.d)}.`;
    case 'next-in':
      return `Next in ${x.n}.`;
    case 'free-place':
      return 'No date, so it takes a free place.';
    case 'recall-due':
      return 'Its recall is due.';
    case 'again':
      return 'Time to solve it again.';
    case 'next-problem':
      return 'Next on your practice list.';
    case 'free-time':
      return `${clock(x.a)} is your first free study time.`;
    case 'after':
      return `Right after ${x.n}.`;
    case 'with':
      return `Beside ${x.n}.`;
    case 'earlier-full':
      return `${Day(x.d)} is full.`;
    case 'lighter':
      return `${Day(x.d)} is a lighter day.`;
    case 'no-room-rule':
      return `No free study time keeps your rule (${ruleWords(x.rule || '')}). Change or remove it.`;
    default:
      return 'No free study time for it in the next two weeks.';
  }
}
const place = (d: string, a: number | null) => `${Day(d)}${a == null ? '' : `, ${clock(a)}`}`;

/** One task: its way from the old place to the new one, and the reasons. */
function One({ m }: { m: Moved }) {
  const w = planned.value,
    now = { today: today.value, minute: minute.value, ms: 0 },
    why = whyMoved(w, plan.value, now, m),
    can = !!itemAt(world.value, m.key);
  return (
    <li class="mv-one">
      <b>{m.n}</b>
      <p class="mv-way">
        <s>
          <span class="vh">Before: </span>
          {place(m.from.d, m.from.a)}
        </s>
        <i aria-hidden="true">→</i>
        <strong>
          <span class="vh">Now: </span>
          {m.to ? place(m.to.d, m.to.a) : 'Not planned'}
        </strong>
      </p>
      <ul class="mv-why">
        {why.left.map((x) => (
          <li key={x.id}>
            <span>Left</span>
            <span>{sayLeft(x)}</span>
          </li>
        ))}
        {why.here.map((x) => (
          <li key={x.id}>
            <span>{m.to ? 'Here' : 'Now'}</span>
            <span>{sayHere(x)}</span>
          </li>
        ))}
      </ul>
      {can ? (
        <Btn tight label={`Change where ${m.n} goes`} onClick={() => openChange(m.key, m)}>
          Change
        </Btn>
      ) : null}
    </li>
  );
}
export function Moved() {
  const l = [...moved.value].sort((x, y) => {
    const at = (m: Moved) => (m.to ? m.to.d + String(m.to.a).padStart(5, '0') : 'z');
    return at(x) < at(y) ? -1 : 1;
  });
  return l.length ? (
    <ul class="mv-list">
      {l.map((x) => (
        <One key={x.key} m={x} />
      ))}
    </ul>
  ) : (
    <p class="empty">Nothing was left over.</p>
  );
}

// ── changing it ──────────────────────────────────────────────────────────
type Mode = 'slot' | RuleKind;
const mode = signal<Mode>('slot'),
  done = signal(false);

export function openChange(key: string, m?: Moved) {
  mode.value = 'slot';
  done.value = false;
  openSheet(m ? 'Change where it goes' : 'When it may be planned', () => <Change k={key} m={m} />);
}
const bucket = (kind: 'task' | 'learn') => (kind === 'task' ? 'tasks' : 'study');

function Change({ k, m }: { k: string; m?: Moved }) {
  const w = world.value,
    it = itemAt(w, k),
    [d, setD] = useState(''),
    [time, setTime] = useState(''),
    [v, setV] = useState('');
  if (!it) return <p class="soft">It isn't in your plan any more.</p>;
  const { item, kind } = it,
    rules = rulesOf(item),
    facts = (x: string) => dayFacts(w, x, today.value),
    days = Array.from({ length: 6 }, (_, i) => addDays(today.value, i)),
    chips = days.map((x) => [x, Day(x) === 'Today' || Day(x) === 'Tomorrow' ? Day(x) : shortDate(x)] as [string, string]),
    found = rowAt(plan.value, k);

  const pick = () => {
    if (!isDate(d) || d < today.value) return;
    // a slot the student picks goes before a rule that forbids it
    const rl = rules
      .filter(
        (r) =>
          r.k !== 'with' &&
          !barredBy({ rl: [ruleText(r)] }, facts(d)) &&
          !(r.k === 'after' && time && mins(time) < mins(r.v)),
      )
      .map(ruleText);
    moveTo(
      { key: found?.r.key || k, kind, ref: [item.id], n: item.n, type: 'session', a: 0, b: 0 },
      d,
      time || null,
      { rl: rl.length ? rl : null },
    );
    done.value = true;
  };
  const value = mode.value === 'not' ? v || 'off' : v;
  const rule = (): Rule | null => (mode.value === 'slot' ? null : readRule(`${mode.value}:${value}`));
  const set = () => {
    const r = rule();
    if (!r) return;
    change([{ b: bucket(kind), id: item.id, f: withRule(item, r, facts) }], `Rule for ${item.n}: ${ruleWords(ruleText(r))}`);
    done.value = true;
  };
  const drop = (r: Rule) =>
    change([{ b: bucket(kind), id: item.id, f: { rl: withoutRule(item, r.k) } }], `Rule removed: ${item.n}`);
  const why = found && m ? whyMoved(planned.value, plan.value, { today: today.value, minute: minute.value, ms: 0 }, m) : null;

  return (
    <div class="stack">
      <div>
        <h3>{item.n}</h3>
        <p class="soft" role="status">
          {found
            ? `Planned for ${day(found.d)}, ${clock(found.r.a)}.`
            : rules.length
              ? 'No free study time keeps these rules. Change or remove one.'
              : 'Not planned in the next two weeks.'}
        </p>
      </div>
      {done.value && found && why && (
        <ul class="mv-why">
          {why.here.map((x) => (
            <li key={x.id}>
              <span>Why</span>
              <span>{sayHere(x)}</span>
            </li>
          ))}
        </ul>
      )}
      {rules.length > 0 && (
        <ul class="mv-rules">
          {rules.map((r) => (
            <li key={r.k}>
              <span>Rule: {ruleWords(ruleText(r))}</span>
              <Btn tight kind="bare" label={`Remove the rule: ${ruleWords(ruleText(r))}`} onClick={() => drop(r)}>
                Remove
              </Btn>
            </li>
          ))}
        </ul>
      )}
      <Chips
        label="What to change"
        options={[
          ['slot', 'Pick a slot'],
          ['after', 'Not before a time'],
          ['on', 'Keep on a day'],
          ['before', 'Before a date'],
          ['with', 'With a task'],
          ['not', 'Not on some days'],
        ]}
        value={mode.value}
        onPick={(x) => {
          mode.value = x as Mode;
          done.value = false;
          setV('');
        }}
      />
      {mode.value === 'slot' && (
        <>
          <Chips label="Which day" options={chips} value={d || null} onPick={setD} />
          <div class="two">
            <Field label="Or another day">
              <input class="in" type="date" min={today.value} value={d} onChange={(e) => setD(val(e))} />
            </Field>
            <Field label="Time (optional)">
              <input class="in" type="time" value={time} onChange={(e) => setTime(val(e))} />
            </Field>
          </div>
          <Btn kind="main" wide disabled={!d} onClick={pick}>
            Move it there
          </Btn>
        </>
      )}
      {mode.value === 'after' && (
        <Field label="Never start before">
          <input class="in" type="time" value={v} onInput={(e) => setV(val(e))} />
        </Field>
      )}
      {mode.value === 'on' && <Chips label="Keep it on" options={chips} value={v || null} onPick={setV} />}
      {(mode.value === 'on' || mode.value === 'before') && (
        <Field label={mode.value === 'on' ? 'Or another day' : 'On a day before'}>
          <input class="in" type="date" min={addDays(today.value, mode.value === 'on' ? 0 : 1)} value={v} onChange={(e) => setV(val(e))} />
        </Field>
      )}
      {mode.value === 'with' && (
        <Field label="The same day as, right after">
          <select class="in" value={v} onChange={(e) => setV(val(e))}>
            <option value="">Choose a task</option>
            {w.tasks
              .filter((t) => !t.d && t.id !== item.id && !t.rep?.length)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.n}
                </option>
              ))}
          </select>
        </Field>
      )}
      {mode.value === 'not' && (
        <Chips
          label="Never on"
          options={[
            ['off', 'Days off'],
            ['class', 'Class days'],
            ['exam', 'Exam days'],
          ]}
          value={value}
          onPick={setV}
        />
      )}
      {mode.value !== 'slot' && (
        <>
          <Btn kind="main" wide disabled={!rule()} onClick={set}>
            Set the rule
          </Btn>
          <p class="soft">It stays with the task, whenever the plan is made again.</p>
        </>
      )}
    </div>
  );
}
