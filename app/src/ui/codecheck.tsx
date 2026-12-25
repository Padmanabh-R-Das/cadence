// The code check: a public GitHub repository, what was found in it, and what the student says about it.
import { useState } from 'preact/hooks';
import { saveTask, tickTopic } from '../data/actions';
import { reading, readNow, result, trouble, waits } from '../data/codecheck';
import { readRepo } from '../data/github';
import { parts, run } from '../data/parts';
import { today } from '../data/store';
import { near } from '../model/dates';
import { forgetRepo, letGo, type Match } from '../model/parts/codecheck';
import type { Repo } from '../model/parts/types';
import { Arc, Ring } from './dials';
import { Btn, closeSheet, openSheet, val } from './kit';
import { many } from './practice-bits';
import { Answers, More } from './practice-today';

export const repoOf = () => parts.value.repo;
/** All files that were read, as one ring: gold waits for an answer, violet is still empty, green is settled. */
export const CodeDial = ({ big }: { big?: boolean }) => {
  const r = repoOf(),
    r0 = big ? 42 : 41,
    w = big ? 8 : 12,
    empty = r?.bl?.length || 0,
    open = waits.value.length,
    all = Math.max(r?.fs?.length || 0, empty + open);
  let at = 0;
  const part = (n: number, c: string) => {
    if (!n) return null;
    const a = at;
    at += (n / all) * 360;
    return <Arc a={a + (all > n ? 2 : 0)} b={at - (all > n ? 2 : 0)} r={r0} w={w} c={c} />;
  };
  return (
    <>
      <Ring r={r0} w={w} />
      {part(open, 'var(--sun)')}
      {part(empty, 'var(--plum)')}
      {part(all - open - empty, 'var(--ok)')}
      {!big && (
        <path
          d="M42 38L29 50l13 12M58 38l13 12-13 12"
          fill="none"
          stroke={r ? 'var(--text)' : 'var(--faint)'}
          stroke-width="7"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      )}
    </>
  );
};
export const codeLine = () => {
  const r = repoOf(),
    n = waits.value.length;
  if (!r) return 'Reads what you push to GitHub';
  return n
    ? `${many(n, 'file')} ${n === 1 ? 'waits' : 'wait'} for your word`
    : r.at
      ? `Last read ${near(r.at, today.value)}`
      : 'Not read yet';
};

export function CodeCheck() {
  const r = repoOf(),
    t = today.value,
    got = result.value,
    l = waits.value,
    empty = (r?.bl || []).map((x) => x.split('/').pop()!);
  if (!r)
    return (
      <>
        <RepoForm />
        <Trouble />
        <ul class="points">
          <li>
            It recognises problems, topics and tasks by the names of your files, and asks how each one went. It never
            ticks by itself.
          </li>
          <li>It names common mistakes it can see for sure, first as a question.</li>
          <li>It reads only. Your code is not stored, and nothing in your repository changes.</li>
        </ul>
        <Btn tight kind="bare" onClick={openHow}>
          I have no repository yet
        </Btn>
      </>
    );
  return (
    <>
      <div class="prob slim repo">
        <svg width="44" height="44" viewBox="0 0 100 100" aria-hidden="true">
          <CodeDial />
        </svg>
        <span class="t">
          <b>{r.n}</b>
          <small>
            {r.at ? `Last read ${near(r.at, t)}. ${many(r.fs?.length || 0, 'file')} known` : 'Not read yet'}
          </small>
        </span>
        <span class="acts">
          <Btn tight disabled={reading.value} onClick={() => void readNow()}>
            {reading.value ? 'Reading' : 'Read now'}
          </Btn>
          <Btn
            tight
            label="Change or stop the code check"
            onClick={() => openSheet('Your repository', () => <Change r={r} />)}
          >
            Change
          </Btn>
        </span>
      </div>
      <Trouble />
      {got && !trouble.value && (
        <p class="say code-say" role="status">
          {got.say.filter((x) => !/^Found /.test(x)).join(' ')}
          {got.slips.length > 0 &&
            ` ${many(new Set(got.slips.map((s) => s.id)).size, 'mistake')} went to the notebook.`}
        </p>
      )}
      {l.length > 0 && (
        <>
          <h3 class="sub">Found. How did it go?</h3>
          <ul class="pr-rows">
            {l.slice(0, 8).map((m) => (
              <Found key={m.kind + m.id} m={m} r={r} />
            ))}
          </ul>
          {l.length > 8 && <p class="hint">{many(l.length - 8, 'more')} after these.</p>}
        </>
      )}
      {empty.length > 0 && (
        <p class="none">
          No code of yours yet in {empty.slice(0, 3).join(', ')}
          {empty.length > 3 ? ` and ${empty.length - 3} more` : ''}. {empty.length === 1 ? 'It ticks' : 'They tick'}{' '}
          nothing until you write and push.
        </p>
      )}
      {!l.length && !empty.length && !got && !trouble.value && (
        <p class="none">Nothing is waiting. Push, then tap Read now.</p>
      )}
    </>
  );
}
const KIND = { problem: 'Problem', topic: 'Topic', task: 'Task' };
const Found = ({ m, r }: { m: Match; r: Repo }) => (
  <li class="prob found">
    <span class="t">
      <b>{m.n}</b>
      <small class="file-path">
        {KIND[m.kind]}, from {m.path}
      </small>
    </span>
    <span class="acts">
      {m.prob ? (
        <Answers x={m.prob} file={m.path} />
      ) : (
        <>
          <Btn
            tight
            label={`${m.n}: ${m.kind === 'topic' ? 'studied' : 'done'}`}
            onClick={() =>
              m.kind === 'topic' ? tickTopic(m.id, true) : saveTask(m.id, { d: today.value }, `Done: ${m.n}`)
            }
          >
            {m.kind === 'topic' ? 'Studied' : 'Done'}
          </Btn>
          <Btn tight label={`${m.n}: not yet`} onClick={() => run(letGo(r, m))}>
            Not yet
          </Btn>
        </>
      )}
    </span>
    {m.prob && <More x={m.prob} file={m.path} />}
  </li>
);

function RepoForm({ first = '', done }: { first?: string; done?: () => void }) {
  const [text, set] = useState(first),
    ok = !!readRepo(text);
  return (
    <form
      class="note-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        void readNow(text).then(() => {
          if (!trouble.value || trouble.value.why === 'none') done?.();
        });
      }}
    >
      <input
        class="in"
        aria-label="Your GitHub repository"
        autocapitalize="off"
        autocomplete="off"
        spellcheck={false}
        placeholder="your-name/repository, or its link"
        value={text}
        onInput={(e) => {
          set(val(e));
          trouble.value = null;
        }}
      />
      <Btn type="submit" tight disabled={!text.trim() || reading.value}>
        {reading.value ? 'Reading' : ok || !text.trim() ? 'Read it' : 'Check'}
      </Btn>
    </form>
  );
}
const MORE: Record<string, string> = {
  name: 'Example: asha-verma/dsa-practice. You can also paste the address of its page.',
  user: 'Your GitHub name stands in the address of your profile page, after github.com.',
  repo: 'To make it public: open it on GitHub, Settings, and at the very bottom Change visibility. If it should stay private, that is fine: mark your problems by hand, and nothing is missing.',
  empty: 'On its GitHub page, Add file and then Upload files works without any commands.',
  limit: 'This limit is shared by everyone on the same network, such as a hostel or a lab. Nothing was lost.',
  offline: 'What was found before is still here, and you can answer it without a connection.',
};
const HEAD: Record<string, string> = {
  name: 'That is not a repository name yet',
  user: 'Name not found',
  repo: 'Not public, or not there',
  empty: 'Nothing in it yet',
  limit: 'GitHub needs a pause',
  offline: 'No connection',
  none: 'No code yet',
  other: 'GitHub did not answer',
};
function Trouble() {
  const t = trouble.value;
  if (!t) return null;
  return (
    <div class="say trouble" role="alert">
      <b>{HEAD[t.why]}</b>
      <p>{t.say}</p>
      {MORE[t.why] && <p class="soft small">{MORE[t.why]}</p>}
    </div>
  );
}
function Change({ r }: { r: Repo }) {
  return (
    <div class="stack">
      <h3>Read another repository</h3>
      <RepoForm first={r.n} done={() => closeSheet()} />
      <Trouble />
      <p class="soft small">What was found in the old one is forgotten. Your marks stay.</p>
      <Btn
        wide
        onClick={() => {
          closeSheet();
          result.value = null;
          run(forgetRepo(r));
        }}
      >
        Stop the code check
      </Btn>
      <Btn kind="bare" wide onClick={openHow}>
        How to name your files
      </Btn>
    </div>
  );
}
const openHow = () =>
  openSheet('Code on GitHub, in four steps', () => (
    <div class="stack">
      <ol class="plan-steps">
        <li>
          <b>1</b>
          <span>Make a free account on github.com, if you have none.</span>
        </li>
        <li>
          <b>2</b>
          <span>Choose New repository. Give it a short name such as dsa-practice, and choose Public.</span>
        </li>
        <li>
          <b>3</b>
          <span>Upload your files: Add file, then Upload files. You need no commands for it.</span>
        </li>
        <li>
          <b>4</b>
          <span>Come back and write your name, a slash, and the name of the repository.</span>
        </li>
      </ol>
      <h3>Names that Cadence recognises</h3>
      <ul class="facts">
        <li>
          <span class="k">Problem</span>
          <span class="t">
            <b>two-sum.py</b>
            <small>or leetcode/1.py, codeforces/4A.cpp, cses/1068.cpp</small>
          </span>
        </li>
        <li>
          <span class="k">Topic</span>
          <span class="t">
            <b>DS/linked_lists.c</b>
            <small>the subject as a folder, the topic as the file</small>
          </span>
        </li>
        <li>
          <span class="k">Task</span>
          <span class="t">
            <b>DS lab 4.c</b>
            <small>the words of a task in your plan</small>
          </span>
        </li>
      </ul>
      <p class="soft">
        A link to the problem on the first line of a file always works, whatever the file is called. C, C++, Java and
        Python are read.
      </p>
    </div>
  ));
