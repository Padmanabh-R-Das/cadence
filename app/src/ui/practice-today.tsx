// Today's problems, what comes back, and a problem that is on no list.
import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { readProblems } from '../content/links';
import { setMe } from '../data/actions';
import { tracks } from '../data/parts';
import { back, mark, minutesADay, setMinutes, todays } from '../data/practice';
import { plan } from '../data/plan';
import { today, world } from '../data/store';
import { gap, inDays, long, near } from '../model/dates';
import { openUrl, type Back, type How, type PracticeItem, type Prob } from '../model/parts/practice';
import { Ray, Ring } from './dials';
import { Btn, buzz, Chips, closeSheet, Field, glide, openSheet, val } from './kit';
import {
  DaysLeft,
  Dots,
  many,
  MarkDot,
  Minutes,
  openProblem,
  Out,
  returns,
  SAID,
  Sec,
  trackOf,
  WrongLine,
} from './practice-bits';

export const link = (x: Prob) => ({ n: x.n, url: openUrl(x) });
const act = (f: () => void) => {
  buzz();
  glide(f);
};
const place = (x: PracticeItem) => {
  const d = tracks.value.find((t) => t.id === x.track);
  return [d ? `${d.n}, ${x.step}` : 'Your own problem', Number(x.lv) ? '' : x.lv.toLowerCase()]
    .filter(Boolean)
    .join(', ');
};
/** The same three answers for every problem. The rest stands behind the dots. */
export const Answers = ({ x, file }: { x: Prob; file?: string }) => (
  <>
    {(
      [
        ['alone', 'Alone'],
        ['help', 'With help'],
        ['no', 'Not yet'],
      ] as [How, string][]
    ).map(([h, n]) => (
      <button
        type="button"
        key={h}
        class="btn tight how"
        aria-label={`${x.n}: ${n}`}
        title={returns(x.key, h)}
        onClick={() => act(() => mark(x, h, file))}
      >
        {n}
      </button>
    ))}
  </>
);
export const More = ({ x, file }: { x: Prob; file?: string }) => (
  <button
    type="button"
    class="icon more"
    aria-label={`More about ${x.n}`}
    title="Team, skip, links"
    onClick={() => openProblem(x, file)}
  >
    <Dots />
  </button>
);

export function Today() {
  const p = todays.value,
    t = today.value,
    left = p.items.reduce((n, x) => n + x.m, 0);
  return (
    <Sec
      id="today"
      n="Today, in this order"
      side={
        p.on && (
          <button
            type="button"
            class="mini-btn"
            onClick={openTime}
            aria-label={`${long(minutesADay.value)} a day. Change`}
          >
            {long(minutesADay.value)} a day
          </button>
        )
      }
      what={p.items.length ? `${long(left)} in all. The number is the minutes a problem usually takes.` : undefined}
    >
      <Waits />
      <ul class="pr-rows">
        {p.items.map((x) => (
          <li class="prob" key={x.key}>
            <Minutes m={x.m} c={x.kind === 'again' ? 'var(--plum)' : 'var(--sky)'} />
            <span class="t">
              <b>{x.n}</b>
              <small>
                {x.kind === 'again' ? `Again. ${x.why}` : place(x)}
                {x.part ? '. Begin it today, and go on tomorrow' : ''}
              </small>
            </span>
            <span class="acts">
              <Out x={link(x)} />
              <Answers x={x} />
            </span>
            <More x={x} />
          </li>
        ))}
        {p.done.map((x) => {
          const nx = world.value.probs.get(x.key)?.nx;
          return (
            <li class="prob done" key={x.key}>
              <span class="mark-box">
                <MarkDot m={x.how} />
              </span>
              <span class="t">
                <b>{x.n}</b>
                <small>
                  {SAID[x.how]}. {nx ? `Comes back ${inDays(gap(t, nx))}.` : 'It is yours now.'}
                </small>
                {x.how !== 'alone' && <WrongLine x={x} />}
              </span>
              <span class="acts">
                <Btn tight label={`Change the mark of ${x.n}`} onClick={() => openProblem(x)}>
                  Change
                </Btn>
              </span>
            </li>
          );
        })}
      </ul>
      {!p.on && <Off />}
      {p.on && !p.items.length && (
        <p class="none">
          {p.done.length
            ? 'That is all for today. What you solve beyond it still counts.'
            : p.more
              ? 'Nothing fits into the time you chose. Choose a little more time, or take the one below.'
              : 'Every problem on your lists was tried. Switch on another list, or solve one of your own.'}
        </p>
      )}
      {p.waiting > 0 && (
        <p class="hint">
          {many(p.waiting, 'more is due', 'more are due')} again and didn't fit. New problems wait until those are done.
        </p>
      )}
      {p.on && p.more && !p.waiting && (
        <div class="extra">
          <span class="t">
            <small>Time left? One more</small>
            <b>{p.more.n}</b>
          </span>
          <Out x={link(p.more)} />
          <Btn tight label={`How did ${p.more.n} go?`} onClick={() => openProblem(p.more!)}>
            How it went
          </Btn>
        </div>
      )}
      <div class="row foot-row">
        <Btn tight onClick={openOwn}>
          I solved another problem
        </Btn>
      </div>
    </Sec>
  );
}
/** In the last days before an exam the plan holds no problem. Solving one is still possible, and nothing is missed. */
const Waits = () => {
  const e = plan.value.codeWaits;
  return e && todays.value.on ? (
    <p class="say">
      These days belong to {e.n}, so your day holds no problem until {near(e.d, today.value)}. Nothing here counts as
      missed.
    </p>
  ) : null;
};
export function Off() {
  const w = world.value,
    until = w.me.nocode;
  if (typeof until === 'string' && until > today.value && w.me.practice !== 'off')
    return (
      <div class="none">
        <p>
          Practice rests until {near(until, today.value)}, so that the days before go to your exam. Nothing counts as
          missed.
        </p>
        <Btn tight onClick={() => setMe({ nocode: null }, 'Practice goes on')}>
          Go on now
        </Btn>
      </div>
    );
  return (
    <p class="none">
      Every list is switched off, so nothing is offered. Tap a ring and switch one on. Your marks are all still there.
    </p>
  );
}
const TIMES: [number, string][] = [
  [30, '30 min'],
  [45, '45 min'],
  [60, '1 h'],
  [90, '1 h 30 min'],
  [120, '2 h'],
  [180, '3 h'],
];
const openTime = () =>
  openSheet('Time for problems', () => (
    <div class="stack">
      <p class="soft">
        How much do you want to solve on a day? This list fills that time: first what is due again, then new ones.
      </p>
      <Chips
        label="Minutes a day"
        options={TIMES}
        value={minutesADay.value}
        onPick={(m) => {
          closeSheet();
          setMinutes(m);
        }}
      />
      <p class="soft small">
        Your plan on Today keeps one sitting a day for it. What you solve beyond that counts too.
      </p>
    </div>
  ));

/** A problem from anywhere, by its link. */
const openOwn = () => openSheet('Solved another problem?', () => <Own />);
function Own() {
  const [text, set] = useState(''),
    [name, setName] = useState(''),
    r = readProblems(text, tracks.value),
    got = r.found[0] || r.other[0],
    x = got && { ...got, n: r.found[0] ? got.n : name.trim() || got.n };
  return (
    <div class="stack">
      <Field
        label="Its link"
        hint="From LeetCode, Codeforces, CSES, CodeChef, GeeksforGeeks or any other site. The name of a problem on your lists works too."
      >
        <input
          class="in"
          inputMode="url"
          autocomplete="off"
          value={text}
          placeholder="https://"
          onInput={(e) => set(val(e))}
        />
      </Field>
      {text.trim() !== '' && !x && (
        <p class="soft">This is not the page of one problem yet. Copy the whole address while the problem is open.</p>
      )}
      {x && (
        <>
          {r.found[0] ? (
            <p>
              <b>{x.n}</b>
              <br />
              <span class="soft">It is on {trackOf(x.key)?.d.n}, so it counts there too.</span>
            </p>
          ) : (
            <Field label="Its name">
              <input class="in" value={name} maxLength={80} placeholder={got.n} onInput={(e) => setName(val(e))} />
            </Field>
          )}
          <h3 class="pr-ask">How did it go?</h3>
          <div class="answers wide">
            {(['alone', 'help', 'team', 'no'] as How[]).map((h) => (
              <button
                type="button"
                class="answer"
                key={h}
                onClick={() => {
                  buzz();
                  closeSheet();
                  mark(x, h);
                }}
              >
                <b>{SAID[h]}</b>
                <small>{returns(x.key, h)}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ── what comes back ──────────────────────────────────────────────────────
const all = signal(false);
const COLOUR = (n: number) => (n <= 0 ? 'var(--act)' : n <= 7 ? 'var(--plum)' : 'var(--teal)');
export function ComesBack() {
  const b = back.value,
    t = today.value,
    l = [...b.now, ...b.later],
    cut = all.value ? l : l.slice(0, 4),
    ahead = l.map((x) => Math.max(0, gap(t, x.due))),
    perDay = Array.from({ length: 30 }, (_, i) => ahead.filter((n) => n === i).length),
    week = b.later.filter((x) => gap(t, x.due) <= 7).length;
  return (
    <Sec
      id="back"
      n="Comes back"
      side={l.length ? many(l.length, 'problem') : undefined}
      what="Alone, a problem returns after a week and after a month. With help it returns in 2 days, until you solve it alone."
    >
      {l.length > 0 && (
        <>
          <div class="back-head">
            <svg
              width="124"
              height="124"
              viewBox="0 0 100 100"
              role="img"
              aria-label="How many problems return on each of the next thirty days, today at the top"
            >
              <Ring r={27} w={1.4} />
              {perDay.map((k, i) => (
                <Ray
                  key={i}
                  a={i * 12}
                  r0={31}
                  r1={k ? Math.min(48, 33 + k * 5) : 31.2}
                  w={k ? 4.2 : 2}
                  c={k ? COLOUR(i) : 'var(--rim)'}
                />
              ))}
              <text x="50" y="59" text-anchor="middle" class="svg-num">
                {b.now.length || week}
              </text>
            </svg>
            <p>
              <b>
                {b.now.length
                  ? `${many(b.now.length, 'is', 'are')} due now`
                  : `${many(week, 'returns', 'return')} within a week`}
              </b>
              <small>
                One turn is the next 30 days, today at the top. A longer ray means that more return on that day.
              </small>
            </p>
          </div>
          <ul class="pr-rows">
            {cut.map((x) => (
              <BackRow key={x.key} x={x} />
            ))}
          </ul>
          {l.length > 4 && (
            <Btn tight kind="bare" onClick={() => (all.value = !all.value)}>
              {all.value ? 'Show fewer' : `Show all ${l.length}`}
            </Btn>
          )}
        </>
      )}
      {!l.length && <p class="none">Nothing waits yet. Mark a problem, and the day it returns stands here.</p>}
    </Sec>
  );
}
const BackRow = ({ x }: { x: Back }) => {
  const n = gap(today.value, x.due);
  return (
    <li class="prob slim">
      <DaysLeft n={n} c={COLOUR(n)} turn={30} />
      <span class="t">
        <b>{x.n}</b>
        <small>
          {n <= 0 ? 'Due now' : n === 1 ? 'Tomorrow' : near(x.due, today.value).replace(/^./, (c) => c.toUpperCase())}.
          Last time {SAID[x.last].toLowerCase()}
        </small>
      </span>
      <span class="acts">
        {openUrl(x) && <Out x={link(x)} />}
        <Btn tight label={`How did ${x.n} go?`} onClick={() => openProblem(x)}>
          How it went
        </Btn>
      </span>
    </li>
  );
};
