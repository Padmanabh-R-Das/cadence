// Which parts of a page are shown and in which order. The rules are in model/parts/tune.ts.
import type { ComponentChildren } from 'preact';
import { run } from '../data/parts';
import { world } from '../data/store';
import { pageView, placePart, shapePart, usualPage, type Page } from '../model/parts/tune';
import { Btn, closeSheet, Icon, openSheet, Switch } from './kit';

export const openTune = (p: Page) => openSheet('Your parts', () => <Tune p={p} />);
function Tune({ p }: { p: Page }) {
  const w = world.value,
    v = pageView(w, p),
    shown = v.parts.filter((x) => !x.must);
  return (
    <div class="stack">
      <p class="soft">
        Switch off what you don't use, and put first what you look at most. Nothing is lost: a part comes back with one
        tap.
      </p>
      <ul class="list" style={{ paddingRight: '8px' }}>
        {[...shown, ...v.hidden].map((x) => {
          const on = x.shape !== 'hide',
            i = v.parts.indexOf(x),
            j = shown.indexOf(x);
          return (
            <li class="row keep" key={x.id}>
              <b class="grow">{x.n}</b>
              {on && (
                <>
                  <button
                    type="button"
                    class="icon"
                    aria-label={`${x.n}: further up`}
                    disabled={!j}
                    style={{ opacity: j ? 1 : 0.25 }}
                    onClick={() => run(placePart(w, p, x.id, v.parts.indexOf(shown[j - 1])))}
                  >
                    <Icon n="up" size={20} />
                  </button>
                  <button
                    type="button"
                    class="icon"
                    aria-label={`${x.n}: further down`}
                    disabled={j === shown.length - 1}
                    style={{ opacity: j < shown.length - 1 ? 1 : 0.25 }}
                    onClick={() => run(placePart(w, p, x.id, i + 1))}
                  >
                    <Icon n="down" size={20} />
                  </button>
                </>
              )}
              <Switch label={x.n} on={on} onFlip={() => run(shapePart(w, p, x.id, on ? 'hide' : 'show'))} />
            </li>
          );
        })}
      </ul>
      {!v.usual && (
        <Btn wide onClick={() => run(usualPage(w, p))}>
          The usual page again
        </Btn>
      )}
      <Btn kind="main" wide onClick={() => closeSheet()}>
        Finished
      </Btn>
    </div>
  );
}

/** The way in, at the foot of a page. */
export const TuneLink = ({ p }: { p: Page }) => (
  <button type="button" class="mini-btn lean tune-link" onClick={() => openTune(p)}>
    Choose your parts
  </button>
);

/** One part of a page: its small dial, its name, one line of truth, and what it holds. */
export const Sec = ({
  id,
  n,
  what,
  dial,
  act,
  children,
}: {
  id: string;
  n: string;
  what: ComponentChildren;
  dial: ComponentChildren;
  act?: ComponentChildren;
  children?: ComponentChildren;
}) => (
  <section class="sec" id={`sec-${id}`} aria-label={n}>
    <header>
      {dial}
      <div>
        <h2>{n}</h2>
        <p class="hint">{what}</p>
      </div>
      {act}
    </header>
    {children}
  </section>
);
