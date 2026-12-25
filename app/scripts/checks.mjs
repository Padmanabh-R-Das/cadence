// Copies the question bank into public/checks/: one small file for each subject, and a list with a fingerprint of each,
// so that a corrected file reaches everyone and an unchanged one is never loaded twice.
//   node scripts/checks.mjs <folder with the bank files> [<another folder>]
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const OUT = 'public/checks',
  list = {};
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const dir of process.argv.slice(2))
  for (const f of readdirSync(dir).filter((x) => /^[a-z0-9-]+\.json$/.test(x))) {
    const bank = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
    if (typeof bank.subject !== 'string' || !Array.isArray(bank.topics)) throw new Error(`${f} is not a bank file`);
    const text = JSON.stringify(bank.topics);
    writeFileSync(`${OUT}/${f}`, text);
    list[bank.subject] = `${f}?${createHash('sha256').update(text).digest('hex').slice(0, 8)}`;
  }
const sorted = Object.fromEntries(Object.entries(list).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(`${OUT}/list.json`, JSON.stringify(sorted, null, 1) + '\n');
console.log(`${Object.keys(list).length} subjects`);
