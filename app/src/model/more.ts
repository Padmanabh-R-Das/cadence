// What a student keeps beside the plan: areas of life with their pages, findings of a research, briefings, and the minutes at a screen.
// All of it is flat items like the rest. An area lives in "setup". Everything with a day lives in the log of its month, so that a long
// history never makes the plan itself heavy.

import { isDate } from './dates';
import { logOf } from './parts/shared';
import type { Buckets, Change, Flat, Item } from './types';

/** A part of life with its own aims, such as health, a language or earning. */
export interface Area extends Item {
  n: string;
  /** one line on what it is for */
  say?: string | null;
  /** a sign in front of its name */
  ic?: string | null;
  c: number;
  o: number;
}
/** One page of an area, in light text: "## a title", "- a point", "**bold**", "[words](https://…)". */
export interface Page extends Item {
  ar: string;
  n: string;
  t: string;
  d: string;
  o?: number | null;
  /** 1: it stands open */
  op?: number | null;
}
/** Something found out, and what it means for the student. */
export interface Finding extends Item {
  n: string;
  d: string;
  ar?: string | null;
  /** what it says */
  t?: string | null;
  /** what to do with it, how long that takes, and when */
  act?: string | null;
  ef?: string | null;
  wh?: string | null;
  /** the aim it serves */
  gl?: string | null;
  l?: string[] | null;
  url?: string | null;
  /** the newer finding that replaces this one: it greys out under that one */
  rb?: string | null;
  /** how sure it is: "verified", "likely" */
  cf?: string | null;
  /** "keep", "done" or "no". Nothing: not decided yet. */
  st?: string | null;
}
/** The state of things in a few sentences, written by the student's AI. Cadence writes its own when there is none. */
export interface Brief extends Item {
  d: string;
  t: string;
  by?: string | null;
}
/** The minutes at a screen on one day, as the student's own tracker measured them. */
export interface Screen extends Item {
  d: string;
  m: number;
  /** "Study|44": by kind, by subject and by site */
  ki?: string[] | null;
  su?: string[] | null;
  si?: string[] | null;
  /** what stood out, one sentence each */
  f?: string[] | null;
  /** from the laptop companion: "name|minutes" by task, by app and by file, and minutes away from the plan */
  ta?: string[] | null;
  ap?: string[] | null;
  fi?: string[] | null;
  dr?: number | null;
  /** the day as stretches, what the laptop couldn't place, and when it was measured */
  tl?: string[] | null;
  un?: string[] | null;
  at?: number | null;
  /** the longest stretch without a change, and changes in an hour */
  best?: number | null;
  hops?: number | null;
}
export interface More {
  areas: Area[];
  pages: Page[];
  finds: Finding[];
  briefs: Brief[];
  screens: Screen[];
}
export const MORE = ['area', 'page', 'find', 'brief', 'scr'];

export function moreOf(b: Buckets): More {
  const out: More = { areas: [], pages: [], finds: [], briefs: [], screens: [] };
  for (const [name, items] of Object.entries(b)) {
    if (name !== 'setup' && !name.startsWith('log-')) continue;
    for (const x of Object.values(items)) {
      if (x.del) continue;
      if (x.k === 'area') out.areas.push(x as Area);
      else if (!isDate(x.d)) continue;
      else if (x.k === 'page') out.pages.push(x as Page);
      else if (x.k === 'find') out.finds.push(x as Finding);
      else if (x.k === 'brief') out.briefs.push(x as Brief);
      else if (x.k === 'scr') out.screens.push(x as Screen);
    }
  }
  const newest = (a: { d: string; id: string }, z: { d: string; id: string }) =>
    z.d.localeCompare(a.d) || a.id.localeCompare(z.id, 'en', { numeric: true });
  out.areas.sort((a, z) => (a.o || 0) - (z.o || 0));
  out.pages.sort((a, z) => (a.o ?? 50) - (z.o ?? 50) || newest(a, z));
  out.finds.sort(newest);
  out.briefs.sort(newest);
  out.screens.sort(newest);
  return out;
}
export const put = (k: string, id: string, d: string, f: Record<string, Flat>): Change => ({
  b: k === 'area' ? 'setup' : logOf(d),
  id,
  f: { k, ...(k === 'area' ? {} : { d }), ...f },
});
/** "Study|44" as a name and its minutes. */
export const pairs = (l?: string[] | null): [string, number][] =>
  (l || []).flatMap((x) => {
    const i = x.lastIndexOf('|'),
      m = Number(x.slice(i + 1));
    return i > 0 && m > 0 ? [[x.slice(0, i), m] as [string, number]] : [];
  });

// ── light text ───────────────────────────────────────────────────────────
export type Bit = string | { b: string } | { a: string; to: string };
export type Block = { k: 'h' | 'p' | 'q'; l: Bit[] } | { k: 'code'; t: string } | { k: 'ul' | 'ol'; i: Bit[][] };
/** Bold words and links in one line. Only https addresses become links. */
export function bits(s: string): Bit[] {
  const out: Bit[] = [];
  let at = 0;
  for (const m of s.matchAll(/\*\*([^*]+)\*\*|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<>"')]+[^\s<>"').,;:])/g)) {
    if (m.index > at) out.push(s.slice(at, m.index));
    out.push(m[1] ? { b: m[1] } : { a: m[2] || m[4].replace(/^https:\/\/(www\.)?/, '').slice(0, 60), to: m[3] || m[4] });
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push(s.slice(at));
  return out;
} // prettier-ignore
export function blocks(text: string): Block[] {
  const out: Block[] = [];
  let code: string[] | null = null;
  for (const raw of text.split('\n')) {
    const s = raw.trim();
    if (s.startsWith('```')) {
      if (code) out.push({ k: 'code', t: code.join('\n') });
      code = code ? null : [];
      continue;
    }
    if (code) {
      code.push(raw);
      continue;
    }
    if (!s) {
      out.push({ k: 'p', l: [] });
      continue;
    }
    const li = s.match(/^(?:([-•])|\d+[.)])\s+(.*)$/),
      last = out[out.length - 1];
    if (li) {
      const k = li[1] ? 'ul' : 'ol';
      if (last && last.k === k && 'i' in last) last.i.push(bits(li[2]));
      else out.push({ k, i: [bits(li[2])] });
    } else if (/^#{1,4}\s/.test(s)) out.push({ k: 'h', l: bits(s.replace(/^#+\s+/, '')) });
    else if (s.startsWith('> ')) out.push({ k: 'q', l: bits(s.slice(2)) });
    else out.push({ k: 'p', l: bits(s) });
  }
  if (code?.length) out.push({ k: 'code', t: code.join('\n') });
  return out.filter((x) => (x.k === 'code' ? x.t.trim() : 'i' in x || x.l.length));
}
