// The bars of a phone step aside while the page is read: scrolling down slides the top bar and the switch away and makes the
// tabs smaller; scrolling up brings them back. Only classes on <body> are set here; phone.css does the rest.
import { headAway } from '../model/bars';
import { phone } from './phone';

let last = 0,
  away = false,
  wait = 0;
function look() {
  wait = 0;
  const y = Math.max(0, scrollY),
    on = phone.peek() && !document.body.classList.contains('touring');
  away = on && headAway(away, last, y);
  if (Math.abs(y - last) > 6 || y < 72) last = y;
  document.body.classList.toggle('head-away', away);
  document.body.classList.toggle('read-on', on && y > 4);
}
addEventListener(
  'scroll',
  () => {
    if (!wait) wait = requestAnimationFrame(look);
  },
  { passive: true },
);
/** A new page begins with its bars. */
addEventListener('hashchange', () => {
  away = false;
  last = 0;
  document.body.classList.remove('head-away', 'read-on');
});
