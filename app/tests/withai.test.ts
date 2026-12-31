// Working with the student's own AI without a key: the plan as text, a link with changes, and answers to doubts.
import { describe, expect, it } from 'vitest';
import { parts } from '../src/data/parts';
import { doubtsFor, extract, forMyAI, fromLink, guideFor, promptFor, readOps, snapshot } from '../src/model/ops';
import { blocks } from '../src/model/more';
import { planText } from '../src/model/parts/plantext';
import { begin, change, keep, minute, task, world } from './live';

const T = '2027-01-04';
const start = () =>
  begin(`${T}T15:00`, {
    subs: [{ n: 'Operating Systems', topics: [['Processes', 1], ['Deadlock', 1]], exam: '2027-01-20' }],
    me: { name: 'Asha Rao', cap: 120, win: ['16:00-22:00'], practice: 'off' },
    more: [
      task('Lab record', { due: '2027-01-08', pd: T, pt: '18:00' }, 'k1'),
      task('Walk', { rep: [0, 1, 2, 3, 4, 5, 6], m: 30 }, 'k2'),
      { b: 'tasks', id: 'd1', f: { k: 'doubt', n: 'Why does a semaphore need a queue?', d: T, s: 's0', ref: 's0t01' } },
      { b: 'tasks', id: 'd2', f: { k: 'doubt', n: 'Old one', d: T, ad: T } },
    ],
  }); // prettier-ignore
const url = (x: unknown) => 'https://cadence-today.web.app/#ai=' + encodeURIComponent(JSON.stringify(x));

describe('the plan as text', () => {
  const text = (reach: 'today' | 'week' | 'all', ai = false) =>
    planText(world.value, keep(), parts.value, minute(), { reach, ai });
  it('says the day in order, in plain words', () => {
    start();
    const t = text('today');
    expect(t).toContain('6:00 PM to 6:45 PM: Lab record (45 min');
    expect(t).toMatch(/TODAY, MONDAY 4 JANUARY/);
    expect(t).not.toMatch(/\[id|\u00a0|OPEN TASKS|undefined|null|NaN/);
  });
  it('everything has dates, tasks, subjects and open doubts, and ids only for an AI', () => {
    start();
    const t = text('all', true);
    for (const x of ['Operating Systems exam [id e0]', 'due Fri 8 Jan', 'every day', '0 of 2 topics learnt', '[id d1]', '[id k1]'])
      expect(t).toContain(x);
    expect(t).not.toMatch(/Old one|Asha|undefined|null|NaN/);
    expect(text('all')).not.toContain('[id');
  }); // prettier-ignore
  it('a new student with nothing gets a sentence, not a fault', () => {
    begin(`${T}T15:00`, { subs: [], me: { practice: 'off' } });
    expect(text('all')).toContain('Nothing is planned');
  });
});

describe('changes in a link', () => {
  const list = { cadence: 1, changes: [{ do: 'add_task', title: 'Read “OS” 50% & more, (ch 2)', minutes: 30 }] };
  it('is read back exactly, also inside a sentence and with a full stop behind it', () => {
    start();
    for (const s of [url(list), `Here you go: ${url(list)}.`, `[Open](${url(list)})`, url(list.changes)])
      expect(readOps(extract(s)!).ok[0].say).toBe('Add "Read “OS” 50% & more, (ch 2)"');
  });
  it("an apostrophe in a title or a step doesn't break it, encoded or not (D13)", () => {
    start();
    const l = { cadence: 1, changes: [{ do: 'add_task', title: "It's my lab", minutes: 30 }, { do: 'task_steps', id: 'k1', steps: ["Write the aim, it's short", 'Draw the circuit'] }] };
    for (const s of [url(l), url(l).replace(/'/g, '%27'), `Open this: ${url(l)}.`, `<a href='${url(l).replace(/'/g, '%27')}'>open</a>`]) {
      const r = readOps(extract(s)!);
      expect(r.ok.map((x) => x.say)).toEqual(['Add "It\'s my lab"', 'Steps of "Lab record": 1. Write the aim, it\'s short 2. Draw the circuit']);
    }
  });
  it('a damaged link gives nothing', () => {
    for (const s of ['#ai=', '#ai=%7B%22do', '#ai=%', '#ai=hello', 'https://x.y/#text', '#ai=' + 'a'.repeat(70000)])
      expect([fromLink(s), extract(s)]).toEqual(['', null]);
  });
  it('goes through the same checks as every other answer', () => {
    start();
    const r = readOps(extract(url({ changes: [{ do: 'add_event', title: 'Talk', date: T, url: 'javascript:alert(1)' }, { do: 'delete_everything' }] }))!);
    expect(r.ok[0].changes[0].f.url ?? null).toBe(null);
    expect(r.bad.length).toBe(1);
  }); // prettier-ignore
  it('the instructions hold no key and no private thing', () => {
    start();
    const g = guideFor('https://cadence-today.web.app/');
    expect(g).toContain('https://cadence-today.web.app/#ai=');
    expect(g).not.toMatch(/curl|bridge|firestore|Asha/);
  });
  it('one paste carries the instructions and the plan with its ids, its date, and no name', () => {
    start();
    const text = planText(world.value, keep(), parts.value, minute(), { reach: 'all', ai: true }),
      x = forMyAI('https://cadence-today.web.app/', text, '4 Jan 2027, 3:00 pm');
    expect(x.indexOf('TO CHANGE IT')).toBeLessThan(x.indexOf('MY PLAN NOW'));
    expect(x).toContain('Copied on 4 Jan 2027, 3:00 pm');
    expect(x).toContain('Lab record');
    expect(x).toMatch(/k1/); // the ids, so the AI can name what to change
    expect(x).not.toMatch(/Asha/);
  });
});

describe('an AI answers a doubt', () => {
  const code = 'It keeps **order**.\n```c\nwhile (s <= 0) {\n    wait();\n}\n```\n- first in, first out';
  it('the question carries the id, the subject and the topic', () => {
    start();
    const q = doubtsFor(
      world.value,
      parts.value.doubts.filter((x) => !x.ad),
    );
    for (const x of ['"d1"', 'Operating Systems', 'Deadlock', '"do":"answer"']) expect(q).toContain(x);
    expect(q).not.toContain('Asha');
    expect(snapshot(world.value, keep()).open_doubts.map((x) => x.id)).toEqual(['d1']);
    expect(promptFor('', world.value, keep())).toContain('semaphore');
  });
  it('is kept with its code beside the doubt, and does not settle it', () => {
    start();
    const said = '```json\n' + JSON.stringify({ cadence: 1, changes: [{ do: 'answer', id: 'd1', text: code }] }, null, 1) + '\n```';
    const r = readOps(extract(said)!);
    expect(r.bad).toEqual([]);
    change(r.ok[0].changes);
    const d = parts.value.doubts.find((x) => x.id === 'd1')!;
    expect([d.h, d.hd, d.ad ?? null]).toEqual([code, T, null]);
    expect(blocks(d.h!).map((x) => x.k)).toEqual(['p', 'code', 'ul']);
    expect(blocks(d.h!)[1]).toEqual({ k: 'code', t: 'while (s <= 0) {\n    wait();\n}' });
  }); // prettier-ignore
  it('an answer to a doubt that is not there is refused', () => {
    start();
    expect(readOps([{ do: 'answer', id: 'zz', text: 'Because' }, { do: 'answer', id: 'd1', text: '' }]).bad.length).toBe(2); // prettier-ignore
  });
});

describe('steps written by an AI', () => {
  it('replace the guessed steps of a task, with the done ones marked', () => {
    start();
    const r = readOps([{ do: 'task_steps', id: 'k1', steps: ['Write the aim', 'Paste the output', 'Get it signed'], done: ['Write the aim', 'Something else'] }]); // prettier-ignore
    expect(r.ok[0].changes).toEqual([{ b: 'tasks', id: 'k1', f: { steps: ['Write the aim', 'Paste the output', 'Get it signed'], ok: ['Write the aim'] } }]); // prettier-ignore
    expect(readOps([{ do: 'task_steps', id: 'k1', steps: ['Only one'] }]).ok).toEqual([]);
    expect(readOps([{ do: 'task_steps', id: 'nope', steps: ['a b c', 'd e f'] }]).ok).toEqual([]);
  });
});
