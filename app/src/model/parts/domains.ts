// The layers of the star map: the areas of computer science a star belongs to. The areas are those of the curated catalog
// (content/catalog-index.ts), with electronics beside them. A star's area is the one the student (or their AI) set for it;
// otherwise it is read from its name, its line and its goal. A star whose words match nothing is "Other"; nothing is guessed
// beyond the words that are there.
import { CATALOG_INDEX } from '../../content/catalog-index';

export interface Domain {
  id: string;
  n: string;
  kw: RegExp;
  /** a few first steps for a student whose road has nothing in this area yet, each with how many days from today */
  first: [string, number][];
}
/** The words that show each area. */
const KW: Record<string, RegExp> = {
  ai: /\b(ai|ml|machine learning|deep learning|neural|llms?|agents?|agentic|genai|mlops|nlp|computer vision|pytorch|tensorflow|mcp)\b/i,
  // "probability and statistics" is a maths course
  data: /\b(data scien(ce|tist)|data engineer(ing)?|data analy(sis|st|tics)|sql analytics|analytics|pandas|kaggle|(?<!probability (and |& ))statistics)\b/i,
  algo: /\b(dsa|algorithms?|data structures?|leetcode|codeforces|codechef|atcoder|cses|usaco|striver|a2z|neetcode|graphs?|dynamic programming|dp|competitive|icpc|contests?|rating|recursion|sorting|binary search|problems? solved)\b/i,
  dev: /\b(web|websites?|apps?|frontend|front[ -]end|backend|back[ -]end|full[ -]?stack|react|android|flutter|kotlin|javascript|typescript|html|css|github|hackathons?|apis?|deploy(ed|ment)?|software engineering)\b/i,
  oss: /\b(open[ -]source|gsoc|google summer of code|lfx|outreachy|mlh fellowship|pull requests?|hacktoberfest)\b/i,
  math: /\b(math|maths|mathematics|probability|statistics|linear algebra|calculus|discrete|algebra|number theory)\b/i,
  systems: /\b(os|operating systems?|networks?|networking|dbms|databases?|sql|linux|system design|computer networks?)\b/i,
  arch: /\b(computer architecture|computer organi[sz]ation|coa|assembly|risc-?v|cpu design|cache memory|pipelining)\b/i,
  pdc: /\b(parallel|distributed systems?|concurrency|multithreading|gpu|cuda|openmp|mpi|high performance computing|hpc)\b/i,
  gfx: /\b(graphics|opengl|vulkan|webgl|shaders?|game dev(elopment)?|unity|unreal|godot|ar\/vr|virtual reality|augmented reality|3d rendering)\b/i,
  hci: /\b(hci|human[- ]computer interaction|ux|ui\/ux|user experience|usability|figma|interaction design|accessibility)\b/i,
  pl: /\b(compilers?|programming languages?|interpreters?|type systems?|functional programming|haskell|ocaml|lexer|parser)\b/i,
  sep: /\b(ethics|responsible ai|ai safety|privacy law|dpdp|licen[cs]es?|professional practice)\b/i,
  cloud: /\b(cloud|aws|azure|gcp|google cloud|devops|docker|kubernetes|k8s|terraform|ci\/cd|sre)\b/i,
  sec: /\b(security|ctfs?|cyber\w*|cryptography)\b/i,
  career: /\b(intern|interns|internships?|placements?|jobs?|resume|cv|interviews?|offers?|company|companies|salary|lpa|freelanc\w*|earn|earning|earnings|gate)\b/i,
  quant: /\b(quants?|worldquant|brain alphas?|optiver|trading|finance)\b/i,
  hw: /\b(electronics?|circuits?|vlsi|verilog|vhdl|fpga|embedded|microcontroller|arduino|raspberry|iot|signals?|communication systems?|analog|semiconductor|digital design|digital logic|logic gates?|microprocessor|robots?|robotics|pcb)\b/i,
};
/** Short names for chips; the list of all areas shows the catalog's full names. An area without one keeps its name up to a colon. */
const SHORT: Record<string, string> = { ai: 'AI and ML', data: 'Data science', algo: 'DSA and contests', dev: 'Software', oss: 'Open source', math: 'Maths', systems: 'Systems', sec: 'Security', career: 'Career', quant: 'Quant', arch: 'Architecture', pdc: 'Parallel and GPU', gfx: 'Graphics and games', hci: 'HCI and UX', pl: 'Languages and compilers', sep: 'Ethics', cloud: 'Cloud and DevOps' };
export const DOMAINS: Domain[] = [
  ...CATALOG_INDEX.map((a) => ({ id: a.id, n: SHORT[a.id] || a.n.split(':')[0], kw: KW[a.id] || /(?!)/, first: a.paths[0]?.first || [] })),
  { id: 'hw', n: 'Electronics', kw: KW.hw,
    first: [['Digital logic basics done', 45], ['First board project, blinking and reading a sensor', 60], ['A small Verilog design simulated', 90]] },
];
// the narrower areas are asked first, so that a broad one does not swallow them
const ORDER = ['oss', 'quant', 'sec', 'cloud', 'pdc', 'gfx', 'hci', 'pl', 'arch', 'sep', 'data', 'ai', 'algo', 'hw', 'systems', 'dev', 'math', 'career'];
const rank = (id: string) => (ORDER.indexOf(id) + 1 || ORDER.length + 1);
const READ = [...DOMAINS].sort((a, b) => rank(a.id) - rank(b.id));

/** Ids that stars saved before the catalog carry. */
const OLD: Record<string, string> = { dsa: 'algo', sys: 'systems' };
export const areaId = (id: string) => OLD[id] || id;
const IDS = new Set([...DOMAINS.map((d) => d.id), 'other']);
/** The area a student may set by hand, if it is one Cadence knows (an old id counts). */
export const areaOk = (a: unknown): a is string => typeof a === 'string' && IDS.has(areaId(a));
export const areaName = (id: string) => DOMAINS.find((d) => d.id === areaId(id))?.n || 'Other';

/** The area of a star: the one set for it, or from its own name first, then the name of its line or goal. */
export function domainOf(s: { n: string; line?: string; area?: string | null }, goal = ''): string {
  if (areaOk(s.area)) return areaId(s.area);
  for (const text of [s.n, (s.line || '').replace(/^[^|]*\|[a-z]+:/, ''), goal])
    for (const d of READ) if (text && d.kw.test(text)) return d.id;
  return 'other';
}

/** Every area, the ones that matter most for a branch first: which empty ones are offered, and in what order. */
export function areasFor(branch: string): string[] {
  const b = (branch || '').toLowerCase();
  const first = /^(ecs|iot|iotcb|rob)$/.test(b) ? ['hw', 'algo', 'systems', 'dev', 'math', 'ai', 'career']
    : /^(aiml|ai|pai|ds|dsai|da|bda|bsds|stat)$/.test(b) ? ['ai', 'data', 'math', 'algo', 'dev', 'systems', 'career']
    : b === 'cy' ? ['sec', 'systems', 'dev', 'algo', 'math', 'career', 'ai']
    : /^(it|cc|devops|bsit)$/.test(b) ? ['systems', 'dev', 'algo', 'math', 'career', 'ai']
    : ['algo', 'dev', 'ai', 'systems', 'math', 'career'];
  return [...new Set([...first, ...ORDER, ...DOMAINS.map((d) => d.id)])].filter((id) => id !== 'other' && IDS.has(id)).sort((x, y) => +(x === 'hw' && !first.includes(x)) - +(y === 'hw' && !first.includes(y)));
} // prettier-ignore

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
