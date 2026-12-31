// The rounds of the next two weeks. The list is refreshed every six hours by a job in the repository, not by this app.

import { computed, signal } from '@preact/signals';
import { CONTESTS } from '../config';
import { gap, hhmm, iso, mins } from '../model/dates';
import type { Dated } from '../model/types';
import { examChange } from './actions';
import { change, tick, today, world } from './store';

export interface Round {
  id: string;
  site: string;
  p: string;
  name: string;
  /** the student's own day and clock */
  d: string;
  a: string | null;
  b: string | null;
  /** days from today, and minutes it lasts */
  n: number;
  m: number;
  url: string;
  rated: boolean;
  /** its entry in the plan, when there is one */
  ev: Dated | null;
  skipped: boolean;
}
interface Raw {
  p: string;
  id: string;
  name: string;
  start: string;
  dur: number;
  url: string;
  rated: boolean;
}
export const SITES: Record<string, string> = {
  cf: 'Codeforces',
  lc: 'LeetCode',
  cc: 'CodeChef',
  ac: 'AtCoder',
  hr: 'HackerRank',
};
const raw = signal<Raw[] | null>(null);
export const contestsFailed = signal(false);
export const contestsReady = computed(() => !!raw.value);
let asking: Promise<void> | null = null;
export const loadContests = (again = false) =>
  raw.value && !again
    ? Promise.resolve()
    : (asking ||= (async () => {
        try {
          const r = await fetch(CONTESTS, { cache: 'no-cache' }),
            l = ((await r.json()) as { contests: Raw[] }).contests;
          raw.value = l
            .filter((c) => c.p !== 'hr' && Number.isFinite(Date.parse(c.start)) && /^https:\/\//.test(c.url))
            .map((c) => ({
              ...c,
              name: c.name
                .replace(/\s*[（(][^（()）]*[)）]\s*$/, (x) => (/div|rated/i.test(x) ? x : ''))
                .replace(/--/g, ''),
            }));
          contestsFailed.value = false;
        } catch {
          contestsFailed.value = true;
        }
        asking = null;
      })());

const DAYS = 14;
/** What is ahead, nearest first: the public list, and rounds the student wrote down that are not on it. */
export const rounds = computed<Round[]>(() => {
  const w = world.value,
    t = today.value,
    mine = w.dated.filter((e) => e.k === 'contest' && e.d >= t && gap(t, e.d) <= DAYS),
    used = new Set<string>();
  const sites = Array.isArray(w.me.sites) ? (w.me.sites as string[]) : [],
    list = (raw.value || [])
    .filter((c) => (!sites.length || sites.includes(c.p)) && Date.parse(c.start) + c.dur * 6e4 > tick.value)
    .map((c): Round => {
      const s = new Date(c.start),
        e = new Date(s.getTime() + c.dur * 6e4),
        d = iso(s),
        ev =
          mine.find((x) => x.url === c.url) ||
          mine.find((x) => x.d === d && !x.url && x.n.toLowerCase().includes(c.name.toLowerCase())) ||
          null;
      if (ev) used.add(ev.id);
      return {
        id: c.id,
        p: c.p,
        site: SITES[c.p] || '',
        name: c.name,
        d,
        a: hhmm(s.getHours() * 60 + s.getMinutes()),
        b: hhmm(e.getHours() * 60 + e.getMinutes()),
        n: gap(t, d),
        m: c.dur,
        url: c.url,
        rated: c.rated,
        ev,
        skipped: ev?.st === 'skip',
      };
    })
    .filter((x) => x.n >= 0 && x.n <= DAYS);
  const own = mine
    .filter((e) => !used.has(e.id))
    .map((e): Round => ({
      id: e.id,
      p: '',
      site: '',
      name: e.n,
      d: e.d,
      a: e.a || null,
      b: e.b || null,
      n: gap(t, e.d),
      m: e.a && e.b ? (mins(e.b) - mins(e.a) + 1440) % 1440 : 0,
      url: e.url || '',
      rated: false,
      ev: e,
      skipped: e.st === 'skip',
    }));
  return [...list, ...own].sort((x, y) => (x.d + (x.a || '')).localeCompare(y.d + (y.a || '')));
});
/** Puts a round into the plan, or leaves it out. Both can be changed later. */
export function takeRound(x: Round, go: boolean) {
  const say = go ? `In your plan: ${x.name}` : `Left out: ${x.name}`;
  if (x.ev) return change([{ b: 'events', id: x.ev.id, f: { st: go ? null : 'skip' } }], say);
  const c = examChange(x.name, null, x.d, x.a, x.b, 'contest', x.url || null);
  return change([{ ...c, f: { ...c.f, st: go ? null : 'skip' } }], say);
}
