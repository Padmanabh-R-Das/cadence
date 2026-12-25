import { expect, it } from 'vitest';
import { readShared, shareText } from '../src/data/share';
import type { Topic } from '../src/model/types';

const t = (n: string, un?: string, m = 1) => ({ id: n, k: 'top', s: 's', n, m, o: 0, un }) as Topic;
it('keeps the units of a shared subject, and topics that have none', () => {
  const l = [
    t('Intro'),
    t('ER model', 'Design', 2),
    t('Keys, weak and strong', 'Design'),
    t('SQL', 'Queries'),
    t('Loose'),
  ];
  expect(readShared(shareText(l))).toEqual([
    ['Intro', 1],
    ['ER model', 2, 'Design'],
    ['Keys, weak and strong', 1, 'Design'],
    ['SQL', 1, 'Queries'],
    ['Loose', 1],
  ]);
});
it('reads links made before units were shared, and never sends more than the server takes', () => {
  expect(readShared('ER model|2\nSQL|1')).toEqual([
    ['ER model', 2],
    ['SQL', 1],
  ]);
  const long = shareText(Array.from({ length: 80 }, (_, i) => t('x'.repeat(88) + i, 'Unit ' + i)));
  expect(long.length).toBeLessThanOrEqual(5900);
  expect(readShared(long).every((x) => x[2])).toBe(true);
});
