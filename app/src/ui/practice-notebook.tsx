// What is still weak, and the notebook of mistakes.
import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { run } from '../data/parts';
import { notes, weak } from '../data/practice';
import { today, world } from '../data/store';
import { near } from '../model/dates';
import { backAgain, planned, practise, putRight, seenTimes, type Note } from '../model/parts/notebook';
import { Pieces, Small } from './dials';
import { Btn } from './kit';
import { many, Sec, WrongLine } from './practice-bits';
import { openStep } from './practice-track';

export function Weak() {
  const l = weak.value;
  return (
    <Sec
      id="weak"
      n="Still weak"
      what="A step stands here when nearly half of what you tried in it needed help. It takes four tries before anything is said."
    >
      {l.length ? (
        <ul class="pr-rows">
          {l.map((x) => (
            <li class="prob slim" key={x.track + x.step}>
              <Small>
                <Pieces
                  l={[
                    ...Array.from({ length: x.alone }, () => ({ f: 1, c: 'var(--ok)' })),
                    ...Array.from({ length: x.help }, () => ({ f: 1, c: 'var(--sun)' })),
                    ...Array.from({ length: x.no }, () => ({ f: 1, c: 'var(--plum)' })),
                  ]}
                />
              </Small>
              <span class="t">
                <b>{x.n}</b>
                <small>
                  {x.say}. {x.trackName}, step {x.step}
                </small>
              </span>
              <span class="acts">
                <Btn tight label={`See the problems of ${x.n}`} onClick={() => openStep(x.track, x.step)}>
                  See it
                </Btn>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p class="none">Nothing is called weak yet.</p>
      )}
    </Sec>
  );
}

const longer = signal(false),
  folded = signal(true);
export function Notebook() {
  const all = notes.value,
    live = all.filter((x) => !x.retired),
    gone = all.filter((x) => x.retired),
    twice = live.filter((x) => x.repeats).length,
    cut = longer.value ? live : live.slice(0, 4);
  return (
    <Sec
      id="notebook"
      n="Mistake notebook"
      side={twice ? `${many(twice, 'repeats', 'repeat')}` : live.length ? many(live.length, 'mistake') : undefined}
      what="Mistakes from quizzes, from your code, and your own lines. The ones that repeat come first."
    >
      <WrongLine hint="A mistake, in one line" />
      {live.length > 0 && (
        <ul class="pr-rows notes-list">
          {cut.map((x) => (
            <Entry key={x.id} x={x} />
          ))}
        </ul>
      )}
      {!live.length && <p class="none">No open mistakes. Quizzes, the code check and your own lines fill this page.</p>}
      {live.length > 4 && (
        <Btn tight kind="bare" onClick={() => (longer.value = !longer.value)}>
          {longer.value ? 'Show fewer' : `Show all ${live.length}`}
        </Btn>
      )}
      {gone.length > 0 && (
        <>
          <button
            type="button"
            class="fold-btn"
            aria-expanded={!folded.value}
            onClick={() => (folded.value = !folded.value)}
          >
            {many(gone.length, 'mistake')} put right
          </button>
          {!folded.value && (
            <ul class="pr-rows">
              {gone.map((x) => (
                <li class="prob slim" key={x.id}>
                  <Times x={x} />
                  <span class="t">
                    <b>{x.n}</b>
                    <small>Put right {near(x.retired!, today.value)}</small>
                  </span>
                  {x.own && (
                    <span class="acts">
                      <Btn tight label={`${x.n} came back`} onClick={() => run(backAgain(x))}>
                        It came back
                      </Btn>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Sec>
  );
}
/** One piece for each time it was seen, up to eight. */
const Times = ({ x }: { x: Note }) => (
  <span class="num-dial" aria-hidden="true">
    <Small>
      <Pieces
        l={Array.from({ length: Math.min(8, Math.max(1, x.times)) }, () => ({
          f: 1,
          c: x.retired ? 'var(--ok)' : x.repeats ? 'var(--act)' : 'var(--rim)',
        }))}
      />
    </Small>
    <b>{x.times}</b>
  </span>
);
const dayList = (x: Note) => {
  const t = today.value;
  return `${seenTimes(x)}, ${x.days.length > 1 ? 'last ' : ''}${near(x.days[0], t)}`;
};
function Entry({ x }: { x: Note }) {
  const [shown, show] = useState(false),
    w = world.value,
    has = planned(x, w);
  return (
    <li class="prob note">
      <Times x={x} />
      <span class="t">
        <b>{x.n}</b>
        <small>
          {dayList(x)}
          {x.where ? `. ${x.where}` : ''}
        </small>
        {x.ask && (
          <span class="ask-line">
            {x.ask}{' '}
            {!shown && (
              <button type="button" class="word-btn" onClick={() => show(true)}>
                Show the answer
              </button>
            )}
          </span>
        )}
        {shown && (
          <span class="codes">
            <code class="was">{x.bad}</code>
            <code class="is">{x.good}</code>
          </span>
        )}
        {!x.ask && x.from === 'topic' && <small>{x.next}</small>}
      </span>
      <span class="acts">
        {has ? (
          <span class="kept">In your plan</span>
        ) : (
          <Btn tight label={`Practise ${x.n}`} onClick={() => run(practise(x, w, today.value))}>
            Practise it
          </Btn>
        )}
        {x.own && (
          <Btn tight label={`${x.n} is put right`} onClick={() => run(putRight(x, today.value))}>
            Put right
          </Btn>
        )}
      </span>
    </li>
  );
}
