// Cadence-Anchor: what a student keeps beside the degree, area by area. Each area has its own pages, written by hand or by the student's AI.
import { Lead } from './hint';
import { phone } from './phone';
import { signal } from '@preact/signals';
import { more } from '../data/more';
import { change, newId, today } from '../data/store';
import { shortDate } from '../model/dates';
import { put, type Area, type Page } from '../model/more';
import { openAdd } from './forms';
import { Btn, closeSheet, Field, openSheet, val } from './kit';
import './more.css';
import { FindLine } from './research';
import { Fold, Text } from './text';

const at = signal('');
const IDEAS: [string, string, string][] = [
  ['💪', 'Health', 'Training, food, sleep'],
  ['📜', 'Languages', 'Reading, writing, speaking'],
  ['🎵', 'Arts', 'Music, drawing, craft'],
  ['🪙', 'Earning', 'The first money, and what leads to it'],
];
const make = (n: string, ic: string | null, say: string | null) => {
  const l = more.value.areas,
    id = newId('ar');
  change([put('area', id, '', { n, ic, say, c: l.length % 8, o: Math.max(-1, ...l.map((x) => x.o || 0)) + 1 })], `Added the area ${n}`);
  at.value = id;
}; // prettier-ignore

function AreaForm({ x }: { x?: Area }) {
  const f = signal({ n: x?.n || '', ic: x?.ic || '', say: x?.say || '' }),
    set = (k: 'n' | 'ic' | 'say') => (e: Event) => (f.value = { ...f.value, [k]: val(e) });
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const { n, ic, say } = f.value;
        if (n.trim().length < 2) return;
        if (x) change([{ b: 'setup', id: x.id, f: { n: n.trim(), ic: ic.trim() || null, say: say.trim() || null } }], `${n.trim()} saved`);
        else make(n.trim(), ic.trim() || null, say.trim() || null);
        closeSheet(true);
      }}
    >
      <Field label="Its name">
        <input class="in" maxLength={40} defaultValue={f.value.n} onInput={set('n')} />
      </Field>
      <Field label="What it is for, in one line">
        <input class="in" maxLength={120} defaultValue={f.value.say} onInput={set('say')} />
      </Field>
      <Field label="A sign, if you like">
        <input class="in" maxLength={4} placeholder="📜" defaultValue={f.value.ic} onInput={set('ic')} />
      </Field>
      <Btn kind="main" type="submit">
        Save
      </Btn>
      {x && (
        <Btn
          kind="warn"
          onClick={() => {
            change(
              [
                { b: 'setup', id: x.id, f: { del: 1 } },
                ...more.value.pages.filter((p) => p.ar === x.id).map((p) => put('page', p.id, p.d, { del: 1 })),
              ],
              `Removed ${x.n} and its pages`,
            );
            at.value = '';
            closeSheet(true);
          }}
        >
          Remove this area and its pages
        </Btn>
      )}
    </form>
  );
} // prettier-ignore
function PageForm({ ar, x }: { ar: string; x?: Page }) {
  const f = signal({ n: x?.n || '', t: x?.t || '' });
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const { n, t } = f.value;
        if (n.trim().length < 2) return;
        const d = x?.d || today.value;
        change([put('page', x?.id || newId('pg'), d, { ar, n: n.trim(), t: t.slice(0, 20000), op: 1 })], `${n.trim()} saved`);
        closeSheet(true);
      }}
    >
      <Field label="Title">
        <input class="in" maxLength={90} defaultValue={f.value.n} onInput={(e) => (f.value = { ...f.value, n: val(e) })} />
      </Field>
      <Field label="Text" hint="A line that begins with - becomes a point, and one with ## a heading.">
        <textarea class="in tall" maxLength={20000} defaultValue={f.value.t} onInput={(e) => (f.value = { ...f.value, t: val(e) })} />
      </Field>
      <Btn kind="main" type="submit">
        Save
      </Btn>
      {x && (
        <Btn
          kind="warn"
          onClick={() => {
            change([put('page', x.id, x.d, { del: 1 })], `Removed the page ${x.n}`);
            closeSheet(true);
          }}
        >
          Remove this page
        </Btn>
      )}
    </form>
  );
} // prettier-ignore

export function Anchor() {
  const { areas, pages, finds } = more.value,
    x = areas.find((a) => a.id === at.value) || areas[0],
    mine = x ? pages.filter((p) => p.ar === x.id) : [],
    seen = x ? finds.filter((f) => f.ar === x.id && f.st !== 'no' && f.st !== 'done') : [];
  return (
    <div class="mo-page">
      <header class="mo-head">
        <div>
          <h1>Cadence-Anchor</h1>
          {phone.value ? (
            <Lead id="anchor" about="What Cadence-Anchor is">
              What holds you steady beside your degree: health, languages, arts, earning. Each area has its own rules, plan and
              notes.
            </Lead>
          ) : (
            <>
              <p>What holds you steady beside your degree: health, languages, arts, earning.</p>
              <p>What you keep beside your degree, each with its own rules, plan and notes.</p>
            </>
          )}
        </div>
        <Btn onClick={() => openSheet('A new area', () => <AreaForm />)}>Add an area</Btn>
      </header>
      {!x ? (
        <section class="page mo-empty">
          <h2>Begin with one</h2>
          <p>
            An area holds what doesn’t belong to a subject: the rules you set yourself, a plan for the years, notes. Your
            AI can write here too.
          </p>
          <div class="row">
            {IDEAS.map(([ic, n, say]) => (
              <Btn key={n} onClick={() => make(n, ic, say)}>
                {ic} {n}
              </Btn>
            ))}
          </div>
        </section>
      ) : (
        <div class="mo-two">
          <nav class="page mo-list" aria-label="Areas">
            {areas.map((a) => {
              const n = pages.filter((p) => p.ar === a.id).length;
              return (
                <button
                  type="button"
                  key={a.id}
                  class={a.id === x.id ? 'on' : ''}
                  aria-current={a.id === x.id || undefined}
                  style={{ '--c': `var(--s${(a.c || 0) % 8})` }}
                  onClick={() => (at.value = a.id)}
                >
                  <i>{a.ic || a.n[0]}</i>
                  <span>
                    <b>{a.n}</b>
                    {a.say && <small>{a.say}</small>}
                  </span>
                  <em>{n || ''}</em>
                </button>
              );
            })}
          </nav>
          <div class="mo-main" style={{ '--c': `var(--s${(x.c || 0) % 8})` }}>
            <header>
              <h2>
                <i>{x.ic || x.n[0]}</i> {x.n}
              </h2>
              <span class="row keep">
                <Btn tight onClick={() => openSheet(`A page in ${x.n}`, () => <PageForm ar={x.id} />)}>
                  Write a page
                </Btn>
                <Btn tight onClick={() => openAdd({ kind: 'task' })}>
                  Put into a day
                </Btn>
                <Btn tight kind="bare" onClick={() => openSheet(x.n, () => <AreaForm x={x} />)}>
                  Edit
                </Btn>
              </span>
            </header>
            {mine.map((p) => (
              <Fold key={p.id} n={p.n} side={shortDate(p.d)} open={!!p.op}>
                <Text t={p.t} />
                <Btn tight kind="bare" onClick={() => openSheet(p.n, () => <PageForm ar={x.id} x={p} />)}>
                  Edit this page
                </Btn>
              </Fold>
            ))}
            {!mine.length && <p class="none">No page yet. Write the first one: the rules you set yourself, or where you want to be.</p>}
            {seen.length > 0 && (
              <section class="page mo-sec">
                <h3 class="eb">Found for {x.n}</h3>
                <ul class="mo-finds">
                  {seen.slice(0, 6).map((f) => (
                    <FindLine key={f.id} x={f} />
                  ))}
                </ul>
                {seen.length > 6 && <a href="#research">All {seen.length} in Research</a>}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
} // prettier-ignore
