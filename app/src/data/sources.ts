// The public sources, fetched in the browser without a key, an account or an AI. What they said and when is kept on this
// device. A source that does not let a web page read it (it sends no CORS permission) is said so, and not worked around.

import { signal } from '@preact/signals';
import { cfContests, cfStats, ghEvents, readFeed, type Line } from '../model/sources';

export interface Got {
  /** when it last answered, in ms */
  at: number;
  title: string;
  lines: Line[];
  /** why the last try failed, or empty */
  say: string;
}
export interface Mine {
  cf: string;
  gh: string;
  feeds: string[];
  /** the Codeforces contest list was asked for */
  contests?: boolean;
}
const read = <T>(k: string, or: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(k) || 'null') as T) ?? or;
  } catch {
    return or;
  }
};
const keep = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* fine */
  }
};
export const mine = signal<Mine>(read('cadence-sources', { cf: '', gh: '', feeds: [] }));
export const got = signal<Record<string, Got>>(read('cadence-sources-got', {}));
export const asking = signal(false);

export function setMine(x: Partial<Mine>) {
  mine.value = { ...mine.value, ...x };
  keep('cadence-sources', mine.value);
  const live = new Set(keys());
  got.value = Object.fromEntries(Object.entries(got.value).filter(([k]) => live.has(k)));
  keep('cadence-sources-got', got.value);
}
export const keys = () => [
  ...(mine.value.contests ? ['cf-contests'] : []),
  ...(mine.value.cf ? ['cf'] : []),
  ...(mine.value.gh ? ['github'] : []),
  ...mine.value.feeds.map((f) => 'feed:' + f),
];
export const nameOf = (k: string) =>
  k === 'cf-contests'
    ? 'Codeforces rounds'
    : k === 'cf'
      ? 'Your Codeforces'
      : k === 'github'
        ? 'Your GitHub'
        : got.value[k]?.title || k.slice(5);

export type Fetch = (
  url: string,
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown>; text: () => Promise<string> }>;
const API = 'https://codeforces.com/api/';

/** One source. Throws a sentence for the student. */
export async function pull(k: string, m: Mine, get: Fetch, ms: number): Promise<{ title?: string; lines: Line[] }> {
  const open = async (url: string) => {
    try {
      return await get(url);
    } catch {
      throw new Error(
        k.startsWith('feed:')
          ? 'Not read: no connection, or this feed does not let a web page read it.'
          : 'No answer. Check your connection and try again.',
      );
    }
  };
  const need = <T>(x: T | null): T => {
    if (x === null) throw new Error('The answer could not be read. Try again later.');
    return x;
  };
  if (k === 'cf-contests')
    return { lines: need(cfContests(await (await open(API + 'contest.list?gym=false')).json(), ms)) };
  if (k === 'cf') {
    const h = encodeURIComponent(m.cf),
      a = await open(`${API}user.info?handles=${h}`);
    if (!a.ok) throw new Error(`Codeforces knows nobody called ${m.cf}.`);
    const b = await open(`${API}user.status?handle=${h}&from=1&count=100`);
    return { lines: need(cfStats(await a.json(), await b.json(), ms)) };
  }
  if (k === 'github') {
    const r = await open(`https://api.github.com/users/${encodeURIComponent(m.gh)}/events/public?per_page=30`);
    if (!r.ok)
      throw new Error(
        r.status === 404 ? `GitHub knows nobody called ${m.gh}.` : 'GitHub asks to wait. Try again in an hour.',
      );
    return { lines: need(ghEvents(await r.json())) };
  }
  const r = await open(k.slice(5));
  if (!r.ok) throw new Error(`The feed answered ${r.status}.`);
  const f = need(readFeed(await r.text()));
  return { title: f.title, lines: f.lines };
}

const OLD = 6 * 3600e3;
/** Asks the sources that are due, or all of them. A failed try keeps what was there, with its time. */
export async function refresh(
  all = false,
  get: Fetch = (u) => fetch(u, { referrerPolicy: 'no-referrer' }),
  ms = Date.now(),
) {
  if (asking.value) return;
  asking.value = true;
  for (const k of keys()) {
    const had = got.value[k];
    if (!all && had && ms - had.at < OLD) continue;
    let next: Got;
    try {
      const x = await pull(k, mine.value, get, ms);
      next = { at: ms, title: x.title || had?.title || '', lines: x.lines, say: '' };
    } catch (e) {
      next = { at: had?.at || 0, title: had?.title || '', lines: had?.lines || [], say: (e as Error).message };
    }
    got.value = { ...got.value, [k]: next };
  }
  keep('cadence-sources-got', got.value);
  asking.value = false;
}
