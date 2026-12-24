import { signal } from '@preact/signals';
import { allSubjects, topicsOf } from '../content';
import {
  addSubject,
  addTopics,
  editTopic,
  finish,
  readTopics,
  removeItem,
  removeSubject,
  tickTopic,
} from '../data/actions';
import { plan } from '../data/plan';
import { canSignIn, cloud, loadCloud, user } from '../data/account';
import { change, today, world } from '../data/store';
import { gap, inDays, near, shortDate } from '../model/dates';
import { isJunk } from '../model/parse';
import type { Subject, Topic } from '../model/types';
import { openAdd, openExam } from './forms';
import { Btn, Chips, closeSheet, copy, Field, Icon, openSheet, say, Switch, tint, val } from './kit';
import { openSignIn } from './account';

const nextExam = (s: string) =>
  world.value.dated.find((e) => e.k === 'exam' && e.s === s && e.d >= today.value && e.st !== 'skip');
const stateOf = (t: Topic) =>
  t.d
    ? (t.r || 0) >= 3
      ? 'You know this well'
      : t.rn
        ? t.rn <= today.value
          ? 'Recall is due'
          : `Learnt. Recall ${near(t.rn, today.value)}`
        : 'Learnt'
    : t.x
      ? 'Started'
      : (t.m || 1) > 1
        ? `${t.m} sessions`
        : '';

export function Subjects() {
  const w = world.value;
  return (
    <>
      {!w.subs.length && <p class="empty">Add the subjects you are studying. Common ones come with their topics.</p>}
      <ul class="tiles">
        {w.subs.map((s) => {
          const e = nextExam(s.id),
            l = w.tops.filter((t) => t.s === s.id),
            done = l.filter((t) => t.d).length,
            code = s.sh
              .split(/\s+/)
              .slice(0, 2)
              .map((x) => x.slice(0, 5));
          return (
            <li key={s.id}>
              <button
                type="button"
                class={`card tile ${s.off ? 'off' : ''}`}
                style={tint(s.id)}
                onClick={() => openSubject(s.id)}
              >
                <span class="row keep">
                  <span class={`code ${code.length > 1 ? 'long' : ''}`} aria-hidden="true">
                    {code[0]}
                    {code[1] && (
                      <>
                        <br />
                        {code[1]}
                      </>
                    )}
                  </span>
                  <span class="grow">
                    <h3>{s.n}</h3>
                    <small class="soft">
                      {s.off
                        ? 'Paused'
                        : e
                          ? `${e.n === `${s.n} exam` ? 'Exam' : e.n} ${inDays(gap(today.value, e.d))}`
                          : 'No exam date yet'}
                    </small>
                  </span>
                </span>
                <span
                  class="beats"
                  role="img"
                  aria-label={l.length ? `${done} of ${l.length} topics learnt` : 'No topics yet'}
                >
                  {l.slice(0, 40).map((t) => (
                    <i key={t.id} class={t.d ? 'full' : t.x ? 'half' : ''} />
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div style={{ marginTop: '18px' }}>
        <Btn
          onClick={() => {
            name.value = '';
            paste.value = '';
            date.value = '';
            openSheet('Add a subject', () => <NewSubject />);
          }}
        >
          Add a subject
        </Btn>
      </div>
    </>
  );
}

const openSubject = (id: string) => {
  const s = world.value.subs.find((x) => x.id === id);
  if (s) openSheet(s.n, () => <OneSubject id={id} />);
};
function OneSubject({ id }: { id: string }) {
  const w = world.value,
    s = w.subs.find((x) => x.id === id);
  if (!s) return <p class="soft">This subject was removed.</p>;
  const e = nextExam(id),
    l = w.tops.filter((t) => t.s === id);
  return (
    <div class="stack" style={tint(id)}>
      {e ? (
        <button type="button" class="entry say" onClick={() => openExam(e)}>
          <span class="grow">
            <b>{e.n}</b>
            <small class="soft">
              {shortDate(e.d)}, {inDays(gap(today.value, e.d))}
            </small>
          </span>
          <Icon n="on" size={18} />
        </button>
      ) : (
        <Btn wide onClick={() => openAdd({ kind: 'exam', s: id })}>
          Add its exam date
        </Btn>
      )}
      <div>
        <ul>
          {l.map((t, i) => (
            <li key={t.id} class="check">
              <button
                type="button"
                role="checkbox"
                class="tick"
                aria-checked={!!t.d}
                aria-label={`${t.n}, learnt`}
                onClick={() => tick(t)}
              />
              <button type="button" class="n" onClick={() => openSheet('Topic', () => <OneTopic id={t.id} />)}>
                {t.n}
                {stateOf(t) && <small>{stateOf(t)}</small>}
              </button>
              <button
                type="button"
                class="icon"
                aria-label={`Move ${t.n} up`}
                disabled={!i}
                style={{ opacity: i ? 0.6 : 0 }}
                onClick={() => swap(l, i)}
              >
                <span style={{ transform: 'rotate(90deg)', display: 'grid' }}>
                  <Icon n="back" size={18} />
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!l.length && <p class="empty">No topics yet. Cadence needs them to plan your days.</p>}
      </div>
      <Btn
        wide
        onClick={() => {
          paste.value = '';
          openSheet('Add topics', () => <MoreTopics id={id} />);
        }}
      >
        Add topics
      </Btn>
      <Btn wide onClick={() => openShare(s)}>
        <Icon n="share" size={20} /> Share with classmates
      </Btn>
      <details class="stack tight">
        <summary style={{ padding: '10px 0', fontWeight: 650, cursor: 'pointer' }}>Settings of this subject</summary>
        <div class="stack">
          <Field label="Name">
            <input
              class="in"
              value={s.n}
              maxLength={60}
              onChange={(x) => {
                const n = val(x).trim();
                if (!isJunk(n)) change([{ b: 'study', id, f: { n } }], 'Renamed');
              }}
            />
          </Field>
          <div class="field">
            <span>How hard does it feel?</span>
            <Chips
              label="How hard"
              options={[
                [1, 'Easy'],
                [2, 'Fine'],
                [3, 'Hard'],
              ]}
              value={s.hard || 2}
              onPick={(hard) => change([{ b: 'study', id, f: { hard } }], `${s.n}: saved`)}
            />
          </div>
          <div class="field">
            <span>Credits</span>
            <Chips
              label="Credits"
              options={[
                [1, '1'],
                [2, '2'],
                [3, '3'],
                [4, '4'],
                [5, '5'],
              ]}
              value={s.cr || 3}
              onPick={(cr) => change([{ b: 'study', id, f: { cr } }], `${s.n}: saved`)}
            />
          </div>
          <div class="field">
            <span>Colour</span>
            <div class="chips">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((c) => (
                <button
                  type="button"
                  key={c}
                  class="icon"
                  aria-label={`Colour ${c + 1}`}
                  aria-pressed={s.c === c}
                  onClick={() => change([{ b: 'study', id, f: { c } }])}
                >
                  <span class="swatch" style={{ background: `var(--s${c})` }} />
                </button>
              ))}
            </div>
          </div>
          <div class="row apart keep">
            <span class="grow">
              <b>Pause this subject</b>
              <br />
              <small class="soft">It stays here but isn't planned.</small>
            </span>
            <Switch
              label="Pause this subject"
              on={!!s.off}
              onFlip={() =>
                change(
                  [{ b: 'study', id, f: { off: s.off ? null : 1 } }],
                  s.off ? `${s.n} is back in the plan` : `${s.n} is paused`,
                )
              }
            />
          </div>
          <Btn
            kind="warn"
            wide
            onClick={() => {
              closeSheet(true);
              if (s.share && user.value) {
                const link = String(s.share);
                void loadCloud()
                  .then((c) => c.stopSharing(link))
                  .catch(() => {});
              }
              removeSubject(id);
            }}
          >
            Remove this subject
          </Btn>
        </div>
      </details>
    </div>
  );
}
/** Ticking a topic that is in today's plan finishes it there too, so that the day counts. */
function tick(t: Topic) {
  const row =
    !t.d && (t.m || 1) - (t.x || 0) <= 1
      ? plan.value.days[0].rows.find((r) => r.kind === 'learn' && !r.done && r.ref?.includes(t.id))
      : null;
  if (row) finish(row);
  else tickTopic(t.id, !t.d);
}
const swap = (l: Topic[], i: number) =>
  change(
    [
      { b: 'study', id: l[i].id, f: { o: i - 1 } },
      { b: 'study', id: l[i - 1].id, f: { o: i } },
      ...l.flatMap((t, j) => (j !== i && j !== i - 1 && t.o !== j ? [{ b: 'study', id: t.id, f: { o: j } }] : [])),
    ],
    `Moved up: ${l[i].n}`,
  );
function OneTopic({ id }: { id: string }) {
  const t = world.value.tops.find((x) => x.id === id);
  if (!t) return null;
  return (
    <div class="stack">
      <Field label="Name">
        <input
          class="in"
          value={t.n}
          maxLength={90}
          onChange={(e) => {
            const n = val(e).trim();
            if (n.length > 1) editTopic(id, { n }, 'Renamed');
          }}
        />
      </Field>
      <div class="field">
        <span>How many sessions does it need?</span>
        <Chips
          label="Sessions"
          options={[
            [1, 'One'],
            [2, 'Two'],
            [3, 'Three'],
            [4, 'Four'],
          ]}
          value={t.m || 1}
          onPick={(m) => editTopic(id, { m }, 'Saved')}
        />
      </div>
      {stateOf(t) && <p class="soft">{stateOf(t)}.</p>}
      <Btn
        kind="warn"
        wide
        onClick={() => {
          closeSheet();
          removeItem('study', id, t.n);
        }}
      >
        Remove this topic
      </Btn>
    </div>
  );
}

// ── adding ───────────────────────────────────────────────────────────────
const name = signal(''),
  paste = signal(''),
  date = signal('');
const count = (n: number) => (n === 1 ? '1 topic' : `${n} topics`);
function NewSubject() {
  const q = name.value.trim().toLowerCase(),
    have = new Set(world.value.subs.map((s) => s.n.toLowerCase())),
    hits = q ? allSubjects.filter((n) => n.toLowerCase().includes(q) && !have.has(n.toLowerCase())).slice(0, 6) : [],
    own = readTopics(paste.value),
    known = topicsOf(name.value);
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const n = name.value.trim();
        if (isJunk(n)) return say("Write the subject's name.");
        if (have.has(n.toLowerCase())) return say('You already have this subject.');
        closeSheet(true);
        addSubject(n, own.length ? own : known, date.value || undefined);
      }}
    >
      <Field label="Name">
        <input
          class="in"
          value={name.value}
          maxLength={60}
          autocomplete="off"
          onInput={(e) => {
            name.value = val(e);
          }}
        />
      </Field>
      {hits.length > 0 && !allSubjects.some((n) => n.toLowerCase() === q) && (
        <Chips
          label="Suggestions"
          options={hits.map((h) => [h, h])}
          value={null}
          onPick={(h) => {
            name.value = h;
          }}
        />
      )}
      <Field label="Exam date, if you know it">
        <input
          class="in"
          type="date"
          min={today.value}
          value={date.value}
          onChange={(e) => {
            date.value = val(e);
          }}
        />
      </Field>
      <Field
        label={known.length ? 'Or paste your own topics' : 'Paste its syllabus'}
        hint={known.length ? undefined : 'You can also add topics later.'}
      >
        <textarea
          class="in"
          value={paste.value}
          maxLength={8000}
          onInput={(e) => {
            paste.value = val(e);
          }}
        />
      </Field>
      <Preview l={own.length ? own : known} />
      <Btn kind="main" type="submit" wide>
        Add subject
      </Btn>
    </form>
  );
}
/** What will be added, before it is added. */
const Preview = ({ l }: { l: [string, number][] }) =>
  l.length ? (
    <p class="say">
      <b>{count(l.length)}:</b>{' '}
      {l
        .slice(0, 8)
        .map(([n]) => n)
        .join('; ')}
      {l.length > 8 ? ` and ${l.length - 8} more` : ''}.
    </p>
  ) : null;
function MoreTopics({ id }: { id: string }) {
  const l = readTopics(paste.value);
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!l.length) return say('Write at least one topic.');
        closeSheet();
        addTopics(id, l);
      }}
    >
      <Field label="Type or paste the topics">
        <textarea
          class="in"
          style={{ minHeight: '180px' }}
          value={paste.value}
          maxLength={8000}
          onInput={(e) => {
            paste.value = val(e);
          }}
        />
      </Field>
      <Preview l={l} />
      <Btn kind="main" type="submit" wide>
        Add topics
      </Btn>
    </form>
  );
}
// ── sharing: a subject, its topics and its exam date. Nothing about the person ──
const link = signal<{ id: string; url: string; busy: boolean; err: string }>({ id: '', url: '', busy: false, err: '' });
function openShare(s: Subject) {
  link.value = { id: String(s.share || ''), url: s.share ? urlOf(String(s.share)) : '', busy: false, err: '' };
  if (canSignIn && user.value) void loadCloud();
  openSheet('Share with classmates', () => <Share id={s.id} />);
}
const urlOf = (id: string) => `${location.origin}${location.pathname}#s=${id}`;
function Share({ id }: { id: string }) {
  const s = world.value.subs.find((x) => x.id === id)!,
    e = nextExam(id),
    l = world.value.tops.filter((t) => t.s === id),
    x = link.value;
  const make = async () => {
    link.value = { ...x, busy: true, err: '' };
    try {
      const c = await loadCloud(),
        sid = await c.share(
          {
            n: s.n,
            topics: l
              .map((t) => `${t.n}|${t.m || 1}`)
              .join('\n')
              .slice(0, 5900),
            exam: e?.n || '',
            date: e?.d || '',
            from: e?.a || '',
            to: e?.b || '',
            cov: e?.cov || 0,
            gs: e?.gs ? 1 : 0,
          },
          String(s.share || ''),
        );
      change([{ b: 'study', id, f: { share: sid } }]);
      link.value = { id: sid, url: urlOf(sid), busy: false, err: '' };
    } catch {
      link.value = { ...x, busy: false, err: "The link couldn't be made. Check your connection and try again." };
    }
  };
  const words = `${s.n}${e ? `, ${e.n} on ${shortDate(e.d)}` : ''}. All topics are in, add it to your plan: ${x.url}`;
  return (
    <div class="stack">
      <p>
        Your classmates get {s.n} with its {count(l.length)}
        {e ? ` and the exam date, ${shortDate(e.d)}` : ''}, ready to add to their own plan.
      </p>
      <p class="soft">Your name, your progress and everything else stay private.</p>
      {!user.value ? (
        <>
          <p class="say">Sign in first, so that you can update or stop the link later.</p>
          <Btn kind="main" wide onClick={() => openSignIn()}>
            Sign in
          </Btn>
        </>
      ) : x.url ? (
        <>
          <pre class="link">{x.url}</pre>
          <Btn
            kind="main"
            wide
            onClick={async () => {
              const n = navigator as Navigator & { share?: (d: object) => Promise<void> };
              if (n.share) {
                try {
                  await n.share({ text: words });
                  return;
                } catch (err) {
                  if ((err as Error).name === 'AbortError') return;
                }
              }
              say((await copy(words)) ? 'Copied. Paste it in your class group.' : 'Copy the link above by hand.');
            }}
          >
            Send the link
          </Btn>
          <Btn wide disabled={x.busy} onClick={make}>
            Update what the link shows
          </Btn>
          <Btn
            kind="warn"
            wide
            onClick={async () => {
              try {
                await cloud.value!.stopSharing(x.id);
                change([{ b: 'study', id, f: { share: null } }]);
                link.value = { id: '', url: '', busy: false, err: '' };
                say('The link no longer works.');
              } catch {
                say("That didn't work. Check your connection.");
              }
            }}
          >
            Stop sharing
          </Btn>
        </>
      ) : (
        <Btn kind="main" wide disabled={x.busy || !l.length} onClick={make}>
          {x.busy ? 'Making the link…' : 'Make a link'}
        </Btn>
      )}
      {x.err && <p class="say bad">{x.err}</p>}
    </div>
  );
}
