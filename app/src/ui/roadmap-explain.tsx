// "Explain this step" for a star, and "Where this comes from" for a path of the catalog or a ready road.
import { useEffect, useState } from 'preact/hooks';
import { loadCatalog, type Catalog, type CatalogPath, type Said } from '../content/catalog';
import { parts, run } from '../data/parts';
import { today } from '../data/store';
import { areaName } from '../model/parts/domains';
import { AIM_PATHS, catalogStepAt, catalogStepFor, explainPrompt, stale } from '../model/parts/explain';
import { act } from '../model/parts/shared';
import { Btn, copy, Field, openSheet, say, val } from './kit';
import { Text } from './text';
import './more.css';

export const inWords = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** The catalog loads late: nothing until it is here, and a way to try again if it did not come. */
export function useCatalog() {
  const [cat, setCat] = useState<Catalog | null>(null),
    [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    loadCatalog().then(setCat, () => setFailed(true));
  };
  useEffect(load, []);
  return { cat, failed, load };
}
export const NotLoaded = ({ failed, load }: { failed: boolean; load: () => void }) =>
  failed ? (
    <p class="soft">This could not be loaded. <button type="button" class="mini-btn" onClick={load}>Try again</button></p>
  ) : (
    <p class="soft">Loading…</p>
  );

// ── where this comes from ────────────────────────────────────────────────
const LAYERS: ['proven' | 'now' | 'ahead', string][] = [
  ['proven', 'What happened in past years'],
  ['now', 'What holds now'],
  ['ahead', 'What is forecast'],
];
const Layer = ({ n, x }: { n: string; x: Said }) => (
  <div class="sm-said">
    <h4>{n}</h4>
    <p>{x.text}</p>
    <ul>
      {x.sources.map((s) => (
        <li key={s.url}>
          <a href={s.url} target="_blank" rel="noopener noreferrer">{s.t}</a>
          <small class="soft">{s.org}, checked {inWords(s.checked)}</small>
          {stale(s.checked, today.value) && <small class="soft">Checked over six months ago, so it may be out of date.</small>}
        </li>
      ))}
    </ul>
  </div>
);
/** The three kinds of thing said about a path, kept apart. A kind without a source is not shown. */
export const Sources = ({ path }: { path: CatalogPath }) => (
  <div class="sm-src">
    {LAYERS.map(([k, n]) => path[k] && <Layer key={k} n={n} x={path[k]!} />)}
    {!LAYERS.some(([k]) => path[k]) && <p class="soft">No source yet for this path.</p>}
  </div>
);
/** The sources behind a ready road: those of the catalog paths that cover the same aim. */
export function AimSources({ aim }: { aim: string }) {
  const { cat, failed, load } = useCatalog(),
    ids = AIM_PATHS[aim] || [];
  if (!ids.length) return <p class="soft">No source yet for this road.</p>;
  if (!cat) return <NotLoaded failed={failed} load={load} />;
  return (
    <>
      {ids.map((id) => {
        const [a, p] = id.split('/'),
          path = cat.areas.find((x) => x.id === a)?.paths.find((x) => x.id === p);
        return path && (
          <div class="sm-src" key={id}>
            {ids.length > 1 && <b>{path.n}</b>}
            <Sources path={path} />
          </div>
        );
      })}
    </>
  );
} // prettier-ignore
/** Closed until asked for, so that a panel stays short. */
export function SourcesToggle({ path, aim }: { path?: CatalogPath; aim?: string }) {
  const [open, set] = useState(false);
  return (
    <div class="sm-from">
      <button type="button" class="mini-btn" aria-expanded={open} onClick={() => set(!open)}>Where this comes from</button>
      {open && (path ? <Sources path={path} /> : <AimSources aim={aim!} />)}
    </div>
  );
} // prettier-ignore

// ── explain this step ────────────────────────────────────────────────────
export interface Asked {
  id: string;
  n: string;
  by: string | null;
  area: string;
  /** the goal it leads to, or nothing */
  goal: string;
}
export const openExplain = (s: Asked) => openSheet('Explain this step', () => <Explain s={s} />);
/** The student's own item behind a star; a star of a road not taken yet has none, so nothing can be kept on it. */
const itemOf = (id: string) => [...parts.value.miles, ...parts.value.rungs, ...parts.value.goals].find((x) => x.id === id);
function Explain({ s }: { s: Asked }) {
  const { cat, failed, load } = useCatalog(),
    item = itemOf(s.id),
    remembered = item && 'cat' in item ? (item.cat as string | null) : null,
    found = cat && (catalogStepAt(remembered, cat) || catalogStepFor(s.n, s.area, cat));
  return (
    <div class="stack sm-explain">
      <h3>{s.n}</h3>
      {!cat && <NotLoaded failed={failed} load={load} />}
      {found && (
        <>
          {found.byName && <p class="soft">Matched by its name to “{found.step.n}” in {found.path.n}.</p>}
          <section><h4>What it is</h4><p>{found.step.what}</p></section>
          <section>
            <h4>Why it leads to your goal</h4>
            <p>{found.step.why}</p>
            {s.goal && <p>It stands on your road to {s.goal}.</p>}
          </section>
          <section><h4>How to do it</h4><p>{found.step.how}</p></section>
          <section><h4>Time it usually takes</h4><p>About {found.step.days} days ({found.step.days_note}).</p></section>
          {found.step.videos.length > 0 && (
            <section>
              <h4>Free videos</h4>
              <ul>
                {found.step.videos.map((v) => (
                  <li key={v.url}><a href={v.url} target="_blank" rel="noopener noreferrer">{v.t}</a></li>
                ))}
              </ul>
            </section>
          )}
          {!!found.step.reads?.length && (
            <section>
              <h4>Free courses and sheets</h4>
              <ul>
                {found.step.reads.map((r) => (
                  <li key={r.url}><a href={r.url} target="_blank" rel="noopener noreferrer">{r.t}</a> <span class="soft">({r.org})</span></li>
                ))}
              </ul>
            </section>
          )}
          <section><h4>Where this comes from</h4><p class="soft">About the whole path “{found.path.n}”.</p><Sources path={found.path} /></section>
        </>
      )}
      {cat && !found && (
        <p class="soft">{[areaName(s.area), s.by && inWords(s.by)].filter(Boolean).join(', ')}. Cadence has no explanation of its own for this step.</p>
      )}
      {!failed && cat && <Own s={s} ask={!found} />}
    </div>
  );
} // prettier-ignore
/** The student's own AI: a message to copy, and its answer kept beside the step. The answer changes nothing else. */
function Own({ s, ask }: { s: Asked; ask: boolean }) {
  const item = itemOf(s.id),
    [text, set] = useState(''),
    [again, setAgain] = useState(false),
    // not openAI(): its message asks the AI for changes to the plan, and holds only 600 characters
    send = async () => {
      setAgain(true);
      say(
        (await copy(explainPrompt(s, s.goal, areaName(s.area))))
          ? `Copied. Paste it into your AI${item ? ', then keep its answer here' : ''}.`
          : 'Copying was blocked by your browser.',
      );
    },
    keep = (ex: string | null) => run(act([{ b: 'setup', id: s.id, f: { ex, exd: ex && today.value } }], ex ? `Kept an explanation of ${s.n}` : `Removed the explanation of ${s.n}`));
  const kept = item?.ex;
  // a step the catalog explains needs no AI, but an answer kept earlier is still the student's
  if (!ask && !kept) return null;
  return (
    <section class="stack">
      {kept && (
        <>
          <h4>From your AI, kept {item.exd ? inWords(item.exd) : 'earlier'}</h4>
          <Text t={kept} />
        </>
      )}
      <div class="row">
        <Btn kind={kept ? undefined : 'main'} tight={!!kept} onClick={send}>{kept ? 'Ask again' : 'Ask my AI to explain it'}</Btn>
        {kept && <Btn tight kind="bare" onClick={() => keep(null)}>Remove</Btn>}
      </div>
      {item && (!kept || again) && (
        <form
          class="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return say('Paste the answer first.');
            keep(text.trim().slice(0, 6000));
            set('');
            setAgain(false);
          }}
        >
          <Field label="Keep your AI’s answer">
            <textarea class="in" rows={6} maxLength={6000} value={text} onInput={(e) => set(val(e))} />
          </Field>
          <Btn type="submit">Save</Btn>
        </form>
      )}
    </section>
  );
} // prettier-ignore
