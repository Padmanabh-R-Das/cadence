// Adding a subject: by name, from a college's list, from a pasted syllabus, from a classmate's link, or as a course beside the degree.
import { signal } from '@preact/signals';
import { listFor, searchSubjects, shortOf } from '../content';
import { colleges, semester, type Semester } from '../content/colleges';
import { examChange, freeColour } from '../data/actions';
import { change, newId, today, world } from '../data/store';
import { isJunk } from '../model/parse';
import { topicRows, type NewTopic } from '../model/parts/subjects';
import type { Change } from '../model/types';
import { Btn, Chips, closeSheet, Field, Icon, openSheet, say, val } from './kit';

import { readLink } from './shared';
import { Preview, readList, showSubject, topicsSay } from './topics';

const have = () => new Set(world.value.subs.map((s) => s.n.toLowerCase()));
/** The changes for new subjects, in the order they are given. */
function rows(
  l: {
    n: string;
    topics: NewTopic[];
    cr?: number;
    code?: string;
    from?: string;
    exam?: string;
    side?: boolean;
    src?: string;
    pw?: number | null;
    need?: string;
  }[],
): { ids: string[]; c: Change[] } {
  const subs = world.value.subs,
    used = subs.map((s) => s.c),
    first = subs.length ? Math.max(...subs.map((s) => s.o || 0)) + 1 : 0,
    ids: string[] = [];
  const c = l.flatMap((x, i) => {
    const id = newId('s'),
      col = freeColour(used);
    used.push(col);
    ids.push(id);
    const out: Change[] = [
      {
        b: 'study',
        id,
        f: {
          k: 'sub',
          n: x.n.trim().slice(0, 60),
          sh: shortOf(x.n),
          c: col,
          cr: x.cr && x.cr <= 5 ? x.cr : 3,
          hard: 2,
          o: first + i,
          ...(x.code ? { code: x.code } : {}),
          ...(x.from ? { lst: x.from } : {}),
          ...(x.side ? { kd: 'side', pw: x.pw || null, need: x.need || null } : {}),
          ...(x.src ? { src: x.src } : {}),
        },
      },
      ...topicRows(id, x.topics, 0, () => newId('t')),
    ];
    if (x.exam) out.push(examChange(`${x.n} exam`, id, x.exam));
    return out;
  });
  return { ids, c };
}
const done = (x: ReturnType<typeof rows>, label: string) => {
  // closing a sheet goes one step back in the browser's history, so the new subject opens after that step
  if ((history.state as { sheet?: number } | null)?.sheet)
    addEventListener('popstate', () => showSubject(x.ids[0]), { once: true });
  else showSubject(x.ids[0]);
  closeSheet(true);
  change(x.c, label);
};

export const openAddSubject = () => openSheet('Add a subject', () => <Ways />);
const Way = ({ t, s, onClick }: { t: string; s: string; onClick: () => void }) => (
  <li>
    <button type="button" onClick={onClick}>
      <span>
        {t}
        <small>{s}</small>
      </span>
      <Icon n="on" size={18} />
    </button>
  </li>
);
export const Ways = () => (
  <ul class="menu">
    <Way
      t="By its name"
      s="Common subjects come with their topics. For any other, paste the syllabus."
      onClick={() => openByName()}
    />
    <Way
      t="From my college"
      s="VTU, Anna University, JNTUH, MAKAUT and more: a whole semester in one step."
      onClick={openUni}
    />
    <Way
      t="An online course, or something I teach myself"
      s="It runs beside your degree, at your own pace, and needs no exam."
      onClick={openSide}
    />
    <Way
      t="From a classmate’s link"
      s="They shared a subject with you. Its topics and exam date come with it."
      onClick={openLink}
    />
  </ul>
);

// ── by name, or with its syllabus
const f = signal({ n: '', paste: '', date: '', pick: '' });
export function openByName(n = '') {
  f.value = { n, paste: '', date: '', pick: '' };
  openSheet('Add a subject', () => <ByName />);
}
function ByName() {
  const x = f.value,
    set = (y: Partial<typeof x>) => (f.value = { ...x, ...y }),
    mine = have(),
    q = x.n.trim(),
    found = listFor(x.pick || q),
    hits = searchSubjects(q)
      .filter((h) => h.toLowerCase() !== q.toLowerCase() && !mine.has(h.toLowerCase()))
      .slice(0, 6),
    own = readList(x.paste),
    l: NewTopic[] = own.length ? own : found.topics.map(([n, m]) => ({ u: null, n, m }));
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (isJunk(q)) return say("Write the subject's name.");
        if (mine.has(q.toLowerCase())) return say('You already have this subject.');
        done(
          rows([{ n: q, topics: l, exam: x.date || undefined, from: l.length && !own.length ? 'general' : undefined }]),
          `Added ${q}`,
        );
      }}
    >
      <Field label="Its name">
        <input
          class="in"
          value={x.n}
          maxLength={60}
          autocomplete="off"
          placeholder="Operating Systems"
          onInput={(e) => set({ n: val(e), pick: '' })}
        />
      </Field>
      {hits.length > 0 && (
        <Chips
          label="Is it one of these?"
          options={hits.map((h) => [h, h])}
          value={null}
          onPick={(h) => set({ n: h, pick: h })}
        />
      )}
      {q.length > 2 && !own.length && found.say && <p class="hint">{found.say}</p>}
      <Field
        label={l.length && !own.length ? 'Or paste your own syllabus' : 'Its syllabus, pasted'}
        hint="Copy it from your college’s page or PDF. Units, commas and numbers are understood, and books are left out."
      >
        <textarea
          class="in"
          value={x.paste}
          maxLength={12000}
          placeholder={'Unit 1: Process, threads, scheduling\nUnit 2: Deadlocks, paging, segmentation'}
          onInput={(e) => set({ paste: val(e) })}
        />
      </Field>
      <Preview l={l} />
      <Field label="Its next exam, if you know the day">
        <input class="in" type="date" min={today.value} value={x.date} onChange={(e) => set({ date: val(e) })} />
      </Field>
      <Btn kind="main" type="submit" wide>
        {l.length ? `Add it with ${topicsSay(l.length)}` : 'Add the subject'}
      </Btn>
    </form>
  );
}

// ── from the official list of a college
const uni = signal<{ id: string; b: string; sem: number; x: Semester | null; on: string[]; busy: boolean }>({
  id: '',
  b: '',
  sem: 0,
  x: null,
  on: [],
  busy: false,
});
const college = () => colleges.find((c) => c.id === uni.value.id);
function openUni() {
  uni.value = { id: '', b: '', sem: 0, x: null, on: [], busy: false };
  openSheet('From my college', () => <FromCollege />);
}
/** Each choice fills in the next one where the answer is known already. */
function chooseCollege(id: string) {
  const c = colleges.find((x) => x.id === id)!,
    me = world.value.me,
    b = c.branches[me.branch] ? me.branch : Object.keys(c.branches)[0];
  uni.value = { id, b, sem: 0, x: null, on: [], busy: false };
  if (c.branches[b].sems.includes(me.sem)) void chooseSem(me.sem);
}
async function chooseSem(sem: number) {
  const u = { ...uni.value, sem, x: null, on: [], busy: true };
  uni.value = u;
  const x = await semester(u.id, u.b, sem, today.value);
  if (uni.value !== u) return;
  const mine = have();
  // what everyone takes is chosen already. Electives and small courses wait for the student.
  uni.value = {
    ...u,
    x,
    busy: false,
    on: x.subjects
      .filter((o) => o.kind === 'core' && !o.group && o.topics.length && !mine.has(o.n.toLowerCase()))
      .map((o) => o.n),
  };
}
const FROM = { official: 'from the official syllabus', general: 'from a common list, so compare it', none: '' };
function FromCollege() {
  const u = uni.value,
    c = college(),
    l = u.x?.subjects || [],
    mine = have(),
    on = l.filter((x) => u.on.includes(x.n) && !mine.has(x.n.toLowerCase()));
  return (
    <div class="stack">
      <p class="soft">
        Whole semesters, read from the colleges’ own published papers. Small points are joined, so that a topic fills a
        session.
      </p>
      <div class="field">
        <span>College or university</span>
        <Chips
          label="College or university"
          options={colleges.map((x) => [x.id, x.short])}
          value={u.id || null}
          onPick={chooseCollege}
        />
      </div>
      {c && Object.keys(c.branches).length > 1 && (
        <div class="field">
          <span>Branch</span>
          <Chips
            label="Branch"
            options={Object.entries(c.branches).map(([k, b]) => [
              k,
              b.n.replace(/^(B\.?\s?(Tech|E)\.?)\s*(in\s)?/i, ''),
            ])}
            value={u.b}
            onPick={(b) => (uni.value = { ...u, b, sem: 0, x: null, on: [] })}
          />
        </div>
      )}
      {c && (
        <div class="field">
          <span>Semester</span>
          <Chips
            label="Semester"
            options={c.branches[u.b].sems.map((k) => [k, String(k)])}
            value={u.sem || null}
            onPick={(k) => void chooseSem(k)}
          />
        </div>
      )}
      {u.busy && <p role="status">Fetching the list…</p>}
      {u.x && <p class={u.x.sure ? 'hint' : 'say'}>{u.x.say}</p>}
      {l.length > 0 && (
        <ul class="sj-pick">
          {l.map((x) => {
            const got = mine.has(x.n.toLowerCase());
            return (
              <li key={x.n + x.code}>
                <label class={got ? 'got' : ''}>
                  <input
                    type="checkbox"
                    checked={got || u.on.includes(x.n)}
                    disabled={got}
                    onChange={() =>
                      (uni.value = { ...u, on: u.on.includes(x.n) ? u.on.filter((y) => y !== x.n) : [...u.on, x.n] })
                    }
                  />
                  <span>
                    <b>{x.n}</b>
                    <small>
                      {got
                        ? 'You have it already'
                        : x.topics.length
                          ? `${topicsSay(x.topics.length)} ${FROM[x.from]}`
                          : 'Only its name is published. Paste its topics later'}
                      {x.group ? `. ${x.group}: you take one of these` : x.kind === 'elective' ? '. An elective' : ''}
                    </small>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {l.length > 0 && (
        <Btn
          kind="main"
          wide
          disabled={!on.length}
          onClick={() =>
            done(
              rows(
                on.map((x) => ({
                  n: x.n,
                  topics: x.topics.map(([n, m, un, inside]) => ({ u: un || null, n, m, in: inside })),
                  cr: x.cr || undefined,
                  code: x.code,
                  from: x.from === 'none' ? undefined : x.from,
                })),
              ),
              on.length === 1 ? `Added ${on[0].n}` : `Added ${on.length} subjects`,
            )
          }
        >
          {on.length ? `Add ${on.length === 1 ? on[0].n : `these ${on.length} subjects`}` : 'Choose at least one'}
        </Btn>
      )}
      {u.x && u.x.sources.length > 0 && (
        <p class="hint">
          Read from{' '}
          {u.x.sources.slice(0, 3).map((y, i) => (
            <span key={y.url}>
              {i ? ', ' : ''}
              <a href={y.url} target="_blank" rel="noopener">
                {y.title}
              </a>
            </span>
          ))}
          .
        </p>
      )}
      <p class="hint">
        Another college? Add a subject by its name and paste its syllabus: it takes one copy and one paste.
      </p>
    </div>
  );
}

// ── beside the degree
const side = signal({ n: '', link: '', paste: '', count: '', what: 'Lecture', pw: 0, need: '' });
export function openSide() {
  side.value = { n: '', link: '', paste: '', count: '', what: 'Lecture', pw: 2, need: '' };
  openSheet('Beside your degree', () => <Side />);
}
function Side() {
  const x = side.value,
    set = (y: Partial<typeof x>) => (side.value = { ...x, ...y }),
    own = readList(x.paste),
    k = Math.min(80, Math.max(0, Math.floor(Number(x.count)) || 0)),
    l: NewTopic[] = own.length
      ? own
      : Array.from({ length: k }, (_, i) => ({ u: null, n: `${x.what} ${i + 1}`, m: 1 })),
    n = x.n.trim();
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (isJunk(n)) return say('Give the course its name.');
        if (have().has(n.toLowerCase())) return say('You already have this one.');
        const url = x.link.trim() && !/^https?:\/\//i.test(x.link.trim()) ? 'https://' + x.link.trim() : x.link.trim();
        if (url && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(url)) return say("That link doesn't look right.");
        done(
          rows([
            {
              n,
              topics: l,
              side: true,
              pw: x.pw || null,
              need: x.need,
              src: url ? `${n.replace(/\|/g, ' ').slice(0, 50)}|${url}` : undefined,
            },
          ]),
          `Added ${n}`,
        );
      }}
    >
      <p class="soft">
        A playlist, an NPTEL or Coursera course, a book you work through by yourself. College exams always go first, and
        this fills the free sessions.
      </p>
      <Field label="Its name">
        <input
          class="in"
          value={x.n}
          maxLength={60}
          placeholder="Machine learning, Andrew Ng"
          onInput={(e) => set({ n: val(e) })}
        />
      </Field>
      <Field label="Its link">
        <input
          class="in"
          inputMode="url"
          value={x.link}
          maxLength={300}
          placeholder="https://"
          onInput={(e) => set({ link: val(e) })}
        />
      </Field>
      <Field
        label="Its lectures or chapters, pasted"
        hint="Copy the titles from its page. No list? Say below how many there are."
      >
        <textarea class="in" value={x.paste} maxLength={12000} onInput={(e) => set({ paste: val(e) })} />
      </Field>
      {!own.length && (
        <div class="two">
          <Field label="How many?">
            <input
              class="in"
              type="number"
              inputMode="numeric"
              min={1}
              max={80}
              value={x.count}
              onInput={(e) => set({ count: val(e) })}
            />
          </Field>
          <Field label="Of what">
            <select class="in" value={x.what} onChange={(e) => set({ what: val(e) })}>
              {['Lecture', 'Week', 'Chapter', 'Module'].map((y) => (
                <option key={y} value={y}>
                  {y}s
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}
      <Preview l={l} />
      <div class="field">
        <span>Sessions a week</span>
        <Pace value={x.pw} onPick={(pw) => set({ pw })} />
      </div>
      <Field label="Finished by (optional)" hint="Cadence says early when it would end later than that.">
        <input class="in" type="date" min={today.value} value={x.need} onChange={(e) => set({ need: val(e) })} />
      </Field>
      <Btn kind="main" type="submit" wide>
        Add it
      </Btn>
    </form>
  );
}
export const Pace = ({ value, onPick }: { value: number; onPick: (n: number) => void }) => (
  <Chips
    label="Sessions a week"
    options={[
      [1, '1'],
      [2, '2'],
      [3, '3'],
      [5, '5'],
      [0, 'As many as fit'],
    ]}
    value={value}
    onPick={onPick}
  />
);

// ── from a link
const link = signal('');
function openLink() {
  link.value = '';
  openSheet('From a classmate’s link', () => (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const id = link.value.match(/#s=([a-z0-9]{22})\b/)?.[1];
        if (!id) return say('That is not a link to a shared subject.');
        closeSheet(true);
        void readLink(id);
      }}
    >
      <p class="soft">On their subject, your classmate taps Share. Paste the link they sent you.</p>
      <Field label="The link">
        <input
          class="in"
          inputMode="url"
          value={link.value}
          maxLength={400}
          placeholder="https://"
          onInput={(e) => (link.value = val(e))}
        />
      </Field>
      <Btn kind="main" type="submit" wide>
        Look at it first
      </Btn>
    </form>
  ));
}
