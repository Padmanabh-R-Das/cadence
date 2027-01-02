// Research: what was found out, what it means, and what to do with it. A finding becomes a task with one tap.
import { Lead } from './hint';
import { signal } from '@preact/signals';
import { more } from '../data/more';
import { change, newId, today } from '../data/store';
import { near } from '../model/dates';
import { put, type Finding } from '../model/more';
import { Btn, closeSheet, Field, openSheet, say, val } from './kit';
import './more.css';
import { Text } from './text';

const show = signal<'open' | 'keep' | 'done' | 'all'>('open'),
  area = signal(''),
  find = signal(''),
  upTo = signal(12);
const mark = (x: Finding, st: string | null, text: string) => change([put('find', x.id, x.d, { st })], text);
const minutes = (s?: string | null) => {
  const m = String(s || '').match(/(\d+)(?:\s*-\s*\d+)?\s*(min|h)/i);
  return m ? Math.max(15, Math.min(180, Number(m[1]) * (m[2].toLowerCase() === 'h' ? 60 : 1))) : 30;
};
/** The task it leads to. It waits in the plan like any other, and leads back to where it was found. */
const intoPlan = (x: Finding) =>
  change(
    [
      { b: 'tasks', id: newId('k'), f: { k: 'task', n: (x.act || x.n).slice(0, 140), m: minutes(x.ef), note: x.n, url: x.url && /^https:/.test(x.url) ? x.url : null } },
      put('find', x.id, x.d, { st: 'done' }),
    ],
    'It is in your plan now',
  ); // prettier-ignore
function Whole({ x }: { x: Finding }) {
  return (
    <div class="stack">
      <p class="soft">
        {[near(x.d, today.value).replace(/^./, (c) => c.toUpperCase()), x.cf && `${x.cf}`, x.gl].filter(Boolean).join('. ')}
      </p>
      {x.t && <Text t={x.t} />}
      {!!x.l?.length && <Text t={x.l.map((y) => `- ${y}`).join('\n')} />}
      {x.act && (
        <div class="say">
          <b>What to do</b>
          <p>{x.act}</p>
          <small class="soft">{[x.ef, x.wh].filter(Boolean).join(', ')}</small>
        </div>
      )}
      <div class="row">
        {x.act && x.st !== 'done' && <Btn kind="main" onClick={() => { intoPlan(x); closeSheet(true); }}>Put it into my plan</Btn>}
        {x.st !== 'keep' && <Btn onClick={() => { mark(x, 'keep', 'Kept'); closeSheet(true); }}>Keep it</Btn>}
        <Btn onClick={() => { mark(x, x.st === 'no' ? null : 'no', x.st === 'no' ? 'It is back' : 'Put away'); closeSheet(true); }}>{x.st === 'no' ? 'Bring it back' : 'Not for me'}</Btn>
      </div>
      <ReplacedBy x={x} />
      {x.url && <a href={x.url} target="_blank" rel="noopener noreferrer">Where it was found</a>}
    </div>
  );
} // prettier-ignore
/** A finding that turned out wrong or old points at the one that replaces it, and greys out under it. */
function ReplacedBy({ x }: { x: Finding }) {
  const others = more.value.finds.filter((y) => y.id !== x.id && !y.rb && y.rb !== x.id);
  if (!others.length && !x.rb) return null;
  return (
    <Field label="Replaced by a newer finding">
      <select
        class="in"
        value={x.rb || ''}
        onChange={(e) => {
          const by = val(e) || null;
          change([put('find', x.id, x.d, { rb: by })], by ? 'Marked as replaced' : 'Not replaced any more');
          closeSheet(true);
        }}
      >
        <option value="">Not replaced</option>
        {others.map((y) => (
          <option key={y.id} value={y.id}>
            {y.n.slice(0, 80)}
          </option>
        ))}
      </select>
    </Field>
  );
}
export const FindLine = ({ x }: { x: Finding }) => {
  const ar = more.value.areas.find((a) => a.id === x.ar),
    old = more.value.finds.filter((y) => y.rb === x.id);
  return (
    <li>
      <button type="button" onClick={() => openSheet(x.n, () => <Whole x={x} />)}>
        <b>{x.n}</b>
        {x.t && <small>{x.t.replace(/\s+/g, ' ')}</small>}
        {x.act && (
          <em>
            <b>Do:</b> {x.act}
          </em>
        )}
      </button>
      <span class="fd-side">
        {ar && (
          <small class="fd-ar" style={{ '--c': `var(--s${(ar.c || 0) % 8})` }}>
            {ar.n}
          </small>
        )}
        <small>{x.wh || near(x.d, today.value)}</small>
        {x.ef && <small>{x.ef}</small>}
      </span>
      {old.map((y) => (
        <button type="button" key={y.id} class="fd-old" onClick={() => openSheet(y.n, () => <Whole x={y} />)}>
          <small>Replaced by the finding above:</small> <s>{y.n}</s>
        </button>
      ))}
    </li>
  );
};
function Form() {
  const f = signal({ n: '', url: '', act: '' });
  const set = (k: 'n' | 'url' | 'act') => (e: Event) => (f.value = { ...f.value, [k]: val(e) });
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const { n, url, act } = f.value;
        if (n.trim().length < 3) return say('Write in one line what you found.');
        if (url && !/^https:\/\/\S+$/.test(url.trim())) return say('A link begins with https://');
        change([put('find', newId('fd'), today.value, { n: n.trim(), url: url.trim() || null, act: act.trim() || null, st: 'keep' })], 'Kept in Research');
        closeSheet(true);
      }}
    >
      <Field label="What did you find?">
        <input class="in" maxLength={160} onInput={set('n')} />
      </Field>
      <Field label="Its link">
        <input class="in" type="url" placeholder="https://" onInput={set('url')} />
      </Field>
      <Field label="What should come of it?">
        <input class="in" maxLength={200} placeholder="Read the first chapter" onInput={set('act')} />
      </Field>
      <Btn kind="main" type="submit">
        Keep it
      </Btn>
    </form>
  );
} // prettier-ignore

export function Research() {
  const { finds, areas } = more.value,
    q = find.value.trim().toLowerCase(),
    is = (x: Finding) =>
      show.value === 'all' ? true : show.value === 'keep' ? x.st === 'keep' : show.value === 'done' ? x.st === 'done' || x.st === 'no' : !x.st,
    standing = (x: Finding) => !x.rb || !finds.some((y) => y.id === x.rb), // a replaced one is shown under its replacement
    l = finds.filter((x) => standing(x) && is(x) && (!area.value || x.ar === area.value) && (!q || `${x.n} ${x.t} ${x.act} ${x.gl}`.toLowerCase().includes(q))),
    used = areas.filter((a) => finds.some((x) => x.ar === a.id)),
    cut = l.slice(0, upTo.value),
    days = [...new Set(cut.map((x) => x.d))],
    n = (k: string) => finds.filter((x) => (k === 'open' ? !x.st : k === 'keep' ? x.st === 'keep' : k === 'done' ? x.st === 'done' || x.st === 'no' : true)).length;
  return (
    <div class="mo-page">
      <header class="mo-head">
        <div>
          <h1>Research</h1>
          <Lead id="research" about="What Research is">What was found out, what it means for you, and what to do with it.</Lead>
        </div>
        <Btn onClick={() => openSheet('Something you found', () => <Form />)}>Add a finding</Btn>
      </header>
      {!finds.length ? (
        <section class="page mo-empty">
          <h2>Nothing here yet</h2>
          <p>
            Keep a link you found with one line on what should come of it. If an AI agent is connected (Settings, Change the
            plan with AI), it can bring its findings here: scholarships, contests, what companies ask for.
          </p>
          <div class="row">
            <Btn kind="main" onClick={() => openSheet('Something you found', () => <Form />)}>Add a finding</Btn>
          </div>
        </section>
      ) : (
        <>
          <div class="fd-bar">
            <div class="seg" role="group" aria-label="Which findings">
              {([['open', 'New'], ['keep', 'Kept'], ['done', 'Dealt with'], ['all', 'All']] as const).map(([k, t]) => (
                <button type="button" key={k} aria-pressed={show.value === k} onClick={() => { show.value = k; upTo.value = 12; }}>
                  {t} <i>{n(k)}</i>
                </button>
              ))}
            </div>
            {used.length > 1 && (
              <select class="in" aria-label="Area" value={area.value} onChange={(e) => { area.value = val(e); upTo.value = 12; }}>
                <option value="">Every area</option>
                {used.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.ic} {a.n}
                  </option>
                ))}
              </select>
            )}
            <input class="in" type="search" placeholder="Search" aria-label="Search the findings" value={find.value} onInput={(e) => { find.value = val(e); upTo.value = 12; }} />
          </div>
          {days.map((d) => (
            <section class="page mo-sec" key={d}>
              <h3 class="eb">Found {near(d, today.value)}</h3>
              <ul class="mo-finds">
                {cut.filter((x) => x.d === d).map((x) => (
                  <FindLine key={x.id} x={x} />
                ))}
              </ul>
            </section>
          ))}
          {!l.length && <p class="none">Nothing fits this choice.</p>}
          {l.length > cut.length && <Btn onClick={() => (upTo.value += 20)}>Show more, {l.length - cut.length} left</Btn>}
        </>
      )}
    </div>
  );
} // prettier-ignore
