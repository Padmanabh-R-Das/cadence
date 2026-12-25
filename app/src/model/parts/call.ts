// Two short texts: the one-line call for today, and the week in at most five sentences.
// Every sentence comes from a number or a date that is stored. When there is nothing to say, nothing is said.

import { addDays, clock, gap, long, near } from '../dates';
import type { Plan, Row } from '../planner';
import type { World } from '../types';
import { oneThing, rays, showed } from './log';
import type { Miles } from './roadmap';
import { count, listed, restDays } from './shared';
import type { Parts } from './types';

const isStudy = (r: Row) => r.type === 'session';
const on = (d: string, today: string) => {
  const x = near(d, today);
  return /^(today|tomorrow|yesterday)$/.test(x) ? x : `on ${x}`;
};

export interface Call {
  say: string;
  /** what the call rests on, so that a tap can open it */
  about: 'exam' | 'off' | 'late' | 'task' | 'focus' | 'plan' | 'done' | 'start';
  ref: string | null;
}
/** The one thing that matters most today, in one line. */
export function todaysCall(w: World, plan: Plan): Call {
  const today = plan.today,
    day = plan.days[0],
    open = day.rows.filter((r) => isStudy(r) && !r.done),
    did = day.rows.filter((r) => isStudy(r) && r.done),
    left = open.reduce((n, r) => n + r.b - r.a, 0);
  const call = (about: Call['about'], say: string, ref: string | null = null): Call => ({ about, say, ref });
  const exam = w.dated.find((e) => e.k === 'exam' && e.d === today && e.st !== 'skip');
  if (exam && !did.some((r) => r.kind === 'paper'))
    return call(
      'exam',
      `${exam.n} is today${exam.a ? `, at ${clock(Number(exam.a.slice(0, 2)) * 60 + Number(exam.a.slice(3)))}` : ''}. Eat, take your things, and read only what you know already.`,
      exam.id,
    );
  if (day.off) return call('off', 'A day off. Nothing is planned, and nothing is missed.');
  if (!w.subs.length && !w.tasks.length) return call('start', 'Add your first subject, and today gets a plan.');
  const due = w.tasks.find((t) => !t.d && !t.rep?.length && t.due === today);
  if (due)
    return call(
      'task',
      `${due.n} is due today${due.dt ? ` by ${clock(Number(due.dt.slice(0, 2)) * 60 + Number(due.dt.slice(3)))}` : ''}. It comes first.`,
      due.id,
    );
  if (plan.focus) {
    const n = gap(today, plan.focus.d);
    return call(
      'focus',
      `Only ${plan.focus.n} until ${on(plan.focus.d, today).replace(/^on /, '')}.${open.length ? ` ${n === 1 ? 'The last day' : `${n}\u00a0days left`}: begin with ${open[0].n}.` : ' Its work is done. Rest.'}`,
      plan.focus.id,
    );
  }
  if (!open.length)
    return did.length
      ? call('done', `Today is done: ${count(did.length, 'session')}. The rest of the day is yours.`)
      : call('done', 'Nothing has to be done today.');
  const bad = plan.fits.find((f) => !f.fits);
  if (bad && bad.left.length)
    return call(
      'late',
      `${count(bad.left.length, 'topic')} for ${bad.ev.n} ${bad.left.length === 1 ? "doesn't" : "don't"} fit yet. Begin with ${open[0].n}, then make room.`,
      bad.ev.id,
    );
  if (did.length)
    return call('plan', `${count(did.length, 'session')} done. ${long(left)} left, next ${open[0].n}.`, open[0].key);
  return call(
    'plan',
    open.length === 1
      ? `One thing today: ${open[0].n}, ${long(left)}.`
      : `Begin with ${open[0].n}. If the day goes wrong, that alone is enough.`,
    open[0].key,
  );
}

/** The week in at most five plain sentences: what was done, what came of it, what is next. Empty when nothing is known. */
export function weekSummary(w: World, parts: Parts, plan: Plan, miles: Miles | null, today: string): string[] {
  const r = rays(w, parts, today, 7),
    out = showed(w, addDays(today, -6), today),
    worked = r.days.filter((x) => x.is === 'work').length,
    rest = restDays(w),
    say: string[] = [];
  if (worked)
    say.push(
      r.minutes
        ? `In the last seven days you worked ${long(r.minutes)} on ${count(worked, 'day')}.`
        : `You solved problems on ${count(worked, 'day')} of the last seven.`,
    );
  const sure = out.filter((x) => x.sure);
  if (sure.length) say.push(`You showed ${listed(sure.slice(0, 2).map((x) => x.n))}.`);
  else if (out.length) say.push(`By your word: ${listed(out.slice(0, 2).map((x) => x.n))}.`);
  const bad = plan.fits.find((f) => !f.fits && f.left.length),
    next = plan.fits.find((f) => f.fits && gap(today, f.ev.d) <= 21 && f.ev.d > today);
  if (bad)
    say.push(
      `${count(bad.left.length, 'topic')} ${bad.left.length === 1 ? "doesn't" : "don't"} fit before ${bad.ev.n} ${on(bad.ev.d, today)}.`,
    );
  else if (next) say.push(`Everything fits before ${next.ev.n} ${on(next.ev.d, today)}.`);
  const m = miles?.next;
  if (miles?.missed.length)
    say.push(`${miles.missed[0].n} waits for your answer: a new day, a smaller goal, or let it go.`);
  else if (m && m.behind != null && m.perDay)
    say.push(`${m.n}: ${m.have} of ${m.to}, about ${m.perDay} a day from here.`);
  const change = rest.has(today) ? null : oneThing(w, parts, addDays(today, -6), today);
  if (change) say.push(change);
  return say.slice(0, 5);
}
