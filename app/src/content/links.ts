// Reads what a student pastes about problems: links from any judge, or the names of known problems, one to a line.

import { indexOf, wordsOf } from '../model/parts/codecheck';
import type { Prob, TrackDef } from '../model/parts/practice';
import { hash } from '../model/quiz';

export interface Pasted {
  /** problems that stand on one of the five lists */
  found: Prob[];
  /** links to problems that are on no list. They are kept under their own name. */
  other: Prob[];
  /** lines that say nothing about a problem */
  unread: string[];
}
const URLS = /(?:https?:\/\/|www\.)[^\s"'<>)\]]+/gi;
const plainUrl = (u: string) => {
  const x = u
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/#.*$/, ''),
    cpid = x.match(/^usaco\.org\/.*[?&]cpid=(\d+)/i);
  return cpid ? 'usaco.org/' + cpid[1] : x.replace(/\?.*$/, '').replace(/\/+$/, '').toLowerCase();
};
const title = (slug: string) =>
  slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ')
    .slice(0, 80);
/** One address as a problem, or null when it isn't one. Codeforces, CSES and LeetCode have the same key as on the lists. */
export function problemAt(url: string): Prob | null {
  const u = url.replace(/[.,;]+$/, ''),
    lc = u.match(/leetcode\.(?:com|cn)\/(?:contest\/[\w-]+\/)?problems\/([a-z0-9-]+)/i),
    cf = u.match(/codeforces\.com\/(?:problemset\/problem\/(\d+)|contest\/(\d+)\/problem)\/([A-Z]\d?)/i),
    cs = u.match(/cses\.fi\/(?:problemset|[\w-]+)\/task\/(\d+)/i);
  if (lc) {
    const slug = lc[1].toLowerCase();
    return { key: 'lc-' + slug, n: title(slug), url: `https://leetcode.com/problems/${slug}/`, lv: '' };
  }
  if (cf) {
    const [a, b] = [cf[1] || cf[2], cf[3].toUpperCase()];
    return {
      key: `cf-${a}${b}`,
      n: `Codeforces ${a}${b}`,
      url: `https://codeforces.com/problemset/problem/${a}/${b}`,
      lv: '',
    };
  }
  if (cs) return { key: 'cses-' + cs[1], n: `CSES ${cs[1]}`, url: `https://cses.fi/problemset/task/${cs[1]}`, lv: '' };
  const m = u.replace(/^https?:\/\//i, '').match(/^([a-z0-9.-]+\.[a-z]{2,})(\/[^\s]+)$/i);
  if (!m) return null;
  const host = m[1].toLowerCase().replace(/^www\./, ''),
    parts = m[2]
      .replace(/[?#].*$/, '')
      .split('/')
      .filter(Boolean),
    // the last part that holds words: /problems/reverse-a-string/1 is "Reverse A String"
    slug =
      [...parts]
        .reverse()
        .find((p) => /[a-z]{2}/i.test(p) && !/^(problem|problems|submit|description|index\.php)$/i.test(p)) || '';
  if (!slug) return null;
  return {
    key: 'web-' + hash(plainUrl(u)).toString(36),
    n: `${title(decode(slug))} (${host})`,
    url: 'https://' + u.replace(/^https?:\/\//i, ''),
    lv: '',
  };
}
const decode = (x: string) => {
  try {
    return decodeURIComponent(x);
  } catch {
    return x;
  }
};

export function readProblems(text: string, defs: TrackDef[]): Pasted {
  const ix = indexOf(defs),
    byUrl = new Map<string, Prob>(),
    found = new Map<string, Prob>(),
    other = new Map<string, Prob>(),
    unread: string[] = [];
  for (const x of ix.byKey.values())
    for (const u of [x.url, ...(x.free || []).filter((f) => !f.close).map((f) => f.url)])
      if (!byUrl.has(plainUrl(u))) byUrl.set(plainUrl(u), x);
  // a name that stands on two lists ("Missing Number") belongs to the site of the line before it
  let site = '';
  const keep = (x: Prob) => {
    site = x.key.split('-')[0];
    found.set(x.key, x);
  };
  const named = (x: string): Prob | null => {
    // "1. Two Sum (Easy)" and "- [x] Two Sum" are both the problem Two Sum
    const w = wordsOf(
      x
        .replace(/^[\s>*+\-•]*(\[[ x]\])?\s*(\d+\s*[.):]\s*)?/i, '')
        .replace(/[([\s,-]+(easy|medium|med\.?|hard|done|solved)\)?\]?\s*$/i, ''),
    );
    const l = ix.byName.get(w.map((y) => (y.length > 3 && /[^s]s$/.test(y) ? y.slice(0, -1) : y)).join(' ')) || [];
    return l.find((y) => y.key.startsWith(site + '-')) || l[0] || null;
  };
  for (const raw of text.split(/\r?\n/).slice(0, 2000)) {
    const line = raw.trim();
    if (!line) continue;
    const urls = line.match(URLS) || line.match(/\b(?:leetcode\.com|codeforces\.com|cses\.fi)\/[^\s"'<>)\]]+/gi);
    if (urls) {
      for (const u of urls) {
        const p = problemAt(u),
          x = (p && ix.byKey.get(p.key)) || byUrl.get(plainUrl(u));
        if (x) keep(x);
        else if (p) other.set(p.key, p);
        else unread.push(u.slice(0, 80));
      }
      continue;
    }
    const whole = named(line);
    if (whole) {
      keep(whole);
      continue;
    }
    for (const x of line.split(/[,;|\t]/)) {
      if (!x.trim() || /^\s*(easy|medium|hard|done|solved|\d+)\s*$/i.test(x)) continue;
      const p = named(x);
      if (p) keep(p);
      else unread.push(x.trim().slice(0, 80));
    }
  }
  return { found: [...found.values()], other: [...other.values()], unread };
}
