// What the student studies from: a playlist, a book, the teacher's slides. Asked once for a subject, used in every step from then on.
import { useState } from 'preact/hooks';
import { change, world } from '../data/store';
import { Btn, Chips, closeSheet, Field, openSheet, say, val } from './kit';

/** "name" or "name|https://…", kept on the subject, or on one topic when that has its own. */
const read = (x: unknown) => {
  const [n, url] = String(x || '').split('|');
  return { n: n || '', url: url || '' };
};
export function sourceFor(s?: string | null, t?: string | null) {
  const w = world.value,
    of = (l: { id: string }[], id?: string | null) => (l.find((x) => x.id === id) as { src?: string } | undefined)?.src;
  return read(of(w.tops, t) || of(w.subs, s));
}
export const openSource = (s: string, t?: string | null) =>
  openSheet('What do you study from?', () => <Source s={s} t={t} />);
function Source({ s, t }: { s: string; t?: string | null }) {
  const w = world.value,
    was = sourceFor(s, t),
    [n, setN] = useState(was.n),
    [url, setUrl] = useState(was.url),
    [only, setOnly] = useState(false),
    sub = w.subs.find((x) => x.id === s),
    top = w.tops.find((x) => x.id === t);
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const link = url.trim() && !/^https?:\/\//i.test(url.trim()) ? 'https://' + url.trim() : url.trim();
        if (link && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(link)) return say("That link doesn't look right.");
        const name = n.replace(/\|/g, ' ').trim() || (link ? new URL(link).hostname.replace(/^www\./, '') : '');
        change(
          [{ b: 'study', id: only && top ? top.id : s, f: { src: name ? (link ? `${name}|${link}` : name) : null } }],
          name ? `You study from ${name}` : 'Source removed',
        );
        closeSheet();
      }}
    >
      <p class="soft">
        Cadence names it in your steps and opens it with one tap. It never replaces what works for you.
      </p>
      <Chips
        label="Often used"
        options={[
          ['your class notes', 'Class notes'],
          ['your textbook', 'Textbook'],
          ['your teacher\u2019s slides', 'Teacher\u2019s slides'],
          ['your YouTube playlist', 'YouTube playlist'],
          ['your online course', 'Online course'],
        ]}
        value={n}
        onPick={setN}
      />
      <Field label="Its name">
        <input
          class="in"
          value={n}
          maxLength={60}
          placeholder="Gate Smashers DBMS, or Navathe"
          onInput={(e) => setN(val(e))}
        />
      </Field>
      <Field label="Its link, if it has one">
        <input
          class="in"
          type="url"
          inputMode="url"
          value={url}
          maxLength={300}
          placeholder="https://"
          onInput={(e) => setUrl(val(e))}
        />
      </Field>
      {top && (
        <Chips
          label="For what"
          options={[
            ['all', `All of ${sub?.n || 'the subject'}`],
            ['one', `Only ${top.n}`],
          ]}
          value={only ? 'one' : 'all'}
          onPick={(v) => setOnly(v === 'one')}
        />
      )}
      <Btn kind="main" wide type="submit">
        Save
      </Btn>
    </form>
  );
}
