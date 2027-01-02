// The clock of the hour, and the two panels beside it: what you did, and how this hour counts.
import { Inline } from './inline';
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { change, tick, world } from '../data/store';
import { newId, today } from '../data/store';
import { minute } from '../data/plan';
import { clock, up5 } from '../model/dates';
import type { Row } from '../model/planner';
import type { Word } from '../model/show';
import { Btn, Icon } from './kit';
import {
  addStep, before, begin, bringBack, clock as running, close, large, more, moveStep, pause, planned, removeStep, renameStep, setLevel, spent, stepsOf, viewOf, type StepView,
} from './live'; // prettier-ignore
import { arc, at } from './round';
import { openShow } from './showing';
import { openSource, sourceFor } from './source';
import { FreeVideos } from './videos';
import { chime } from './sound';
import { openMini, canFloat } from './mini';
import { phone } from './phone';
import { AskWhy, Hint, useRetired } from './hint';

export const mmss = (s: number) =>
  s >= 5400
    ? `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`
    : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const LEVEL = ['Not done yet', 'Ticked: your word', 'Shown'];
const tone = (l: number) => (l === 2 ? 'var(--ok)' : l === 1 ? 'var(--sun)' : 'var(--hole)');
/** What a step's line says once it is marked. Three wrong answers were shown too, and it says so. */
function said(s: StepView): string {
  if (s.st < 2) return s.st ? LEVEL[1] : s.how;
  if (Array.isArray(s.got)) {
    const right = s.got.filter((x) => x.startsWith('+')).length;
    return `Shown: ${right} of ${s.got.length} right${right * 2 < s.got.length ? '. It comes back soon' : ''}`;
  }
  return typeof s.got === 'string' && s.got.includes('/') ? `Shown: ${s.got.replace('/', ' of ')}` : LEVEL[2];
}
const weak = (s: StepView) => Array.isArray(s.got) && s.got.filter((x) => x.startsWith('+')).length * 2 < s.got.length;

/** The face: sixty marks, a ring for the time, and inside it one piece for each step. Past the planned time the ring begins again in violet. */
export function Face({
  size,
  secs,
  whole,
  steps,
  marks = true,
}: {
  size: number;
  secs: number;
  whole: number;
  steps: StepView[];
  marks?: boolean;
}) {
  const c = 350,
    part = Math.min(1, secs / whole),
    over = Math.max(0, secs - whole),
    r = c - 56,
    len = 2 * Math.PI * r,
    n = Math.max(1, steps.length),
    gap = n > 8 ? 1.6 : 3;
  const [hx, hy] = at(c, c - 26, ((over ? (over % 3600) / 3600 : part) * 360) % 360);
  return (
    <svg class="face-svg" width={size} height={size} viewBox="0 0 700 700" fill="none" aria-hidden="true">
      {marks &&
        Array.from({ length: 60 }, (_, i) => {
          const [x, y] = at(c, c - 14, i * 6),
            [u, v] = at(c, c - (i % 5 ? 25 : 34), i * 6);
          return (
            <path
              key={i}
              d={`M${x.toFixed(1)} ${y.toFixed(1)}L${u.toFixed(1)} ${v.toFixed(1)}`}
              stroke={i % 5 ? 'var(--rim)' : 'var(--faint)'}
              stroke-width={i % 5 ? 1.8 : 3.2}
              stroke-linecap="round"
            />
          );
        })}
      <circle cx={c} cy={c} r={r} stroke="var(--hole)" stroke-width={marks ? 17 : 46} />
      <circle
        class="sweep"
        cx={c}
        cy={c}
        r={r}
        stroke="var(--sun)"
        stroke-width={marks ? 17 : 46}
        stroke-linecap={part > 0.004 && part < 0.996 ? 'round' : 'butt'}
        stroke-dasharray={`${(part * len).toFixed(1)} ${len.toFixed(1)}`}
        transform={`rotate(-90 ${c} ${c})`}
      />
      {over > 0 && (
        <path
          d={arc(c, r, 0, Math.max(1.5, ((over % 3600) / 3600) * 360))}
          stroke="var(--plum)"
          stroke-width={marks ? 17 : 46}
          stroke-linecap="round"
        />
      )}
      {steps.map((s, i) => (
        <path
          key={s.id}
          class="piece"
          d={arc(c, marks ? r - 34 : r - 84, (i * 360) / n + gap, ((i + 1) * 360) / n - gap)}
          stroke={tone(s.st)}
          opacity={s.st === 2 && weak(s) ? 0.5 : 1}
          stroke-width={marks ? 20 : 50}
        />
      ))}
      {marks && <circle cx={hx} cy={hy} r="8" fill="var(--late)" />}
    </svg>
  );
}

/** What the middle of the clock says. After Done, the same place asks one question: the time steps back, the answers come forward. */
export const asking = signal(false);
export function Middle({ r, small }: { r: Row; small: boolean }) {
  const s = spent.value,
    left = planned(r) - s,
    over = left <= 0;
  const rang = useRef(over);
  useEffect(() => {
    if (over && !rang.current) chime();
    rang.current = over;
  }, [over]);
  return (
    <div class={`mid ${asking.value ? 'asked' : ''} ${small ? 'keep' : ''}`}>
      <div class="m-time" aria-hidden={asking.value && !small}>
        <p class="mid-what">{r.n}</p>
        <p
          class={`mid-time ${over ? 'over' : ''}`}
          role="timer"
          aria-label={over ? `${mmss(-left)} over the plan` : `${mmss(left)} left`}
        >
          {over ? '+' : ''}
          {mmss(Math.abs(left))}
        </p>
        <p class="mid-until">
          {running.value?.state === 'forgotten'
            ? ''
            : over
              ? small
                ? 'over the plan, and that is fine'
                : 'over the plan. That is fine, the day moves with you'
              : `until ${clock(up5(minute.value + left / 60 - 2.5) % 1440)}`}
        </p>
        {!small && <Act />}
      </div>
      {!small && <Ending r={r} />}
    </div>
  );
}
export const Act = () =>
  running.value?.state === 'forgotten' ? (
    <Forgotten />
  ) : phone.value ? null : ( // on a phone the dock holds Done and Stop (thumb.tsx): one place, at the thumb
    <div class="act">
      <Btn kind="main" onClick={() => (asking.value = true)}>
        Done
      </Btn>
      <Btn
        onClick={() => {
          large.value = false;
          pause();
        }}
      >
        Stop for now
      </Btn>
    </div>
  );
/** The clock ran on alone. One tap says how long it really was, and the rest of the day is laid out again. */
const Forgotten = () => (
  <div class="answers">
    <p class="mid-until">{running.value!.say}</p>
    {running.value!.choices.map((c) => (
      <button
        type="button"
        class="answer"
        key={c.m}
        onClick={() => {
          large.value = false;
          pause(c.m);
        }}
      >
        <b>{c.say}</b>
      </button>
    ))}
  </div>
);
const SAID: [Word, string, string][] = [
  ['alone', 'Yes, alone', 'It comes back later'],
  ['help', 'With help', 'It comes back in a few days'],
  ['not', 'Not yet', 'It comes back tomorrow'],
];
const SOLVE: [Word, string, string][] = [
  ['alone', 'Solved alone', 'It comes back later'],
  ['help', 'Solved with help', 'It comes back in a few days'],
  ['not', 'Tried, not solved', 'It comes back in 2 days'],
];
const TASK: [Word, string, string][] = [
  ['alone', 'Yes, it is finished', 'It leaves your plan'],
  ['not', 'Not yet', 'The rest stays in your plan'],
];
export function Ending({ r }: { r: Row }) {
  const box = useRef<HTMLDivElement>(null),
    on = asking.value,
    steps = stepsOf(r),
    shown = steps.filter((x) => x.st === 2).length,
    learn = r.kind !== 'task',
    problem = r.kind === 'code' || r.kind === 'again';
  useEffect(() => {
    if (on) box.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [on]);
  const done = (w: Word) => {
    asking.value = false;
    large.value = false;
    close(r, w);
  };
  return (
    <div class="ending" ref={box} inert={!on}>
      <p class="mid-what">
        {Math.max(1, Math.round(spent.value / 60))} min, {shown} of {steps.length} shown
      </p>
      <h2>{problem ? 'How did it go?' : learn ? 'Could you do this on your own now?' : 'Is it finished?'}</h2>
      <div class="answers">
        {(problem ? SOLVE : learn ? SAID : TASK).map(([w, n, d]) => (
          <button type="button" class="answer" key={w} onClick={() => done(w)}>
            <b>{n}</b>
            <small>{d}</small>
          </button>
        ))}
      </div>
      <Btn kind="bare" tight onClick={() => (asking.value = false)}>
        Go on working
      </Btn>
    </div>
  );
}

// ── what you did
const editing = signal(false);
export function Did({ r }: { r: Row }) {
  const { steps: l, out, offers } = viewOf(r),
    n = l.filter((x) => x.st === 2).length,
    add = useRef<HTMLInputElement>(null);
  return (
    <section class="panel did" aria-label="What you did">
      <header>
        <h2>What you did</h2>
        <button
          type="button"
          class="mini-btn"
          aria-pressed={editing.value}
          onClick={() => (editing.value = !editing.value)}
        >
          {editing.value ? 'Finished' : 'Change'}
        </button>
      </header>
      {editing.value || n === l.length ? (
        <p class="hint">
          {editing.value
            ? 'Rename, reorder or remove any step. They count towards finishing this task.'
            : 'Everything is shown.'}
        </p>
      ) : (
        <Hint id="tick-steps" days={7} about="How to mark a step" cls="hint">
          Tap a step when it is done. Tap Show it to prove it.
        </Hint>
      )}
      <ol class="did-list">
        {l.map((s, i) => (
          <li key={s.id} class={`did-row l${s.st}`}>
            {editing.value ? (
              <div class="did-edit">
                <textarea
                  class="in"
                  rows={2}
                  aria-label={`Step ${i + 1}`}
                  value={s.n}
                  maxLength={140}
                  onChange={(e) => {
                    const v = (e.target as HTMLTextAreaElement).value.trim();
                    if (v) renameStep(r, s.id, v);
                  }}
                />
                <span class="did-tools">
                  <button
                    type="button"
                    class="icon"
                    aria-label="Move up"
                    disabled={!i}
                    onClick={() => moveStep(r, s.id, i - 1)}
                  >
                    <Icon n="up" />
                  </button>
                  <button
                    type="button"
                    class="icon"
                    aria-label="Move down"
                    disabled={i === l.length - 1}
                    onClick={() => moveStep(r, s.id, i + 1)}
                  >
                    <Icon n="down" />
                  </button>
                  <button
                    type="button"
                    class="icon"
                    aria-label={`Remove: ${s.n}`}
                    disabled={l.length === 1}
                    onClick={() => removeStep(r, s.id)}
                  >
                    <Icon n="close" />
                  </button>
                </span>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  class="did-main"
                  aria-pressed={s.st > 0}
                  onClick={() => setLevel(r, s.id, s.st ? 0 : 1)}
                >
                  <i class="did-mark" aria-hidden="true">
                    <Icon n="tick" size={16} />
                  </i>
                  <span>
                    <b>
                      <Inline t={s.n} />
                    </b>
                    <small>{said(s)}</small>
                  </span>
                </button>
                {s.st < 2 && (
                  <button type="button" class="did-show" onClick={() => openShow(r, s)}>
                    Show it
                  </button>
                )}
              </>
            )}
          </li>
        ))}
      </ol>
      {editing.value && out.length > 0 && (
        <div class="did-more">
          <b>Left out</b>
          {out.map((s) => (
            <button type="button" key={s.id} onClick={() => bringBack(r, s.id)}>
              <Icon n="plus" size={16} /> {s.n}
            </button>
          ))}
        </div>
      )}
      {!editing.value && offers.length > 0 && (
        <div class="did-more">
          <b>You often add</b>
          {offers.map((n) => (
            <button type="button" key={n} onClick={() => addStep(r, n)}>
              <Icon n="plus" size={16} /> {n}
            </button>
          ))}
        </div>
      )}
      <form
        class="did-add"
        onSubmit={(e) => {
          e.preventDefault();
          const v = add.current!.value.trim();
          if (!v) return;
          addStep(r, v);
          add.current!.value = '';
        }}
      >
        <input ref={add} aria-label="Add a step of your own" placeholder="Add a step of your own" maxLength={160} />
        <button type="submit" class="icon" aria-label="Add this step">
          <Icon n="plus" />
        </button>
      </form>
      <Hint id="own-steps" days={7} about="About your own steps" cls="first-week">
        Add your own steps here. With Change you rename, reorder or remove any step. They all count.
      </Hint>
    </section>
  );
}
/** A doubt or a thought that pulls away is kept under Doubts, with what it came from, and the work goes on. */
export const park = (r: Row, v: string) =>
  change(
    [{ b: 'tasks', id: newId('d'), f: { k: 'doubt', n: v, d: today.value, s: r.s || null, ref: r.ref?.[0] || null } }],
    'Parked under Doubts. Go on working',
  );
export function Counts({ r }: { r: Row }) {
  const l = stepsOf(r),
    n = l.filter((x) => x.st === 2).length,
    t = l.filter((x) => x.st === 1).length,
    left = planned(r) - spent.value,
    learn = !!r.s && r.kind !== 'task',
    src = sourceFor(r.s, r.ref?.[0]),
    field = useRef<HTMLInputElement>(null);
  // on a laptop the P key goes to the Park field, from anywhere that is not a field already
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (
        e.key !== 'p' ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) ||
        t.isContentEditable
      )
        return;
      e.preventDefault();
      field.current?.focus();
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  void tick.value;
  void world.value;
  // after a week the rings are known: their numbers stay, and the explanation waits behind "?"
  const old = useRetired('rings', 7),
    [why, setWhy] = useState(false),
    said = !old || why;
  return (
    <section class="panel counts" aria-label="How this hour counts">
      <div class="counts-head">
        <h2>How this hour counts</h2>
        {old && <AskWhy about="What the two rings mean" open={why} flip={() => setWhy(!why)} />}
      </div>
      {!said && (
        <p class="key-short">
          {n} of {l.length} shown{t ? `, ${t} on your word` : ''}.
          {before.value ? ` ${before.value} min were done earlier.` : ''}
        </p>
      )}
      {said && (
        <>
          <p class="key">
            <i style={{ borderColor: 'var(--sun)' }} />
            <span>
              <b>Outer ring: time.</b> It says how long. It never closes a task.
              {before.value ? ` ${before.value} min were done earlier.` : ''}
            </span>
          </p>
          <p class="key">
            <i style={{ borderColor: 'var(--ok)' }} />
            <span>
              <b>Inner ring: work shown.</b> {n} of {l.length} so far{t ? `, and ${t} on your word` : ''}. This closes
              it.
            </span>
          </p>
        </>
      )}
      {(r.url || learn) && (
        <div class="from">
          {learn && (
            <p>
              <b>You study from</b> {src.n || 'your notes or book'}
            </p>
          )}
          <div class="row">
            {(r.url || src.url) && (
              <a class="btn tight" href={r.url || src.url} target="_blank" rel="noopener">
                <Icon n="out" size={17} /> Open it
              </a>
            )}
            {learn && (
              <Btn tight kind={src.n ? 'bare' : undefined} onClick={() => openSource(r.s!, r.ref?.[0])}>
                {src.n ? 'Change' : 'Tell Cadence what you use'}
              </Btn>
            )}
          </div>
          {learn && r.ref?.[0] && world.value.tops.some((x) => x.id === r.ref![0]) && (
            <FreeVideos
              topic={world.value.tops.find((x) => x.id === r.ref![0])!.n}
              subject={world.value.subs.find((x) => x.id === r.s)?.n}
              max={2}
            />
          )}
        </div>
      )}
      <form
        class="park"
        onSubmit={(e) => {
          e.preventDefault();
          const v = field.current!.value.trim();
          if (!v) return;
          park(r, v);
          field.current!.value = '';
        }}
      >
        <label>
          <b>Stuck, or a thought that pulls you away?</b>
          <input ref={field} class="in" placeholder="Park it here and go on" maxLength={200} aria-keyshortcuts="p" />
          {!phone.value && <small class="soft">Press P to write it</small>}
        </label>
      </form>
      <div class="hour-tools">
        {!phone.value && (
          <Btn tight onClick={() => (large.value = false)}>
            Back to the day
          </Btn>
        )}
        {canFloat && (
          <Btn tight onClick={openMini}>
            Keep it on top
          </Btn>
        )}
        {left < 300 && (
          <Btn tight onClick={() => more(10)}>
            10 more minutes
          </Btn>
        )}
      </div>
      <Hint id="keep-sight" days={7} about="About the small clock" cls="first-week">
        {phone.value
          ? 'Back to the day keeps the clock at your thumb, with Done, Stop and Park.'
          : 'Back to the day makes the clock small in a corner. On a laptop it can also stay on top of every other window.'}
      </Hint>
    </section>
  );
}
export { begin };
