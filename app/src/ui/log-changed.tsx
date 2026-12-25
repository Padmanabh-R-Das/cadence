// What changed, who did it, and the way back. The same list stands in the Log and on the page "What changed" of Today.
import { useEffect, useRef, useState } from 'preact/hooks';
import { moveTo } from '../data/actions';
import { changes, looked, type Changed, type Who } from '../data/changes';
import { plan } from '../data/plan';
import { today } from '../data/store';
import { long, near } from '../model/dates';
import { Btn, Chips } from './kit';
import { Line, moment, None } from './log-bits';

export const WHO: Record<Who, [string, string]> = {
  cadence: ['By itself', 'var(--plum)'],
  you: ['You', 'var(--sky)'],
  ai: ['Your AI', 'var(--act)'],
  device: ['Another device', 'var(--teal)'],
};
/** Work that moved by itself, as it stands in the plan now. */
const whole = (n: string) => n.replace(/, part \d+$/, '');
const rowOf = (x: Changed) =>
  plan.value.days
    .find((d) => d.d === x.to)
    ?.rows.find(
      (r) => r.type === 'session' && !r.done && whole(r.n) === whole(x.n) && (r.kind === 'learn' || r.kind === 'task'),
    );
const One = ({ x }: { x: Changed }) => {
  const row = x.to && x.to > today.value ? rowOf(x) : null;
  return (
    <Line
      c={WHO[x.who][1]}
      tag={WHO[x.who][0]}
      n={x.n}
      s={[
        x.at ? moment(x.at) : x.to ? `Moved to ${near(x.to, today.value)}` : 'Since you last looked',
        x.why,
        x.m ? `${x.m > 0 ? 'Adds' : 'Takes away'} ${long(Math.abs(x.m))}` : '',
        x.undone ? 'Taken back' : '',
      ]
        .filter(Boolean)
        .map((y) => y.replace(/\.$/, ''))
        .join('. ')}
      act={
        row ? (
          <Btn tight label={`Do ${x.n} today`} onClick={() => moveTo(row, today.value)}>
            Do it today
          </Btn>
        ) : x.flip ? (
          <Btn tight label={`${x.undone ? 'Do again' : 'Undo'}: ${x.n}`} onClick={x.flip}>
            {x.undone ? 'Do it again' : 'Undo'}
          </Btn>
        ) : null
      }
    />
  );
};
export function ChangedList({ first = 6 }: { first?: number }) {
  const l = changes.value,
    [who, setWho] = useState<Who | 'all'>('all'),
    [n, setN] = useState(first),
    box = useRef<HTMLDivElement>(null),
    kinds = (Object.keys(WHO) as Who[]).filter((k) => l.some((x) => x.who === k)),
    of = who === 'all' || !kinds.includes(who) ? l : l.filter((x) => x.who === who),
    fresh = of.filter((x) => x.fresh),
    older = of.filter((x) => !x.fresh),
    show = [...fresh, ...older].slice(0, n);
  // read means seen on the screen, not only built somewhere below it
  useEffect(() => {
    let was = false;
    const o = new IntersectionObserver((e) => (was ||= e.some((x) => x.isIntersecting)));
    o.observe(box.current!);
    return () => {
      o.disconnect();
      if (was) looked();
    };
  }, []);
  return (
    <div ref={box}>
      {kinds.length > 1 && (
        <Chips label="Who changed it" options={[['all', 'All'], ...kinds.map((k): [Who, string] => [k, WHO[k][0]])] as [Who | 'all', string][]} value={kinds.includes(who as Who) ? who : 'all'} onPick={(v) => (setWho(v), setN(first))} />
      )}
      <ul class="lg-lines">
        {show.map((x, i) => (
          <>
            {i === 0 && x.fresh && older.length > 0 && <li class="lg-sub">Since you last looked</li>}
            {!x.fresh && (i === 0 ? false : show[i - 1].fresh) && <li class="lg-sub">Before that</li>}
            <One key={x.id} x={x} />
          </>
        ))}
      </ul>
      {!l.length && <None>Nothing yet. When work moves by itself, when you change something, or when your AI does, it stands here with who did it and one tap to take it back.</None>}
      {of.length > n && <Btn tight kind="bare" onClick={() => setN(n + 20)}>Show earlier changes</Btn>}
    </div>
  );
} // prettier-ignore
