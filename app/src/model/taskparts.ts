// The parts a task names itself. "Open source: LlamaIndex README and CONTRIBUTING, install uv in WSL" names two pieces of
// work, and those two are better steps than any guess. Kept apart from steps.ts so that closing a task can ask the same thing.

const VERBS =
  /^(read|install|set ?up|configure|download|open|run|find|fix|debug|write|build|make|create|add|test|push|commit|send|submit|watch|solve|revise|learn|study|practi[sc]e|review|update|clone|fork|explore|try|check|prepare|finish|complete|start|do|go through|look (at|into|for)|pick|choose|plan|draft|record|upload|register|apply|call|email|ask|reply|book|buy|pay|print|clean|move|rename|refactor|deploy|train|implement|reproduce|compare|summari[sz]e|note|list)\b/i;
const READS =
  /\b(readme|contributing|docs?|documentation|guide|guidelines|chapter|article|paper|notes|tutorial|spec|rules)\b/i;
const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1);

/** The steps a task names, as plain lines, or nothing when it names fewer than two. */
export function partsOf(name: string): string[] {
  const body = name.replace(/^[^:]{2,40}:\s+(?=\S)/, ''); // "Open source: …" — the label says what it is part of
  let l = body
    .split(/\s*(?:[,;]|\s\+\s|\bthen\b|\s→\s|\s->\s)\s*/i)
    .map((x) => x.replace(/^(and|then)\s+/i, '').trim())
    .filter((x) => x.length > 2);
  // "read X and install Y": two pieces of work, because both halves begin with a verb
  l = l.flatMap((x) => {
    const [a, b] = x.split(/\s+and\s+(?=\S)/i, 2);
    return b && VERBS.test(a) && VERBS.test(b) && !/\s+and\s+/i.test(b) ? [a, b] : [x];
  });
  if (l.length < 2 || l.length > 6) return [];
  return l.map((x) => (VERBS.test(x) ? cap(x) : READS.test(x) ? `Read ${x}` : cap(x))).map((x) => x.slice(0, 140));
}
