// Reads a public rating from Codeforces, without a key and without signing in. Only when the student asks for it.
// LeetCode and CodeChef don't let another website read a profile, so those are typed.

import type { Fetch } from './github';

export type Rating = { ok: true; handle: string; rating: number } | { ok: false; say: string };
const NAME = /^[\w.-]{3,24}$/;
/** Takes a handle or a link to a profile. */
export const readHandle = (x: string): string | null => {
  const h = x
    .trim()
    .replace(/^(https?:\/\/)?(www\.|m1\.)?codeforces\.com\/(profile\/)?/i, '')
    .replace(/[/?#].*$/, '')
    .replace(/^@/, '');
  return NAME.test(h) ? h : null;
};
export async function codeforces(name: string, get: Fetch): Promise<Rating> {
  const h = readHandle(name);
  if (!h) return { ok: false, say: 'Write your Codeforces handle, or paste the link to your profile.' };
  try {
    const r = await get(`https://codeforces.com/api/user.info?handles=${encodeURIComponent(h)}`),
      j = (await r.json().catch(() => null)) as {
        status?: string;
        comment?: string;
        result?: { handle?: string; rating?: number }[];
      } | null,
      u = j?.result?.[0];
    if (j?.status === 'OK' && u)
      return typeof u.rating === 'number'
        ? { ok: true, handle: u.handle || h, rating: u.rating }
        : { ok: false, say: `${h} has no rating yet. It comes after the first rated round.` };
    if (/not found/i.test(j?.comment || ''))
      return { ok: false, say: `There is no one called ${h} on Codeforces. Check the spelling.` };
    return { ok: false, say: 'Codeforces could not answer just now. Try again in a minute, or type the number.' };
  } catch {
    return { ok: false, say: 'No connection to Codeforces. Nothing was lost, type the number or try again later.' };
  }
}
