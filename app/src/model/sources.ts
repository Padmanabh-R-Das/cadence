// Public sources read by the browser itself: what their answers mean. No network here (data/sources.ts).

export interface Line {
  n: string;
  url?: string;
  /** a date, a number or a word that stands at the right */
  side?: string;
}

const plain = (x: string) =>
  x
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&lt;|&gt;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => (Number(n) < 0x110000 ? String.fromCodePoint(Number(n)) : ''))
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const web = (x: string) => (/^https:\/\/[^\s"'<>]+$/.test(x) ? x : undefined);
const dayOnly = (x: string) => {
  const t = Date.parse(x);
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : undefined;
};

/** The newest entries of an RSS or Atom feed. Read as text, so that nothing in it is ever run or drawn as a page. */
export function readFeed(xml: string, n = 5): { title: string; lines: Line[] } | null {
  if (!/<(rss|feed|rdf:RDF)\b/i.test(xml)) return null;
  const items = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [],
    head = xml.slice(0, xml.search(/<(item|entry)\b/i) >>> 0),
    tag = (s: string, t: string) => plain(s.match(new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`, 'i'))?.[1] || '');
  return {
    title: tag(head, 'title').slice(0, 80),
    lines: items.slice(0, n).map((x) => {
      const href = (
        x.match(/<link\b(?![^>]*rel=["'](?!alternate)[^"']*["'])[^>]*href=["']([^"']+)["']/i)?.[1] || ''
      ).replace(/&amp;/g, '&');
      return {
        n: tag(x, 'title').slice(0, 160) || 'Untitled',
        url: web(href || tag(x, 'link')),
        side: dayOnly(tag(x, 'published') || tag(x, 'updated') || tag(x, 'pubDate') || tag(x, 'dc:date')),
      };
    }),
  };
}

export function cfContests(j: unknown, ms: number): Line[] | null {
  const x = j as { status?: string; result?: { id: number; name: string; phase: string; startTimeSeconds?: number }[] };
  if (x?.status !== 'OK' || !Array.isArray(x.result)) return null;
  return x.result
    .filter((c) => c.phase === 'BEFORE' && (c.startTimeSeconds || 0) * 1000 > ms)
    .sort((a, b) => a.startTimeSeconds! - b.startTimeSeconds!)
    .slice(0, 5)
    .map((c) => ({
      n: c.name,
      url: `https://codeforces.com/contests/${c.id}`,
      side: new Date(c.startTimeSeconds! * 1000).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      }),
    }));
}

/** The rating, and what was solved in the last seven days. */
export function cfStats(info: unknown, subs: unknown, ms: number): Line[] | null {
  const u = (info as { status?: string; result?: { rating?: number; maxRating?: number; rank?: string }[] })
    ?.result?.[0];
  const l = (
    subs as {
      result?: { verdict?: string; creationTimeSeconds: number; problem: { contestId?: number; index: string } }[];
    }
  )?.result;
  if (!u || !Array.isArray(l)) return null;
  const week = new Set(
    l
      .filter((s) => s.verdict === 'OK' && s.creationTimeSeconds * 1000 > ms - 7 * 864e5)
      .map((s) => `${s.problem.contestId}${s.problem.index}`),
  );
  return [
    { n: 'Rating', side: u.rating ? `${u.rating} (best ${u.maxRating})` : 'not rated yet' },
    { n: 'Solved in the last 7 days', side: String(week.size) },
  ];
}

export function ghEvents(j: unknown): Line[] | null {
  if (!Array.isArray(j)) return null;
  const words: Record<string, string> = {
    PushEvent: 'Pushed to',
    PullRequestEvent: 'Pull request in',
    IssuesEvent: 'Issue in',
    IssueCommentEvent: 'Commented in',
    PullRequestReviewEvent: 'Reviewed in',
    CreateEvent: 'Created in',
    WatchEvent: 'Starred',
    ForkEvent: 'Forked',
    ReleaseEvent: 'Released',
  };
  return (j as { type: string; repo?: { name?: string }; created_at?: string }[])
    .filter((e) => words[e.type] && /^[\w.-]+\/[\w.-]+$/.test(e.repo?.name || ''))
    .slice(0, 6)
    .map((e) => ({
      n: `${words[e.type]} ${e.repo!.name}`,
      url: `https://github.com/${e.repo!.name}`,
      side: dayOnly(e.created_at || ''),
    }));
}
