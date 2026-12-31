// The layers of the star map: the areas of computer science a star belongs to, read from its name and its line.
// Phase 1 of C2. A star that matches no area is "Other"; nothing is guessed beyond the words that are there.

export interface Domain {
  id: string;
  n: string;
  kw: RegExp;
}
export const DOMAINS: Domain[] = [
  { id: 'dsa', n: 'DSA and contests', kw: /\b(dsa|algorithm|data structure|leetcode|codeforces|codechef|atcoder|cses|usaco|striver|a2z|neetcode|graph|dynamic programming|\bdp\b|competitive|icpc|contest|rating|recursion|sorting|binary search|problems? solved)s?\b/i },
  { id: 'ai', n: 'AI and data', kw: /\b(ai|ml|machine learning|deep learning|neural|llm|agent|agents|data science|kaggle|nlp|vision|pytorch|tensorflow|model|worldquant|alpha|quant)s?\b/i },
  { id: 'dev', n: 'Building software', kw: /\b(web|app|apps|frontend|front end|backend|back end|full ?stack|react|android|flutter|project|projects|open source|gsoc|github|hackathon|pull request|pr|api|deploy)s?\b/i },
  { id: 'sys', n: 'Systems', kw: /\b(os|operating system|network|networks|networking|dbms|database|databases|sql|compiler|architecture|cloud|linux|system design|microprocessor|digital design|computer organi[sz]ation)s?\b/i },
  { id: 'math', n: 'Maths', kw: /\b(math|maths|mathematics|probability|statistics|linear algebra|calculus|discrete|algebra|number theory)s?\b/i },
  { id: 'career', n: 'Career', kw: /\b(intern|internship|placement|job|jobs|resume|cv|interview|offer|company|companies|salary|lpa)s?\b/i },
];
/** The area of a star, from its own name first, then the name of its line or goal. */
export function domainOf(s: { n: string; line?: string }, goal = ''): string {
  for (const text of [s.n, (s.line || '').replace(/^[^|]*\|[a-z]+:/, ''), goal])
    for (const d of DOMAINS) if (text && d.kw.test(text)) return d.id;
  return 'other';
}
/** The areas present in a set of stars, with how many are lit, in the order of DOMAINS, "Other" last. */
export function layers(l: { id: string; n: string; line?: string; is: string; seed?: boolean }[], goalOf: (id: string) => string = () => '') {
  const out = new Map<string, { id: string; n: string; all: number; lit: number }>();
  for (const s of l) {
    if (s.seed) continue;
    const id = domainOf(s, goalOf(s.id)),
      x = out.get(id) || { id, n: DOMAINS.find((d) => d.id === id)?.n || 'Other', all: 0, lit: 0 };
    x.all++;
    if (s.is === 'done') x.lit++;
    out.set(id, x);
  }
  const order = [...DOMAINS.map((d) => d.id), 'other'];
  return [...out.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}
