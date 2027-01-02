// Subjects: a line for each with one piece of its bar for each topic, coloured by how well it is known. One of them stands open beside them.
import { Lead } from './hint';
import { useEffect } from 'preact/hooks';
import { change, today, world } from '../data/store';
import { gap, inDays, near } from '../model/dates';
import { papersOf, topicsIn } from '../model/parts/subjects';
import { isPart } from '../model/planner';
import { stateOf, sureOf, STATES } from '../model/show';
import type { Subject } from '../model/types';
import { openAddSubject, openSide, Ways } from './addsub';
import { Btn } from './kit';
import { nextRow, SubjectPage } from './subject';
import { beside, inSight, nextExam, openFar, showSubject, TopicBar, topicsSay } from './topics';
import { openGuesses } from './week';
import './week.css';
import './subjects.css';

/** The paper of the whole subject is behind it, and no other is ahead. */
const written = (s: Subject) =>
  !nextExam(s.id) &&
  world.value.dated.some(
    (e) => e.k === 'exam' && e.s === s.id && e.d < today.value && e.st !== 'skip' && !isPart(e) && !e.cov,
  );
/** Out of the plan because it is over, not because it waits. */
const isOver = (s: Subject) =>
  written(s) || /\b(paper is written|papers are written|finished|is over|completed)\b/i.test(s.why || '');
const lineOf = (s: Subject) => {
  const e = nextExam(s.id),
    n = nextRow(s.id);
  if (written(s) || (s.off && isOver(s))) {
    const p = papersOf(world.value, s.id)[0];
    return p ? `Paper written, ${p.got} of ${p.of}` : 'Paper written';
  }
  if (s.kd === 'side')
    return s.pw
      ? `${s.pw} ${s.pw === 1 ? 'session' : 'sessions'} a week`
      : n
        ? `Next ${near(n.d, today.value)}`
        : 'At your own pace';
  return e
    ? `${e.n.toLowerCase().startsWith(s.n.toLowerCase()) ? 'Exam' : e.n} ${inDays(gap(today.value, e.d))}`
    : 'No exam date yet';
};
const One = ({ s, on }: { s: Subject; on: boolean }) => {
  const l = topicsIn(world.value, s.id),
    x = sureOf(world.value, s.id),
    begun = x.total - x.states[0];
  return (
    <button type="button" class={`sj-one ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => showSubject(s.id)}>
      <b class="n">{s.n}</b>
      <span class="c">
        {!l.length ? 'No topics yet' : begun ? `${begun} of ${l.length} begun` : topicsSay(l.length)}
      </span>
      <TopicBar
        l={l}
        label={
          l.length
            ? `${topicsSay(l.length)}: ${STATES.map((n, i) => (x.states[i] ? `${x.states[i]} ${n.toLowerCase()}` : ''))
                .filter(Boolean)
                .join(', ')}`
            : 'No topics yet'
        }
      />
      <small>{lineOf(s)}</small>
    </button>
  );
};

// on a phone the back button leads from one subject to all of them
const close = () => {
  inSight.value = '';
  if ((history.state as { sub?: number } | null)?.sub) history.back();
};
addEventListener('popstate', () => {
  if (!beside() && inSight.value && !(history.state as { sub?: number } | null)?.sub) inSight.value = '';
});

export function Subjects() {
  const w = world.value,
    live = w.subs.filter((s) => !s.off),
    col = live
      .filter((s) => s.kd !== 'side' && !written(s))
      .sort((a, b) => (nextExam(a.id)?.d || '9').localeCompare(nextExam(b.id)?.d || '9') || a.o - b.o),
    side = live.filter((s) => s.kd === 'side'),
    past = live.filter((s) => s.kd !== 'side' && written(s)),
    over = w.subs.filter((s) => s.off && isOver(s)),
    held = w.subs.filter((s) => s.off && !isOver(s)),
    big = beside(),
    at =
      w.subs.find((s) => s.id === inSight.value) ||
      (big ? col[0] || side[0] || past[0] || over[0] || held[0] : undefined),
    guess = w.dated.filter((e) => e.k === 'exam' && e.gs && e.d >= today.value).length,
    // only while classes run: with the papers written, there is nothing to catch up with
    fresh =
      !w.dated.some((e) => e.k === 'break' && e.d <= today.value && (e.b || e.d) >= today.value) &&
      !over.length &&
      col.length > 0 &&
      live.every((s) => topicsIn(w, s.id).every((t) => !stateOf(t)));
  useEffect(() => {
    if (inSight.value && !w.subs.some((s) => s.id === inSight.value)) close();
  }, [w]);
  if (!big && at)
    return (
      <div class="sj">
        <SubjectPage s={at} back={close} />
      </div>
    );
  const Group = ({ l }: { l: Subject[] }) => (
    <div class="page sj-list">
      {l.map((s) => (
        <One key={s.id} s={s} on={big && s.id === at?.id} />
      ))}
    </div>
  );
  return (
    <div class="sj">
      <header class="wk-title">
        <div>
          <h1>Subjects</h1>
          <Lead id="subjects" about="How to read a subject's bar">
            {w.subs.length
              ? 'Each piece of a bar is one topic. Its colour is how well you know it.'
              : 'Every subject becomes a bar with one piece for each topic. Its colour shows how well you know it.'}
          </Lead>
        </div>
      </header>
      {!w.subs.length ? (
        <div class="page sj-empty">
          <div class="stack">
            <h2>Begin with the subjects of this semester</h2>
            <p class="soft">
              Cadence plans their topics day by day until the exam, and brings each one back before you forget it.
              Choose the way that is quickest for you.
            </p>
            <Ways />
          </div>
        </div>
      ) : (
        <div class={big ? 'sj-two' : ''}>
          <div>
            {guess > 0 && (
              <div class="notice">
                <span>{guess === 1 ? 'One exam date is a guess.' : `${guess} exam dates are guesses.`}</span>
                <Btn tight onClick={openGuesses}>
                  Set them
                </Btn>
              </div>
            )}
            {fresh && (
              <div class="notice">
                <span>Is the semester running already? Say how far you are, and the plan starts from there.</span>
                <Btn tight onClick={() => openFar()}>
                  Say it
                </Btn>
              </div>
            )}
            {col.length > 0 && <Group l={col} />}
            <h2 class="sj-h">Beside your degree</h2>
            {side.length ? (
              <Group l={side} />
            ) : (
              <p class="sj-sky">
                An online course, a playlist or a book you teach yourself. It fills the sessions your college work
                leaves free.{' '}
                <button type="button" onClick={openSide}>
                  Add one
                </button>
              </p>
            )}
            {past.length > 0 && (
              <>
                <h2 class="sj-h">Papers written</h2>
                <Group l={past} />
              </>
            )}
            {over.length > 0 && (
              <>
                <h2 class="sj-h">Finished</h2>
                <div class="page sj-list">
                  {over.map((s) => (
                    <One key={s.id} s={s} on={big && s.id === at?.id} />
                  ))}
                </div>
              </>
            )}
            <div class="row sj-more">
              <Btn tight onClick={() => openFar()}>Where am I?</Btn>
              <Btn tight onClick={openAddSubject}>Add a subject</Btn>
            </div>
            {held.length > 0 && (
              <details class="sj-held">
                <summary>On hold: {held.map((s) => s.n).join(', ')}</summary>
                <ul>
                  {held.map((s) => (
                    <li key={s.id}>
                      <button type="button" class="what" onClick={() => showSubject(s.id)}>
                        <b>{s.n}</b>
                        <small>{s.why || 'No reason written down'}</small>
                      </button>
                      <Btn
                        tight
                        onClick={() =>
                          change([{ b: 'study', id: s.id, f: { off: null, why: null } }], `${s.n} is back in the plan`)
                        }
                      >
                        Bring back
                      </Btn>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          {big && at && <SubjectPage key={at.id} s={at} />}
        </div>
      )}
    </div>
  );
}
