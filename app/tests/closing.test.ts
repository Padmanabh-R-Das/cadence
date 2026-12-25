import { beforeEach, expect, it, vi } from 'vitest';

const heard: Record<string, () => void> = {};
vi.stubGlobal('addEventListener', (n: string, f: () => void) => (heard[n] = f));
const S = await import('../src/data/store');

// The device's store is never quick enough for a page that closes. What it missed waits in localStorage.
const at = Date.now();
const note = (who: string, list: object[]) => localStorage.setItem('cadence-last:old', JSON.stringify({ who, list }));
const task = (n: string) => ({ b: 'tasks', id: 'k1', f: { k: 'task', n, m: 30 } });
beforeEach(async () => {
  localStorage.clear();
  await S.clearGuest();
});

it('brings back what was changed just before the page closed', async () => {
  note('guest', [{ changes: [task('Last')], at, wait: [] }]);
  await S.open('guest');
  expect(S.world.value.tasks.map((x) => x.n)).toEqual(['Last']);
  expect(localStorage.getItem('cadence-last:old')).toBeNull();
  await S.flush();
  expect(Object.keys(localStorage).filter((k) => k.startsWith('cadence-last'))).toEqual([]);
  await S.open('guest');
  expect(S.world.value.tasks.map((x) => x.n)).toEqual(['Last']);
});
it('never puts an older change over a newer one, and leaves another person alone', async () => {
  S.change([task('Newer')]);
  await S.flush();
  note('guest', [{ changes: [task('Older')], at: at - 5000, wait: [] }]);
  await S.open('guest');
  expect(S.world.value.tasks[0].n).toBe('Newer');
  note('someone', [{ changes: [task('Theirs')], at: at + 9000, wait: [] }]);
  await S.open('guest');
  expect(S.world.value.tasks[0].n).toBe('Newer');
  await S.forget('someone');
  expect(localStorage.getItem('cadence-last:old')).toBeNull();
});
it('writes it down when the page is closed at once', () => {
  S.change([task('Just now')]);
  heard.pagehide();
  const k = Object.keys(localStorage).find((x) => x.startsWith('cadence-last'))!;
  expect(localStorage.getItem(k)).toContain('Just now');
});
