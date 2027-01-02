// How the link to the laptop stands, and the one-tap questions about steps it isn't sure of. The view is ui/laptop.tsx.
import { effect, signal } from '@preact/signals';
import { render } from 'preact';
import { answer, confirms, link, version } from '../data/companion';
import { talks } from '../model/companion';
import { Btn, closeSheet } from './kit';

export const linkSays = () =>
  ({ off: 'not set up', looking: 'looking…', connected: 'connected', absent: 'not found' })[link.value];
export const openCompanion = () => {
  closeSheet(true);
  location.hash = '#laptop';
};

const Asks = () => (
  <>
    {/* the Laptop view lists them itself */}
    {at.value !== '#laptop' &&
      !(at.value === '#companion' && talks(version.value)) &&
      confirms.value.slice(0, 1).map((c) => (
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
const at = signal(typeof location === 'object' ? location.hash : '');
if (typeof addEventListener === 'function') addEventListener('hashchange', () => (at.value = location.hash));
/** The question is only drawn once there is one. */
export function watchAsks() {
  let box: HTMLElement | null = null;
  effect(() => {
    if (!confirms.value.length || box) return;
    box = document.body.appendChild(document.createElement('div'));
    render(<Asks />, box);
  });
}
