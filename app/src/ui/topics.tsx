// Topics: their ring, their four states in words and colour, and everything a student can change about one of them.
import type { ComponentChildren } from 'preact';
import { editTopic, readTopics, removeItem } from '../data/actions';
import { run } from '../data/parts';
import { plan } from '../data/plan';
import { change, newId, today, world } from '../data/store';
import { gap, near } from '../model/dates';
import {
  markKnown,
  markNew,
  placeTopic,
  readUnits,
  setFar,
  topicRows,
  topicsIn,
  upTo,
  type NewTopic,
} from '../model/parts/subjects';
import { scopeOf } from '../model/planner';
import { faded, STATES, stateOf, type Known, type State } from '../model/show';
import type { Subject } from '../model/types';
import { signal } from '@preact/signals';
import { arc, at, calm } from './round';
import { Btn, Chips, closeSheet, Field, openSheet, say, val } from './kit';
import { view } from './size';
import { openSource, sourceFor } from './source';

/** The subject whose page is open. */
export const inSight = signal('');
/** From this width on, the open subject stands beside the rings. Below it, it takes the page and the back button leads to all. */
export const beside = () => view.value.w >= 1100;
export function showSubject(id: string) {
  if (!beside() && !inSight.value)
    try {
      history.pushState({ sub: 1 }, '');
    } catch {
      /* fine */
    }
  inSight.value = id;
  if (!beside()) scrollTo({ top: 0 });
  else
    requestAnimationFrame(() => {
      // a ring far down the page opens a subject that stands higher up: bring it into sight
      const x = document.querySelector('.sj-page');
      if (x && x.getBoundingClientRect().top < 0)
        scrollTo({ top: scrollY + x.getBoundingClientRect().top - 14, behavior: calm() ? 'auto' : 'smooth' });
    });
}
/** Nothing, begun, practised, alone: from pale to green. */
export const inkState = (st: State) =>
  ['var(--hole)', 'color-mix(in srgb, var(--sky) 45%, var(--hole))', 'var(--sky)', 'var(--ok)'][st];
export const WHAT = [
  'You have not opened it, or it has to be learnt again.',
  'You went through it once.',
  'You solved questions on it.',
  'You could do it on a blank page, without help.',
];
export const nextExam = (s: string) =>
  world.value.dated.find((e) => e.k === 'exam' && e.s === s && e.d >= today.value && e.st !== 'skip');
const many = (n: number, one: string, more = one + 's') => `${n}\u00a0${n === 1 ? one : more}`;
export const topicsSay = (n: number) => many(n, 'topic');

/** One piece for each topic. Topics that the next paper doesn't cover are pale. */
export function TopicRing({
  l,
  size,
  big,
  label,
  children,
}: {
  l: Known[];
  size: number;
  big?: boolean;
  label: string;
  children?: ComponentChildren;
}) {
  const n = l.length,
    e = n ? nextExam(l[0].s) : null,
    in_ = new Set((e ? scopeOf(e, l).tops : l).map((t) => t.id)),
    g = n > 1 ? Math.min(5, 90 / n) : 0,
    r = big ? 42 : 41,
    w = big ? 10 : 11;
  return (
    <span class={`sj-ring ${big ? 'big' : ''}`} style={{ width: `${size}px`, height: `${size}px` }}>
      <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={label}>
        {n ? (
          l.map((t, i) => (
            <path
              key={t.id}
              d={arc(50, r, (i * 360) / n + g / 2, ((i + 1) * 360) / n - g / 2)}
              fill="none"
              stroke={inkState(stateOf(t))}
              stroke-width={in_.has(t.id) ? w : w * 0.42}
            />
          ))
        ) : (
          <circle cx="50" cy="50" r={r} fill="none" stroke="var(--hole)" stroke-width={w} stroke-dasharray="2 3" />
        )}
        {big &&
          n <= 14 &&
          l.map((t, i) => {
            const [x, y] = at(50, 31.5, ((i + 0.5) * 360) / n);
            return (
              <text
                key={t.id}
                x={x.toFixed(1)}
                y={(y + 2).toFixed(1)}
                text-anchor="middle"
                font-size="5.8"
                font-weight="620"
                fill="var(--soft)"
              >
                {i + 1}
              </text>
            );
          })}
      </svg>
      <span>{children}</span>
    </span>
  );
}
export const Pill = ({ st, word }: { st: State; word?: boolean }) => (
  <em class={`pill p${st}`}>
    {STATES[st]}
    {word && st > 0 && <small>your word</small>}
  </em>
);

/** When a topic comes next, read from the plan. */
export function nextOf(id: string): { d: string; kind: string } | null {
  for (const x of plan.value.days)
    for (const r of x.rows)
      if (r.type === 'session' && !r.done && r.ref?.includes(id) && r.kind !== 'task')
        return { d: x.d, kind: r.kind || '' };
  return null;
}
export function lineOf(t: Known): string {
  const T = today.value,
    n = nextOf(t.id),
    on = n && near(n.d, T);
  if (!t.d)
    return `${t.x ? `${t.x} of ${t.m || 1} sessions done. ` : ''}${n ? `Planned for ${on}` : (t.m || 1) > 1 && !t.x ? `Needs ${t.m} sessions` : ''}`.trim();
  const st = stateOf(t);
  return `${faded(t, T) ? `Last shown ${near(t.ld || t.d, T)}, so check it again. ` : ''}${n ? (n.kind === 'revise' || n.kind === 'paper' ? `Revision ${on}` : `Comes back ${on}`) : t.rn && gap(T, t.rn) > 0 ? `Comes back ${near(t.rn, T)}` : st === 3 ? 'Rests now' : ''}`.trim();
}

export const openTopic = (id: string) => openSheet('Topic', () => <OneTopic id={id} />);
function OneTopic({ id }: { id: string }) {
  const w = world.value,
    t = w.tops.find((x) => x.id === id) as Known | undefined;
  if (!t) return <p class="soft">This topic was removed.</p>;
  const st = stateOf(t),
    l = topicsIn(w, t.s),
    i = l.indexOf(t),
    before = upTo(w, t),
    src = sourceFor(t.s, t.id),
    line = lineOf(t);
  return (
    <div class="stack">
      <div>
        <h3>{t.n}</h3>
        <p class="soft">
          Number {i + 1} of {l.length}
          {line ? `. ${line}` : ''}.
        </p>
        {t.in && t.in.length > 1 && (
          <p class="hint">
            <b>Inside it, as your college writes it:</b> {t.in.join('; ')}.
          </p>
        )}
      </div>
      <div class="stack tight">
        <b>How well do you know it?</b>
        <div class="opts">
          {([0, 1, 2, 3] as State[]).map((k) => (
            <button
              type="button"
              key={k}
              class={`opt st-opt ${k === st ? 'on' : ''}`}
              aria-pressed={k === st}
              onClick={() => {
                if (k === st) return;
                closeSheet();
                run(k ? markKnown(w, [id], k, today.value) : markNew(w, [id]));
              }}
            >
              <i style={{ background: inkState(k) }} />
              <span>
                <b>{STATES[k]}</b>
                <small>{WHAT[k]}</small>
              </span>
            </button>
          ))}
        </div>
        <p class="hint">
          {st && t.pf
            ? 'This state comes from work you showed. If you change it, your own word counts from now on.'
            : st
              ? 'So far this rests on your word. A short check comes back for it, and what you show there counts.'
              : 'If you know it already, say so. It leaves the plan, and only a short check comes back.'}
        </p>
      </div>
      {before.length > 1 && (
        <Btn
          wide
          onClick={() => {
            closeSheet();
            run(markKnown(w, before, 1, today.value));
          }}
        >
          I have studied everything up to here ({before.length})
        </Btn>
      )}
      <div class="field">
        <span>How many sessions does it need?</span>
        <Chips
          label="Sessions"
          options={[
            [1, 'One'],
            [2, 'Two'],
            [3, 'Three'],
            [4, 'Four'],
          ]}
          value={t.m || 1}
          onPick={(m) => editTopic(id, { m }, 'Saved')}
        />
      </div>
      <div class="sj-src">
        <span>
          <b>{src.n || 'No source yet'}</b>
          <small>{src.n ? 'What you study it from' : 'Your slides, a video or a chapter. One tap opens it.'}</small>
        </span>
        {src.url && (
          <a class="btn tight" href={src.url} target="_blank" rel="noopener">
            Open it
          </a>
        )}
        <Btn tight onClick={() => openSource(t.s, id)}>
          {src.n ? 'Change' : 'Add'}
        </Btn>
      </div>
      <Field label="Name">
        <input
          class="in"
          value={t.n}
          maxLength={90}
          onChange={(e) => val(e).trim().length > 1 && editTopic(id, { n: val(e).trim() }, 'Renamed')}
        />
      </Field>
      {l.length > 1 && (
        <Field label="Its place in the list" hint="Topics are planned in this order.">
          <select class="in" value={String(i)} onChange={(e) => run(placeTopic(w, id, Number(val(e))))}>
            {l.map((x, j) => (
              <option key={x.id} value={String(j)}>
                {j + 1}. {j === i ? 'where it is now' : j < i ? `before ${x.n}` : `after ${x.n}`}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Unit (optional)" hint="Topics with the same unit stand under one heading.">
        <input
          class="in"
          value={t.un || ''}
          maxLength={80}
          placeholder="Unit 2: Trees"
          onChange={(e) => editTopic(id, { un: val(e).trim() || null }, 'Saved')}
        />
      </Field>
      <Btn
        kind="warn"
        wide
        onClick={() => {
          closeSheet();
          removeItem('study', id, t.n);
        }}
      >
        Remove this topic
      </Btn>
    </div>
  );
}

// ── where I am, for every subject at once ────────────────────────────────
const far = signal<Record<string, number>>({}),
  exam = signal<Record<string, string>>({});
const reach = (s: Subject) => topicsIn(world.value, s.id).reduce((n, t, i) => (t.d ? i + 1 : n), 0);
export function openFar(only?: string) {
  const l = world.value.subs.filter((s) => (only ? s.id === only : !s.off));
  far.value = Object.fromEntries(l.map((s) => [s.id, reach(s)]));
  exam.value = {};
  openSheet('Where are you now?', () => <Far ids={l.map((s) => s.id)} />);
}
function Far({ ids }: { ids: string[] }) {
  const w = world.value,
    l = w.subs.filter((s) => ids.includes(s.id)),
    changed = l.filter((s) => far.value[s.id] !== reach(s)),
    dates = Object.entries(exam.value).filter(([, d]) => d >= today.value);
  return (
    <form
      class="stack big"
      onSubmit={(e) => {
        e.preventDefault();
        const a = setFar(w, Object.fromEntries(changed.map((s) => [s.id, far.value[s.id]])), today.value),
          c = [
            ...a.changes,
            ...dates.map(([s, d]) => {
              const n = `${w.subs.find((x) => x.id === s)!.n} exam`;
              return {
                b: 'events',
                id: newId('e'),
                f: {
                  k: 'exam',
                  n: n.slice(0, 90),
                  s,
                  d,
                  a: null,
                  b: null,
                  rv: Math.max(1, Math.min(10, Math.round(0.3 * gap(today.value, d)))),
                },
              };
            }),
          ];
        closeSheet();
        if (c.length) change(c, a.say || 'Exam dates kept');
      }}
    >
      <p class="soft">
        Say how far you have come, and the plan goes on from there. What you studied already comes back only as short
        checks, two a day.
      </p>
      {l.map((s) => {
        const tops = topicsIn(w, s.id);
        return (
          <div class="stack tight" key={s.id}>
            <h3>{s.n}</h3>
            {tops.length ? (
              <Field label="Studied up to">
                <select
                  class="in"
                  value={String(far.value[s.id] ?? 0)}
                  onChange={(e) => (far.value = { ...far.value, [s.id]: Number(val(e)) })}
                >
                  <option value="0">Not started yet</option>
                  {tops.map((t, i) => (
                    <option key={t.id} value={String(i + 1)}>
                      {i + 1}. {t.n}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <p class="hint">It has no topics yet. Open the subject and paste them.</p>
            )}
            {!nextExam(s.id) && s.kd !== 'side' && (
              <Field label="Its next exam, if you know the day">
                <input
                  class="in"
                  type="date"
                  min={today.value}
                  value={exam.value[s.id] || ''}
                  onChange={(e) => (exam.value = { ...exam.value, [s.id]: val(e) })}
                />
              </Field>
            )}
          </div>
        );
      })}
      <Btn kind="main" type="submit" wide>
        {changed.length || dates.length ? 'Plan from here' : 'This is right'}
      </Btn>
    </form>
  );
}

// ── more topics ──────────────────────────────────────────────────────────
const paste = signal('');
export const readList = (x: string) => readUnits(x, (y) => readTopics(y));
export function openMore(s: string) {
  paste.value = '';
  openSheet('Add topics', () => <More s={s} />);
}
function More({ s }: { s: string }) {
  const have = new Set(topicsIn(world.value, s).map((t) => t.n.toLowerCase())),
    all = readList(paste.value),
    l = all.filter((t) => !have.has(t.n.toLowerCase()));
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!l.length) return say(all.length ? 'These topics are here already.' : 'Write at least one topic.');
        closeSheet();
        const last = Math.max(-1, ...topicsIn(world.value, s).map((t) => t.o || 0));
        change(
          topicRows(s, l, last + 1, () => newId('t')),
          l.length === 1 ? `Added ${l[0].n}` : `${l.length} topics added`,
        );
      }}
    >
      <p class="soft">
        Paste any list: a syllabus with its units, the titles of a playlist, the chapters of a book, or one new lecture.
      </p>
      <Field label="Topics">
        <textarea
          class="in"
          style={{ minHeight: '180px' }}
          value={paste.value}
          maxLength={12000}
          placeholder={'Unit 3: Trees, binary search trees, heaps\nHashing | 2'}
          onInput={(e) => (paste.value = val(e))}
        />
      </Field>
      <p class="hint">A number after a line, like Hashing | 2, says that it needs two sessions.</p>
      <Preview l={l} />
      {all.length > l.length && (
        <p class="hint">
          {many(all.length - l.length, 'topic')} left out: you have {all.length - l.length === 1 ? 'it' : 'them'}{' '}
          already.
        </p>
      )}
      <Btn kind="main" type="submit" wide>
        {l.length ? `Add ${topicsSay(l.length)}` : 'Add topics'}
      </Btn>
    </form>
  );
}
/** What will be added, before it is added. */
export const Preview = ({ l }: { l: NewTopic[] }) => {
  if (!l.length) return null;
  const units = [...new Set(l.map((t) => t.u))].filter(Boolean);
  return (
    <p class="say">
      <b>
        {topicsSay(l.length)}
        {units.length > 1 ? ` in ${units.length} units` : ''}:
      </b>{' '}
      {l
        .slice(0, 7)
        .map((t) => t.n)
        .join('; ')}
      {l.length > 7 ? `; and ${l.length - 7} more` : ''}.
    </p>
  );
};
