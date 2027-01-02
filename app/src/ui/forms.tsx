// Editing one thing: a task, an exam or event, and the "add anything" line.
import { signal } from '@preact/signals';
import { addParsed, removeItem, saveDated, saveTask, setMe } from '../data/actions';
import { plan } from '../data/plan';
import { today, world } from '../data/store';
import { addDays, isDate, long, mins, near, shortDate } from '../model/dates';
import { isJunk, parse, type AddKind, type Parsed } from '../model/parse';
import type { Dated, Flat, Task } from '../model/types';
import { Btn, Chips, closeSheet, Field, openSheet, say, val } from './kit';
import { PartOf } from './roadmap-sort';

const DAYS: [number, string][] = [
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
  [0, 'Sun'],
];
export const DayPick = ({ value, onPick }: { value: number[]; onPick: (v: number[]) => void }) => (
  <Chips
    label="Days"
    options={DAYS}
    value={value}
    onPick={(d) => onPick(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort())}
  />
);
const LENGTHS: [number, string][] = [
  [20, '20 min'],
  [45, '45 min'],
  [90, '1 h 30 min'],
  [180, '3 h'],
];
const SubjectPick = ({ value, onPick }: { value: string | null; onPick: (v: string | null) => void }) =>
  world.value.subs.length ? (
    <Chips
      label="Subject"
      options={world.value.subs.map((s) => [s.id, s.sh.length > 1 ? s.sh : s.n])}
      value={value}
      onPick={(v) => onPick(v === value ? null : v)}
    />
  ) : null;

export function openTask(t: Task) {
  draft.value = { ...t };
  openSheet('Task', () => <TaskForm t={t} />);
}
const draft = signal<Record<string, Flat>>({});
const put = (f: Record<string, Flat>) => {
  draft.value = { ...draft.value, ...f };
};
function TaskForm({ t }: { t: Task }) {
  const d = draft.value,
    n = String(d.n || ''),
    m = Number(d.m);
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (isJunk(n)) return say('Give it a real name.');
        saveTask(t.id, {
          n: n.trim(),
          m,
          s: d.s ?? null,
          due: d.due || null,
          own: (d.due && d.own) || null,
          dt: (d.due && d.dt) || null,
          pd: d.pd || null,
          pt: d.pt || null,
          note: String(d.note || '').trim() || null,
          rep: (d.rep as number[])?.length ? d.rep : null,
          // written only when changed, so that a link made on another device meanwhile is not lost
          ...(d.way !== t.way || d.fin !== t.fin || d.nw !== t.nw ? { way: d.way || null, fin: (d.way && d.fin) || null, nw: d.way ? null : d.nw || null } : {}),
        });
        closeSheet();
      }}
    >
      <Field label="Name">
        <input class="in" value={n} maxLength={140} onInput={(e) => put({ n: val(e) })} />
      </Field>
      <SubjectPick value={(d.s as string) || null} onPick={(s) => put({ s })} />
      <div class="field">
        <span>How long</span>
        <Chips
          label="How long"
          options={LENGTHS.some(([x]) => x === m) ? LENGTHS : [...LENGTHS, [m, long(m)]]}
          value={m}
          onPick={(v) => put({ m: v })}
        />
      </div>
      {!(d.rep as number[])?.length && (
        <div class="two">
          <Field label="Due">
            <input class="in" type="date" value={String(d.due || '')} onChange={(e) => put({ due: val(e) })} />
          </Field>
          {d.due && (
            <Field label="At (optional)">
              <input class="in" type="time" value={String(d.dt || '')} onChange={(e) => put({ dt: val(e) })} />
            </Field>
          )}
        </div>
      )}
      {!(d.rep as number[])?.length && d.due && (
        <div class="field">
          <span>What kind of date</span>
          <Chips
            label="What kind of date"
            options={[
              [0, 'A real deadline'],
              [1, 'My own target'],
            ]}
            value={d.own ? 1 : 0}
            onPick={(v: number) => put({ own: v || null })}
          />
          <small class="soft">
            {d.own
              ? "If it doesn't fit, Cadence moves it later and tells you. It never moves a real deadline."
              : "Cadence never moves it. If it doesn't fit, it tells you what to change."}
          </small>
        </div>
      )}
      <div class="field">
        <span>Repeat every week on</span>
        <DayPick value={(d.rep as number[]) || []} onPick={(rep) => put({ rep })} />
      </div>
      {(d.rep as number[])?.length ? (
        <Field label="At" hint="Leave it empty and Cadence finds a time.">
          <input class="in" type="time" value={String(d.pt || '')} onChange={(e) => put({ pt: val(e) })} />
        </Field>
      ) : null}
      <PartOf
        task={t.id}
        way={(d.way as string) || null}
        fin={!!d.fin}
        repeats={!!(d.rep as number[])?.length}
        set={(way, fin) => put({ way, fin: fin ? 1 : null, nw: way ? null : 1 })}
      />
      <Field label="Note">
        <textarea class="in" maxLength={600} value={String(d.note || '')} onInput={(e) => put({ note: val(e) })} />
      </Field>
      <Btn kind="main" type="submit" wide>
        Save
      </Btn>
      <Btn
        kind="warn"
        wide
        onClick={() => {
          closeSheet(true);
          removeItem('tasks', t.id, t.n);
        }}
      >
        Remove this task
      </Btn>
    </form>
  );
}

export function openExam(e: Dated) {
  draft.value = { ...e };
  openSheet(e.n, () => <ExamForm e={e} />);
}
function ExamForm({ e }: { e: Dated }) {
  const d = draft.value,
    tops = world.value.tops.filter((t) => t.s === d.s),
    fit = plan.value.fits.find((f) => f.ev.id === e.id);
  return (
    <form
      class="stack"
      onSubmit={(x) => {
        x.preventDefault();
        if (!isDate(d.d)) return say('Choose a date.');
        if (isJunk(String(d.n))) return say('Give it a real name.');
        saveDated(e, {
          n: String(d.n).trim(),
          d: d.d,
          a: d.a || null,
          b: d.b || null,
          s: d.s ?? null,
          gs: null,
          cov: d.cov || null,
        });
        closeSheet();
      }}
    >
      {fit && <Fits id={e.id} />}
      <Field label="Name">
        <input class="in" value={String(d.n || '')} maxLength={90} onInput={(x) => put({ n: val(x) })} />
      </Field>
      <SubjectPick value={(d.s as string) || null} onPick={(s) => put({ s })} />
      <Field label="Date">
        <input class="in" type="date" value={String(d.d || '')} onChange={(x) => put({ d: val(x) })} />
      </Field>
      {e.k === 'exam' && d.s && tops.length > 1 && (
        <Field label="Covers">
          <select class="in" value={String(d.cov || '')} onChange={(x) => put({ cov: Number(val(x)) || null })}>
            <option value="">All topics</option>
            {tops.slice(0, -1).map((t, i) => (
              <option key={t.id} value={i + 1}>
                Up to {t.n}
              </option>
            ))}
          </select>
        </Field>
      )}
      <div class="two">
        <Field label="From">
          <input class="in" type="time" value={String(d.a || '')} onChange={(x) => put({ a: val(x) })} />
        </Field>
        <Field label="To">
          <input class="in" type="time" value={String(d.b || '')} onChange={(x) => put({ b: val(x) })} />
        </Field>
      </div>
      {e.url && (
        <a class="btn wide" href={e.url} target="_blank" rel="noopener">
          Open
        </a>
      )}
      <Btn kind="main" type="submit" wide>
        Save
      </Btn>
      <Btn
        kind="warn"
        wide
        onClick={() => {
          closeSheet(true);
          removeItem('events', e.id, e.n);
        }}
      >
        Remove
      </Btn>
    </form>
  );
}
/** Says honestly whether everything fits before an exam, and what the choices are if it doesn't. */
function Fits({ id }: { id: string }) {
  const f = plan.value.fits.find((x) => x.ev.id === id);
  if (!f) return null;
  const w = world.value;
  if (f.fits)
    return (
      <p class="say">
        Everything fits before {near(f.ev.d, today.value)}
        {f.spare >= 45
          ? `, with about ${long(Math.round(f.spare / 60) * 60 || 45)} to spare`
          : ', with no room to spare'}
        .
      </p>
    );
  const names = f.left.map((t) => t.n);
  return (
    <div class="say stack tight">
      <p>
        Not everything fits before {shortDate(f.ev.d)}, so {names.length === 1 ? 'this is' : 'these are'} left out:{' '}
        <b>
          {names.slice(0, 4).join(', ')}
          {names.length > 4 ? ` and ${names.length - 4} more` : ''}
        </b>
        .
      </p>
      <p class="soft">The first topics in your list go first. To swap one in, move it up in Subjects.</p>
      <div class="row">
        <Btn
          tight
          onClick={() => setMe({ cap: w.me.cap + 45, capOff: w.me.capOff + 45 }, 'Studying 45 minutes more a day')}
        >
          Study 45 min more a day
        </Btn>
        {w.me.practice !== 'off' && !(typeof w.me.nocode === 'string' && w.me.nocode >= f.ev.d) && (
          <Btn tight onClick={() => setMe({ nocode: f.ev.d }, `No coding problems until ${shortDate(f.ev.d)}`)}>
            Pause coding until then
          </Btn>
        )}
      </div>
    </div>
  );
}

// ── adding: one line and one form for everything ─────────────────────────
const text = signal(''),
  got = signal<Parsed | null>(null);
const EXAMPLES = ['DBMS lab Friday', 'maths quiz 12 Jan', 'busy Sat 4-6pm', 'resume, 45 min', 'day off Sunday'];
export function AddLine() {
  const ex = EXAMPLES[new Date(today.value).getDate() % EXAMPLES.length];
  return (
    <form
      class="add"
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.value.trim();
        if (!t) return;
        if (isJunk(t)) return say('Write what it is and when, like "DBMS lab Friday 5pm".');
        openAdd(parse(t, today.value, world.value.subs));
      }}
    >
      <label class="vh" for="add">
        Add anything
      </label>
      <input
        id="add"
        autocomplete="off"
        enterkeyhint="done"
        maxLength={160}
        placeholder={`Add anything: ${ex}`}
        value={text.value}
        onInput={(e) => {
          text.value = val(e);
        }}
      />
      <Btn type="submit" kind={text.value.trim() ? 'main' : 'bare'} tight>
        Add
      </Btn>
    </form>
  );
}
/** The same form, whether it starts from a typed line, from Week or from a subject. */
const loose = signal(false);
export function openAdd(p: Partial<Parsed>) {
  loose.value = false;
  got.value = {
    kind: 'task',
    n: '',
    s: null,
    d: null,
    to: null,
    a: null,
    b: null,
    m: null,
    rep: null,
    sure: true,
    ...p,
  };
  openSheet(p.n ? 'Is this right?' : 'Add', () => <AddForm />);
}
const KINDS: [AddKind, string][] = [
  ['task', 'Task'],
  ['exam', 'Exam or quiz'],
  ['event', 'Event'],
  ['busy', 'Busy'],
  ['off', 'Day off'],
  ['break', 'No classes'],
];
function AddForm() {
  const p = got.value!,
    set = (f: Partial<Parsed>) => {
      got.value = { ...p, ...f };
    },
    needs = p.kind !== 'task' && !p.rep,
    sub = world.value.subs.find((s) => s.id === p.s);
  const several = p.kind === 'off' || p.kind === 'break' || (p.kind === 'event' && !!p.to),
    auto = p.kind === 'exam' && sub ? `${sub.n} exam` : '';
  const save = () => {
    const n = p.n.trim() || auto;
    if (p.kind !== 'off' && isJunk(n)) return say('Give it a name.');
    if (p.kind === 'exam' && !p.s && !loose.value && world.value.subs.length)
      return say('Which subject is it? Cadence plans its topics before the exam.');
    if (p.to && p.d && p.to < p.d) return say('The last day comes before the first.');
    if (needs && !p.d) return say('Choose a date.');
    if (needs && p.d! < today.value) return say('Choose a date from today on.');
    if (p.kind === 'busy' && !p.a) return say('Choose when you are busy.');
    if (p.kind === 'busy' && p.b && mins(p.b) <= mins(p.a!) && !(mins(p.a!) >= 1020 && mins(p.b) < 360))
      return say('It has to end after it starts.');
    closeSheet(true);
    addParsed({ ...p, n });
    text.value = '';
  };
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Chips
        label="What kind"
        options={KINDS.filter(([k]) => ['task', 'exam', 'event'].includes(k) || k === p.kind)}
        value={p.kind}
        onPick={(k) => set({ kind: k })}
      />
      {p.kind === 'task' && <SubjectPick value={p.s} onPick={(s) => set({ s })} />}
      {p.kind === 'exam' && world.value.subs.length > 0 && (
        <div class="field">
          <span>Subject</span>
          <Chips
            label="Subject"
            options={[
              ...world.value.subs.map((s) => [s.id, s.sh.length > 1 ? s.sh : s.n] as [string, string]),
              ['', 'None of these'],
            ]}
            value={p.s ?? (loose.value ? '' : null)}
            onPick={(s) => {
              loose.value = !s;
              set({ s: s || null });
            }}
          />
        </div>
      )}
      {p.kind !== 'off' && (
        <Field label="Name">
          <input class="in" value={p.n} maxLength={120} placeholder={auto} onInput={(e) => set({ n: val(e) })} />
        </Field>
      )}
      {!p.rep && (
        <div class="stack tight">
          <div class="two">
            <Field label={p.kind === 'task' ? 'Due' : several ? 'First day' : 'Date'}>
              <input
                class="in"
                type="date"
                min={today.value}
                value={p.d || ''}
                onChange={(e) => set({ d: val(e) || null })}
              />
            </Field>
            {several && p.d && (
              <Field label="Last day">
                <input
                  class="in"
                  type="date"
                  min={p.d}
                  value={p.to || p.d}
                  onChange={(e) => set({ to: val(e) || null })}
                />
              </Field>
            )}
            {p.kind === 'task' && p.d && (
              <Field label="At (optional)">
                <input class="in" type="time" value={p.a || ''} onChange={(e) => set({ a: val(e) || null })} />
              </Field>
            )}
          </div>
          {!p.d && (
            <Chips
              label="Date"
              options={[
                [today.value, 'Today'],
                [addDays(today.value, 1), 'Tomorrow'],
                [addDays(today.value, 7), 'In a week'],
              ]}
              value={null}
              onPick={(d) => set({ d })}
            />
          )}
        </div>
      )}
      {p.kind === 'task' && !p.rep && !p.pin && p.d && (
        <div class="field">
          <span>What kind of date</span>
          <Chips
            label="What kind of date"
            options={[
              [0, 'A real deadline'],
              [1, 'My own target'],
            ]}
            value={p.own ? 1 : 0}
            onPick={(v: number) => set({ own: !!v })}
          />
          <small class="soft">
            {p.own
              ? "If it doesn't fit, Cadence moves it later and tells you. It never moves a real deadline."
              : "Cadence never moves it. If it doesn't fit, it tells you what to change."}
          </small>
        </div>
      )}
      {p.rep && (
        <div class="field">
          <span>Every week on</span>
          <DayPick value={p.rep} onPick={(rep) => set({ rep: rep.length ? rep : null })} />
        </div>
      )}
      {p.kind === 'task' && (
        <PartOf way={p.way || null} fin={!!p.fin} repeats={!!p.rep} set={(way, fin) => set({ way, fin })} />
      )}
      {p.kind === 'task' ? (
        <div class="field">
          <span>How long</span>
          <Chips
            label="How long"
            options={p.m && !LENGTHS.some(([x]) => x === p.m) ? [...LENGTHS, [p.m, long(p.m)]] : LENGTHS}
            value={p.m || 45}
            onPick={(m) => set({ m })}
          />
        </div>
      ) : (
        p.kind !== 'off' &&
        p.kind !== 'break' && (
          <div class="two">
            <Field label="From">
              <input class="in" type="time" value={p.a || ''} onChange={(e) => set({ a: val(e) || null })} />
            </Field>
            <Field label="To">
              <input class="in" type="time" value={p.b || ''} onChange={(e) => set({ b: val(e) || null })} />
            </Field>
          </div>
        )
      )}
      <Btn kind="main" type="submit" wide>
        {p.kind !== 'off' ? 'Add it' : p.to && p.to !== p.d ? 'Take these days off' : 'Take this day off'}
      </Btn>
    </form>
  );
}
