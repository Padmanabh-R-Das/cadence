// The companion's panel: what a message shows, what an answered one shows, and what an older companion can't do.
import { describe, expect, it } from 'vitest';
import { talks, wirePlan, type Bubble } from '../src/model/companion';
import { bubbles, obey, say } from '../src/data/companion';
import { Bubbles, gate } from '../src/ui/buddy';
import { mk } from './make';

const bubble = (o: Partial<Bubble>): Bubble => ({
  id: 'b1',
  at: 0,
  who: 'buddy',
  kind: 'nudge',
  text: 'Still on Parser?',
  url: '',
  answered: null,
  choices: [
    { id: 'back', label: 'Back to it' },
    { id: 'switch', label: 'Switch' },
  ],
  ...o,
});
type Node = { type?: unknown; props?: { children?: unknown; onClick?: () => void } } | string | number | null | false;
const walk = (n: unknown, out: Exclude<Node, null | false>[] = []) => {
  if (Array.isArray(n)) n.forEach((x) => walk(x, out));
  else if (n || n === 0) {
    out.push(n as string);
    walk((n as { props?: { children?: unknown } }).props?.children, out);
  }
  return out;
};
const drawn = (list: Bubble[], onChoice: (b: Bubble, c: string) => void = () => {}) => {
  const all = walk(Bubbles({ list, onChoice }));
  return {
    text: all.filter((x) => typeof x !== 'object').join(' ').replace(/\s+/g, ' '),
    chips: all.filter((x) => typeof x === 'object' && x.type === 'button') as Exclude<Node, string | number | null | false>[],
  };
};

describe('the messages', () => {
  it('show their replies, and a tap names the message and the choice', () => {
    const got: string[] = [];
    const d = drawn([bubble({})], (b, c) => got.push(`${b.id}:${c}`));
    expect(d.chips.map((c) => walk(c.props!.children).join(''))).toEqual(['Back to it', 'Switch']);
    d.chips[1].props!.onClick!();
    expect(got).toEqual(['b1:switch']);
    expect(d.text).toContain('Still on Parser?');
  });
  it('show the answer in place of the replies, also one given on a notification', () => {
    const d = drawn([bubble({ answered: 'switch' }), bubble({ id: 'b2', who: 'me', text: 'break 10', choices: [] })]);
    expect(d.chips).toHaveLength(0);
    expect(d.text).toContain('✓ Switch');
    expect(d.text).toContain('You: break 10');
  });
});

describe('an older companion', () => {
  it('is not offered what it cannot do', () => {
    expect([talks(''), talks('1.1.1'), talks('1.2.0'), talks('1.3.0')]).toEqual([false, false, true, true]);
    expect([gate(false, ''), gate(true, ''), gate(true, '1.1.1'), gate(true, '1.2.0')]).toEqual(['connect', 'wait', 'update', 'talk']);
  });
  it('and nothing is asked of a laptop that was never connected', async () => {
    expect(await say()).toBeNull();
    expect(bubbles.value).toEqual([]);
    expect(() => obey({ id: '1', type: 'end', key: 'x', since: 1, how: 'more' })).not.toThrow();
    expect(() => obey({ id: '2', type: 'answered', key: 'x', step: 's' })).not.toThrow();
  });
});

describe('what the laptop says first', () => {
  it('is told the dates of the next four days and what comes tomorrow', () => {
    const w = mk({
      tasks: [
        { id: 'k1', k: 'task', n: 'Lab record', m: 45, due: '2027-01-05' },
        { id: 'k2', k: 'task', n: 'My own target', m: 45, due: '2027-01-03', own: 1 },
        { id: 'k3', k: 'task', n: 'Later', m: 45, due: '2027-02-01' },
      ],
    });
    const p = wirePlan(w, '2027-01-02', [], () => [], null, [], { rules: [] }, 'Calculus');
    expect(p.due).toEqual([{ n: 'Lab record', d: '2027-01-05' }]);
    expect(p.tomorrow).toBe('Calculus');
  });
});
