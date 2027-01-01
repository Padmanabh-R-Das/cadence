// Free videos for topics: the topic of the same name first, then the closest by its words, never a guess.
import { describe, expect, it } from 'vitest';
import syllabus from '../src/content/syllabus.json';
import list from '../src/content/videos.json';
import { at, fromWord, videosFor, type VideoList } from '../src/content/videos';

const L = list as unknown as VideoList;
const S = syllabus as unknown as Record<string, { topics: [string, number][] }>;
describe('free videos for a topic', () => {
  it('every address is a YouTube video, and every topic of the 18 subjects has videos or says what is missing', () => {
    for (const rows of Object.values(L))
      for (const [, vs, gap] of rows) {
        expect(vs.length > 0 || gap.length > 0).toBe(true);
        for (const v of vs) expect(v[2]).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}/);
      }
  });
  it('the topics of the 18 subjects are found under their own names', () => {
    let n = 0;
    for (const s of Object.keys(L)) for (const [t] of S[s].topics) if (videosFor(L, t, s)?.on === null) n++;
    expect(n).toBeGreaterThanOrEqual(270);
  });
  it('a topic with another name finds the closest one, and says which', () => {
    const f = videosFor(L, 'Deadlocks in operating systems', 'Operating Systems')!;
    expect(f.on).toMatch(/deadlock/i);
    expect(f.videos.length).toBeGreaterThan(0);
  });
  it('a topic no list has gets nothing', () => {
    expect(videosFor(L, 'Learn the accordion', 'Music')).toBeNull();
    expect(videosFor(L, 'Ethics', '')).toBeNull();
  });
  it('opens a long video where the topic starts', () => {
    expect(at('https://www.youtube.com/watch?v=irqbmMNs2Bo', 271)).toBe('https://www.youtube.com/watch?v=irqbmMNs2Bo&t=271s');
    expect(at('https://www.youtube.com/watch?v=irqbmMNs2Bo', 0)).toBe('https://www.youtube.com/watch?v=irqbmMNs2Bo');
    expect(fromWord({ from: 271 } as never)).toBe('from 4:31');
  });
  it('the combined Probability and Statistics subject finds videos for at least half its topics', () => {
    const l = S['Probability and Statistics'].topics;
    const hit = l.filter(([t]) => videosFor(L, t, 'Probability and Statistics')).length;
    expect(hit / l.length).toBeGreaterThanOrEqual(0.5);
  });
});
