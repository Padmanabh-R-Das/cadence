// Makes src/content/lcnumbers.json: the LeetCode number of every LeetCode problem in the practice tracks, so that the
// code check recognises files named "1.py" or "lc_704.cpp". Run it again when a track changes: node scripts/lc-numbers.mjs [list]
// The numbers come from a public list on GitHub. Nothing else of that list is kept.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const FROM = 'https://raw.githubusercontent.com/neenza/leetcode-problems/master/merged_problems.json';
// problems for paying members are missing from that list
const MORE = {
  'armstrong-number': 1134,
  'minimize-max-distance-to-gas-station': 774,
  'longest-substring-with-at-most-k-distinct-characters': 340,
  'minimum-window-subsequence': 727,
  'find-the-celebrity': 277,
  'boundary-of-binary-tree': 545,
  'inorder-successor-in-bst': 285,
  'minimum-cost-to-connect-sticks': 1167,
  'alien-dictionary': 269,
  'number-of-islands-ii': 305,
  'encode-and-decode-strings': 271,
  'walls-and-gates': 286,
  'number-of-connected-components-in-an-undirected-graph': 323,
  'graph-valid-tree': 261,
  'meeting-rooms': 252,
  'meeting-rooms-ii': 253,
};
const file = process.argv[2],
  all = JSON.parse(file ? readFileSync(file, 'utf8') : await (await fetch(FROM)).text()).questions;
const number = { ...Object.fromEntries(all.map((q) => [q.problem_slug, Number(q.frontend_id)])), ...MORE };
const keys = [
  ...JSON.parse(readFileSync('src/content/a2z.json', 'utf8')).list.map((x) => x[0]),
  ...(existsSync('src/content/tracks.json')
    ? Object.values(JSON.parse(readFileSync('src/content/tracks.json', 'utf8'))).flatMap((t) =>
        t.steps.flatMap((s) => s.list.map((x) => x[0])),
      )
    : []),
];
const out = {},
  missing = [];
for (const s of new Set(keys.filter((k) => k.startsWith('lc-')).map((k) => k.slice(3))))
  if (number[s]) out[number[s]] = s;
  else missing.push(s);
writeFileSync('src/content/lcnumbers.json', JSON.stringify(out) + '\n');
console.log(Object.keys(out).length, 'numbers', missing.length ? 'missing: ' + missing.join(', ') : '');
