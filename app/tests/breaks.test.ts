import { describe, expect, it } from 'vitest';
import { breakNow, breakPicks } from '../src/model/breaks';

const rows = [
  { type: 'session', a: 1140, b: 1185 },
  { type: 'fixed', a: 1185, b: 1190 },
  { type: 'session', a: 1195, b: 1240 },
  { type: 'session', a: 1300, b: 1345 },
];
describe('a planned break', () => {
  it('is the gap after a session and before the next, while no clock runs', () => {
    expect(breakNow(rows, 1188, false)).toEqual({ from: 1185, to: 1195, m: 7 });
    expect(breakNow(rows, 1188, true)).toBeNull();
    expect(breakNow(rows, 1160, false)).toBeNull(); // inside a session
    expect(breakNow(rows, 1250, false)).toBeNull(); // the break after it is over: the rest is free time
    expect(breakNow(rows, 1100, false)).toBeNull(); // before the first session
    expect(breakNow(rows, 1188, false, null, 0)).toBeNull(); // no breaks chosen
    expect(breakNow(rows, 1188, false, null, 30)).toEqual({ from: 1185, to: 1215, m: 27 }); // the long one, after a third block
    // a sitting the clock kept ended at 18:20, and the next session is planned at 18:30
    expect(breakNow([{ type: 'session', a: 1110, b: 1155 }], 1102, false, 1100)).toEqual({ from: 1100, to: 1110, m: 8 });
    // the student didn't start it, so it slid to 18:43: the break still ended at 18:30
    expect(breakNow([{ type: 'session', a: 1123, b: 1168 }], 1122, false, 1100)).toBeNull();
  });
});
describe('what fills it', () => {
  const b = { from: 1185, to: 1195, m: 10 };
  const empty = { finds: [], doubts: [], thoughts: [], slips: [], seed: 0 };
  it('is never more than three things, and always starts with the body', () => {
    const l = breakPicks(b, {
      finds: [{ id: 'f1', n: 'A made-up finding' }],
      doubts: [{ id: 'd1', n: 'Why is merge sort stable?' }],
      thoughts: [{ id: 't1', n: 'Ask about the lab' }, { id: 't2', n: 'Buy a notebook' }],
      slips: [{ id: 's1', n: 'Off by one' }],
      seed: 3,
    });
    expect(l.length).toBe(3);
    expect(l[0].kind).toBe('move');
    expect(l.map((x) => x.kind)).toEqual(['move', 'read', 'thought']);
  });
  it('an answer from the AI comes before anything else that teaches', () => {
    const l = breakPicks(b, { ...empty, finds: [{ id: 'f', n: 'x' }], doubts: [{ id: 'd', n: 'Why?', h: 'Because' }] });
    expect(l[1]).toMatchObject({ kind: 'doubt', id: 'd', part: 'doubts' });
  });
  it('leaves out what is decided, replaced or settled, and a thought when the break is short', () => {
    const l = breakPicks({ ...b, m: 5 }, {
      ...empty,
      finds: [{ id: 'a', n: 'old', rb: 'b' }, { id: 'c', n: 'dropped', st: 'no' }],
      doubts: [{ id: 'd', n: 'settled', a: 'yes' }],
      thoughts: [{ id: 't', n: 'sort me' }],
    });
    expect(l.map((x) => x.kind)).toEqual(['move']);
  });
  it('with nothing in the lists, it is only the body', () => expect(breakPicks(b, empty)).toHaveLength(1));
});
