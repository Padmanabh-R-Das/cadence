// The laptop companion and the AI's direct path: what goes over, and what may come back.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ANSWERS,
  keptMinutes,
  knownHandle,
  laptopPrefs,
  newer,
  ruleId,
  screenChange,
  stretches,
  understands,
  unknownOf,
  wirePlan,
} from '../src/model/companion';
import { pairs } from '../src/model/more';
import { COMMANDS, readOps } from '../src/model/ops';
import { cfContests, cfStats, ghEvents, readFeed } from '../src/model/sources';
import { pull } from '../src/data/sources';
import type { Row } from '../src/model/planner';
import { mk } from './make';

const row = (o: Partial<Row>): Row => ({
  key: 'task:k1',
  type: 'session',
  a: 1140,
  b: 1185,
  n: 'Parser',
  kind: 'task',
  ref: ['k1'],
  ...o,
});

describe('the companion', () => {
  it('is told the sessions of today with their steps and links, and nothing about the student', () => {
    const w = mk(
      { tasks: [{ id: 'k1', k: 'task', n: 'Parser', m: 45, url: 'https://example.com/p' }] },
      { name: 'Somebody' },
    );
    const p = wirePlan(
      w,
      '2027-01-02',
      [row({}), row({ key: 'busy:x', type: 'busy' })],
      () => [{ id: 's1', n: 'Write it', st: 1 } as never],
      null,
    );
    expect(p.rows).toHaveLength(1);
    expect(p.rows[0]).toMatchObject({
      key: 'task:k1',
      url: 'https://example.com/p',
      minutes: 45,
      steps: [{ id: 's1', n: 'Write it', done: true }],
    });
    expect(JSON.stringify(p)).not.toContain('Somebody');
  });
  it('is told which locks are on, so that pages close only then', () => {
    const lock = { id: 'e1', k: 'exam' as const, d: '2027-01-05', from: '2027-01-01' };
    const p = wirePlan(mk({}), '2027-01-02', [], () => [], null, [
      { ...lock, n: 'Algorithms', ready: false },
      { ...lock, n: 'Graphs', ready: true },
    ]);
    expect(p.locks).toEqual(['Algorithms']);
  });
  it('keeps the minutes up to the moment the work was left, never more than the clock ran', () => {
    const since = 1_000_000;
    expect(keptMinutes(since, since + 22.5 * 6e4, 27)).toBe(22);
    expect(keptMinutes(since, since + 90 * 6e4, 27)).toBe(27);
    expect(keptMinutes(since, since - 6e4, 27)).toBe(0);
  });
  it('writes a day of screen time into the Log, and nothing when the numbers are the same', () => {
    const day = {
      date: '2027-01-02',
      minutes: 95,
      by_kind: { Study: 60, Fun: 35 },
      by_task: { 'Pa|rser': 40 },
      by_app: { 'VS Code': 60 },
      drift: 12,
    };
    const c = screenChange(day)!;
    expect(c).toMatchObject({
      b: 'log-2027-01',
      id: 'scr-2027-01-02',
      f: { k: 'scr', m: 95, ki: ['Study|60', 'Fun|35'], ta: ['Pa rser|40'], dr: 12 },
    });
    expect(screenChange(day, c.f as never)).toBeNull();
    expect(screenChange({ date: 'soon', minutes: 5 })).toBeNull();
  });
});

describe('the direct path', () => {
  it('changes the profile, weekly times and goals, and refuses what makes no sense', () => {
    const r = readOps([
      { do: 'profile', semester: 2, session_minutes: 50, days_without_classes: ['sunday'] },
      { do: 'add_weekly', title: 'DBMS lab', days: ['wed'], from: '14:00', to: '16:00', kind: 'class' },
      { do: 'add_goal', title: 'Get into GSoC', by: '' },
      { do: 'profile' },
      { do: 'add_weekly', title: 'Bad', days: [], from: '14:00', to: '16:00' },
      { do: 'remove_weekly', id: 'nothing' },
    ]);
    expect(r.bad).toHaveLength(3);
    expect(r.ok.map((x) => x.changes[0].f)).toMatchObject([
      { sem: 2, len: 50, offDays: [0] },
      { k: 'busy', days: [3], a: '14:00', t: 'class' },
      { k: 'goal', n: 'Get into GSoC' },
    ]);
  });
  it('has the same changes in the helper as in the app', () => {
    const py = readFileSync(new URL('../../companion/cadence_ai.py', import.meta.url), 'utf8'),
      table = py.slice(py.indexOf('OPS: dict'), py.indexOf('def _is_date'));
    const mine = [...table.matchAll(/^ {4}"(\w+)":/gm)].map((m) => m[1]).sort();
    const theirs = [...COMMANDS.matchAll(/^\{"do":"(\w+)"/gm)].map((m) => m[1]).sort();
    expect(mine).toEqual(theirs);
  });
});

describe('public sources', () => {
  const ms = Date.parse('2027-01-02T00:00:00Z');
  it('reads RSS and Atom as text only', () => {
    const rss =
      '<rss><channel><title>Blog</title><item><title><![CDATA[A <b>post</b>]]></title><link>https://a.example/1</link><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate></item><item><title>x</title><link>javascript:alert(1)</link></item></channel></rss>';
    expect(readFeed(rss)).toMatchObject({
      title: 'Blog',
      lines: [{ n: 'A post', url: 'https://a.example/1', side: '2027-01-01' }, { url: undefined }],
    });
    const atom =
      '<feed><title>F</title><entry><title>T</title><link rel="self" href="https://a.example/s"/><link rel="alternate" href="https://a.example/t"/><updated>2027-01-01T00:00:00Z</updated></entry></feed>';
    expect(readFeed(atom)!.lines[0].url).toBe('https://a.example/t');
    expect(readFeed('<html></html>')).toBeNull();
  });
  it('reads Codeforces and GitHub answers', () => {
    const list = {
      status: 'OK',
      result: [
        { id: 2, name: 'Later', phase: 'BEFORE', startTimeSeconds: ms / 1000 + 999 },
        { id: 1, name: 'Old', phase: 'FINISHED', startTimeSeconds: 1 },
      ],
    };
    expect(cfContests(list, ms)!.map((x) => x.n)).toEqual(['Later']);
    const subs = {
      result: [
        { verdict: 'OK', creationTimeSeconds: ms / 1000 - 60, problem: { contestId: 1, index: 'A' } },
        { verdict: 'OK', creationTimeSeconds: ms / 1000 - 30, problem: { contestId: 1, index: 'A' } },
      ],
    };
    expect(cfStats({ result: [{ rating: 1200, maxRating: 1300 }] }, subs, ms)).toMatchObject([
      { side: '1200 (best 1300)' },
      { side: '1' },
    ]);
    expect(
      ghEvents([{ type: 'PushEvent', repo: { name: 'a/b' }, created_at: '2027-01-01T01:00:00Z' }])![0],
    ).toMatchObject({ n: 'Pushed to a/b', side: '2027-01-01' });
  });
  it('says so when a source does not let a web page read it', async () => {
    const m = { cf: '', gh: '', feeds: [] };
    await expect(
      pull('feed:https://a.example/rss', m, () => Promise.reject(new TypeError('CORS')), ms),
    ).rejects.toThrow('does not let a web page');
  });
});

describe('the Laptop view', () => {
  it('sends the laptop names of subjects, the locked ones, and what was answered', () => {
    const w = mk({
      subs: [{ id: 's1', k: 'sub', n: 'Algorithms', sh: 'Algo', c: 0, cr: 4, hard: 2, o: 0 }],
      tops: [{ id: 't1', k: 'top', s: 's1', n: 'Segment trees', m: 1, o: 0 }],
      dated: [{ id: 'e1', k: 'exam', s: 's1', n: 'Midsem', d: '2027-01-05' }],
    });
    const prefs = laptopPrefs({
      a: { id: ruleId('site', 'a.example'), k: 'lrule', m: 'site', v: 'a.example', as: 'study', subject: 'Algorithms' },
      b: { id: ruleId('app', 'x.exe'), k: 'lrule', m: 'app', v: 'x.exe', as: 'fun', del: 1 },
      c: { id: 'lset', k: 'lset', q: ['18:15-19:15'], nu: 4, pu: 0 },
    });
    expect(prefs).toEqual({
      rules: [{ m: 'site', v: 'a.example', as: 'study', subject: 'Algorithms', task: undefined }],
      quiet: ['18:15-19:15'],
      nudge: 4,
    });
    const lock = { id: 'e1', k: 'exam' as const, n: 'Midsem', d: '2027-01-05', from: '2027-01-01', ready: false };
    const p = wirePlan(w, '2027-01-02', [], () => [], null, [lock], prefs);
    expect(p).toMatchObject({
      lockSubjects: ['Algorithms'],
      lockInfo: [{ n: 'Midsem', d: '2027-01-05' }],
      subjects: [{ n: 'Algorithms', sh: 'Algo', topics: ['Segment trees'] }],
      prefs,
    });
  });
  it('keeps the timeline and what could not be placed, and reads them back', () => {
    const c = screenChange({
      date: '2027-01-02',
      minutes: 20,
      timeline: ['720|10|Study|0|A task', '730|5|Other|1|'],
      unknown: { 'site:a.example': 5 },
    })!;
    expect(stretches(c.f.tl)).toEqual([
      { a: 720, m: 10, kind: 'Study', off: false, label: 'A task' },
      { a: 730, m: 5, kind: 'Other', off: true, label: '' },
    ]);
    const un = pairs(c.f.un as string[]);
    expect(unknownOf(un, [])).toEqual([{ m: 'site', v: 'a.example', min: 5 }]);
    expect(unknownOf(un, [{ m: 'site', v: 'a.example', as: 'fun' }])).toEqual([]);
  });
  it('knows an older companion from the version of the repository', () => {
    const repo = readFileSync(new URL('../../companion/VERSION', import.meta.url), 'utf8');
    expect(newer(repo, '1.0.0')).toBe(true);
    expect(newer(repo, repo)).toBe(false);
    expect(newer('1.9.0', '1.10.0')).toBe(false);
  });
});

describe('What is this?', () => {
  const NEW = ['problems', 'research', 'side', 'system'];
  const usable = (v: string) => ANSWERS.map(([k]) => k).filter((k) => understands(k, v));
  it('offers the four new kinds only to a companion that knows them', () => {
    expect(ANSWERS).toHaveLength(12);
    for (const v of ['', '1.0.0', '1.1.0']) {
      expect(usable(v)).toHaveLength(8);
      expect(usable(v).some((k) => NEW.includes(k))).toBe(false);
    }
    for (const v of ['1.1.1', '1.2.0', '2.0.0\n']) expect(usable(v)).toHaveLength(12);
  });
  it('suggests the Codeforces handle Cadence already knows', () => {
    const miles = [{ ref: 'dsa' }, { ref: 'cf:from_plan' }];
    expect(knownHandle('followed', miles)).toBe('followed');
    expect(knownHandle('', miles)).toBe('from_plan');
    expect(knownHandle(' ', [{ ref: 'cf:' }, {}])).toBe('');
  });
});
