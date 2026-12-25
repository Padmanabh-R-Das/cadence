// Showing the work: three answers, an explanation, code or marks. This is what turns a tick into a proof.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Row } from '../model/planner';
import { answerOf, markQuiz, type Answer } from '../model/quiz';
import type { Look } from '../model/show';
import { tokens, type Token } from '../model/text';
import { Btn, buzz, closeSheet, openSheet, val } from './kit';
import { mustOf, quizFor, setLevel, show, type StepView } from './live';

/** Text with small mathematics in it: powers, roots and stacked fractions. */
export const Txt = ({ s }: { s: string }) => <>{draw(tokens(s))}</>;
const draw = (l: Token[]): ComponentChildren =>
  l.map((t, i) => {
    if (t.k === 'text') return t.s;
    if (t.k === 'code') return <code key={i}>{t.s}</code>;
    if (t.k === 'up') return <sup key={i}>{draw(t.c)}</sup>;
    if (t.k === 'down') return <sub key={i}>{draw(t.c)}</sub>;
    return (
      <span key={i} class="frac">
        <span>{draw(t.a)}</span>
        <span class="vh"> over </span>
        <span>{draw(t.b)}</span>
      </span>
    );
  });

export function openShow(r: Row, s: StepView) {
  const body = () => {
    if (s.kind === 'quiz') return <Three r={r} s={s} />;
    if (s.kind === 'code') return <Code r={r} s={s} />;
    if (s.kind === 'marks') return <Marks r={r} s={s} />;
    if (s.kind === 'file' || s.kind === 'send') return <Note r={r} s={s} />;
    return <Words r={r} s={s} />;
  };
  openSheet(s.kind === 'quiz' ? 'Three questions' : 'Show it', body);
}
const hand = (r: Row, s: StepView, p: Parameters<typeof show>[2]) => {
  const look = show(r, s.id, p);
  if (look.level === 2) buzz();
  return look;
};
function Result({ look, onAgain, onKeep }: { look: Look; onAgain: () => void; onKeep: () => void }) {
  return (
    <div class={`result ${look.level === 2 ? 'good' : ''}`} role="status">
      <h3>{look.level === 2 ? 'Shown' : 'Not enough yet'}</h3>
      {look.why && <p>{look.why}</p>}
      <div class="row">
        <Btn kind="main" onClick={onKeep}>
          {look.level === 2 ? 'Back to the clock' : 'Leave it as my tick'}
        </Btn>
        {look.level < 2 && <Btn onClick={onAgain}>Add to it</Btn>}
      </div>
    </div>
  );
}
/** The name of a file, or when it was sent. */
function Note({ r, s }: { r: Row; s: StepView }) {
  const [text, set] = useState(''),
    [look, setLook] = useState<Look | null>(null);
  if (look) return <Result look={look} onAgain={() => setLook(null)} onKeep={() => closeSheet(true)} />;
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) setLook(hand(r, s, { text }));
      }}
    >
      <p>{s.n}</p>
      <label class="field">
        <span>{s.how}</span>
        <input class="in" value={text} maxLength={200} onInput={(e) => set(val(e))} />
      </label>
      <Btn kind="main" wide type="submit" disabled={!text.trim()}>
        Show it
      </Btn>
    </form>
  );
}
/** Sixty seconds of voice (it never leaves the device, and isn't kept), or three lines. Then the student ticks what it held. */
function Words({ r, s }: { r: Row; s: StepView }) {
  const must = s.kind === 'say' ? mustOf(s.t) : [],
    [text, setText] = useState(''),
    [secs, setSecs] = useState(0),
    [rec, setRec] = useState<{ stop: () => void; url?: string } | null>(null),
    [url, setUrl] = useState(''),
    [ticks, setTicks] = useState<boolean[]>(must.map(() => false)),
    [look, setLook] = useState<Look | null>(null),
    [no, setNo] = useState('');
  const off = useRef<() => void>(() => {});
  useEffect(() => () => off.current(), []);
  const record = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }),
        m = new MediaRecorder(stream),
        parts: Blob[] = [],
        from = Date.now(),
        t = setInterval(() => setSecs(Math.round((Date.now() - from) / 1000)), 250);
      m.ondataavailable = (e) => parts.push(e.data);
      const stop = () => {
        clearInterval(t);
        if (m.state !== 'inactive') m.stop();
        stream.getTracks().forEach((x) => x.stop());
        setRec(null);
      };
      m.onstop = () => setUrl(URL.createObjectURL(new Blob(parts, { type: m.mimeType })));
      off.current = stop;
      setUrl('');
      setSecs(0);
      m.start();
      setRec({ stop });
    } catch {
      setNo('The microphone is not allowed here. Three lines do the same.');
    }
  };
  if (look) return <Result look={look} onAgain={() => setLook(null)} onKeep={() => closeSheet(true)} />;
  return (
    <div class="stack">
      <p>{s.n}</p>
      {s.kind === 'say' && (
        <div class="voice">
          <button
            type="button"
            class={`voice-btn ${rec ? 'on' : ''}`}
            onClick={() => (rec ? rec.stop() : void record())}
          >
            <i style={{ '--p': Math.min(1, secs / 60) }} />
            <b>{rec ? `${secs} s` : secs ? 'Again' : 'Speak'}</b>
          </button>
          <p class="soft">
            {rec
              ? 'Say it as if to a friend. Tap to stop, about 60 seconds.'
              : url
                ? 'Listen once, then tick what it held.'
                : 'About 60 seconds. It stays on this device and is not saved.'}
          </p>
        </div>
      )}
      {url && <audio controls src={url} />}
      {no && <p class="late">{no}</p>}
      <label class="field">
        <span>{s.kind === 'say' ? 'Or write 3 lines' : s.how}</span>
        <textarea class="in" rows={4} value={text} onInput={(e) => setText(val(e))} />
      </label>
      {must.length > 0 && (
        <fieldset class="must">
          <legend>What did it hold? Tick honestly.</legend>
          {must.map((m, i) => (
            <label key={m}>
              <input
                type="checkbox"
                checked={ticks[i]}
                onChange={() => setTicks(ticks.map((x, j) => (i === j ? !x : x)))}
              />
              <span>{m}</span>
            </label>
          ))}
        </fieldset>
      )}
      <Btn
        kind="main"
        wide
        disabled={!!rec || (!text.trim() && !secs)}
        onClick={() => setLook(hand(r, s, { secs, text, ticks }))}
      >
        Show it
      </Btn>
    </div>
  );
}
function Code({ r, s }: { r: Row; s: StepView }) {
  const [text, set] = useState(''),
    [look, setLook] = useState<Look | null>(null);
  if (look) return <Result look={look} onAgain={() => setLook(null)} onKeep={() => closeSheet(true)} />;
  return (
    <div class="stack">
      <p>{s.n}</p>
      <label class="field">
        <span>Paste the code</span>
        <textarea class="in code-in" rows={11} spellcheck={false} value={text} onInput={(e) => set(val(e))} />
        <small class="soft">
          Cadence sees that it is a finished piece of code. It doesn't run it, so whether it is right is for you to
          test.
        </small>
      </label>
      <Btn kind="main" wide disabled={!text.trim()} onClick={() => setLook(hand(r, s, { code: text }))}>
        Show it
      </Btn>
    </div>
  );
}
function Marks({ r, s }: { r: Row; s: StepView }) {
  const [got, setGot] = useState(''),
    [of, setOf] = useState(''),
    [look, setLook] = useState<Look | null>(null),
    ok = +of > 0 && got !== '' && +got >= 0 && +got <= +of;
  if (look) return <Result look={look} onAgain={() => setLook(null)} onKeep={() => closeSheet(true)} />;
  return (
    <div class="stack">
      <p>{s.n}</p>
      <p class="soft">{s.how}</p>
      <div class="two">
        <label class="field">
          <span>Right</span>
          <input class="in" type="number" inputMode="decimal" min={0} value={got} onInput={(e) => setGot(val(e))} />
        </label>
        <label class="field">
          <span>Out of</span>
          <input class="in" type="number" inputMode="decimal" min={1} value={of} onInput={(e) => setOf(val(e))} />
        </label>
      </div>
      <Btn kind="main" wide disabled={!ok} onClick={() => setLook(hand(r, s, { got: +got, of: +of }))}>
        Show it
      </Btn>
    </div>
  );
}
/** One question at a time. What was answered stays when the sheet is closed by mistake; a quiz that was shown is not asked again. */
function Three({ r, s }: { r: Row; s: StepView }) {
  const [quiz] = useState(() => quizFor(r, s.id)),
    [i, setI] = useState(0),
    [l, setL] = useState<Answer[]>([]),
    [v, setV] = useState<Answer['v']>(null),
    [end, setEnd] = useState<{ look: Look; m: ReturnType<typeof markQuiz> } | null>(null),
    since = useRef(Date.now());
  if (!quiz.length)
    return (
      <div class="stack">
        <p>
          The questions for this topic could not be loaded. Connect once and try again, or explain it in your own words.
        </p>
        <Btn
          wide
          onClick={() => {
            setLevel(r, s.id, 1);
            closeSheet(true);
          }}
        >
          Leave it as my tick
        </Btn>
      </div>
    );
  if (end)
    return (
      <div class="stack">
        <h3 class="score">
          {end.m.right} of {end.m.of} right
        </h3>
        {end.look.why && <p class="soft">{end.look.why}</p>}
        <ol class="marks">
          {quiz.map((x, k) => {
            const m = end.m.marks[k],
              ok = m.as === '+';
            return (
              <li key={x.q.i} class={ok ? 'ok' : 'no'}>
                <p>
                  <b>{ok ? 'Right.' : m.as === '?' ? 'Left out.' : 'Not right.'}</b> <Txt s={x.q.q} />
                </p>
                {!ok && (
                  <p>
                    The answer:{' '}
                    <b>
                      <Txt s={answerOf(x.q)} />
                    </b>
                  </p>
                )}
                <p class="soft">
                  <Txt s={x.q.w} />
                </p>
                {m.slip && !ok && <p class="slip">What went wrong: {m.slip}</p>}
              </li>
            );
          })}
        </ol>
        <Btn kind="main" wide onClick={() => closeSheet(true)}>
          Back to the clock
        </Btn>
      </div>
    );
  const { q, order } = quiz[i],
    next = (a: Answer['v']) => {
      const all = [...l, { v: a, secs: (Date.now() - since.current) / 1000 }];
      since.current = Date.now();
      setL(all);
      setV(null);
      if (i + 1 < quiz.length) return setI(i + 1);
      const m = markQuiz(quiz, all);
      setEnd({ m, look: hand(r, s, { quiz: m }) });
    };
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (v !== null && v !== '') next(v);
      }}
    >
      <p class="soft">
        Question {i + 1} of {quiz.length}
      </p>
      <h3 class="ask">
        <Txt s={q.q} />
      </h3>
      {q.code && <pre class="link">{q.code}</pre>}
      {q.t === 'mcq' ? (
        <div class="opts" role="radiogroup" aria-label="Answers">
          {order.map((o, k) => (
            <button
              type="button"
              role="radio"
              aria-checked={v === k}
              class={`opt ${v === k ? 'on' : ''}`}
              key={o}
              onClick={() => setV(k)}
            >
              <Txt s={q.o![o]} />
            </button>
          ))}
        </div>
      ) : (
        <label class="field">
          <span>{q.t === 'num' ? `A number${q.u ? `, in ${q.u}` : ''}` : 'One word or a short name'}</span>
          <input key={q.i} class="in" autocomplete="off" value={(v as string) || ''} onInput={(e) => setV(val(e))} />
          {q.t === 'num' && <small class="soft">Two decimals are enough.</small>}
        </label>
      )}
      <div class="row">
        <Btn kind="main" type="submit" disabled={v === null || v === ''}>
          {i + 1 === quiz.length ? 'See how it went' : 'Next'}
        </Btn>
        <Btn kind="bare" onClick={() => next(null)}>
          I don't know
        </Btn>
      </div>
    </form>
  );
}
