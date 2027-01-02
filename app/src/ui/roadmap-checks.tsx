// Checks on the roads: the "Checks · N" sheet of the star map, what a goal's panel says, and the fix behind each button. The rules are in
// model/parts/verdicts.ts and pace.ts; nothing changes until the student taps.
import { useEffect } from 'preact/hooks';
import { loadCatalog } from '../content/catalog';
import { parts, run } from '../data/parts';
import { allMiles, catalogNow, checks, goals, stars } from '../data/road';
import { today } from '../data/store';
import { etaOfMile, forecast } from '../model/parts/pace';
import { moveMile } from '../model/parts/roadmap';
import { act } from '../model/parts/shared';
import { notNow, type Fix, type Src, type Verdict } from '../model/parts/verdicts';
import { Btn, closeSheet, openSheet, say } from './kit';
import { dayWord } from './roadmap-bits';
import { inWords, NotLoaded, Sources, useCatalog } from './roadmap-explain';
import { AllAreas, dated, TakeSteps } from './roadmap-map';
import './sort.css';

async function apply(v: Verdict, f: Fix) {
  if (f.kind === 'move') {
    const m = parts.value.miles.find((x) => x.id === f.step),
      r = parts.value.rungs.find((x) => x.id === f.step);
    if (m) run(moveMile(m, f.to!, today.value, allMiles.value.find((x) => x.id === m.id)?.have ?? null));
    else if (r) run(act([{ b: 'setup', id: r.id, f: { by: f.to! } }], `${r.n}: now by ${dayWord(f.to!)}`));
    return closeSheet(true);
  }
  closeSheet(true);
  if (!f.area) return openSheet('All of computer science', () => <AllAreas />);
  const path = await loadCatalog().then(
    (c) => c.areas.find((a) => a.id === f.area)?.paths.find((p) => p.id === f.path),
    () => undefined,
  );
  if (!path) return say('This could not be loaded. Try again with a connection.');
  const intro = f.before
    ? `Untick what you don’t want. The steps are drawn closer, so that they end before ${dayWord(f.before)}${f.last ? `; what comes after “${f.last}” is left for later` : ''}.`
    : 'Untick what you don’t want. Each step gets a day you can change.';
  openSheet(path.n, () => (
    <TakeSteps id={f.area!} from={`${f.area}/${f.path}`} steps={dated(path)} intro={intro} goal={v.goal || ''} before={f.before} last={f.last} />
  ));
}

const From = ({ l }: { l: Src[] }) => (
  <>
    {l.map((s) => (
      <p class="src" key={s.url}>
        <a href={s.url} target="_blank" rel="noopener noreferrer">{s.t}</a> · {s.org} · checked {inWords(s.checked)}
      </p>
    ))}
  </>
);
const sourcesOf = (v: Verdict) => [...(v.src ? [v.src] : []), ...(v.more || [])];

/** Why and what leads there, with everything the named path rests on. */
function Why({ v }: { v: Verdict }) {
  const { cat, failed, load } = useCatalog(),
    [a, p] = (v.from || '').split('/'),
    path = cat?.areas.find((x) => x.id === a)?.paths.find((x) => x.id === p);
  return (
    <div class="check-why check-list">
      <p class="check-say">{v.say}</p>
      <p>{v.why}</p>
      <p>What leads there: {v.lead}</p>
      <From l={sourcesOf(v)} />
      {v.from && (
        <>
          <h3>Where this comes from</h3>
          {path ? <Sources path={path} /> : <NotLoaded failed={failed} load={load} />}
        </>
      )}
    </div>
  );
} // prettier-ignore

/** short: the list of checks says the claim in one line and "Add road"; everything else is behind "Explain". */
const One = ({ v, short }: { v: Verdict; short?: boolean }) => (
  <li>
    <p class="check-say">{short ? v.claim : v.say}</p>
    {/* on a phone the reasons and sources wait behind "Explain", so the card stays short */}
    {!short && <div class="check-more">
      <p>{v.why}</p>
      <p>What leads there: {v.lead}</p>
      <From l={sourcesOf(v)} />
    </div>}
    <div class="row">
      {v.fix && (
        <Btn tight kind="main" label={short && v.fix.path ? `Add road. ${v.fix.label}` : undefined} onClick={() => apply(v, v.fix!)}>
          {short && v.fix.path ? 'Add road' : v.fix.label}
        </Btn>
      )}
      <Btn tight onClick={() => openSheet('Why this check', () => <Why v={v} />)}>Explain</Btn>
      <Btn tight kind="bare" onClick={() => run(notNow(v, parts.value, today.value))}>Not now</Btn>
    </div>
  </li>
); // prettier-ignore

/** A check may name a source of the catalog, which loads late. */
const useNamed = () =>
  useEffect(() => void loadCatalog().then((c) => (catalogNow.value = c), () => {}), []); // prettier-ignore

const List = () => (
  <ul class="sort-list check-list">
    {checks.value.map((v) => <One key={v.id} v={v} short />)}
    {!checks.value.length && <li><p>No check stands on a road now.</p></li>}
  </ul>
); // prettier-ignore
/** "Checks · N" in the head of the map. Each check also stands as a mark on its station. */
export function ChecksButton() {
  useNamed();
  const n = checks.value.length;
  return n ? (
    <button type="button" class="chip checks-btn" onClick={() => openSheet('Checks on your roads', () => <List />)}>
      <i aria-hidden="true">!</i>
      {`Checks · ${n}`}
    </button>
  ) : null;
}
/** On a step's card: the checks whose fix moves this step. */
export function StepChecks({ id }: { id: string }) {
  const l = checks.value.filter((v) => v.fix?.step === id);
  return l.length ? (
    <ul class="sort-list check-list">
      {l.map((v) => <One key={v.id} v={v} />)}
    </ul>
  ) : null;
} // prettier-ignore

/** On a goal's panel: where its pace leads, and its checks. */
export function GoalChecks({ id }: { id: string }) {
  const g = goals.value.find((x) => x.id === id),
    f = g && forecast(g, stars.value, today.value),
    l = checks.value.filter((v) => v.goal === id);
  return (
    <>
      {f?.basis && <p class={`pace ${f.late ? 'late' : ''}`}>{f.basis}</p>}
      {l.length > 0 && (
        <ul class="sort-list check-list">
          {l.map((v) => <One key={v.id} v={v} />)}
        </ul>
      )}
    </>
  );
} // prettier-ignore
export function MilePace({ id }: { id: string }) {
  const m = parts.value.miles.find((x) => x.id === id),
    v = allMiles.value.find((x) => x.id === id),
    eta = m && v && etaOfMile(m, v, today.value);
  if (!eta) return null;
  const late = eta > v!.by;
  return <p class={`pace ${late ? 'late' : ''}`}>As your number moved in the last four weeks, you reach {v!.to} around {dayWord(eta)}{late ? ', after this date' : ''}.</p>;
} // prettier-ignore
