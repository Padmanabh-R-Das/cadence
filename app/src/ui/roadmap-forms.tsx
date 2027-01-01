// The sheets of the Roadmap: adding and changing a goal, a milestone, a phase, a ladder and what belongs to them.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { listRepo } from '../data/github';
import { loadTracks, parts, run, tracks } from '../data/parts';
import { codeforces } from '../data/ratings';
import { years } from '../data/road';
import { change, newId, today, world } from '../data/store';
import { addDays, dayName, gap, isDate, long, near, shortDate, weekday } from '../model/dates';
import { isCode } from '../model/parts/codecheck';
import {
  addMarks,
  answerEvent,
  courseStart,
  lateTask,
  mileProblem,
  orderRows,
  orderRungs,
  papersOf,
  readMarksOf,
  removeGoal,
  removeLadder,
  removePhase,
  removeRow,
  saveGoal,
  saveHabit,
  saveLadder,
  saveMarks,
  saveMile,
  savePhase,
  saveRung,
  setCourseStart,
  stepTask,
  stopHabit,
  typeValue,
  valueOf,
  type LadderView,
  type MileForm as MileData,
  type RungView,
} from '../model/parts/roadmap';
import type { Act } from '../model/parts/shared';
import type { Goal, Ladder, Mile, Phase, Rung, Source } from '../model/parts/types';
import type { Task } from '../model/types';
import { DayPick } from './forms';
import { Btn, Chips, closeSheet, Field, Icon, openSheet, say, sheets, val } from './kit';
import { back, dayWord, go } from './roadmap-bits';
import { canFinish } from '../model/parts/sort';
import { FinBox } from './roadmap-sort';

/** Saves, closes, and says what is wrong when nothing could be saved. */
function keep(a: Act, wrong = 'Something is missing.') {
  if (!a.changes.length) return say(wrong);
  closeSheet();
  run(a);
}
const Form = ({ save, children, ok = 'Save' }: { save: () => void; children: ComponentChildren; ok?: string }) => (
  <form
    class="stack"
    onSubmit={(e) => {
      e.preventDefault();
      save();
    }}
  >
    {children}
    <Btn kind="main" type="submit" wide>
      {ok}
    </Btn>
  </form>
);
const Text = ({
  label,
  value,
  set,
  hint,
  max = 90,
  example,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  hint?: string;
  max?: number;
  example?: string;
}) => (
  <Field label={label} hint={hint}>
    <input
      class="in"
      value={value}
      maxLength={max}
      placeholder={example}
      autocomplete="off"
      onInput={(e) => set(val(e))}
    />
  </Field>
);
const Lines = ({
  label,
  value,
  set,
  hint,
  example,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  hint?: string;
  example?: string;
}) => (
  <Field label={label} hint={hint}>
    <textarea class="in short" value={value} maxLength={280} placeholder={example} onInput={(e) => set(val(e))} />
  </Field>
);
const Day = ({
  label,
  value,
  set,
  hint,
  min,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  hint?: string;
  min?: string;
}) => (
  <Field label={label} hint={hint}>
    <input class="in" type="date" value={value} min={min} onChange={(e) => set(val(e))} />
  </Field>
);
const num = (x: string) => (x.trim() === '' ? NaN : Number(x.replace(',', '.')));

// ── goals ────────────────────────────────────────────────────────────────
export const openGoal = (g: Goal | null = null) =>
  openSheet(g ? 'Change this goal' : 'A long goal', () => <GoalForm g={g} />);
function GoalForm({ g }: { g: Goal | null }) {
  const [n, setN] = useState(g?.n || ''),
    [by, setBy] = useState(g?.by || ''),
    [all, setAll] = useState(false);
  const own = g ? parts.value.miles.filter((m) => m.g === g.id).length : 0;
  const save = () => {
    const id = g?.id || newId('g'),
      a = saveGoal(
        id,
        n,
        by || null,
        g ? Number(g.o) || 0 : Math.max(-1, ...parts.value.goals.map((x) => x.o || 0)) + 1,
      );
    if (by && !g && by <= today.value) return say('Choose a day after today.');
    keep(a, 'Give the goal a name.');
    if (!g && a.changes.length) go('goal', id);
  };
  return (
    <>
      <Form save={save} ok={g ? 'Save' : 'Put it on the road'}>
        {!g && (
          <p class="soft">Something large that takes months or years. Its dated steps, called milestones, come next.</p>
        )}
        <Text
          label="What do you want to reach?"
          value={n}
          set={setN}
          max={100}
          example="An internship before my final year"
        />
        <Day
          label="By (you can leave it empty)"
          value={by}
          set={setBy}
          hint="With a day it stands on the road, and Cadence can say what it needs."
        />
      </Form>
      {g && (
        <div class="stack tight road-remove">
          {own > 0 && (
            <label class="road-check">
              <input type="checkbox" checked={all} onChange={() => setAll(!all)} />
              <span>Remove its milestones too. Otherwise they stay, on their own.</span>
            </label>
          )}
          <Btn
            kind="warn"
            wide
            onClick={() => {
              closeSheet();
              back();
              run(removeGoal(g, parts.value, all));
            }}
          >
            Remove this goal
          </Btn>
        </div>
      )}
    </>
  );
}

// ── milestones ───────────────────────────────────────────────────────────
const KINDS: [Source, string][] = [
  ['yes', 'Reached or not'],
  ['typed', 'A number I type'],
  ['practice', 'Problems solved alone'],
  ['marks', 'My marks'],
  ['push', 'Code I push'],
];
const KIND_SAYS: Record<Source, string> = {
  yes: 'For a step without a number, such as "Resume read by two seniors". You say when it is reached.',
  typed: 'For a rating, applications, tests, users. You type where you are, whenever it changes.',
  practice: 'Counts by itself from your answers in Practice. Only what you solved alone counts.',
  marks: 'The average of your marks in percent, from the exams whose marks you typed.',
  push: 'The files of code in your public GitHub repository. Cadence reads the list when you ask, never its content.',
};
export const openMile = (m: Mile | null = null, goal: string | null = null) =>
  openSheet(m ? 'Change this milestone' : 'A milestone', () => <MileForm m={m} goal={goal} />);
function MileForm({ m, goal }: { m: Mile | null; goal: string | null }) {
  const [x, set] = useState<MileData>({
      n: m?.n || '',
      src: m?.src || 'yes',
      to: m && m.src !== 'yes' ? m.to : NaN,
      by: m?.by || '',
      g: m ? m.g || null : goal,
      ref: m?.ref || null,
      un: m?.un || null,
      v: typeof m?.v === 'number' ? m.v : null,
      pre: m?.pre || null,
    }),
    [to, setTo] = useState(m && m.src !== 'yes' ? String(m.to) : ''),
    [v, setV] = useState(typeof m?.v === 'number' ? String(m.v) : ''),
    [pre, setPre] = useState(m?.pre ? String(m.pre) : ''),
    put = (f: Partial<MileData>) => set({ ...x, ...f });
  useEffect(() => void loadTracks().catch(() => {}), []);
  const p = parts.value;
  const save = () => {
    const f: MileData = {
        ...x,
        to: x.src === 'yes' ? 1 : num(to),
        v: x.src === 'typed' && Number.isFinite(num(v)) ? num(v) : null,
        pre: Number.isFinite(num(pre)) ? Math.max(0, Math.round(num(pre))) : null,
      },
      wrong = mileProblem(f, m && m.by === f.by ? addDays(f.by, -1) : today.value);
    if (wrong) return say(wrong);
    const id = m?.id || newId('m'),
      now = valueOf(
        {
          ...(m || {}),
          k: 'mile',
          id,
          n: f.n,
          src: f.src,
          to: f.to,
          by: f.by,
          from: today.value,
          ref: f.ref,
          pre: f.pre,
        } as Mile,
        world.value,
        p,
        tracks.value,
        today.value,
      );
    keep(saveMile(f, id, m, now, today.value), 'Nothing was changed.');
    if (!m) go('mile', id);
  };
  return (
    <>
      <Form save={save} ok={m ? 'Save' : 'Put it on the road'}>
        <Text
          label="What will be true on that day?"
          value={x.n}
          set={(n) => put({ n })}
          example={
            x.src === 'yes'
              ? 'First change accepted in open source'
              : x.src === 'practice'
                ? '150 problems solved alone'
                : 'Codeforces rating 1200'
          }
        />
        <div class="field">
          <span>How is it known?</span>
          <Chips label="How is it known" options={KINDS} value={x.src} onPick={(src) => put({ src, ref: null })} />
          <small class="soft">{KIND_SAYS[x.src]}</small>
        </div>
        {x.src === 'practice' && (
          <Field label="Which problems count">
            <select class="in" value={x.ref || ''} onChange={(e) => put({ ref: val(e) || null })}>
              <option value="">All that I solve alone</option>
              {tracks.value.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.n}
                </option>
              ))}
            </select>
          </Field>
        )}
        {x.src === 'marks' && (
          <Field label="Which subject">
            <select class="in" value={x.ref || ''} onChange={(e) => put({ ref: val(e) || null })}>
              <option value="">All my subjects</option>
              {world.value.subs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.n}
                </option>
              ))}
            </select>
          </Field>
        )}
        {x.src !== 'yes' && (
          <div class="two">
            <Field label={x.src === 'marks' ? 'Percent to reach' : 'Number to reach'}>
              <input class="in" inputMode="decimal" value={to} maxLength={8} onInput={(e) => setTo(val(e))} />
            </Field>
            {x.src === 'typed' && (
              <Field label="Where you are now">
                <input class="in" inputMode="decimal" value={v} maxLength={8} onInput={(e) => setV(val(e))} />
              </Field>
            )}
            {x.src === 'practice' && (
              <Field label="Solved before Cadence">
                <input
                  class="in"
                  inputMode="numeric"
                  value={pre}
                  maxLength={5}
                  placeholder="0"
                  onInput={(e) => setPre(val(e))}
                />
              </Field>
            )}
          </div>
        )}
        {x.src === 'typed' && (
          <Text
            label="What is counted (you can leave it empty)"
            value={x.un || ''}
            set={(un) => put({ un })}
            max={20}
            example="rating, applications, tests"
          />
        )}
        <Day label="By" value={x.by} set={(by) => put({ by })} min={today.value} />
        {p.goals.length > 0 && (
          <Field label="It belongs to">
            <select class="in" value={x.g || ''} onChange={(e) => put({ g: val(e) || null })}>
              <option value="">No goal, it stands alone</option>
              {p.goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.n}
                </option>
              ))}
            </select>
          </Field>
        )}
      </Form>
      {m && (
        <div class="road-remove">
          <Btn
            kind="warn"
            wide
            onClick={() => {
              closeSheet();
              back();
              run(removeRow(m));
            }}
          >
            Remove this milestone
          </Btn>
        </div>
      )}
    </>
  );
}

// ── a step becomes a task ────────────────────────────────────────────────
const MINUTES: [number, string][] = [
  [30, '30 min'],
  [45, '45 min'],
  [60, '1 h'],
  [90, '1 h 30 min'],
];
export const openStep = (from: string, n: string, m = 45) =>
  openSheet('Put it into a day', () => <StepForm from={from} n0={n} m0={m} />);
function StepForm({ from, n0, m0 }: { from: string; n0: string; m0: number }) {
  const t = today.value,
    [n, setN] = useState(n0),
    [m, setM] = useState(m0),
    [d, setD] = useState(t),
    can = canFinish(from, parts.value),
    // the only task of a yes-or-no step finishes it, unless the student says otherwise. A ladder step has its own test.
    [fin, setFin] = useState(() => parts.value.miles.some((x) => x.id === from && x.src === 'yes') && !world.value.tasks.some((x) => x.way === from)),
    sat = addDays(t, (6 - weekday(t) + 7) % 7 || 7);
  const days: [string, string][] = [
    [t, 'Today'],
    [addDays(t, 1), 'Tomorrow'],
    [addDays(t, 2), dayName(addDays(t, 2))],
    ...(sat > addDays(t, 2) ? ([[sat, 'Saturday']] as [string, string][]) : []),
  ];
  const phase = parts.value.phases.find((p) => p.a <= d && p.b >= d)?.id || null;
  return (
    <Form
      save={() => keep(stepTask(newId('k'), { n, m, d, from, phase, fin: can && fin }, t), 'Give it a name, and a day from today on.')}
      ok={isDate(d) ? `Plan it for ${near(d, t)}` : 'Plan it'}
    >
      <p class="soft">It becomes a normal task. Today plans it on that day, with the time it needs.</p>
      <Text
        label="What exactly will you do?"
        value={n}
        set={setN}
        max={140}
        hint="Small enough to finish in one sitting."
      />
      {can && <FinBox on={fin} set={setFin} />}
      <div class="field">
        <span>On which day</span>
        <Chips label="On which day" options={days} value={d} onPick={setD} />
        <input
          class="in"
          type="date"
          aria-label="Another day"
          min={t}
          value={d}
          onChange={(e) => isDate(val(e)) && setD(val(e))}
        />
      </div>
      <div class="field">
        <span>How long</span>
        <Chips
          label="How long"
          options={MINUTES.some(([x]) => x === m) ? MINUTES : [...MINUTES, [m, long(m)]]}
          value={m}
          onPick={setM}
        />
      </div>
    </Form>
  );
}

// ── phases and what is inside ────────────────────────────────────────────
export const openPhase = (p: Phase | null = null) =>
  openSheet(p ? 'Change this phase' : 'A phase', () => <PhaseForm p={p} />);
function PhaseForm({ p }: { p: Phase | null }) {
  const [n, setN] = useState(p?.n || ''),
    [a, setA] = useState(p?.a || today.value),
    [b, setB] = useState(p?.b || addDays(today.value, 90)),
    [aim, setAim] = useState(p?.aim || ''),
    [end, setEnd] = useState(p?.end || '');
  const save = () => {
    if (isDate(a) && isDate(b) && b < a) return say('The last day comes before the first.');
    const id = p?.id || newId('f'),
      act = savePhase(id, { n, a, b, aim, end });
    keep(act, 'Give it a name and both days.');
    if (!p && act.changes.length) go('phase', id);
  };
  return (
    <>
      <Form save={save} ok={p ? 'Save' : 'Put it on the road'}>
        {!p && (
          <p class="soft">
            A stretch of weeks with one aim. Its habits, tasks and events stand on its page, and Today plans them.
          </p>
        )}
        <Text label="Name" value={n} set={setN} max={60} example="Trees and graphs" />
        <div class="two">
          <Day label="First day" value={a} set={setA} />
          <Day label="Last day" value={b} set={setB} min={a} />
        </div>
        <Lines label="Its one aim" value={aim} set={setAim} example="Write every tree problem alone" />
        <Lines
          label="What you can do at its end"
          value={end}
          set={setEnd}
          example="A new tree problem no longer needs a video first"
        />
      </Form>
      {p && (
        <div class="stack tight road-remove">
          <small class="soft">Its tasks and events stay in your plan.</small>
          <Btn
            kind="warn"
            wide
            onClick={() => {
              closeSheet();
              back();
              run(removePhase(p, world.value));
            }}
          >
            Remove this phase
          </Btn>
        </div>
      )}
    </>
  );
}
export const openHabit = (p: Phase, t: Task | null = null) =>
  openSheet(t ? 'Change this habit' : 'A habit', () => <HabitForm p={p} t={t} />);
function HabitForm({ p, t }: { p: Phase; t: Task | null }) {
  const [n, setN] = useState(t?.n || ''),
    [days, setDays] = useState<number[]>(t?.rep || [1, 3, 5]),
    [m, setM] = useState(t?.m || 30),
    ended = !!t?.until && t.until < today.value;
  const lens: [number, string][] = [
    [20, '20 min'],
    [30, '30 min'],
    [45, '45 min'],
    [60, '1 h'],
    [90, '1 h 30 min'],
  ];
  return (
    <>
      <Form
        save={() => keep(saveHabit(t?.id || newId('k'), p, { n, days, m }), 'Give it a name and at least one day.')}
      >
        <p class="soft">Something small that repeats every week during {p.n}. Today finds the time for it.</p>
        <Text label="What" value={n} set={setN} max={140} example="One old problem from a blank file" />
        <div class="field">
          <span>On which days</span>
          <DayPick value={days} onPick={setDays} />
        </div>
        <div class="field">
          <span>How long each time</span>
          <Chips
            label="How long each time"
            options={lens.some(([x]) => x === m) ? lens : [...lens, [m, long(m)]]}
            value={m}
            onPick={setM}
          />
        </div>
      </Form>
      {t && !ended && (
        <div class="stack tight road-remove">
          <small class="soft">What you did stays in your log.</small>
          <Btn kind="warn" wide onClick={() => keep(stopHabit(t, today.value))}>
            Stop this habit from today
          </Btn>
        </div>
      )}
    </>
  );
}
export const openPhaseTask = (p: Phase) => openSheet('A task of this phase', () => <PhaseTask p={p} />);
function PhaseTask({ p }: { p: Phase }) {
  const [n, setN] = useState(''),
    [due, setDue] = useState(''),
    [m, setM] = useState(45);
  const save = () => {
    if (n.trim().length < 2) return say('Give it a name.');
    if (due && due < today.value) return say('Choose a day from today on.');
    closeSheet();
    change(
      [
        {
          b: 'tasks',
          id: newId('k'),
          f: { k: 'task', n: n.trim(), m, due: due || null, from: p.a > today.value ? p.a : null, ph: p.id },
        },
      ],
      `Added ${n.trim()}`,
    );
  };
  return (
    <Form save={save} ok="Add it">
      <Text label="What" value={n} set={setN} max={140} example="Write the project's first page" />
      <Day
        label="Due (you can leave it empty)"
        value={due}
        set={setDue}
        min={today.value}
        hint="Without a day, Today plans it when there is room."
      />
      <div class="field">
        <span>How long</span>
        <Chips label="How long" options={MINUTES} value={m} onPick={setM} />
      </div>
    </Form>
  );
}
export const openEvent = (p: Phase | null = null) => openSheet('An event or a contest', () => <EventForm p={p} />);
function EventForm({ p }: { p: Phase | null }) {
  const [k, setK] = useState('event'),
    [n, setN] = useState(''),
    [d, setD] = useState(''),
    [url, setUrl] = useState('');
  const save = () => {
    if (n.trim().length < 2) return say('Give it a name.');
    if (!isDate(d)) return say('Choose its day.');
    const link = url.trim();
    if (link && !/^https:\/\/\S+$/.test(link)) return say('A link begins with https://');
    closeSheet();
    change(
      [
        {
          b: 'events',
          id: newId('e'),
          f: {
            k,
            n: n.trim(),
            d,
            s: null,
            a: null,
            b: null,
            url: link || null,
            ph: p && (d < p.a || d > p.b) ? p.id : null,
          },
        },
      ],
      `Added ${n.trim()}, ${near(d, today.value)}`,
    );
  };
  return (
    <Form save={save} ok="Put it on the road">
      <Chips
        label="Kind"
        options={[
          ['event', 'Event'],
          ['contest', 'Contest'],
        ]}
        value={k}
        onPick={setK}
      />
      <Text label="Name" value={n} set={setN} example="Hackathon at a nearby college" />
      <Day
        label="Day"
        value={d}
        set={setD}
        hint="When it is over, Cadence asks once: did you go, and what came of it?"
      />
      <Text label="Link (you can leave it empty)" value={url} set={setUrl} max={300} example="https://" />
    </Form>
  );
}
export const openAnswer = (e: { id: string; n: string; came?: string }, went = true) =>
  openSheet(e.n, () => <Answer e={e} went0={went} />);
function Answer({ e, went0 }: { e: { id: string; n: string; came?: string }; went0: boolean }) {
  const [went, setWent] = useState(went0),
    [came, setCame] = useState(e.came || '');
  return (
    <Form save={() => keep(answerEvent(e, went, went ? came : ''))}>
      <Chips
        label="Did you go"
        options={[
          ['yes', 'I went'],
          ['no', 'Not this time'],
        ]}
        value={went ? 'yes' : 'no'}
        onPick={(v) => setWent(v === 'yes')}
      />
      {went ? (
        <Lines
          label="What came of it?"
          value={came}
          set={setCame}
          example="Third place, and met a senior who builds compilers"
          hint="A place, a name, one thing you learnt. Results on Today keeps it."
        />
      ) : (
        <p class="soft">That is fine. It will not be asked again.</p>
      )}
    </Form>
  );
}
export const openLate = (t: Task) => openSheet('Its day has passed', () => <Late t={t} />);
function Late({ t }: { t: Task }) {
  const [d, setD] = useState(addDays(today.value, 3)),
    ways = lateTask(t, today.value),
    of = (id: string) => ways.find((w) => w.id === id)!;
  return (
    <div class="stack">
      <p>
        <b>{t.n}</b>
        <br />
        <span class="soft">It was due on {shortDate(t.due!)}. All three ways are fine.</span>
      </p>
      <Btn kind="main" wide onClick={() => keep(of('today').do())}>
        Do it today
      </Btn>
      <div class="say stack tight">
        <Day label="Give it a new day" value={d} set={setD} min={today.value} />
        <Btn wide onClick={() => keep(of('day').do(d), 'Choose a day from today on.')}>
          Due {isDate(d) ? near(d, today.value) : 'then'}
        </Btn>
      </div>
      <Btn wide onClick={() => keep(of('go').do())}>
        Let it go
      </Btn>
    </div>
  );
}

// ── ladders ──────────────────────────────────────────────────────────────
export const openLadder = (l: Ladder | null = null) =>
  openSheet(l ? 'Change this ladder' : 'A ladder', () => <LadderForm l={l} />);
function LadderForm({ l }: { l: Ladder | null }) {
  const [n, setN] = useState(l?.n || ''),
    [why, setWhy] = useState(l?.why || ''),
    [steps, setSteps] = useState('');
  const save = () => {
    const id = l?.id || newId('l'),
      a = saveLadder(
        id,
        n,
        why,
        l ? Number(l.o) || 0 : Math.max(-1, ...parts.value.ladders.map((x) => Number(x.o) || 0)) + 1,
      );
    if (a.changes.length && !l)
      steps
        .split('\n')
        .map((x) => x.replace(/^[\s\-*•\d.)]+/, '').trim())
        .filter((x) => x.length > 1)
        .slice(0, 40)
        .forEach((x, i) => a.changes.push(...saveRung(newId('r'), id, { n: x }, i).changes));
    keep(a, 'Give it a name.');
    if (!l && a.changes.length) go('ladder', id);
  };
  return (
    <>
      <Form save={save} ok={l ? 'Save' : 'Put it on the road'}>
        {!l && (
          <p class="soft">
            Steps that follow each other, in your own time. Each has one thing that closes it: its test.
          </p>
        )}
        <Text label="Name" value={n} set={setN} max={60} example="From the first contest to a rating" />
        <Lines label="Why (you can leave it empty)" value={why} set={setWhy} />
        {!l && (
          <Field
            label="Its steps, one on each line"
            hint="Paste them if you have them. You can add tests and days later."
          >
            <textarea
              class="in"
              value={steps}
              maxLength={3000}
              placeholder={'The first round\nOne problem in every round\nA rating of 1000'}
              onInput={(e) => setSteps(val(e))}
            />
          </Field>
        )}
      </Form>
      {l && (
        <div class="road-remove">
          <Btn
            kind="warn"
            wide
            onClick={() => {
              closeSheet();
              back();
              run(removeLadder(l, parts.value));
            }}
          >
            Remove this ladder and its steps
          </Btn>
        </div>
      )}
    </>
  );
}
export const openRung = (ladder: string, r: RungView | null = null) =>
  openSheet(r ? 'Change this step' : 'A step', () => <RungForm ladder={ladder} r={r} />);
function RungForm({ ladder, r }: { ladder: string; r: RungView | null }) {
  const own = parts.value.rungs.filter((x) => x.l === ladder),
    old = own.find((x) => x.id === r?.id),
    [n, setN] = useState(r?.n || ''),
    [does, setDoes] = useState(r?.act || ''),
    [cl, setCl] = useState(r?.closes || ''),
    [by, setBy] = useState(r?.by || ''),
    [url, setUrl] = useState(r?.url || '');
  const save = () => {
    if (url.trim() && !/^https:\/\/\S+$/.test(url.trim())) return say('A link begins with https://');
    keep(
      saveRung(
        r?.id || newId('r'),
        ladder,
        { n, act: does, cl, by, url: url.trim() },
        old ? Number(old.o) || 0 : Math.max(-1, ...own.map((x) => Number(x.o) || 0)) + 1,
      ),
      'Give it a name.',
    );
  };
  return (
    <>
      <Form save={save}>
        <Text label="Step" value={n} set={setN} example="Two problems in every round" />
        <Lines label="What to do next" value={does} set={setDoes} />
        <Lines
          label="Its test: what closes it"
          value={cl}
          set={setCl}
          example="Two problems solved in each of three rounds"
        />
        <div class="two">
          <Day label="By (optional)" value={by} set={setBy} />
          <Text label="Link (optional)" value={url} set={setUrl} max={300} example="https://" />
        </div>
      </Form>
      {r && (
        <div class="road-remove">
          <Btn kind="warn" wide onClick={() => keep(removeRow(r))}>
            Remove this step
          </Btn>
        </div>
      )}
    </>
  );
}

// ── the order ────────────────────────────────────────────────────────────
type Row = { id: string; n: string };
/** Changes an order with two buttons, so that it works with a finger, a mouse and a keyboard alike. */
const Sorter = ({ l, move, label }: { l: Row[]; move: (ids: string[]) => void; label: string }) => (
  <ol class="road-order" aria-label={label}>
    {l.map((x, i) => (
      <li key={x.id}>
        <span class="grow">{x.n}</span>
        {([-1, 1] as const).map((d) => (
          <button
            type="button"
            class="icon"
            key={d}
            disabled={!l[i + d]}
            aria-label={`${x.n}: ${d < 0 ? 'up' : 'down'}`}
            onClick={() => {
              const ids = l.map((y) => y.id);
              [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
              move(ids);
            }}
          >
            <Icon n={d < 0 ? 'up' : 'down'} size={20} />
          </button>
        ))}
      </li>
    ))}
  </ol>
);
export const openOrder = () => openSheet('Change the order', () => <Order />);
function Order() {
  const p = parts.value;
  return (
    <div class="stack">
      <p class="soft">The first goal is your main one. It stands under the title of the road.</p>
      {p.goals.length > 0 && (
        <div class="field">
          <span>Goals</span>
          <Sorter l={p.goals} label="Goals" move={(ids) => run(orderRows(p.goals, ids))} />
        </div>
      )}
      {p.ladders.length > 0 && (
        <div class="field">
          <span>Ladders</span>
          <Sorter l={p.ladders as Row[]} label="Ladders" move={(ids) => run(orderRows(p.ladders, ids))} />
        </div>
      )}
      <Btn kind="main" wide onClick={() => closeSheet()}>
        Finished
      </Btn>
    </div>
  );
}
export const openRungOrder = (l: LadderView) => openSheet('Change the order', () => <RungOrder id={l.id} />);
function RungOrder({ id }: { id: string }) {
  const own = parts.value.rungs.filter((r: Rung) => r.l === id);
  return (
    <div class="stack">
      <Sorter l={own} label="Steps" move={(ids) => run(orderRungs(parts.value.rungs, ids))} />
      <Btn kind="main" wide onClick={() => closeSheet()}>
        Finished
      </Btn>
    </div>
  );
}

// ── the course itself ────────────────────────────────────────────────────
export const openCourse = () => openSheet('Your course', () => <Course />);
function Course() {
  const s = courseStart(world.value),
    [d, setD] = useState(s?.d || ''),
    [n, setN] = useState(years.value);
  return (
    <Form
      save={() => {
        if (!isDate(d) || d > addDays(today.value, 366)) return say('Choose the day your course began.');
        keep(setCourseStart(d, n));
      }}
    >
      <p class="soft">
        The road runs from the first day of your course to graduation.{' '}
        {s?.guessed ? 'Cadence worked the first day out from your semester. Correct it here.' : ''}
      </p>
      <Day label="The first day of your course" value={d} set={setD} hint="About right is enough." />
      <div class="field">
        <span>How many years it has</span>
        <Chips
          label="How many years it has"
          options={[2, 3, 4, 5, 6].map((x) => [x, String(x)])}
          value={n}
          onPick={setN}
        />
      </div>
    </Form>
  );
}

// ── the number of a milestone ────────────────────────────────────────────
/** Typing where you are, or reading it from outside. Stands on the milestone's own page. */
export function NowField({ m, have }: { m: Mile; have: number | null }) {
  const [v, set] = useState(''),
    [busy, wait] = useState(false),
    [name, setName] = useState(m.ref?.startsWith('cf:') ? m.ref.slice(3) : ''),
    [repo, setRepo] = useState(parts.value.repo?.n || ''),
    cf =
      m.src === 'typed' &&
      /rating/i.test(m.un || '') &&
      (/codeforces/i.test(m.n) || m.ref?.startsWith('cf:') || !/leetcode|codechef/i.test(m.n)),
    save = () => {
      const x = num(v);
      if (!Number.isFinite(x) || x < 0) return say('Type a number.');
      run(typeValue(m, x, today.value));
      set('');
    };
  const readCf = async () => {
    wait(true);
    const r = await codeforces(name, (u, o) => fetch(u, o));
    wait(false);
    if (!r.ok) return say(r.say);
    const a = typeValue(m, r.rating, today.value);
    a.changes[0].f.ref = `cf:${r.handle}`;
    run({ ...a, say: `Codeforces says ${r.rating}` });
  };
  const readRepo = async () => {
    wait(true);
    const r = await listRepo(repo, null, (u, o) => fetch(u, o), Date.now());
    wait(false);
    if (!r.ok) return say(r.say);
    const n = r.files.filter((f) => isCode(f.path)).length,
      a = typeValue(m, n, today.value);
    a.changes[0].f.ref = repo.trim().slice(0, 140);
    run({ ...a, say: `${n} files of code in your repository` });
  };
  if (m.src === 'push')
    return (
      <form
        class="road-now"
        onSubmit={(e) => {
          e.preventDefault();
          void readRepo();
        }}
      >
        <label for="road-repo">Your public repository</label>
        <span class="row keep">
          <input
            id="road-repo"
            class="in"
            value={repo || m.ref || ''}
            placeholder="name/repository"
            autocomplete="off"
            onInput={(e) => setRepo(val(e))}
          />
          <Btn type="submit" tight disabled={busy || !(repo || m.ref)}>
            {busy ? 'Reading…' : 'Read it now'}
          </Btn>
        </span>
      </form>
    );
  return (
    <>
      <form
        class="road-now"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label for="road-have">{have == null ? 'Where are you now?' : 'Where are you now, if it changed?'}</label>
        <span class="row keep">
          <input
            id="road-have"
            class="in"
            inputMode="decimal"
            value={v}
            maxLength={8}
            placeholder={have == null ? 'A number' : String(have)}
            onInput={(e) => set(val(e))}
          />
          {have != null && m.src === 'typed' && !/rating|cgpa|%|rank/i.test(m.un || '') && Number.isInteger(have) && (
            <Btn tight onClick={() => run(typeValue(m, have + 1, today.value))}>
              One more
            </Btn>
          )}
          <Btn type="submit" tight disabled={!v.trim()}>
            Save
          </Btn>
        </span>
      </form>
      {cf && (
        <form
          class="road-now"
          onSubmit={(e) => {
            e.preventDefault();
            void readCf();
          }}
        >
          <label for="road-cf">Or read it from your Codeforces profile</label>
          <span class="row keep">
            <input
              id="road-cf"
              class="in"
              value={name}
              placeholder="Your handle"
              autocomplete="off"
              onInput={(e) => setName(val(e))}
            />
            <Btn type="submit" tight disabled={busy || !name.trim()}>
              {busy ? 'Reading…' : 'Read it'}
            </Btn>
          </span>
        </form>
      )}
    </>
  );
}
/** Marks, exam by exam: the past ones Cadence knows, and room for one it doesn't. */
export const openMarks = (s: string | null) => openSheet('Your marks', () => <Marks s={s} />);
function Marks({ s }: { s: string | null }) {
  const w = world.value,
    t = today.value,
    known = papersOf(w, s),
    open = w.dated.filter((e) => e.k === 'exam' && (!s || e.s === s) && e.d <= t && !readMarksOf(e.mk)).reverse();
  const [n, setN] = useState(''),
    [mk, setMk] = useState(''),
    [d, setD] = useState(''),
    [sub, setSub] = useState(s || '');
  return (
    <div class="stack">
      <p class="soft">Type them like 34/50. The milestone takes the average of all your exams in percent.</p>
      {open.map((e) => (
        <MarksRow key={e.id} e={e} />
      ))}
      {known.length > 0 && (
        <ul class="facts">
          {known.map((p) => (
            <li key={p.id + p.d}>
              <span class="k">{dayWord(p.d)}</span>
              <span class="t">
                <b>{p.n}</b>
                <small>
                  {p.got} of {p.of}
                  {p.from === 'paper' ? ', a practice paper' : ''}
                </small>
              </span>
              {p.from === 'exam' && (
                <Btn
                  tight
                  onClick={() =>
                    run(
                      w.dated.find((e) => e.id === p.id)?.k === 'paper'
                        ? { changes: [{ b: 'events', id: p.id, f: { del: 1 } }], say: `Removed ${p.n}` }
                        : saveMarks(p, ''),
                    )
                  }
                >
                  Remove
                </Btn>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        class="say stack tight"
        onSubmit={(e) => {
          e.preventDefault();
          if (gap(t, d) > 0) return say('Choose a day until today.');
          const a = addMarks(newId('e'), sub || null, n, d, mk);
          if (!a.changes.length) return say('Write the exam, its day, and the marks like 34/50.');
          run(a);
          setN('');
          setMk('');
        }}
      >
        <b>An exam from before</b>
        <Text label="Which exam" value={n} set={setN} example="Mid-sem, last semester" />
        {!s && w.subs.length > 0 && (
          <Field label="Subject">
            <select class="in" value={sub} onChange={(e) => setSub(val(e))}>
              <option value="">Another one</option>
              {w.subs.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.n}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div class="two">
          <Day label="Day" value={d} set={setD} />
          <Text label="Marks" value={mk} set={setMk} max={12} example="34/50" />
        </div>
        <Btn type="submit" wide>
          Add these marks
        </Btn>
      </form>
    </div>
  );
}
function MarksRow({ e }: { e: { id: string; n: string; d: string } }) {
  const [v, set] = useState('');
  return (
    <form
      class="road-now"
      onSubmit={(x) => {
        x.preventDefault();
        if (!run(saveMarks(e, v))) say('Write them like 34/50.');
      }}
    >
      <label for={`mk-${e.id}`}>
        {e.n}, {dayWord(e.d)}
      </label>
      <span class="row keep">
        <input id={`mk-${e.id}`} class="in" value={v} placeholder="34/50" maxLength={12} onInput={(x) => set(val(x))} />
        <Btn type="submit" tight disabled={!v.trim()}>
          Save
        </Btn>
      </span>
    </form>
  );
}

// ── adding ───────────────────────────────────────────────────────────────
export const openAddRoad = () =>
  openSheet('Add to your road', () => (
    <ul class="menu">
      {(
        [
          ['A long goal', 'Where it should lead, such as an internship or GATE', () => openGoal()],
          ['A milestone', 'One dated step, with a number or a yes', () => openMile()],
          ['A phase', 'Some weeks with one aim and its habits', () => openPhase()],
          ['A ladder', 'Steps that follow each other, each with its test', () => openLadder()],
          ['An event or a contest', 'A day on the road, and what came of it', () => openEvent()],
          ['A ready road, or my own plan', 'Seven aims, your year, or lines you paste', () => go('start')],
        ] as [string, string, () => void][]
      ).map(([n, s, f]) => (
        <li key={n}>
          <button
            type="button"
            onClick={() => {
              const before = sheets.value.length;
              f();
              // the next sheet takes the place of this one
              if (sheets.value.length > before) sheets.value = sheets.value.slice(-1);
              else closeSheet(true);
            }}
          >
            <span>
              {n}
              <small>{s}</small>
            </span>
            <Icon n="on" size={18} />
          </button>
        </li>
      ))}
    </ul>
  ));
