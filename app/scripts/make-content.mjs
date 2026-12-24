// One-off: turns the old app's branch list and practice list into the small JSON files this app reads.
import { readFileSync, writeFileSync } from 'node:fs';
const old = process.argv[2];
globalThis.window = globalThis;
(0, eval)(readFileSync(old + '/branches.js', 'utf8'));
(0, eval)(readFileSync(old + '/practice.js', 'utf8'));
const B = globalThis.CADBR,
  P = globalThis.PX_DATA;
const groups = B.GROUPS.map(([id, name, , list]) => ({
  id,
  name,
  list: list.map(([bid, n, , len, , also]) => ({ id: bid, n, len, also, years: B.years(B.find(bid)) })),
}));
writeFileSync('src/content/branches.json', JSON.stringify(groups));
const url = (r, l) => (r === 0 ? `lc-${l}` : r === 1 ? `gfg-${l}` : `tuf-${l}`);
writeFileSync(
  'src/content/a2z.json',
  JSON.stringify({
    steps: P.a2zSteps.map((s) => s[1]),
    list: P.a2z.map(([r, l, n, d, step]) => [
      url(r, l),
      n.replace(/^Pattern (\d+)$/, 'Star pattern $1'),
      d || '',
      step,
    ]),
  }),
);
console.log(
  groups.map((g) => g.list.length),
  P.a2z.length,
);
