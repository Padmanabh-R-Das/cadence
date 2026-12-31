// The coding contests of the next two weeks: into the plan with one tap, or left out.
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { contestsFailed, contestsReady, loadContests, rounds, takeRound, type Round } from '../data/contests';
import { parts, tracks } from '../data/parts';
import { today, world } from '../data/store';
import { clock, inDays, long, mins, near, shortDate } from '../model/dates';
import { stepList, trackView } from '../model/parts/practice';
import { Dates } from './dials';
import { openAdd, openExam } from './forms';
import { Btn, Chips } from './kit';
import { setMe } from '../data/actions';
import { SITES } from '../data/contests';
import { DaysLeft, many, Out } from './practice-bits';

const longer = signal(false);
const left = () => rounds.value.filter((x) => !x.skipped);
export const booked = () => left().filter((x) => x.ev);
const inkOf = (x: Round) => (x.ev ? 'var(--ok)' : 'var(--sky)');
const cap = (x: string) => x.replace(/^./, (c) => c.toUpperCase());

export const ContestDial = ({ big }: { big?: boolean }) => {
  const seen = new Set<number>(),
    l = [...booked(), ...left().filter((x) => !x.ev)]
      .filter((x) => !seen.has(x.n) && seen.add(x.n))
      .sort((a, b) => a.n - b.n);
  return <Dates big={big} l={l.map((x) => ({ n: x.n, c: inkOf(x) }))} />;
};
export const contestLine = () => {
  const b = booked()[0],
    n = left()[0];
  if (b) return `${b.name.length > 20 ? 'Your next one' : b.name} ${inDays(b.n)}`;
  if (n) return `${many(left().length, 'round')}, the next ${inDays(n.n)}`;
  return contestsReady.value
    ? 'None in the next two weeks'
    : contestsFailed.value
      ? 'Needs a connection'
      : 'Rounds you can join';
};
/** Two new problems at the student's own level, on the kind of site the round is on. */
const warmUp = (x: Round) => {
  const def = tracks.value.find((d) => d.id === (x.p === 'lc' ? 'lc' : 'cf'));
  if (!def) return [];
  const v = trackView(def, world.value, parts.value, today.value);
  return v.step
    ? stepList(def, v.step.i, world.value)
        .filter((y) => y.mark === 'new' && !y.opt)
        .slice(0, 2)
    : [];
};

export function Contests() {
  useEffect(() => void loadContests(), []);
  const l = left(),
    out = rounds.value.filter((x) => x.skipped),
    cut = longer.value ? l : l.slice(0, 4),
    next = booked()[0] || l[0],
    try2 = next ? warmUp(next) : [];
  const sites = Array.isArray(world.value.me.sites) ? (world.value.me.sites as string[]) : [];
  return (
    <>
      <div class="field">
        <span>Sites you use</span>
        <Chips
          label="Sites you use"
          options={Object.entries(SITES).filter(([k]) => k !== 'hr') as [string, string][]}
          value={sites.length ? sites : []}
          onPick={(k: string) => {
            const next = sites.includes(k) ? sites.filter((x) => x !== k) : [...sites, k];
            setMe({ sites: next.length ? next : null }, next.length ? `Rounds from ${next.map((x) => SITES[x]).join(', ')}` : 'Rounds from every site');
          }}
        />
        <small class="soft">{sites.length ? 'Only these sites. Rounds you add yourself always stay.' : 'Every site, until you pick yours.'}</small>
      </div>
      <ul class="pr-rows">
        {cut.map((x) => (
          <li class="prob round" key={x.id}>
            <DaysLeft n={x.n} c={inkOf(x)} />
            <span class="t">
              <b>{x.name}</b>
              <small>
                {[
                  `${cap(near(x.d, today.value))}${x.a ? ` at ${clock(mins(x.a))}` : ''}`,
                  x.m ? long(x.m) : '',
                  x.site && !x.name.includes(x.site) ? x.site : '',
                  x.site && !x.rated ? 'without a rating' : '',
                ]
                  .filter(Boolean)
                  .join(', ')}
              </small>
              {x.id === next?.id && try2.length > 0 && (
                <small class="warm">Before it, try {try2.map((y) => y.n).join(' and ')}.</small>
              )}
            </span>
            <span class="acts">
              {x.url && <Out x={{ n: x.name, url: x.url }} />}
              {x.ev ? (
                <Btn tight label={`${x.name} is in your plan. Change it`} onClick={() => openExam(x.ev!)}>
                  In your plan
                </Btn>
              ) : (
                <Btn tight label={`Add ${x.name} to my plan`} onClick={() => takeRound(x, true)}>
                  Add
                </Btn>
              )}
              <Btn tight kind="bare" label={`Skip ${x.name}`} onClick={() => takeRound(x, false)}>
                Skip
              </Btn>
            </span>
          </li>
        ))}
      </ul>
      {!l.length && contestsReady.value && <p class="none">No round in the next two weeks.</p>}
      {!contestsReady.value && !contestsFailed.value && (
        <p class="none" role="status">
          Getting the list of rounds.
        </p>
      )}
      {contestsFailed.value && (
        <div class="none">
          <p>The list of rounds needs a connection.</p>
          <Btn tight onClick={() => void loadContests(true)}>
            Try again
          </Btn>
        </div>
      )}
      <div class="row foot-row">
        {l.length > 4 && (
          <Btn tight onClick={() => (longer.value = !longer.value)}>
            {longer.value ? 'Show fewer' : `All ${l.length} rounds`}
          </Btn>
        )}
        <Btn tight kind="bare" onClick={() => openAdd({ kind: 'event' })}>
          Add another one
        </Btn>
      </div>
      {out.length > 0 && (
        <details class="folded">
          <summary>{many(out.length, 'round')} left out</summary>
          <ul class="pr-rows">
            {out.map((x) => (
              <li class="prob slim" key={x.id}>
                <span class="t">
                  <b>{x.name}</b>
                  <small>{shortDate(x.d)}</small>
                </span>
                <span class="acts">
                  <Btn tight label={`Add ${x.name} after all`} onClick={() => takeRound(x, true)}>
                    Add after all
                  </Btn>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
