// Free videos for a topic, from the hand-picked list in content/videos. The list is fetched the first time a topic asks.
import { signal } from '@preact/signals';
import { fromWord, at, videosFor, type VideoList } from '../content/videos';

const list = signal<VideoList | null>(null);
let asked = false;
const load = () => {
  if (asked) return;
  asked = true;
  void import('../content/videos.json').then((m) => (list.value = m.default as unknown as VideoList)).catch(() => (asked = false));
};
const long = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);

/** The free videos for one topic, or nothing when the list has none. */
export function FreeVideos({ topic, subject, max = 3 }: { topic: string; subject?: string; max?: number }) {
  load();
  if (!list.value) return null;
  const f = videosFor(list.value, topic, subject || '');
  if (!f || (!f.videos.length && !f.gap)) return null;
  return (
    <div class="free-vids">
      <b>Free videos</b>
      {f.on && <small class="soft">Chosen for “{f.on}”, the closest {f.on.includes('” and “') ? 'topics' : 'topic'} on the list.</small>}
      <ul>
        {f.videos.slice(0, max).map((v) => (
          <li key={v.url + v.from}>
            <a href={at(v.url, v.from)} target="_blank" rel="noopener">
              {v.title}
            </a>
            <small>
              {[v.channel, v.lang, v.minutes ? long(v.minutes) : '', fromWord(v)].filter(Boolean).join(' · ')}
            </small>
            {v.why && <small class="soft">{v.why}</small>}
          </li>
        ))}
      </ul>
      {f.gap && <small class="soft">Not on the list yet: {f.gap}</small>}
    </div>
  );
}
