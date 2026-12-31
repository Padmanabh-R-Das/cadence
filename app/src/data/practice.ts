// Practice for the screens: what is offered today, and one function for each answer. The rules are in src/model/parts/practice.ts.

import { computed } from '@preact/signals';
import { hhmm } from '../model/dates';
import { allNotes, codeNotes, ownNotes, topicNotes } from '../model/parts/notebook';
import {
  answer,
  comingBack,
  markOf,
  minutesFor,
  practiceToday,
  takeBack,
  trackViews,
  weakSteps,
  type How,
  type Prob,
  practiceMinutes,
} from '../model/parts/practice';
import { logOf } from '../model/parts/shared';
import type { Change } from '../model/types';
import { setMe } from './actions';
import { parts, tracks } from './parts';
import { minute, plan } from './plan';
import { end, mistakes } from './session';
import { change, today, world } from './store';

/** Minutes a day the student wants to fill with problems. */
export const minutesADay = computed(() => practiceMinutes(world.value.me));
export const setMinutes = (m: number) => setMe({ ptime: m }, 'Changed');
export const views = computed(() => trackViews(tracks.value, world.value, parts.value, today.value));
export const todays = computed(() =>
  practiceToday(tracks.value, world.value, parts.value, today.value, minutesADay.value),
);
export const back = computed(() => comingBack(tracks.value, world.value, today.value));
export const weak = computed(() => weakSteps(tracks.value, world.value));
export const notes = computed(() =>
  allNotes(topicNotes(mistakes.value, world.value), codeNotes(parts.value.repo), ownNotes(parts.value.wrongs)),
);

const record = (kind: string, key: string) => ({ b: logOf(today.value), id: `${today.value}:${kind}:${key}` });
/** Is this day's coding practice already written down? One line a day is enough: more would take room from the subjects. */
const hasDay = () => world.value.did.some((x) => x.d === today.value && (x.t === 'code' || x.t === 'again'));

/** How it went. The first answer of a day is also that day's coding practice in the plan. */
export function mark(x: Pick<Prob, 'key' | 'n' | 'url'> & { lv?: string }, how: How, file?: string) {
  const row = plan.value.days[0].rows.find(
    (r) => r.running && (r.kind === 'code' || r.kind === 'again') && r.ref?.[0] === x.key,
  );
  // its clock is running: this answer ends it
  if (row && how !== 'team') {
    end(row, { word: how === 'no' ? 'not' : how });
    return;
  }
  const w = world.value,
    a = answer(w, x, how, today.value, file),
    old = markOf(w.probs.get(x.key)),
    again = old !== 'new' && old !== 'skip',
    kind = again ? 'again' : 'code',
    day: Change[] = hasDay()
      ? []
      : [
          {
            ...record(kind, x.key),
            f: {
              k: 'did',
              d: today.value,
              key: `${kind}:${x.key}`,
              n: again ? `Solve again: ${x.n}` : x.n,
              s: null,
              m: minutesFor(x.lv || '', again),
              a: hhmm(minute.value),
              t: kind,
            },
          },
        ];
  change([...a.changes, ...day], a.say);
}
/** Takes the last answer back, also after the message with Undo has gone. */
export function unmark(key: string) {
  const a = takeBack(world.value, key),
    last = world.value.probs.get(key)?.d === today.value;
  if (!a.changes.length) return;
  const day = last
    ? world.value.did.filter(
        (x) => x.d === today.value && /^(code|again):/.test(x.key) && x.key.slice(x.key.indexOf(':') + 1) === key,
      )
    : [];
  change([...a.changes, ...day.map((x) => ({ b: logOf(today.value), id: x.id, f: { del: 1 } }))], a.say);
}
