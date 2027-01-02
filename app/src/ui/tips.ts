// A short word about whatever the cursor rests on, or the keyboard stands on. One place for all of it:
// first what the thing says about itself (data-tip, title, a spoken label), then the lists here, then its full text where the page cuts it off.
import { PARTS } from './parts';
import { onRim } from './wheel';

const TABS: Record<string, string> = {
  today: 'What to do now, and the rest of the day.',
  briefing: 'One page on where things stand and what waits for you.',
  week: 'The next seven days. Drag a task to another day.',
  subjects: 'Every topic, how well you know it, and its exams.',
  practice: 'Coding problems, one after the other, and contests.',
  roadmap: 'Your goals over the years, with dates and numbers.',
  research: 'What was found out for you, and what to do with it.',
  anchor: 'Areas beside the degree: rules, plans and notes.',
  log: 'What each day became, and what you showed.',
};
const WORDS: Record<string, string> = {
  add: 'Add a task, an exam, a subject or a thought. Key: N',
  'start now': 'Opens the large clock for this task. Its steps stand beside it.',
  'not today': 'Moves it to a later day, and the day is planned again.',
  'change today': 'Make today lighter, take it off, or add hours you are busy.',
  'back to now': 'Turns the wheel to this moment.',
  'choose your parts': 'Show or hide the parts of this page.',
  'sign in': 'Keeps your plan in your account, the same on every device.',
  'where am i?': 'Say how far your class is. The plan goes on from there.',
  'add a subject': 'From your college, from a list, or typed in.',
  'add a source': 'The book, playlist or notes you study it from.',
  'open today’s topic': 'Goes to the topic that is planned for today.',
  'i am ready': 'Ends the revision for this exam. Other work comes back.',
  'change the order': 'Put the topics in the order your class follows.',
  'add topics': 'One in each line, or paste a syllabus.',
  'share with classmates': 'A link with the subject and its topics. Nothing about you is in it.',
  'add marks': 'What you got. It becomes a result and shows weak topics.',
  'add another exam or quiz': 'With its date, and how much of the subject it covers.',
  'mistakes that repeat': 'Kinds of mistakes from your check questions. Two right answers on two days close one.',
  'how it went': 'Alone, with help, or not yet. That decides when it comes back.',
  'say how far you are': 'Mark the steps you did before, so that you begin at the right place.',
  'its own page': 'The track where it was published.',
  'set a target': 'So many solved alone, by a day you choose.',
  'i solved some of these before': 'They count as done, without a date.',
  'i solved another problem': 'Write down one that is not in a track.',
  'read it': 'Reads your public repository and looks for mistakes that repeat.',
  keep: 'Kept, and shown to you again later.',
  skip: 'It leaves the list. You can bring it back.',
  'all 13 rounds': 'Every contest that is known so far.',
  'write it': 'One line, as you would say it.',
  lighter: 'Fewer hours a day than usual.',
  normal: 'Your usual hours.',
  fuller: 'More hours a day than usual.',
  'study times': 'How long you study, and between which hours.',
  'paste my timetable': 'Text or a table from your college. Cadence reads the classes from it.',
  'add a date': 'An exam, a contest or an event.',
  'put it into my plan': 'Makes a task of it. Cadence finds the day.',
  'not for me': 'Puts it away. It stays under Dealt with.',
  'add a finding': 'A link or a fact, with what should come of it.',
  'add an area': 'A part of life with its own pages, such as health.',
  'write a page': 'Rules, a plan or notes in this area.',
  'put into a day': 'Makes a task of it.',
  'add what you did': 'Work without the clock. It counts on its own day.',
  'copy it': 'Copies the report. You choose who gets it.',
  'what is in it': 'Every line of the report, before anyone sees it.',
  'your usual hours': 'The hours your plan is built on.',
  'connect an ai': 'Lets your own AI read the plan and change it. You can end that at any time.',
  undo: 'Takes the last change back. Keys: Ctrl and Z',
  'star map': 'Every goal and step as a star, joined to what has to come first.',
  timeline: 'The same road by its dates. You can look closer.',
  'whole course': 'From the first day to graduation.',
  'a year': 'Closer: the coming year fills the page. Slide sideways for more.',
  'three months': 'Closest: the coming weeks, with every name.',
  'change what comes first': 'Say yourself which stars this one waits for.',
  ideas: 'Shows roads you have not taken yet, drawn for your year.',
  everything: 'All your goals around you.',
  'add a goal': 'Say it in your own words. Cadence draws the steps.',
  'take this road': 'Puts these steps into your plan. You can change or remove each one.',
  'look closer first': 'What each part of it asks, before you decide.',
  'draw it': 'Shows the steps first. Nothing is saved yet.',
  'open it': 'Its page: number, date, and the next step.',
  later: 'Asks again another day. Your plan stays on this device.',
  'coming up': 'The nearest dates, with the days left.',
  'your day': 'What today and this week hold.',
  'your helpers': 'What reads, plans and answers for you.',
  'how it is going': 'What you know, what moved, where the time went.',
  'waiting for you': 'Things that need one answer from you.',
  'where things stand': 'Written by your AI when one is connected, otherwise worked out from your plan.',
  'next deadlines': 'T–6 means six days are left.',
  'what really moved': 'Problems solved alone, marks, ratings, milestones. Never ticks or hours.',
  'beside your degree': 'Courses you take by your own choice.',
  finished: 'The papers are written. Nothing is planned here any more, and it still counts.',
  'papers written': 'The papers are written. Nothing is planned here any more.',
  topics: 'In the order of your class. Tap one to say how well you know it.',
  'papers and marks': 'Every quiz and exam of this subject.',
  'add one': 'A course, a playlist or a book.',
  change: 'Change what is written here.',
  'name, credits, colour, pausing': 'The settings of this subject.',
  'comes back': 'Problems you solved return after some days, so that they stay.',
  'today, in this order': 'What practice asks of you today.',
  'mistake notebook': 'One line for each mistake. Read it before a contest.',
  'code check': 'Reads your public repository for mistakes that repeat.',
  'still weak': 'Kinds of problems that went wrong more than once.',
  'contests ahead': 'Rounds in the next weeks. Add one, and the day is planned around it.',
  'add another one': 'A contest that is not in the list.',
  'i have no repository yet': 'Puts this away until you have one.',
  'is that right?': 'Correct when your course began and how long it is.',
  'add one yourself': 'A milestone in your own words.',
  'what you showed': 'Work with proof: solved alone, answered, handed in.',
  'last week': 'Last week in a few lines.',
  'in your own words': 'One line for each day, if you like.',
  'look up a day': 'Tap a bar above, or choose a date.',
  'what changed': 'Every change to your plan, who made it, and the way back.',
  'a report to share': 'For a parent or a mentor. You see every line first.',
  'a parent': 'Plain words, no topics by name.',
  'a mentor': 'With topics, problems and marks.',
  'my own ai': 'Made to be pasted into a chat.',
  'seven days': 'How far back the report goes.',
  'four weeks': 'How far back the report goes.',
  'from the first day': 'How far back the report goes.',
  'time at a screen': 'Measured by your own tracker. It is not counted as study.',
};
const KINDS: [string, string][] = [
  ['.wk-level', 'How full the week is: lighter, normal or fuller.'],
  ['.wk-top', 'Change this day: off, lighter, or busy hours.'],
  ['.wk-card.can', 'Tap to open it, or drag it to another day.'],
  ['.wk-card', 'Tap to open it. It belongs to this day.'],
  ['.wk-bar', 'How full the day is.'],
  ['.wk-week', 'Opens this week.'],
  ['.dl-tick', 'Done. Tap again to take it back.'],
  ['.dl button.t', 'Opens it: steps, day, length, and why it stands here.'],
  ['.dl .w', 'When it begins. Cadence chose the time; you can fix it.'],
  ['.tag', 'Next on the wheel. Tap to open it.'],
  ['.needle', 'Now.'],
  ['.turner .when', 'What stands at the top of the wheel.'],
  ['.centre h2 button', 'Opens the task.'],
  ['.plan-steps b', 'The order to do it in.'],
  ['.tt-one', 'Change its days or its times.'],
  ['.sj-one', 'Opens the subject. Each piece of its bar is one topic.'],
  ['.sj-top', 'Opens the topic. Its state moves by what you do.'],
  ['.trk.off', 'Switched off. Tap to look at it and switch it on.'],
  ['.trk', 'Opens the track. The bar is what you solved alone.'],
  ['.mo-list button', 'Opens this area.'],
  ['.leaf0 > summary', 'Opens and closes the page.'],
  ['.mo-finds button', 'The whole finding, and what to do with it.'],
  ['.fd-side', 'When it is worth doing, and how long it takes.'],
  ['.br-d button', 'T–6 means six days are left. Tap to open it.'],
  ['.side-dates button', 'Opens this date.'],
  ['.side-me', 'Account, study times, your data, looks and help.'],
  ['.road-word', 'A point on your road.'],
  ['.sj-mini button, .sj-two .book button', 'Opens the topic.'],
  ['.entry-part', 'Tap to begin with it. You can change every step first.'],
  ['.mo-empty .btn', 'Begins this area. You can rename or remove it.'],
  ['.chip', 'Tap to choose.'],
];
const parts = new Map(PARTS.map((p) => [p.n.toLowerCase(), p.what]));
const plain = (s?: string | null) => (s || '').replace(/\s+/g, ' ').trim();
const same = (a: string, b: string) =>
  a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');

function wordsFor(from: Element): { el: Element; say: string } | null {
  // a station of the Roadmap has a card of its own
  if (from.closest('[data-card]')) return null;
  for (let el: Element | null = from; el && el !== document.body && !el.matches('main,.app,dialog,.page,.panel'); el = el.parentElement) {
    const h = el as HTMLElement;
    // the browser's own yellow box would come a second later and say it again
    if (h.title) {
      h.dataset.tip = h.title;
      h.removeAttribute('title');
    }
    const seen = plain(h.innerText || h.textContent),
      first = plain(h.innerText?.split('\n')[0]).toLowerCase();
    if (h.dataset.tip && !same(h.dataset.tip, seen)) return { el, say: h.dataset.tip };
    const to = el.getAttribute('href')?.match(/^#(\w+)$/)?.[1];
    if (to && TABS[to] && el.matches('.side-tab,.tab')) return { el, say: el.closest('.small') ? `${el.getAttribute('aria-label')}: ${TABS[to]}` : TABS[to] };
    const part = el.matches('.entry-part,.entries button') && parts.get(first);
    if (part) return { el, say: part };
    if (el.matches('button,a,summary,h2,h3,label') && WORDS[first]) return { el, say: WORDS[first] };
    const kind = KINDS.find(([k]) => el!.matches(k));
    if (kind?.[1]) return { el, say: kind[1] };
    const spoken = plain(el.getAttribute('aria-label'));
    if (spoken && !same(spoken, seen) && el.matches('button,a,input,select,svg,span,i,[role=img],[role=switch]')) return { el, say: spoken };
    // cut off by the page: the whole of it
    if (seen && seen.length < 300 && (h.scrollWidth > h.clientWidth + 1 || h.scrollHeight > h.clientHeight + 3) && /hidden|clip/.test(getComputedStyle(h).overflow)) return { el, say: seen };
    if (el.matches('a[target=_blank]')) return { el, say: `Opens ${(el as HTMLAnchorElement).host.replace(/^www\./, '')} in a new tab.` };
    if (el.matches('button,a')) return null;
  }
  return null;
} // prettier-ignore

let box: HTMLElement | null = null,
  timer = 0,
  shown = '',
  last = 0;
function hide() {
  clearTimeout(timer);
  if (box) last = Date.now();
  box?.remove();
  box = null;
  shown = '';
}
function show(say: string, r: { left: number; right: number; top: number; bottom: number }) {
  if (box && shown === say) return;
  hide();
  box = document.createElement('div');
  box.className = 'tip';
  box.setAttribute('role', 'tooltip');
  box.textContent = say;
  // an open sheet lies above the page, so the word has to be inside it
  const sheet = [...document.querySelectorAll('dialog[open]')].pop();
  (sheet || document.body).append(box);
  shown = say;
  const w = box.offsetWidth,
    h = box.offsetHeight,
    under = r.bottom + 8 + h < innerHeight;
  box.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, (r.left + r.right) / 2 - w / 2))}px`;
  box.style.top = `${under ? r.bottom + 8 : Math.max(8, r.top - h - 8)}px`;
}
/** Waits a moment before the first word. From one thing to the next it goes at once. */
const soon = (f: () => void) => {
  clearTimeout(timer);
  timer = window.setTimeout(f, box || Date.now() - last < 400 ? 90 : 420);
};
export function watchCursor() {
  let on: Element | null = null;
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return hide();
    const t = e.target as Element;
    if (t.closest?.('.stage:not(.on)') && !t.closest('button,a,.day-panel')) {
      const s = (onRim as typeof onRim | null)?.(e.clientX, e.clientY);
      on = null;
      if (s) return soon(() => show(s, { left: e.clientX, right: e.clientX, top: e.clientY - 10, bottom: e.clientY + 14 }));
      return hide();
    }
    const w = t instanceof Element ? wordsFor(t) : null;
    if (!w) {
      on = null;
      return hide();
    }
    if (w.el === on) return;
    on = w.el;
    // on something wide the word stands where the cursor is, not in the middle of the line
    const r = w.el.getBoundingClientRect(),
      wide = r.width > 360,
      at = { left: wide ? e.clientX - 40 : r.left, right: wide ? e.clientX + 40 : r.right, top: r.top, bottom: r.height > 120 ? e.clientY + 14 : r.bottom };
    soon(() => w.el.isConnected && show(w.say, at));
  }, { passive: true }); // prettier-ignore
  addEventListener('focusin', (e) => {
    const t = e.target as Element;
    if (!t.matches?.(':focus-visible') || t.matches('input,textarea,select')) return;
    const w = wordsFor(t);
    if (w) soon(() => show(w.say, w.el.getBoundingClientRect()));
  });
  for (const k of ['pointerdown', 'keydown', 'wheel', 'blur', 'focusout'])
    addEventListener(k, () => ((on = null), hide()), { capture: true, passive: true });
  document.addEventListener('pointerleave', hide);
  document.addEventListener('scroll', hide, { capture: true, passive: true });
}
