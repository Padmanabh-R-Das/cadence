import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { CONTESTS } from '../config';
import { PROBLEMS, STEPS } from '../content';
import { examChange, setMe } from '../data/actions';
import { problems } from '../data/plan';
import { change, today, world } from '../data/store';
import { clock, iso, near } from '../model/dates';
import { Btn, closeSheet, Icon, openSheet, Switch } from './kit';
import { complete } from './today';

interface Contest {
  p: string;
  id: string;
  name: string;
  start: string;
  dur: number;
  url: string;
  rated: boolean;
}
const contests = signal<Contest[] | null>(null),
  failed = signal(false);
const SITE: Record<string, string> = {
  cf: 'Codeforces',
  lc: 'LeetCode',
  cc: 'CodeChef',
  ac: 'AtCoder',
  hr: 'HackerRank',
};
const load = async () => {
  try {
    const r = await fetch(CONTESTS, { cache: 'no-cache' });
    contests.value = ((await r.json()) as { contests: Contest[] }).contests.map((c) => ({
      ...c,
      name: c.name.replace(/\s*[（(]AtCoder[^）)]*[）)]/, ''),
    }));
  } catch {
    failed.value = true;
  }
};

/** Solving any problem is today's coding practice, whichever one the plan had. */
const record = (key: string, n: string, url: string, again = false) =>
  complete({
    key: `${again ? 'again' : 'code'}:${key}`,
    type: 'session',
    kind: again ? 'again' : 'code',
    a: 0,
    b: 45,
    n: again ? `Solve again: ${n}` : n,
    ref: [key],
    url: url || null,
  });

export function Practice() {
  const w = world.value,
    on = w.me.practice !== 'off',
    next = problems.value.slice(0, 4),
    t = today.value;
  const again = [...w.probs.values()].filter((p) => p.nx).sort((a, b) => a.nx!.localeCompare(b.nx!)),
    due = again.filter((p) => p.nx! <= t);
  useEffect(() => {
    if (!contests.value) void load();
  }, []);
  const soon = (contests.value || []).filter(
      (c) => Date.parse(c.start) > Date.now() && Date.parse(c.start) < Date.now() + 14 * 864e5 && c.p !== 'hr',
    ),
    booked = new Set(w.dated.filter((e) => e.k === 'contest').map((e) => e.url));
  return (
    <>
      <div class="card row apart keep" style={{ paddingBlock: '14px' }}>
        <span class="grow">
          <b>Coding practice</b>
          <br />
          <small class="soft">
            Up to one problem a day, in the order of Striver's A2Z sheet. Solved ones come back later, so that they
            stick.
            {on && typeof w.me.nocode === 'string' && w.me.nocode > t ? ` Paused until ${near(w.me.nocode, t)}.` : ''}
          </small>
        </span>
        <Switch
          label="Coding practice"
          on={on}
          onFlip={() =>
            setMe(
              { practice: on ? 'off' : 'a2z', nocode: null },
              on ? 'Coding practice is off' : 'Coding practice is on',
            )
          }
        />
      </div>
      {on && (
        <div class="cols">
          <section>
            <div class="head" style={{ marginTop: '26px' }}>
              <h2>Next problems</h2>
            </div>
            <div class="card">
              <ul class="list">
                {next.map((p) => (
                  <li key={p.key} class="row keep">
                    <span class="grow">
                      <b>{p.n}</b>
                      <br />
                      <small class="soft">
                        {STEPS[p.step - 1]}
                        {p.d ? `, ${{ e: 'easy', m: 'medium', h: 'hard' }[p.d]}` : ''}
                      </small>
                    </span>
                    <a class="btn tight" href={p.url} target="_blank" rel="noopener" aria-label={`Open ${p.n}`}>
                      Open
                    </a>
                    <Btn tight label={`Solved: ${p.n}`} onClick={() => record(p.key, p.n, p.url)}>
                      Solved
                    </Btn>
                  </li>
                ))}
                {!next.length && <li class="empty">You have solved the whole sheet.</li>}
              </ul>
              <div class="after" style={{ margin: '0 -11px 6px' }}>
                <Btn kind="bare" tight onClick={() => openSheet('Choose a step', () => <Steps />)}>
                  Choose another step
                </Btn>
              </div>
            </div>
          </section>
          <section>
            <div class="head" style={{ marginTop: '26px' }}>
              <h2>Solve again</h2>
            </div>
            <div class="card">
              <ul class="list">
                {(due.length ? due : again.slice(0, 3)).slice(0, 6).map((p) => (
                  <li key={p.id} class="row keep">
                    <span class="grow">
                      <b>{String(p.n2 || p.id)}</b>
                      <br />
                      <small class="soft">
                        {p.nx! <= t ? 'Due now' : `Comes back ${near(p.nx!, t)}`}
                        {p.st === 'help' ? ', needed help last time' : ''}
                      </small>
                    </span>
                    {p.url && (
                      <a
                        class="btn tight"
                        href={String(p.url)}
                        target="_blank"
                        rel="noopener"
                        aria-label={`Open ${p.n2 || p.id}`}
                      >
                        Open
                      </a>
                    )}
                    {p.nx! <= t && (
                      <Btn
                        tight
                        label={`Solved again: ${p.n2 || p.id}`}
                        onClick={() => record(p.id, String(p.n2 || p.id), String(p.url || ''), true)}
                      >
                        Solved
                      </Btn>
                    )}
                  </li>
                ))}
                {!again.length && <li class="empty">Problems you solve come back here after a week.</li>}
              </ul>
            </div>
          </section>
        </div>
      )}
      <div class="head">
        <h2>Coding contests</h2>
      </div>
      <div class="card">
        <ul class="list">
          {soon.slice(0, 12).map((c) => {
            const s = new Date(c.start),
              d = iso(s),
              has = booked.has(c.url),
              hm = `${String(s.getHours()).padStart(2, '0')}:${String(s.getMinutes()).padStart(2, '0')}`,
              e = new Date(s.getTime() + c.dur * 6e4),
              to = `${String(e.getHours()).padStart(2, '0')}:${String(e.getMinutes()).padStart(2, '0')}`;
            return (
              <li key={c.id} class="row keep">
                <span class="grow">
                  <b>{c.name}</b>
                  <br />
                  <small class="soft">
                    {SITE[c.p]}, {near(d, t)} at {clock(s.getHours() * 60 + s.getMinutes())}
                  </small>
                </span>
                <a class="icon" href={c.url} target="_blank" rel="noopener" aria-label={`Open ${c.name}`}>
                  <Icon n="out" size={20} />
                </a>
                {has ? (
                  <span class="soft">In your plan</span>
                ) : (
                  <Btn
                    tight
                    label={`Add ${c.name} to my plan`}
                    onClick={() => change([examChange(c.name, null, d, hm, to, 'contest', c.url)], `Added ${c.name}`)}
                  >
                    Add
                  </Btn>
                )}
              </li>
            );
          })}
          {contests.value && !soon.length && <li class="empty">No contests in the next two weeks.</li>}
          {failed.value && <li class="empty">The contest list needs a connection.</li>}
        </ul>
      </div>
    </>
  );
}
function Steps() {
  const w = world.value,
    at = Number(w.me.pstep || 1);
  return (
    <div>
      <p class="soft">Problems start from the step you choose. The ones before it come after.</p>
      <ul class="list">
        {STEPS.map((n, i) => {
          const l = PROBLEMS.filter((p) => p.step === i + 1),
            got = l.filter((p) => w.probs.has(p.key)).length;
          return (
            <li key={n}>
              <button
                type="button"
                class="entry"
                onClick={() => {
                  closeSheet();
                  setMe({ pstep: i + 1 }, `Starting from ${n}`);
                }}
              >
                <span class="grow">
                  <b>{n}</b>
                  <small class="soft">{got === l.length ? 'All solved' : got ? 'Started' : 'Not started'}</small>
                </span>
                {at === i + 1 && <Icon n="tick" size={20} />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
