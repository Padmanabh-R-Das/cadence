import { beforeEach, describe, expect, it } from 'vitest';
import { more } from '../src/data/more';
import { fromBackup } from '../src/data/merge';
import * as S from '../src/data/store';
import { readOps } from '../src/model/ops';
import { bits, blocks, pairs } from '../src/model/more';

const t = () => S.today.value;
const tell = (...ops: object[]) => {
  const r = readOps(ops);
  S.change(
    r.ok.flatMap((x) => x.changes),
    'test',
  );
  return r;
};
beforeEach(async () => {
  S.buckets.value = {};
  if (!S.ready.value) await S.open('guest');
  S.change([{ b: 'setup', id: 'me', f: { k: 'me', made: t() } }]);
});

describe('what stands beside the plan', () => {
  it('takes a briefing, and a second one of the same day replaces it', () => {
    tell({ do: 'brief', text: 'The maths quiz is near.\n- Begin with chapter two' });
    tell({ do: 'brief', text: 'The maths quiz moved to Friday.' });
    expect(more.value.briefs.map((x) => x.t)).toEqual(['The maths quiz moved to Friday.']);
  });
  it('makes an area once, and writes a page over the one of the same name', () => {
    tell({ do: 'page', area: 'Health', title: 'Rules', text: '- walk' }, { do: 'page', area: 'health', title: 'Plan', text: '- run' });
    tell({ do: 'page', area: 'Health', title: 'rules', text: '- walk\n- sleep' });
    expect(more.value.areas).toHaveLength(1);
    expect(more.value.pages.map((x) => x.t).sort()).toEqual(['- run', '- walk\n- sleep']);
  }); // prettier-ignore
  it('refuses a finding that is there already, and a link that is not https', () => {
    const x = { do: 'finding', title: 'A free course on SQL', url: 'javascript:alert(1)' };
    expect(tell(x).bad).toEqual([]);
    expect(tell(x).bad).toHaveLength(1);
    expect(more.value.finds[0].url).toBeFalsy();
  });
  it('keeps the screen time of a day by kind', () => {
    tell({ do: 'screen_time', date: t(), minutes: 200, by_kind: { Study: 120, Fun: 30, Bad: 'x' }, noticed: ['Long stretch'] });
    expect(pairs(more.value.screens[0].ki)).toEqual([['Study', 120], ['Fun', 30]]);
  }); // prettier-ignore
  it('comes back from a backup file, and only what is missing', () => {
    tell({ do: 'finding', title: 'One thing', text: 'why' }, { do: 'page', area: 'Arts', title: 'Notes', text: 'abc' });
    const file = structuredClone(S.buckets.value);
    S.buckets.value = { setup: { me: file.setup.me } };
    S.change(fromBackup(file, S.buckets.value));
    expect([more.value.finds.length, more.value.pages.length, more.value.areas.length]).toEqual([1, 1, 1]);
    expect(fromBackup(file, S.buckets.value)).toEqual([]);
  });
});
it('reads light text without ever making HTML of it', () => {
  expect(blocks('## Aim\n- one\n- two\n\n1. first\n> said\nplain').map((x) => x.k)).toEqual(['h', 'ul', 'ol', 'q', 'p']);
  expect(bits('go to https://a.in/b. **now** [x](http://no.in)')).toEqual(['go to ', { a: 'a.in/b', to: 'https://a.in/b' }, '. ', { b: 'now' }, ' [x](http://no.in)']);
}); // prettier-ignore

it('lets an AI draw a whole road, each step joined to those before it, and refuses one without days', () => {
  tell({ do: 'road', goal: 'Learn Rust', by: '2027-06-30', steps: [{ title: 'The first book read', by: '2027-02-01' }, { title: 'One small tool made', by: '2027-04-01', needs: [1] }, { title: 'A change accepted', by: '2027-06-01', needs: [1, 2, 3, 9] }] }); // prettier-ignore
  const w = S.world.value,
    g = w.goals.find((x) => x.n === 'Learn Rust')!,
    m = Object.values(S.buckets.value.setup).filter((x) => x.k === 'mile' && x.g === g.id);
  expect(m).toHaveLength(3);
  expect(m.map((x) => (x.pq as string[]).length)).toEqual([0, 1, 2]);
  tell({ do: 'road', goal: 'No days', steps: [{ title: 'Something' }] });
  expect(S.world.value.goals.some((x) => x.n === 'No days')).toBe(false);
});
