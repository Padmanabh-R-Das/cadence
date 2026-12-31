// The book under the wheel. Its first page names every part of the day; a part opens by turning the leaf.
// The student decides which parts are in the book, and the ones left out wait at its end.
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { setMe } from '../data/actions';
import { today, world } from '../data/store';
import { partsOn } from '../model/parts/settle';
import { Btn, closeSheet, openSheet, Switch } from './kit';
import { GROUPS, PARTS, type Part } from './parts';
import { innerPage, phone, showPart } from './phone';
import { calm } from './round';

export const opened = signal('');
/** The part whose page is still in sight while the leaf turns back. */
const seen = signal('');
const hidden = () => new Set(((world.value.me as unknown as { hid?: string[] | null }).hid || []) as string[]);
const shown = () => {
  const first = partsOn(world.value, today.value);
  return PARTS.filter((p) => !hidden().has(p.id) && (!first || first.has(p.id)));
};
/** In the first week: the parts still to come, each with one line on what it does. One tap opens any of them now. */
const Later = () => {
  const first = partsOn(world.value, today.value);
  const l = first ? PARTS.filter((p) => !first.has(p.id) && !hidden().has(p.id)) : [];
  if (!l.length) return null;
  return (
    <details class="later-parts">
      <summary>More parts, and what each does ({l.length})</summary>
      <p class="soft">They arrive one by one this week. Open any of them now if you like.</p>
      <ul class="list">
        {l.map((p) => (
          <li key={p.id}>
            <button type="button" class="later-part" onClick={() => openPart(p.id)}>
              <b>{p.n}</b>
              <small class="soft">{p.what}</small>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
};
export function openPart(id: string) {
  if (phone.value && id) showPart('today', 'parts');
  opened.value = id;
  if (id) seen.value = id;
}
innerPage(
  'part',
  () => !!opened.value,
  () => (opened.value = ''),
);
const Entry = ({ p }: { p: Part }) => (
  <button type="button" class="entry-part" id={`part-${p.id}`} onClick={() => openPart(p.id)}>
    {p.small()}
    <span>
      <b>{p.n}</b>
      <small>{p.line()}</small>
    </span>
  </button>
);
const Groups = ({ of }: { of: number[] }) => (
  <>
    {of.map((g) => {
      const l = shown().filter((p) => p.g === g);
      return (
        <section class="group" key={g}>
          <h3>{GROUPS[g]}</h3>
          {l.map((p) => (
            <Entry key={p.id} p={p} />
          ))}
          {g === 3 && <Later />}
          {g === 3 && (
            <button
              type="button"
              class="mini-btn"
              style={{ margin: '4px 0 0 -8px' }}
              onClick={() => openSheet('Your parts', () => <Choose />)}
            >
              Choose your parts
            </button>
          )}
        </section>
      );
    })}
  </>
);
function Choose() {
  const h = hidden();
  return (
    <div class="stack">
      <p class="soft">
        Switch off what you don't use. Nothing is lost: it keeps working behind the page, and comes back with one tap.
      </p>
      <ul class="list">
        {PARTS.map((p) => (
          <li class="row keep" key={p.id}>
            <span class="grow">
              <b>{p.n}</b>
              <br />
              <small class="soft">{p.what}</small>
            </span>
            <Switch
              label={p.n}
              on={!h.has(p.id)}
              onFlip={() => {
                const n = new Set(h);
                if (!n.delete(p.id)) n.add(p.id);
                setMe({ hid: [...n] } as never);
              }}
            />
          </li>
        ))}
      </ul>
      <Btn kind="main" wide onClick={() => closeSheet()}>
        Finished
      </Btn>
    </div>
  );
}
const Nav = ({ p }: { p: Part }) => {
  const l = shown(),
    next = l[(l.indexOf(p) + 1) % l.length];
  return (
    <div class="part-nav">
      <button type="button" onClick={() => openPart('')}>
        All parts
      </button>
      {next && next !== p && (
        <button type="button" onClick={() => openPart(next.id)}>
          Next: {next.n}
        </button>
      )}
    </div>
  );
};
const Intro = ({ p }: { p: Part }) => (
  <>
    {p.big()}
    <div>
      <h2>{p.n}</h2>
      <p class="what">{p.what}</p>
      <p class="how">{p.key()}</p>
    </div>
  </>
);

export function Book({ wide }: { wide: boolean }) {
  const at = PARTS.find((x) => x.id === opened.value) || null,
    p = at || PARTS.find((x) => x.id === seen.value) || null,
    box = useRef<HTMLDivElement>(null),
    was = useRef('');
  useEffect(() => {
    if (!at && !was.current) return;
    const from = was.current;
    was.current = at?.id || '';
    if (phone.value && at) return scrollTo({ top: 0, behavior: 'instant' });
    const top = box.current!.getBoundingClientRect().top;
    // the page that was turned should be in sight, but the screen must not jump when it already is
    if (at && (top < 0 || top > innerHeight * (wide ? 0.55 : 0.3)))
      box.current!.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
    if (!at && from) document.getElementById(`part-${from}`)?.focus({ preventScroll: true });
  }, [at?.id]);
  useEffect(() => {
    if (at) return;
    const t = setTimeout(() => (seen.value = ''), 600);
    return () => clearTimeout(t);
  }, [at]);
  if (!wide)
    return (
      <div class="book" ref={box}>
        {at ? (
          <div class="page" key={at.id}>
            <Nav p={at} />
            <div class="intro">
              <Intro p={at} />
            </div>
            {at.body()}
          </div>
        ) : (
          <div class="page home-page" key="home">
            <Groups of={[0, 1, 2, 3]} />
          </div>
        )}
      </div>
    );
  return (
    <div class={`book ${at ? 'open' : ''}`} ref={box}>
      <div class="page left" inert={!!at}>
        <Groups of={[0, 1]} />
      </div>
      <div class="page right" inert={!at}>
        {p && (
          <>
            <Nav p={p} />
            {p.body()}
          </>
        )}
      </div>
      <div class="leaf-turn">
        <div class="page front" inert={!!at}>
          <Groups of={[2, 3]} />
        </div>
        <div class="page back intro" inert={!at}>
          {p && <Intro p={p} />}
        </div>
      </div>
      <div class="fold" aria-hidden="true" />
    </div>
  );
}
