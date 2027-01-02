// Briefing and Log: the public sources, and when each one last answered.
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { lastSync, link } from '../data/companion';
import { asking, got, keys, mine, nameOf, refresh, setMine } from '../data/sources';
import { readHandle } from '../data/ratings';
import { Btn, openSheet, say } from './kit';

const when = (at: number) =>
  at
    ? new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : 'never';

/** One line for each source: when it last answered. The companion is one of them. */
export function Synced() {
  const l = keys().map((k) => [nameOf(k), got.value[k]?.at || 0] as const);
  if (link.value !== 'off') l.push(['Laptop companion', lastSync.value]);
  if (!l.length) return null;
  return (
    <p class="soft small" aria-label="Last synced">
      Last synced: {l.map(([n, at]) => `${n}, ${when(at)}`).join(' · ')}
    </p>
  );
}

export function Sources() {
  useEffect(() => void refresh(), []);
  const l = keys();
  return (
    <section class="page mo-sec k-sources">
      <h2 class="eb">From public sources</h2>
      {l.map((k) => {
        const x = got.value[k];
        return (
          <div key={k}>
            <h3>{nameOf(k)}</h3>
            <small class="soft">Last synced {when(x?.at || 0)}</small>
            {x?.say && <p class="late small">{x.say}</p>}
            <ul class="br-l">
              {x?.lines.map((y, i) => (
                <li key={i}>
                  <span>
                    {y.url ? (
                      <a href={y.url} target="_blank" rel="noreferrer">
                        {y.n}
                      </a>
                    ) : (
                      y.n
                    )}
                  </span>
                  <small>{y.side}</small>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {!l.length && (
        <p class="none">
          Codeforces rounds and your numbers, your GitHub activity and feeds, with no AI and no sign-in.
        </p>
      )}
      <div class="row">
        {l.length > 0 && (
          <Btn tight disabled={asking.value} onClick={() => void refresh(true)}>
            {asking.value ? 'Asking…' : 'Refresh'}
          </Btn>
        )}
        <Btn tight onClick={openSources}>
          {l.length ? 'Choose sources' : 'Add sources'}
        </Btn>
      </div>
    </section>
  );
}

const feed = signal('');
const openSources = () => openSheet('Public sources', () => <Choose />);
const val = (e: Event) => (e.target as HTMLInputElement).value;
function Choose() {
  const m = mine.value;
  return (
    <div class="stack">
      <label class="field">
        <span>Codeforces handle</span>
        <input
          class="in"
          value={m.cf}
          onChange={(e) => setMine({ cf: val(e).trim() ? readHandle(val(e)) || '' : '' })}
        />
      </label>
      <label class="field">
        <span>GitHub name</span>
        <input
          class="in"
          value={m.gh}
          onChange={(e) => {
            const x = val(e)
              .trim()
              .replace(/^(https:\/\/)?github\.com\//, '')
              .replace(/\/.*$/, '');
            setMine({ gh: /^[\w-]{1,39}$/.test(x) ? x : '' });
          }}
        />
      </label>
      <label class="row keep">
        <input
          type="checkbox"
          checked={!!m.contests}
          onChange={(e) => setMine({ contests: (e.target as HTMLInputElement).checked })}
        />
        <span>Coming Codeforces rounds</span>
      </label>
      <label class="field">
        <span>A feed (RSS or Atom address)</span>
        <input
          class="in"
          type="url"
          value={feed.value}
          placeholder="https://dev.to/feed"
          onInput={(e) => (feed.value = val(e))}
        />
      </label>
      <Btn
        onClick={() => {
          const u = feed.value.trim();
          if (!/^https:\/\/[^\s"'<>]+$/.test(u)) return say('Write the whole address, beginning with https://');
          setMine({ feeds: [...m.feeds.filter((x) => x !== u), u].slice(-8) });
          feed.value = '';
        }}
      >
        Add the feed
      </Btn>
      <ul class="list">
        {m.feeds.map((f) => (
          <li key={f} class="row apart keep">
            <span class="grow">{f}</span>
            <Btn tight onClick={() => setMine({ feeds: m.feeds.filter((x) => x !== f) })}>
              Remove
            </Btn>
          </li>
        ))}
      </ul>
      <p class="soft small">
        Feeds from dev.to and from github.io pages can be read. Most others, and all YouTube channel feeds, don't let a
        web page read them. LeetCode and CodeChef don't either: the contest calendar already lists their rounds.
      </p>
      <Btn kind="main" wide onClick={() => void refresh(true)}>
        Read them now
      </Btn>
    </div>
  );
}
