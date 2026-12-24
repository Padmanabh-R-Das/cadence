// Brings over a plan made in the first public version, which kept everything in localStorage on the same address.
import { topicsOf } from '../content';
import { gap, isDate } from '../model/dates';
import { revisionDays } from '../model/planner';
import type { Change } from '../model/types';
import { freeColour, subjectChanges } from './actions';
import { change, DEFAULT_ME, newId, today } from './store';

interface Old {
  name?: string;
  courses?: { name?: string; exam?: string; guess?: boolean; credits?: number; topics?: { t?: string }[] }[];
}
const KEY = 'cadence:data/users/me/setup';
/** The old address passes its plan along when it sends someone here. */
export function takeOld() {
  const m = location.hash.match(/^#old=([\w-]+)$/);
  if (!m) return;
  history.replaceState(null, '', location.pathname);
  try {
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
    );
    JSON.parse(text);
    localStorage.setItem(KEY, text);
  } catch {
    /* not a plan */
  }
}
export function oldPlan(): Old | null {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || 'null') as Old | null;
    return j?.courses?.length ? j : null;
  } catch {
    return null;
  }
}
export function bringOld() {
  const o = oldPlan();
  if (!o) return;
  const t = today.value,
    out: Change[] = [
      {
        b: 'setup',
        id: 'me',
        f: {
          k: 'me',
          cap: DEFAULT_ME.cap,
          capOff: DEFAULT_ME.capOff,
          len: 45,
          win: DEFAULT_ME.win,
          winOff: DEFAULT_ME.winOff,
          offDays: [0, 6],
          flip: '03:00',
          practice: 'a2z',
          focus: 3,
          made: t,
        },
      },
    ],
    used: number[] = [];
  o.courses!.slice(0, 14).forEach((c, i) => {
    const n = String(c.name || '').trim();
    if (!n) return;
    const colour = freeColour(used);
    used.push(colour);
    const own = (c.topics || [])
      .map((x) => String(x.t || '').trim())
      .filter((x) => x.length > 1)
      .slice(0, 80)
      .map((x) => [x.slice(0, 90), 1] as [string, number]);
    const l = subjectChanges(n, own.length ? own : topicsOf(n), {
      order: i,
      colour,
      cr: Math.max(1, Math.min(6, Number(c.credits) || 3)),
    });
    out.push(...l);
    if (isDate(c.exam) && gap(t, c.exam) > 0)
      out.push({
        b: 'events',
        id: newId('e'),
        f: { k: 'exam', n: `${n} exam`, s: l[0].id, d: c.exam, rv: revisionDays(t, c.exam), gs: c.guess ? 1 : null },
      });
  });
  change(out, 'Your old plan is here');
}
