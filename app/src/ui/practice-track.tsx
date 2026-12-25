// One track: its path of steps, what is next on it, its target, and the problems of a step.
import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { readProblems } from '../content/links';
import { parts, run, tracks } from '../data/parts';
import { views, weak } from '../data/practice';
import { today, world } from '../data/store';
import { addDays, isDate, near, shortDate } from '../model/dates';
import {
  beginAt,
  clearTarget,
  knowFirst,
  knowStep,
  knowThese,
  knowUpTo,
  levelUp,
  openUrl,
  paceOf,
  setTarget,
  stepList,
  switchTrack,
  targetLine,
  targetProblem,
  tryTarget,
  type StepLine,
  type StepView,
  type TrackDef,
  type TrackView,
} from '../model/parts/practice';
import { Arc, Big, Pieces, Ring, Small } from './dials';
import { Btn, Chips, closeSheet, Field, openSheet, Switch, val } from './kit';
import { INK, many, MarkDot, openProblem, Out, SAID, Sec, useWidth } from './practice-bits';
import { link } from './practice-today';

/** The track whose path is open, and the step whose problems are, counted from 1. */
export const chosen = signal('');
export const step = signal(0);
export const current = (): TrackView => {
  const l = views.value;
  return l.find((x) => x.id === chosen.value) || l.find((x) => x.on) || l[0];
};
export const defOf = (id: string): TrackDef => tracks.value.find((x) => x.id === id)!;
export const TINT: Record<string, string> = {
  a2z: 'var(--sun)',
  cf: 'var(--sky)',
  lc: 'var(--plum)',
  cses: 'var(--teal)',
  usaco: 'var(--ok)',
};
export const nameOf = (v: { id: string; n: string }) => (v.id === 'cf' ? 'Codeforces' : v.id === 'cses' ? 'CSES' : v.n);

const SHORT: Record<string, string> = {
  'Beginner Problems': 'First steps',
  'Strings (Basic and Medium)': 'Strings',
  'Linked-List': 'Linked list',
  'Bit Manipulation': 'Bits',
  'Greedy Algorithms': 'Greedy',
  'Sliding Window / 2 Pointer': 'Sliding window',
  'Stack / Queues': 'Stacks, queues',
  'Binary Search Trees': 'Search trees',
  'Dynamic Programming': 'Dynamic progr.',
  'Strings (Advanced Algo)': 'Hard strings',
  'Arrays & Hashing': 'Arrays, hashing',
  'Heap / Priority Queue': 'Heaps',
  '1-D Dynamic Programming': '1-D dynamic',
  '2-D Dynamic Programming': '2-D dynamic',
  'Maths & Bits': 'Maths, bits',
  'Introductory Problems': 'First problems',
  'Sorting and Searching': 'Sort and search',
  'Graph Algorithms': 'Graphs',
  'Time Complexity': 'Time limits',
  'Introduction to Data Structures': 'Data structures',
  'Basic Complete Search': 'Try them all',
  'Complete Search with Recursion': 'Try with recursion',
  'Introduction to Sorting': 'Sorting',
  'Introduction to Sets & Maps': 'Sets, maps',
  'Introduction to Greedy Algorithms': 'Greedy',
  'Introduction to Graphs': 'Graphs',
  'Rectangle Geometry': 'Rectangles',
  'Ad Hoc Problems': 'One of a kind',
  'Additional Practice for USACO Bronze': 'More practice',
};
export const shortStep = (n: string) => SHORT[n] || n;

// ── the path ─────────────────────────────────────────────────────────────
const ROW = 92;
/** Where each step stands: rows that run to and fro, a little up and down, like a path. */
const spot = (i: number, cols: number) => {
  const r = Math.floor(i / cols),
    c = i % cols;
  return { x: ((r % 2 ? cols - 1 - c : c) + 0.5) / cols, y: r * ROW + 26 + (c % 2 ? 9 : 0) };
};
const Bead = ({ s }: { s: StepView }) => {
  const f = s.of ? s.alone / s.of : 0,
    h = s.of ? s.help / s.of : 0,
    no = s.of ? s.no / s.of : 0,
    now = s.state === 'now',
    done = s.state === 'done';
  return (
    <svg width={now ? 48 : 40} height={now ? 48 : 40} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="50" fill="var(--card)" />
      {done ? (
        <circle cx="50" cy="50" r="43" fill="var(--ok)" />
      ) : (
        <>
          <circle cx="50" cy="50" r={now ? 32 : 36} fill={now ? 'var(--sun)' : 'var(--well)'} />
          <circle
            cx="50"
            cy="50"
            r="43"
            fill="none"
            stroke="var(--rim)"
            stroke-width="9"
            stroke-dasharray={s.state === 'read' ? '6 8' : undefined}
            opacity={s.state === 'read' ? 1 : 0.55}
          />
          {f > 0 && <Arc a={0} b={f * 360} r={43} w={11} c="var(--ok)" />}
          {h > 0 && <Arc a={f * 360} b={(f + h) * 360} r={43} w={11} c="var(--sun)" />}
          {no > 0 && <Arc a={(f + h) * 360} b={(f + h + no) * 360} r={43} w={11} c="var(--plum)" />}
        </>
      )}
      <text
        x="50"
        y="64"
        text-anchor="middle"
        font-size={36}
        font-weight="700"
        fill={now ? 'var(--on-sun)' : done ? 'var(--card)' : 'var(--soft)'}
      >
        {s.i}
      </text>
    </svg>
  );
};
const said = (s: StepView) =>
  s.state === 'read'
    ? 'something to read'
    : s.state === 'done'
      ? `done, ${s.alone} alone`
      : `${s.alone} of ${s.of} alone${s.state === 'now' ? ', you are here' : ''}`;
export function Path({ v }: { v: TrackView }) {
  const [ref, w] = useWidth<HTMLOListElement>(600),
    most = Math.max(3, Math.floor(w / 84)),
    n = v.steps.length,
    // no lonely step in the last row
    cols = Math.min(n, [most, most - 1, most - 2].find((c) => c >= 3 && (n % c === 0 || n % c > c / 2)) || most),
    rows = Math.ceil(n / cols),
    at = v.steps.map((_, i) => spot(i, cols)),
    d = (l: typeof at) => l.map((p, i) => `${i ? 'L' : 'M'}${(p.x * w).toFixed(1)} ${p.y}`).join(''),
    gone = v.steps.findIndex((s) => s.state !== 'done' && s.state !== 'read');
  return (
    <ol class="path" ref={ref} style={{ height: `${rows * ROW + 8}px` }}>
      <svg class="way" width={w} height={rows * ROW + 8} aria-hidden="true">
        <path d={d(at)} stroke="var(--hole)" />
        {gone !== 0 && (
          <path d={d(gone < 0 ? at : at.slice(0, gone + 1))} stroke="color-mix(in srgb, var(--ok) 55%, var(--hole))" />
        )}
      </svg>
      {v.steps.map((s, i) => (
        <li
          key={s.i}
          style={{ left: `${at[i].x * 100}%`, top: `${at[i].y}px`, width: `${Math.floor(w / cols) - 2}px` }}
        >
          <button
            type="button"
            class={`stop ${s.state} ${step.value === s.i ? 'open' : ''} ${i % cols === cols - 1 && i < n - 1 ? 'end' : ''}`}
            aria-label={`Step ${s.i}, ${s.n}: ${said(s)}`}
            aria-pressed={step.value === s.i}
            title={s.n}
            onClick={() => openStep(v.id, s.i)}
          >
            <Bead s={s} />
            <span>{shortStep(s.n)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** On a laptop the problems of a step take the page on the right. On a phone they are a sheet. */
export const wideNow = signal(true);
export function openStep(id: string, i: number) {
  chosen.value = id;
  step.value = i;
  if (!wideNow.value) openSheet(defOf(id).steps[i - 1].n, () => <StepPage id={id} i={i} bare />);
  else
    requestAnimationFrame(() =>
      document.getElementById('pr-step')?.scrollIntoView({ block: 'nearest', behavior: 'auto' }),
    );
}

export function Track() {
  const v = current(),
    def = defOf(v.id),
    w = world.value,
    up = levelUp(def, w, parts.value),
    c = TINT[v.id];
  return (
    <Sec
      id="track"
      n={v.id === 'cf' ? 'Codeforces, level by level' : `${v.n}, step by step`}
      side={
        <span class="row keep on-off">
          <span aria-hidden="true">{v.on ? 'On' : 'Off'}</span>
          <Switch
            on={v.on}
            label={`Practise ${v.n}`}
            onFlip={() => run(switchTrack(tracks.value, w, parts.value, v.id, !v.on))}
          />
        </span>
      }
      what={
        <>
          {v.what}{' '}
          <a href={v.url} target="_blank" rel="noopener" class="whole">
            Its own page
          </a>
        </>
      }
    >
      <Path v={v} />
      <p class="legend">
        <span>
          <i style={{ background: 'var(--ok)' }} />
          alone
        </span>
        <span>
          <i style={{ background: 'var(--sun)' }} />
          with help
        </span>
        <span>
          <i style={{ background: 'var(--plum)' }} />
          not yet
        </span>
        <span>Tap a step to see its problems.</span>
      </p>
      <ul class="pr-rows">
        {v.on && v.next && (
          <li class="prob slim">
            <Small>
              <Ring r={41} w={10} />
              {v.step && v.step.of > 0 && <Arc a={0} b={(v.step.alone / v.step.of) * 360} r={41} w={10} c={c} />}
              <text x="50" y="62" text-anchor="middle" font-size="34" font-weight="700" fill="var(--text)">
                {v.step?.i}
              </text>
            </Small>
            <span class="t">
              <b>{v.next.n}</b>
              <small>{v.why}</small>
            </span>
            <span class="acts">
              <Out x={link(v.next)} />
              <Btn tight label={`How did ${v.next.n} go?`} onClick={() => openProblem(v.next!)}>
                How it went
              </Btn>
            </span>
          </li>
        )}
        {up && v.on && (
          <li class="prob slim">
            <Small>
              <Pieces
                l={Array.from({ length: up.needAlone }, (_, i) => ({ f: i < up.alone ? 1 : 0, c: 'var(--ok)' }))}
              />
              <text x="50" y="62" text-anchor="middle" font-size="34" font-weight="700" fill="var(--text)">
                {up.alone}
              </text>
            </Small>
            <span class="t">
              <b>{up.next ? `From ${up.at.replace('Rated ', '')} to ${up.next.replace('Rated ', '')}` : up.at}</b>
              <small>{up.say}</small>
              {up.next && (
                <span class="last8" role="img" aria-label={`${up.last} of the last ${up.tried} tries were alone`}>
                  {Array.from({ length: 8 }, (_, i) => (
                    <i key={i} class={i < up.last ? 'x' : i < up.tried ? 'y' : ''} />
                  ))}
                  <small>
                    {up.tried
                      ? `the last ${up.tried} ${up.tried === 1 ? 'try' : 'tries'}`
                      : 'your last 8 tries stand here'}
                  </small>
                </span>
              )}
            </span>
          </li>
        )}
        <Target v={v} />
      </ul>
      <div class="row foot-row">
        <Btn tight onClick={() => openBefore(v.id)}>
          I solved some of these before
        </Btn>
      </div>
    </Sec>
  );
}

// ── a target ─────────────────────────────────────────────────────────────
function Target({ v }: { v: TrackView }) {
  const t = v.target,
    c = TINT[v.id];
  if (!v.on && !t) return null;
  if (!t)
    return (
      <li class="prob slim">
        <Small>
          <Ring r={41} w={10} />
          <path d="M50 1V22" stroke="var(--soft)" stroke-width="7" stroke-linecap="round" />
        </Small>
        <span class="t">
          <b>No target</b>
          <small>A number and a day. Then a mark on the ring shows where you should be.</small>
        </span>
        <span class="acts">
          <Btn tight onClick={() => openTarget(v.id)}>
            Set a target
          </Btn>
        </span>
      </li>
    );
  return (
    <li class="prob slim">
      <Small>
        <Ring r={41} w={10} />
        <Arc a={0} b={Math.min(1, v.alone / t.to) * 360} r={41} w={10} c={c} />
        {v.due != null && <Needle f={v.due / t.to} />}
      </Small>
      <span class="t">
        <b>
          {v.alone} of {t.to} alone, by {shortDate(t.by)}
        </b>
        <small>
          {v.behind
            ? `${many(v.behind, 'problem')} behind where it should be by today. `
            : v.alone < t.to && t.by >= today.value
              ? 'Where it should be today. '
              : ''}
          {targetLine(v, paceOf(defOf(v.id), world.value, today.value), today.value)}
        </small>
      </span>
      <span class="acts">
        <Btn tight label={`Change the target of ${v.n}`} onClick={() => openTarget(v.id)}>
          Change
        </Btn>
      </span>
    </li>
  );
}
export const Needle = ({ f, r0 = 28, r1 = 49, w = 6 }: { f: number; r0?: number; r1?: number; w?: number }) => {
  const a = Math.min(1, f) * 2 * Math.PI,
    p = (r: number) => `${(50 + r * Math.sin(a)).toFixed(2)} ${(50 - r * Math.cos(a)).toFixed(2)}`;
  return <path d={`M${p(r0)}L${p(r1)}`} stroke="var(--text)" stroke-width={w} stroke-linecap="round" />;
};
const openTarget = (id: string) => openSheet(`A target for ${nameOf(defOf(id))}`, () => <TargetForm id={id} />);
function TargetForm({ id }: { id: string }) {
  const v = views.value.find((x) => x.id === id)!,
    def = defOf(id),
    t = today.value,
    round = (n: number) => Math.min(v.of, Math.ceil(n / 10) * 10),
    [to, setTo] = useState(String(v.target?.to || round(v.alone + 20))),
    [by, setBy] = useState(v.target && v.target.by > t ? v.target.by : addDays(t, 30)),
    n = Number(to),
    bad = !isDate(by) ? 'Choose a day.' : targetProblem(v, n, by, t);
  const tried = bad ? null : tryTarget(def, world.value, parts.value, n, by, t);
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (bad) return;
        closeSheet();
        run(setTarget(v, n, by, t));
      }}
    >
      <p class="soft">
        {v.alone ? `You have solved ${v.alone} of ${v.of} problems alone here.` : `This list has ${v.of} problems.`}{' '}
        Only what you solve alone counts.
      </p>
      <div class="two">
        <Field label="Solved alone">
          <input
            class="in"
            type="number"
            inputMode="numeric"
            min={v.alone + 1}
            max={v.of}
            value={to}
            onInput={(e) => setTo(val(e))}
          />
        </Field>
        <Field label="By this day">
          <input class="in" type="date" min={addDays(t, 1)} value={by} onInput={(e) => setBy(val(e))} />
        </Field>
      </div>
      <Chips
        label="Quick days"
        options={[
          [addDays(t, 30), 'In a month'],
          [addDays(t, 91), 'In 3 months'],
          [addDays(t, 182), 'In 6 months'],
        ]}
        value={by}
        onPick={setBy}
      />
      <p class="say" aria-live="polite">
        {bad || (tried && targetLine(tried, paceOf(def, world.value, t), t))}
      </p>
      <p class="soft small">Days off, exam days and the days before an exam are left out of the count.</p>
      <Btn kind="main" type="submit" wide disabled={!!bad}>
        Set this target
      </Btn>
      {v.target && (
        <Btn
          kind="bare"
          wide
          onClick={() => {
            closeSheet();
            run(clearTarget(v));
          }}
        >
          Go on without a target
        </Btn>
      )}
    </form>
  );
}

// ── the problems of one step ─────────────────────────────────────────────
export function StepPage({ id, i, bare }: { id: string; i: number; bare?: boolean }) {
  const def = defOf(id),
    v = views.value.find((x) => x.id === id)!,
    s = v.steps[i - 1],
    l = stepList(def, i, world.value),
    main = l.filter((x) => !x.opt),
    extra = l.filter((x) => x.opt),
    fresh = main.filter((x) => x.mark === 'new').length,
    bad = weak.value.find((x) => x.track === id && x.step === i);
  return (
    <section class="step-page" id="pr-step" aria-label={s.n}>
      {!bare && (
        <div class="part-nav">
          <button type="button" onClick={() => (step.value = 0)}>
            Back to the notebook
          </button>
          {i < def.steps.length && (
            <button type="button" onClick={() => (step.value = i + 1)}>
              Next: {shortStep(def.steps[i].n)}
            </button>
          )}
        </div>
      )}
      <div class="step-head">
        <Big
          size={bare ? 176 : 188}
          label={`${s.alone} of ${s.of} alone`}
          a={s.of ? String(s.alone) : 'Read'}
          b={s.of ? `of ${s.of} alone` : 'first'}
        >
          {main.length ? (
            <Pieces
              big
              l={main.filter((x) => x.mark !== 'skip').map((x) => ({ f: x.mark === 'new' ? 0 : 1, c: INK[x.mark] }))}
            />
          ) : (
            <Ring r={43} w={7} />
          )}
        </Big>
        <div>
          {!bare && <h2>{s.n}</h2>}
          <p class="what">{s.why}</p>
          <p class="how">
            {s.of
              ? 'One piece for each problem. Green: alone. Gold: with help. Violet: not yet.'
              : 'There is nothing to solve here. Read it on the page of the track, then go on.'}
          </p>
          {bad && (
            <p class="how">
              <b>Still weak:</b> {bad.say}.
            </p>
          )}
        </div>
      </div>
      <div class="row">
        {v.step?.i !== i && s.of > 0 && s.state !== 'done' && (
          <Btn tight onClick={() => run(beginAt(def, world.value, parts.value, i))}>
            Begin here
          </Btn>
        )}
        {fresh > 0 && (
          <Btn tight onClick={() => run(knowStep(def, i, world.value, today.value))}>
            I know this step already
          </Btn>
        )}
        {!s.of && <Out x={{ n: s.n, url: def.url }} n="Open the page" />}
      </div>
      <ul class="pr-rows steps-list">
        {main.map((x) => (
          <Line key={x.key} x={x} />
        ))}
      </ul>
      {extra.length > 0 && (
        <>
          <h3 class="sub">If you have time</h3>
          <p class="hint">Extra problems. They are never counted as missing.</p>
          <ul class="pr-rows steps-list">
            {extra.map((x) => (
              <Line key={x.key} x={x} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
const Line = ({ x }: { x: StepLine }) => (
  <li class="prob slim line-prob">
    <button
      type="button"
      class="mark-btn"
      aria-label={`${x.n}: ${x.before ? 'solved before' : SAID[x.mark].toLowerCase()}. Change the mark`}
      onClick={() => openProblem(x)}
    >
      <MarkDot m={x.mark} before={x.before} />
    </button>
    <span class="t">
      <b>{x.n}</b>
      <small>
        {[
          x.lv && !Number(x.lv) ? x.lv : '',
          x.mark === 'new'
            ? ''
            : (x.before ? 'Solved before' : SAID[x.mark]) + (x.due ? `, back ${near(x.due, today.value)}` : ''),
        ]
          .filter(Boolean)
          .join('. ') || 'Not tried'}
      </small>
    </span>
    <span class="acts">
      {openUrl(x) && <Out x={link(x)} />}
      <Btn tight label={`How did ${x.n} go?`} onClick={() => openProblem(x)}>
        {x.mark === 'new' ? 'Mark' : 'Change'}
      </Btn>
    </span>
  </li>
);

// ── arriving with work behind you ────────────────────────────────────────
export const openBefore = (id?: string) =>
  openSheet('What you solved before', () => <Before first={id || current().id} />);
type Way = 'step' | 'number' | 'paste';
function Before({ first }: { first: string }) {
  const [way, setWay] = useState<Way>('step'),
    [id, setId] = useState(first),
    [upTo, setUpTo] = useState(''),
    [num, setNum] = useState(''),
    [text, setText] = useState(''),
    [own, setOwn] = useState(true),
    def = defOf(id),
    w = world.value,
    t = today.value,
    got = readProblems(way === 'paste' ? text : '', tracks.value),
    a =
      way === 'step'
        ? knowUpTo(def, Number(upTo) || 0, w, t)
        : way === 'number'
          ? knowFirst(def, Math.floor(Number(num)) || 0, w, t)
          : knowThese([...got.found, ...(own ? got.other : [])], w, t),
    n = a.changes.length,
    typed = way === 'step' ? upTo : way === 'number' ? num : text.trim();
  return (
    <div class="stack">
      <p class="soft">
        Say how far you are, and Cadence goes on from there. These count as solved alone, but not as this week's work,
        and they don't come back.
      </p>
      <Chips
        label="How to say it"
        options={
          [
            ['step', 'Up to a step'],
            ['number', 'A number'],
            ['paste', 'Paste a list'],
          ] as [Way, string][]
        }
        value={way}
        onPick={setWay}
      />
      {way !== 'paste' && (
        <Field label="Which list">
          <select
            class="in"
            value={id}
            onChange={(e) => {
              setId(val(e));
              setUpTo('');
            }}
          >
            {tracks.value.map((d) => (
              <option key={d.id} value={d.id}>
                {d.n}, {d.of} problems
              </option>
            ))}
          </select>
        </Field>
      )}
      {way === 'step' && (
        <Field label="I have finished everything up to and with">
          <select class="in" value={upTo} onChange={(e) => setUpTo(val(e))}>
            <option value="">Choose a step</option>
            {def.steps.map((s, i) => (
              <option key={i} value={i + 1}>
                {i + 1}. {s.n}
              </option>
            ))}
          </select>
        </Field>
      )}
      {way === 'number' && (
        <Field label="I have solved the first" hint={`Counted in the order of ${def.n}.`}>
          <input
            class="in"
            type="number"
            inputMode="numeric"
            min={1}
            max={def.of}
            placeholder="200"
            value={num}
            onInput={(e) => setNum(val(e))}
          />
        </Field>
      )}
      {way === 'paste' && (
        <Field
          label="Links or names, one to a line"
          hint="Copy them from your own sheet, a text file or your solved page. LeetCode, Codeforces, CSES and others all work."
        >
          <textarea
            class="in"
            rows={7}
            value={text}
            placeholder={'https://leetcode.com/problems/two-sum/\nValid Anagram\nhttps://cses.fi/problemset/task/1068'}
            onInput={(e) => setText(val(e))}
          />
        </Field>
      )}
      {typed && (
        <div class="say" aria-live="polite">
          <p>
            <b>{n ? many(n, 'problem') : 'Nothing new'}</b>
            {n ? ' will be marked as solved before.' : ' to mark: these have a mark already, or were not recognised.'}
          </p>
          {way === 'paste' && got.unread.length > 0 && (
            <p class="soft small">
              Not understood: {got.unread.slice(0, 4).join(', ')}
              {got.unread.length > 4 ? ` and ${got.unread.length - 4} more` : ''}.
            </p>
          )}
        </div>
      )}
      {way === 'paste' && got.other.length > 0 && (
        <div class="row keep apart">
          <span>
            Also keep {many(got.other.length, 'problem')} that {got.other.length === 1 ? 'is' : 'are'} on no list
          </span>
          <Switch on={own} label="Keep problems that are on no list" onFlip={() => setOwn(!own)} />
        </div>
      )}
      <Btn
        kind="main"
        wide
        disabled={!n}
        onClick={() => {
          closeSheet();
          run(a);
        }}
      >
        {n ? `Mark ${many(n, 'problem')}` : 'Mark them'}
      </Btn>
    </div>
  );
}
