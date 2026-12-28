// Two addresses that open something: #text shows the plan as text, and #ai=… holds changes an AI proposes.
// What stands behind "#" never leaves the browser, and nothing of it is applied without the student.
import { effect, signal } from '@preact/signals';
import { state } from '../data/account';
import { hasPlan, ready } from '../data/store';
import { say } from './kit';
import { openProposal } from './menu/ai';
import { openPlanText } from './plan-text';

const waiting = signal('');
const take = () => {
  const h = location.hash;
  if (h !== '#text' && !h.startsWith('#ai=')) return;
  // gone from the address at once, so that going back or reloading doesn't ask again
  history.replaceState(null, '', location.pathname + location.search + '#today');
  waiting.value = h;
};
export function watchAddress() {
  take();
  addEventListener('hashchange', take);
  effect(() => {
    const h = waiting.value;
    if (!h || !ready.value || (!hasPlan.value && state.value === 'starting')) return;
    waiting.value = '';
    // after the page has changed, so that the sheet opens above it
    setTimeout(() => {
      if (!hasPlan.value) say('Make your plan first, or sign in. Then open the link again.');
      else if (h === '#text') openPlanText('all', true);
      else openProposal(h);
    }, 60);
  });
}
