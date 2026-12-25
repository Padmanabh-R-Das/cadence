// Someone opened a link to a shared subject. It works without an account and shows only the subject itself.
import { signal } from '@preact/signals';
import { REST } from '../config';
import { DEFAULT_ME, change, hasPlan, newId, today, world } from '../data/store';
import { freeColour, examChange, subjectChanges } from '../data/actions';
import { readShared } from '../data/share';
import { gap, inDays, isDate, isTime, shortDate } from '../model/dates';
import { revisionDays } from '../model/planner';
import { Btn, closeSheet, Logo, openSheet, say } from './kit';

interface Shared {
  id: string;
  n: string;
  topics: string;
  exam: string;
  date: string;
  from: string;
  to: string;
  cov: number;
  gs: boolean;
}
export const incoming = signal<Shared | null>(null);
export async function readLink(id?: string) {
  const m = id ? ['', id] : location.hash.match(/^#s=([a-z0-9]{22})$/);
  if (!m) return;
  if (!id) history.replaceState(null, '', location.pathname);
  try {
    const r = await fetch(`${REST}/shares/${m[1]}`);
    if (!r.ok) throw new Error(String(r.status));
    const f = ((await r.json()) as { fields: Record<string, { stringValue?: string; integerValue?: string }> }).fields,
      num = (k: string) => Number(f[k]?.integerValue) || 0,
      g = (k: string) => String(f[k]?.stringValue || '');
    incoming.value = {
      id: m[1],
      n: g('n').slice(0, 60),
      topics: g('topics').slice(0, 6000),
      exam: g('exam').slice(0, 90),
      date: isDate(g('date')) ? g('date') : '',
      from: isTime(g('from')) ? g('from') : '',
      to: isTime(g('to')) ? g('to') : '',
      cov: num('cov'),
      gs: num('gs') === 1,
    };
    if (hasPlan.value) openSheet('Shared with you', () => <Offer done={() => closeSheet(true)} />);
  } catch (e) {
    say(
      (e as Error).message === '404'
        ? 'This link has been stopped by the person who shared it.'
        : 'The link needs a connection. Open it again when you are online.',
    );
  }
}
function accept(done: () => void) {
  const x = incoming.value!,
    w = world.value,
    t = today.value,
    l = readShared(x.topics),
    old = w.subs.find((s) => s.from === x.id || s.n.toLowerCase() === x.n.toLowerCase());
  const exam = x.date && x.date >= t ? x.date : '';
  if (old) {
    const have = new Set(w.tops.filter((y) => y.s === old.id).map((y) => y.n.toLowerCase())),
      e = w.dated.find((y) => y.k === 'exam' && y.s === old.id && y.d >= t),
      last = w.tops.filter((y) => y.s === old.id).length;
    change(
      [
        { b: 'study', id: old.id, f: { from: x.id } },
        ...l
          .filter(([n]) => !have.has(n.toLowerCase()))
          .map(([n, m, un], i) => ({
            b: 'study',
            id: newId('t'),
            f: { k: 'top', s: old.id, n, m, o: last + i, ...(un ? { un } : {}) },
          })),
        ...(exam
          ? [
              e
                ? {
                    b: 'events',
                    id: e.id,
                    f: { d: exam, a: x.from || null, b: x.to || null, gs: x.gs ? 1 : null, rv: revisionDays(t, exam) },
                  }
                : examChange(x.exam || `${x.n} exam`, old.id, exam, x.from || null, x.to || null),
            ]
          : []),
      ],
      `Updated ${x.n}`,
    );
  } else {
    const c = subjectChanges(x.n, l, { order: w.subs.length, colour: freeColour(w.subs.map((s) => s.c)) });
    c[0].f.from = x.id;
    if (exam) {
      const e = examChange(x.exam || `${x.n} exam`, c[0].id, exam, x.from || null, x.to || null);
      c.push({ ...e, f: { ...e.f, cov: x.cov > 0 && x.cov < l.length ? x.cov : null, gs: x.gs ? 1 : null } });
    }
    if (!hasPlan.value)
      c.unshift({
        b: 'setup',
        id: 'me',
        f: {
          k: 'me',
          cap: DEFAULT_ME.cap,
          capOff: DEFAULT_ME.capOff,
          len: 45,
          win: DEFAULT_ME.win,
          winOff: DEFAULT_ME.winOff,
          offDays: [0, 6],
          flip: '03:00',
          practice: 'off',
          focus: 3,
          made: t,
          src: 'share',
        },
      });
    change(c, `Added ${x.n}`);
  }
  incoming.value = null;
  done();
}
function Offer({ done }: { done: () => void }) {
  const x = incoming.value;
  if (!x) return null;
  const l = readShared(x.topics),
    old = world.value.subs.some((s) => s.from === x.id || s.n.toLowerCase() === x.n.toLowerCase());
  return (
    <div class="stack">
      <h2>{x.n}</h2>
      {x.date && (
        <p>
          <b>{x.exam || 'Exam'}</b>, {shortDate(x.date)}, {inDays(gap(today.value, x.date))}
        </p>
      )}
      <p class="soft">
        {!l.length
          ? 'No topics yet.'
          : l.length === 1
            ? `One topic: ${l[0][0]}.`
            : `${l.length} topics, from ${l[0][0]} to ${l[l.length - 1][0]}.`}
      </p>
      <Btn kind="main" wide onClick={() => accept(done)}>
        {old ? 'Update mine with this' : 'Add it to my plan'}
      </Btn>
      <Btn
        wide
        onClick={() => {
          incoming.value = null;
          done();
        }}
      >
        No, thanks
      </Btn>
    </div>
  );
}
export const takeShared = (done: () => void) => (
  <main class="first">
    <p class="logo" style={{ marginBottom: '28px' }}>
      <Logo /> Cadence
    </p>
    <div class="stack big">
      <div class="stack">
        <h1>A classmate shared a subject</h1>
        <p class="lead">Cadence turns it into a plan: what to study each day until the exam. No account needed.</p>
      </div>
      <Offer done={done} />
    </div>
  </main>
);
