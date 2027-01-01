// The layers of the star map: the areas of computer science a star belongs to. A star's area is the one the student (or
// their AI) set for it; otherwise it is read from its name, its line and its goal. A star whose words match nothing is
// "Other"; nothing is guessed beyond the words that are there.

export interface Domain {
  id: string;
  n: string;
  kw: RegExp;
  /** a few first steps for a student whose road has nothing in this area yet, each with how many days from today */
  first: [string, number][];
}
export const DOMAINS: Domain[] = [
  { id: 'dsa', n: 'DSA and contests', kw: /\b(dsa|algorithm|data structure|leetcode|codeforces|codechef|atcoder|cses|usaco|striver|a2z|neetcode|graph|dynamic programming|\bdp\b|competitive|icpc|contest|rating|recursion|sorting|binary search|problems? solved)s?\b/i,
    first: [['50 easy problems solved', 45], ['First rated contest', 30], ['Arrays, strings and hashing done', 60]] },
  { id: 'ai', n: 'AI and data', kw: /\b(ai|ml|machine learning|deep learning|neural|llm|agent|agents|data science|kaggle|nlp|vision|pytorch|tensorflow|model|worldquant|alpha|quant)s?\b/i,
    first: [['Python with NumPy and pandas', 45], ['First Kaggle notebook', 75], ['A machine learning course finished', 120]] },
  { id: 'dev', n: 'Building software', kw: /\b(web|app|apps|frontend|front end|backend|back end|full ?stack|react|android|flutter|project|projects|open source|gsoc|github|hackathon|pull request|pr|api|deploy)s?\b/i,
    first: [['Git and GitHub set up', 14], ['One small project online', 60], ['First pull request merged', 90]] },
  { id: 'hw', n: 'Electronics and hardware', kw: /\b(electronics?|circuit|circuits|vlsi|verilog|vhdl|fpga|embedded|microcontroller|arduino|raspberry|iot|signals?|communication systems?|analog|semiconductor|digital design|digital logic|microprocessor|robot|robotics|pcb)s?\b/i,
    first: [['Digital logic basics done', 45], ['First board project, blinking and reading a sensor', 60], ['A small Verilog design simulated', 90]] },
  { id: 'sys', n: 'Systems', kw: /\b(os|operating system|network|networks|networking|dbms|database|databases|sql|compiler|architecture|cloud|linux|system design|computer organi[sz]ation|security|cyber|cryptography|ctf|devops|docker)s?\b/i,
    first: [['Linux command line comfortable', 30], ['SQL basics with 30 queries', 45], ['How a computer runs a program', 60]] },
  { id: 'math', n: 'Maths', kw: /\b(math|maths|mathematics|probability|statistics|linear algebra|calculus|discrete|algebra|number theory)s?\b/i,
    first: [['Discrete maths basics', 45], ['Probability with 40 problems', 60], ['Linear algebra basics', 90]] },
  { id: 'career', n: 'Career', kw: /\b(intern|internship|placement|job|jobs|resume|cv|interview|offer|company|companies|salary|lpa)s?\b/i,
    first: [['A one-page resume', 21], ['LinkedIn and GitHub profiles ready', 30], ['First mock interview', 60]] },
];
const IDS = new Set([...DOMAINS.map((d) => d.id), 'other']);
/** The area a student may set by hand, if it is one Cadence knows. */
export const areaOk = (a: unknown): a is string => typeof a === 'string' && IDS.has(a);
export const areaName = (id: string) => DOMAINS.find((d) => d.id === id)?.n || 'Other';

/** The area of a star: the one set for it, or from its own name first, then the name of its line or goal. */
export function domainOf(s: { n: string; line?: string; area?: string | null }, goal = ''): string {
  if (areaOk(s.area)) return s.area;
  for (const text of [s.n, (s.line || '').replace(/^[^|]*\|[a-z]+:/, ''), goal])
    for (const d of DOMAINS) if (text && d.kw.test(text)) return d.id;
  return 'other';
}

/** The areas that matter most for a branch, first to last: which empty ones are offered, and in what order. */
export function areasFor(branch: string): string[] {
  const b = (branch || '').toLowerCase();
  if (/^(ecs|iot|iotcb|rob)$/.test(b)) return ['hw', 'dsa', 'sys', 'dev', 'math', 'ai', 'career'];
  if (/^(aiml|ai|pai|ds|dsai|da|bda|bsds|stat)$/.test(b)) return ['ai', 'math', 'dsa', 'dev', 'sys', 'career'];
  if (/^(cy|it|cc|devops|bsit)$/.test(b)) return ['sys', 'dev', 'dsa', 'math', 'career', 'ai'];
  return ['dsa', 'dev', 'ai', 'sys', 'math', 'career'];
}

export interface Layer {
  id: string;
  n: string;
  all: number;
  lit: number;
}
/** The areas present in a set of stars, with how many are lit, in the order of DOMAINS, "Other" last. */
export function layers(l: { id: string; n: string; line?: string; is: string; seed?: boolean; area?: string | null }[], goalOf: (id: string) => string = () => '') {
  const out = new Map<string, Layer>();
  for (const s of l) {
    if (s.seed) continue;
    const id = domainOf(s, goalOf(s.id)),
      x = out.get(id) || { id, n: areaName(id), all: 0, lit: 0 };
    x.all++;
    if (s.is === 'done') x.lit++;
    out.set(id, x);
  }
  const order = [...DOMAINS.map((d) => d.id), 'other'];
  return [...out.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

/**
 * The sectors of the areas ring: each area a slice in proportion to its stars, with the part of it that is lit. Angles are in
 * degrees from the top, clockwise.
 */
export function sectors(l: Layer[]): { id: string; a: number; b: number; lit: number }[] {
  const total = l.reduce((s, x) => s + x.all, 0);
  if (!total) return [];
  let at = 0;
  return l.map((x) => {
    const a = at,
      b = at + (x.all / total) * 360;
    at = b;
    return { id: x.id, a, b, lit: x.all ? x.lit / x.all : 0 };
  });
}
