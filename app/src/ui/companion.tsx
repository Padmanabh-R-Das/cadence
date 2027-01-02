// Settings, "Laptop companion": turn the link on or off, and the one-tap questions about steps the laptop isn't sure of.
import { effect } from '@preact/signals';
import { render } from 'preact';
import { answer, confirms, link, pair, pairing, unpair } from '../data/companion';
import { Btn, openSheet } from './kit';

export const linkSays = () =>
  ({ off: 'not set up', looking: 'looking…', connected: 'connected', absent: 'not found' })[link.value];
export const openCompanion = () => openSheet('Laptop companion', () => <Companion />);

function Companion() {
  const l = link.value,
    p = pairing.value;
  return (
    <div class="stack">
      <p>
        A small program on your own laptop. It starts a session when you open the work that is planned, stops it after
        five minutes away, marks steps it has seen done, and fills the Log's time at a screen. No AI and no account with
        anyone.
      </p>
      <p role="status">
        <b>{linkSays()[0].toUpperCase() + linkSays().slice(1)}</b>
      </p>
      {p && (
        <div class="say stack tight" role="status">
          {p.code && <b class="count-big">{p.code.slice(0, 3) + ' ' + p.code.slice(3)}</b>}
          <span>{p.say}</span>
        </div>
      )}
      {l === 'off' || l === 'looking' ? (
        <Btn kind="main" wide disabled={l === 'looking'} onClick={() => void pair()}>
          Connect
        </Btn>
      ) : (
        <Btn wide onClick={() => void unpair()}>
          Disconnect
        </Btn>
      )}
      <p class="soft small">
        Window titles and addresses stay on the laptop. Cadence receives today's minutes by task, kind, app, site and
        file name. It is in the companion folder of Cadence's repository.
      </p>
    </div>
  );
}

const Asks = () => (
  <>
    {confirms.value.slice(0, 1).map((c) => (
      <div
        key={c.key + c.step}
        class="say stack tight"
        role="dialog"
        aria-label="Did you do this step?"
        style="position:fixed;z-index:60;left:12px;right:12px;bottom:84px;max-width:420px;margin:0 auto;background:var(--card, var(--bg, #fff));border:1px solid var(--edge);border-radius:12px;padding:12px;box-shadow:0 6px 24px rgb(0 0 0 / 25%)"
      >
        <b>Did you do this step?</b>
        <span>{c.name}</span>
        <small class="soft">{c.evidence}</small>
        <div class="row">
          <Btn kind="main" tight onClick={() => answer(c, true)}>
            Yes
          </Btn>
          <Btn tight onClick={() => answer(c, false)}>
            No
          </Btn>
        </div>
      </div>
    ))}
  </>
);
/** The question is only drawn once there is one. */
export function watchAsks() {
  let at: HTMLElement | null = null;
  effect(() => {
    if (!confirms.value.length || at) return;
    at = document.body.appendChild(document.createElement('div'));
    render(<Asks />, at);
  });
}
