// The one way a practice result is given outside a running clock, and the one way a problem is started from its list.

import { mark, planAlso, reset } from '../data/practice';
import { after } from '../data/after';
import { minute, plan } from '../data/plan';
import { today, world } from '../data/store';
import { needsCheck } from '../model/parts/answers';
import { openUrl, type How, type Prob } from '../model/parts/practice';
import { opened } from './book';
import { Btn, buzz, closeSheet, openSheet, smooth } from './kit';
import { begin, large } from './live';
import { backToNow } from './wheel';

/** The three answers, in words that can't be read as "I haven't done it". */
export const HOWS: [How, string][] = [
  ['alone', 'Solved alone'],
  ['help', 'Solved with help'],
  ['no', 'Tried, not solved'],
];

/**
 * Keeps a result given in Practice, for work done outside Cadence. The first one of a day, or one right after another, first
 * asks whether the problem was worked on at all: "no" records nothing. Today's tick and a session need no such question.
 */
export function record(x: Pick<Prob, 'key' | 'n' | 'url'> & { lv?: string }, how: How, file?: string) {
  buzz();
  const running = plan.value.days[0].rows.some((r) => r.running && r.ref?.[0] === x.key);
  if (running || !needsCheck(world.value, x.key, today.value, Date.now())) return mark(x, how, file, true);
  openSheet('Did you work on it just now?', () => (
    <div class="stack">
      <p class="soft">{x.n}</p>
      <Btn
        kind="main"
        wide
        onClick={() => {
          closeSheet(true);
          mark(x, how, file, true);
        }}
      >
        Yes, keep my answer
      </Btn>
      <Btn wide onClick={() => closeSheet(true)}>
        No, I haven't done it
      </Btn>
      <p class="soft small">"No" records nothing. The problem stays as it was.</p>
    </div>
  ));
}
/** Back to "not started": the mark goes, and the minutes the answer put into the Log. */
export function forget(x: { key: string; n: string }) {
  buzz();
  after.value = null;
  reset(x.key, x.n);
}
/** To the large clock, at its beginning. */
export const toClock = () => {
  large.value = true;
  opened.value = '';
  location.hash = '#today';
  scrollTo({ top: 0, behavior: smooth() });
};
/** Starts a problem as a session in Today: on its row of the plan, or on one made for it. */
export function startProblem(x: Pick<Prob, 'key' | 'n' | 'url' | 'lv'> & Partial<Prob>, again = false) {
  buzz();
  let row = plan.value.days[0].rows.find(
    (r) => r.type === 'session' && !r.done && (r.kind === 'code' || r.kind === 'again') && r.ref?.[0] === x.key,
  );
  if (!row) {
    const kind = again ? 'again' : 'code',
      a = minute.value,
      n = again ? `Solve again: ${x.n}` : x.n;
    row = {
      key: `${kind}:${x.key}`,
      type: 'session',
      a,
      b: a + (again ? 25 : 30),
      n,
      s: null,
      kind,
      ref: [x.key],
      how: '',
      url: openUrl(x as Prob),
    };
    planAlso(row.key, x.n);
  }
  backToNow();
  location.hash = '#today';
  opened.value = '';
  scrollTo({ top: 0 });
  begin(row);
}
