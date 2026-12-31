// The plan as plain text: for a friend, for the student's own notes, or for an AI that reads it. Nothing in it says who the student is.
import { clock, longDate, long, shortDate } from '../dates';
import type { Plan, Row } from '../planner';
import type { World } from '../types';
import type { Parts } from './types';

export type Reach = 'today' | 'week' | 'all';
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hour = (t: string) => clock(Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));

/** ai: the ids stand behind each thing, so that an answer can name what it means. */
export function planText(
  w: World,
  p: Plan,
  parts: Parts,
  minute: number,
  o: { reach: Reach; ai: boolean; finds?: { id: string; n: string; rb?: string | null }[] },
): string {
  const sub = (id?: string | null) => w.subs.find((s) => s.id === id)?.n || '',
    one = (s: string) => s.replace(/\s+/g, ' ').trim(),
    id = (x?: string | null) => (o.ai && x ? ` [id ${x}]` : ''),
    out: string[] = [`My plan in Cadence, ${longDate(p.today)} ${p.today.slice(0, 4)}, ${clock(minute)}`],
    part = (title: string, l: string[]) => l.length && out.push('', title.toUpperCase(), ...l.map((x) => '- ' + x));
  const now = p.days[0].rows.find((r) => r.type === 'session' && !r.done);
  const row = (r: Row) => {
    const at = r.a < 0 ? 'All day' : r.b > r.a ? `${clock(r.a)} to ${clock(r.b)}` : clock(r.a),
      s = sub(r.s),
      more = [
        r.type === 'busy' ? 'not free' : r.b > r.a && r.type === 'session' ? long(r.b - r.a) : '',
        s && !r.n.includes(s) ? s : '',
        r.done ? 'done' : r.running ? 'running now' : r === now ? 'next' : '',
      ].filter(Boolean);
    return `${at}: ${one(r.n)}${more.length ? ` (${more.join(', ')})` : ''}${r.type === 'session' && !r.done ? id(r.ref?.[0]) : ''}`;
  };
  const days = o.reach === 'today' ? p.days.slice(0, 1) : p.days.slice(0, 7);
  for (const d of days)
    part(
      `${d.d === p.today ? 'Today, ' : ''}${longDate(d.d)}`,
      d.off ? ['A day off'] : d.rows.length ? d.rows.map(row) : ['Nothing is planned'],
    );
  part(
    "Can't be finished by its date",
    p.short.map((x) => `${one(x.t.n)}, due ${shortDate(x.t.due!)}: ${long(x.m)} doesn't fit before then${id(x.t.id)}`),
  );
  part(
    'Own targets that moved',
    p.eased.map((x) => `${one(x.t.n)}: my own target was ${shortDate(x.t.due!)}, now ${x.to ? shortDate(x.to) : 'later'}${id(x.t.id)}`),
  );
  if (o.reach !== 'today') {
    const end = days[days.length - 1].d;
    part(
      'Exams and dates',
      w.dated
        .filter((e) => (e.to || (e.k === 'break' && e.b) || e.d) >= p.today && e.st !== 'skip' && (o.reach === 'all' || e.d <= end))
        .map((e) =>
          e.k === 'break'
            ? `${shortDate(e.d)}${e.b ? ` to ${shortDate(e.b)}` : ''}: ${one(e.n)}`
            : `${shortDate(e.d)}${e.a ? `, ${hour(e.a)}` : ''}: ${one(e.n)}${sub(e.s) && !e.n.includes(sub(e.s)) ? ` (${sub(e.s)})` : ''}${id(e.id)}`,
        ),
    ); // prettier-ignore
  }
  if (o.reach === 'all') {
    part(
      'Open tasks',
      w.tasks
        .filter((t) => !t.d)
        .map((t) =>
          [
            one(t.n),
            long(t.m),
            t.rep?.length ? `every ${t.rep.length === 7 ? 'day' : t.rep.map((d) => DAY[d]).join(', ')}` : '',
            t.due ? `due ${shortDate(t.due)}` : '',
            t.pd ? `planned for ${shortDate(t.pd)}` : '',
          ].filter(Boolean).join(', ') + id(t.id),
        ),
    ); // prettier-ignore
    part(
      'Subjects',
      w.subs.map((s) => {
        const l = w.tops.filter((t) => t.s === s.id),
          next = l.filter((t) => !t.d).slice(0, 5);
        return `${one(s.n)}: ${l.length - l.filter((t) => !t.d).length} of ${l.length} topics learnt${next.length ? `. Next: ${next.map((t) => one(t.n)).join('; ')}` : ''}`;
      }),
    ); // prettier-ignore
    const span = (l: string[]) => l.map((x) => x.split('-').map(hour).join(' to ')).join(', ');
    part('When I study', [
      `On a class day: ${span(w.me.win)}, about ${long(w.me.cap)}`,
      `On a day off (${w.me.offDays.map((d) => DAY[d]).join(', ') || 'none'}) or a holiday: ${span(w.me.winOff)}, about ${long(w.me.capOff)}`,
    ]);
    part('Every week I am not free', w.busy.map((b) => `${b.days.map((d) => DAY[d]).join(', ')}, ${hour(b.a)} to ${hour(b.b)}: ${one(b.n)}`)); // prettier-ignore
    part('Goals', w.goals.map((g) => `${one(String(g.n))}${g.by ? `, by ${shortDate(String(g.by))} ${String(g.by).slice(0, 4)}` : ''}${id(g.id)}`)); // prettier-ignore
    part('Findings in Research', (o.finds || []).slice(0, 60).map((x) => `${one(x.n)}${x.rb ? ` (replaced by ${x.rb})` : ''}${id(x.id)}`)); // prettier-ignore
    part('Open doubts', parts.doubts.filter((x) => !x.ad).map((x) => `${one(x.n)}${sub(x.s) ? ` (${sub(x.s)})` : ''}${id(x.id)}`)); // prettier-ignore
  }
  return out.join('\n').replace(/\u00a0/g, ' ');
}
