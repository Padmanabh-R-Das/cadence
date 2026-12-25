// Small things every page of the Roadmap uses: which page is open, the colours of the phases, dials, bars and words.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { parts } from '../data/parts';
import { today } from '../data/store';
import { gap, monthShort, toDate } from '../model/dates';
import type { MileView } from '../model/parts/roadmap';
import { count } from '../model/parts/shared';
import { Arc, Ray, Ring, Small } from './dials';

export type Kind = 'goal' | 'phase' | 'mile' | 'ladder' | 'year' | 'start' | 'aim' | 'ready' | 'paste';
export interface Page {
  k: Kind;
  id: string;
}
/** The page that is open in the book, and the ones behind it. */
export const pages = signal<Page[]>([]);
export const go = (k: Kind, id = '') => {
  const l = pages.value,
    at = l.findIndex((x) => x.k === k && x.id === id);
  pages.value = at >= 0 ? l.slice(0, at + 1) : [...l, { k, id }];
};
export const back = () => (pages.value = pages.value.slice(0, -1));
export const home = () => (pages.value = []);

const INKS = ['--s0', '--s4', '--s1', '--s5', '--s3', '--s2', '--s7', '--s6'];
/** Each phase keeps its colour on the road, in the lists and on its own page. */
export const inkAt = (i: number) => `var(${INKS[Math.max(0, i) % INKS.length]})`;
export const inkOf = (id: string) => inkAt(parts.value.phases.findIndex((p) => p.id === id));

/** The year is said only where a day and a month alone could be misread. */
export const other = (d: string) => Math.abs(gap(today.value, d)) > 300;
/** "5 Jan", with its year when it is far away. */
export const dayWord = (d: string) =>
  `${toDate(d).getDate()}\u00a0${monthShort(d)}${other(d) ? ` ${d.slice(0, 4)}` : ''}`;
export const monthWord = (d: string) => `${monthShort(d)}\u00a0${d.slice(0, 4)}`;
/** "12 days", "9 weeks", "14 months": as exact as it helps. */
export const far = (n: number) =>
  n <= 0
    ? 'today'
    : n < 21
      ? count(n, 'day')
      : n < 100
        ? count(Math.round(n / 7), 'week')
        : count(Math.round(n / 30.4), 'month');
export const inFar = (n: number) => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${far(n)}`);

export const mileInk = (m: MileView) =>
  m.state === 'done'
    ? 'var(--ok)'
    : m.state === 'missed' || m.behind
      ? 'var(--sun)'
      : m.state === 'parked'
        ? 'var(--rim)'
        : 'var(--sky)';
/** How far it is, with a line where it should be today. A yes or no shows the time that is gone instead. */
export const mileDial = (m: MileView, gone: number, big?: boolean) => {
  const r = big ? 42 : 40,
    w = big ? 8 : 13,
    yes = m.src === 'yes',
    part = m.state === 'done' ? 1 : yes ? gone : m.part || 0;
  return (
    <>
      <Ring r={r} w={w} />
      {part > 0.004 && (
        <Arc
          a={0}
          b={360 * part}
          r={r}
          w={yes && m.state !== 'done' ? w * 0.45 : w}
          c={yes && m.state !== 'done' ? 'var(--rim)' : mileInk(m)}
        />
      )}
      {m.duePart != null && m.duePart > 0.01 && m.state === 'open' && (
        <Ray a={360 * Math.min(0.998, m.duePart)} r0={r - w * 0.8} r1={r + w * 0.8} w={big ? 1.8 : 5} c="var(--text)" />
      )}
      {!big && m.state === 'done' && (
        <path
          d="M35 51l11 11 21-23"
          fill="none"
          stroke="var(--ok)"
          stroke-width="8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      )}
      {!big && yes && m.state !== 'done' && <circle cx="50" cy="50" r="9" fill={mileInk(m)} />}
    </>
  );
};
/** The share of its time that is gone, from the day it was set. */
export const goneOf = (id: string, by: string) => {
  const from = parts.value.miles.find((m) => m.id === id)?.from || today.value,
    all = Math.max(1, gap(from, by));
  return Math.max(0, Math.min(1, gap(from, today.value) / all));
};
export const MileDial = ({ m }: { m: MileView }) => <Small>{mileDial(m, goneOf(m.id, m.by))}</Small>;

export interface Cell {
  id: string;
  part: number;
  c: string;
}
/** One bar, a piece for each step, and the thin line of today. */
export const Bar = ({ l, due }: { l: Cell[]; due: number | null }) => (
  <span class="road-bar" aria-hidden="true">
    {(l.length ? l : [{ id: '', part: 0, c: '' }]).map((x) => (
      <i key={x.id}>
        <u style={{ width: `${Math.round(x.part * 100)}%`, background: x.c }} />
      </i>
    ))}
    {due != null && due > 0.004 && <s style={{ left: `${Math.min(99.4, due * 100)}%` }} />}
  </span>
);
export const Nav = ({ children }: { children?: ComponentChildren }) => {
  const l = pages.value;
  return (
    <div class="part-nav">
      <button type="button" onClick={home}>
        The whole road
      </button>
      {l.length > 1 ? (
        <button type="button" onClick={back}>
          One page back
        </button>
      ) : (
        children
      )}
    </div>
  );
};
