// Sixty-three invented students live through a semester with every part of Cadence at once. After each day the promises that
// hold for everyone are checked: nothing goes over the time, nothing is counted against a day off, every text is true and plain.
import { describe, expect, it } from 'vitest';
import { addDays, gap } from '../../src/model/dates';
import { todaysCall, weekSummary } from '../../src/model/parts/call';
import { lookOf, noted, whatChanged } from '../../src/model/parts/changes';
import {
  checkCode,
  chooseRepo,
  indexOf,
  repeats,
  saveCheck,
  toRead,
  type PushedFile,
} from '../../src/model/parts/codecheck';
import { lastWeek, lookUp, rays, showed, writeLine } from '../../src/model/parts/log';
import {
  answer,
  comingBack,
  knowStep,
  levelUp,
  markOf,
  nextProblems,
  practiceToday,
  setTarget,
  skipProblem,
  switchTrack,
  takeBack,
  trackViews,
  weakSteps,
  weekLine,
  type How,
} from '../../src/model/parts/practice';
import {
  answerEvent,
  closeRung,
  eventsToAsk,
  ladderViews,
  lateTask,
  mileViews,
  phaseView,
  road,
  typeValue,
  waysOn,
} from '../../src/model/parts/roadmap';
import { restDays } from '../../src/model/parts/shared';
import {
  addDoubt,
  addThought,
  bookContest,
  contestClashes,
  contests,
  doubts,
  fillIn,
  notDone,
  onlyYou,
  settleDoubt,
  sortThought,
  toFillIn,
  warmUp,
  type Contest,
} from '../../src/model/parts/small';
import { pickParts, templates } from '../../src/model/parts/templates';
import { PAGES, pageView, placePart, shapePart, type Page } from '../../src/model/parts/tune';
import {
  cancelClass,
  dayOff,
  honour,
  lighterDay,
  makeRoom,
  moveWork,
  preview,
  refOf,
  selfKey,
  setLevel,
  weekView,
} from '../../src/model/parts/week';
import { makePlan } from '../../src/model/planner';
import numbers from '../../src/content/lcnumbers.json';
import { plain, Student, TRACKS } from './help';

const ONLY = Number(process.env.ONE) || 0;
const START = '2027-01-04',
  DAYS = 118;
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const ok = (x: string) => plain(x.replace(/\u00a0/g, ' '));
const ix = indexOf(TRACKS, numbers as Record<string, string>);
const CONTESTS: Contest[] = Array.from({ length: 40 }, (_, i) => ({
  p: i % 2 ? 'lc' : 'cf',
  id: 'r' + i,
  name: 'Round ' + (i + 1),
  start: new Date(2027, 0, 6 + i * 3, 20, 5).toISOString(),
  dur: 120,
  url: 'https://codeforces.com/contests/' + i,
  rated: true,
  div: 3,
}));

/** How a student is: how often they do what is planned, and how they solve. */
const KINDS = [
  { name: 'steady', zeal: 1, chaos: 0 },
  { name: 'good', zeal: 0.7, chaos: 0.05 },
  { name: 'tired', zeal: 0.4, chaos: 0.1 },
  { name: 'chaos', zeal: 0.5, chaos: 0.6 },
  { name: 'gone', zeal: 0.08, chaos: 0.2 },
];
const seen = {
  days: 0,
  plans: 0,
  problems: 0,
  booked: 0,
  undone: 0,
  missed: 0,
  filled: 0,
  late: 0,
  room: 0,
  previews: 0,
  slips: 0,
  levels: 0,
};

function live(i: number) {
  const roll = dice(i * 7919 + 13),
    kind = KINDS[i % KINDS.length],
    chance = (p: number) => roll() < p,
    pick = <X>(l: X[]) => l[Math.floor(roll() * l.length)],
    len = pick([25, 45, 45, 50, 60]),
    sem = 1 + Math.floor(roll() * 8);
  const s = new Student({
    made: START,
    sem,
    len,
    cap: pick([45, 90, 120, 180, 240]),
    capOff: pick([0, 90, 180, 300]),
    focus: pick([0, 2, 3, 4, 7]),
    practice: chance(0.15) ? 'off' : 'a2z',
    win: [pick(['19:00-22:00', '17:00-23:30', '21:00-01:30', '06:00-08:00'])],
    winOff: pick([['10:00-13:00', '19:00-22:00'], ['08:00-20:00'], ['15:00-16:00']]),
  });
  let id = 0;
  const nid = (p: string) => p + i + '_' + ++id;
  const subs = Array.from({ length: 1 + Math.floor(roll() * 5) }, (_, k) => 's' + k);
  subs.forEach((x, k) => {
    s.subject(x, 4 + Math.floor(roll() * 16), 1 + Math.floor(roll() * 2), { o: k, cr: 2 + Math.floor(roll() * 3) });
    s.exam('mid' + x, x, addDays(START, 45 + k * 2), { n: x + ' mid-semester exam', cov: 4 });
    if (!chance(0.1)) s.exam('end' + x, x, addDays(START, 100 + k * 3), chance(0.5) ? { a: '10:00' } : {});
    s.put('setup', 'c' + k, {
      k: 'busy',
      n: x + ' class',
      days: [1 + k, 1 + ((k + 2) % 5)].sort(),
      a: '17:30',
      b: '19:30',
      t: 'class',
    });
  });
  for (const t of ['cf', 'lc', 'cses', 'usaco'])
    if (chance(0.3) && s.w.me.practice !== 'off') s.do(switchTrack(TRACKS, s.w, s.p, t, true));
  if (chance(0.3)) s.do(knowStep(TRACKS[0], 1, s.w, START));
  const mine = templates(s.w, s.p, 4, START).find((x) => x.yours)!;
  if (chance(0.7))
    s.do(
      pickParts(
        mine.year,
        mine.parts.filter(() => chance(0.7)).map((x) => x.id),
        s.w,
        s.p,
        4,
        START,
      ),
    );
  s.do(chooseRepo('ada/work', START));
  const files: PushedFile[] = [];
  let shas = 0;
  let saw = structuredClone(s.b),
    lookedAt = 0;
  const targets = new Map<string, number>();

  for (let n = 0; n < DAYS; n++) {
    const d = addDays(START, n),
      ms = new Date(2027, 0, 4 + n, 12).getTime(),
      at = { today: d, minute: 12 * 60, ms },
      where = `${kind.name} ${i}, day ${n}`;
    seen.days++;

    // life happens
    if (chance(0.03)) s.do(dayOff(d, true, d, addDays(d, Math.floor(roll() * 3))));
    if (chance(0.03 + kind.chaos / 10)) s.do(lighterDay(addDays(d, 1), true, d));
    if (chance(0.05)) s.do(cancelClass(s.w, pick(s.w.busy).id, d, true, d));
    if (chance(0.1))
      s.put('tasks', nid('k'), {
        k: 'task',
        n: 'Lab ' + id,
        m: pick([20, 45, 120, 240]),
        s: pick(subs),
        due: addDays(d, 1 + Math.floor(roll() * 12)),
      });
    if (chance(0.02)) s.exam(nid('q'), pick(subs), addDays(d, 3 + Math.floor(roll() * 8)), { n: 'Surprise quiz' });
    if (chance(0.05)) s.put('events', nid('v'), { k: 'event', n: 'Talk ' + id, d: addDays(d, 2) });
    if (chance(0.02)) s.do(setLevel(pick([-1, 0, 1]), d));

    // working out a plan is the slow part, so it is done on every fifth day, and the days between only have the rest
    const planned = n % 5 === i % 5,
      w = planned ? honour(s.w, d) : s.w,
      problems = planned ? nextProblems(TRACKS, s.w, s.p, d, 150) : [],
      plan = planned ? makePlan(w, at, problems) : null,
      rest = restDays(s.w);
    if (plan) seen.plans++;
    if (plan)
      s.put('log-' + d.slice(0, 7), d, {
        k: 'day',
        d,
        pl: plan.days[0].rows.filter((r) => r.type === 'session').map((r) => `${r.key}|${r.n}`),
      });

    // practice
    const views = trackViews(TRACKS, s.w, s.p, d);
    for (const v of views) {
      expect(v.steps.length).toBe(TRACKS.find((t) => t.id === v.id)!.steps.length);
      expect(v.alone + v.help + v.no, where).toBeLessThanOrEqual(v.of);
      expect(v.alone).toBeGreaterThanOrEqual(0);
      if (!v.target) expect([v.due, v.behind, v.perDay]).toEqual([null, null, null]);
      else {
        expect(v.due! >= 0 && v.due! <= v.target.to).toBe(true);
        const was = targets.get(v.id);
        // a day off or an exam day never raises what is expected
        if (was != null && v.target.by >= d && rest.has(addDays(d, -1))) expect(v.due!, where).toBeLessThanOrEqual(was);
        targets.set(v.id, v.due!);
      }
      if (v.step) expect(['now', 'done', 'again']).toContain(v.step.state);
    }
    const time = chance(0.2) ? 0 : pick([25, 45, 60, 120]),
      p = practiceToday(TRACKS, s.w, s.p, d, time);
    expect(p.used, where).toBeLessThanOrEqual(time);
    expect(p.items.map((x) => x.kind).join()).not.toMatch(/new,again/);
    expect(new Set(p.items.map((x) => x.key)).size).toBe(p.items.length);
    expect(p.items.every((x) => markOf(s.w.probs.get(x.key)) !== 'skip' && !(x.kind === 'new' && x.opt))).toBe(true);
    if (!p.on) expect([p.items.length, p.waiting, p.more]).toEqual([0, 0, null]);
    if (p.on && !rest.has(d))
      for (const x of p.items)
        if (chance(kind.zeal)) {
          const how: How = pick(['alone', 'alone', 'alone', 'help', 'help', 'no', 'team']),
            was = s.b.practice?.[x.key],
            pushed = chance(0.4) ? `dsa/${x.key.replace(/^[a-z]+-/, '')}.py` : undefined;
          s.do(answer(s.w, x, how, d, pushed));
          seen.problems++;
          if (chance(0.1)) {
            s.do(takeBack(s.w, x.key));
            const now = s.b.practice[x.key];
            if (was && !was.del)
              expect([now.st, now.d, now.n, now.nx, now.sg, now.h, now.f]).toEqual([
                was.st,
                was.d,
                was.n,
                was.nx,
                was.sg,
                was.h,
                was.f,
              ]);
            else expect(now.del).toBe(1);
          } else if (pushed) {
            // a repository holds each path once
            const old = files.findIndex((f) => f.path === pushed);
            if (old >= 0) files.splice(old, 1);
            files.push({
              path: pushed,
              sha: String(10000000 + ++shas),
              size: 30,
              text: chance(0.1) ? '' : chance(0.3) ? 'a = [1]\na = a.sort()\n' : 'print(1)\n',
            });
          }
        }
    if (p.more && chance(0.02)) s.do(skipProblem(s.w, p.more, d));
    if (chance(0.02)) {
      const v = pick(views.filter((x) => x.on && x.alone + 10 < x.of));
      if (v) {
        s.do(setTarget(v, v.alone + 10, addDays(d, 10 + Math.floor(roll() * 60)), d));
        targets.delete(v.id);
      }
    }
    const back = comingBack(TRACKS, s.w, d);
    expect(back.now.every((x) => x.due <= d) && back.later.every((x) => x.due > d)).toBe(true);
    const up = levelUp(
      TRACKS.find((t) => t.id === 'cf')!,
      s.w,
      s.p,
    );
    if (up) {
      ok(up.say);
      if (up.at !== 'Rated 800') seen.levels++;
    }
    for (const x of weakSteps(TRACKS, s.w)) expect(x.tried >= 4 && x.alone + x.help + x.no === x.tried).toBe(true);
    ok(weekLine(s.w, d));

    // the plan itself
    if (plan && !w.days.get(d)?.off)
      for (const r of plan.days[0].rows.filter((x) => x.type === 'session' && !x.done))
        if (
          chance(kind.zeal) &&
          r.kind !== 'code' &&
          r.kind !== 'again' &&
          !s.b['log-' + d.slice(0, 7)]?.[`${d}:${r.key}`]
        ) {
          const a = fillIn(s.w, { d, key: r.key, n: r.n, kind: 'other', m: 0 } as never, r.b - r.a, d);
          s.do(
            a.changes.map((c) =>
              c.f.k === 'did'
                ? {
                    ...c,
                    f: { ...c.f, lt: null, a: '20:00', sh: chance(0.5) ? '12' : '1', pm: chance(0.5) ? len : null },
                  }
                : c,
            ),
          );
        }
    for (const g of toFillIn(s.w, d)) {
      expect(gap(g.d, d) >= 1 && gap(g.d, d) <= 2, where).toBe(true);
      expect(!!s.w.days.get(g.d)?.off || s.w.dated.some((e) => e.k === 'exam' && e.d === g.d && e.st !== 'skip')).toBe(
        false,
      );
      if (chance(0.4)) {
        s.do(chance(0.5) ? fillIn(s.w, g, g.m, d) : notDone(g));
        seen.filled++;
        expect(toFillIn(s.w, d).some((x) => x.d === g.d && x.key === g.key)).toBe(false);
      }
    }

    // contests
    const list = contests(CONTESTS, s.w, ms, d);
    if (list[0] && chance(0.1)) {
      const a = bookContest(s.w, list[0], d);
      s.do(a);
      if (a.changes.length) {
        seen.booked++;
        const r = restDays(s.w);
        expect(r.has(list[0].d) && !s.w.days.get(list[0].d)?.off, where).toBe(false);
        for (const t of a.changes.filter((c) => c.b === 'tasks')) expect(r.has(String(t.f.pd))).toBe(false);
      }
      expect(warmUp(TRACKS, s.w, s.p, d).length).toBeLessThanOrEqual(2);
    }
    for (const x of contestClashes(s.w, d)) {
      ok(x.why);
      s.do(x.do);
    }
    expect(contestClashes(s.w, d)).toEqual([]);

    // the small lists, a line, a page
    if (chance(0.05)) s.do(addDoubt(nid('d'), 'Why ' + id, d, pick(subs)));
    if (chance(0.05)) s.do(addThought(nid('t'), 'Note ' + id, d));
    for (const x of s.p.thoughts) if (chance(0.3)) s.do(sortThought(x, pick(['task', 'doubt', 'you'])));
    for (const x of s.p.doubts) if (!x.ad && chance(0.05)) s.do(settleDoubt(x, 'So', d));
    ok(doubts(s.w, s.p, d).say);
    onlyYou(s.p, d).forEach((x) => ok(x.say));
    if (chance(0.1)) s.do(writeLine(s.p, d, 'Line ' + n, d));
    if (chance(0.03)) {
      const page = pick(Object.keys(PAGES) as Page[]);
      s.do(shapePart(s.w, page, pick(PAGES[page]).id, pick(['show', 'fold', 'hide']))).do(
        placePart(s.w, page, pick(PAGES[page]).id, Math.floor(roll() * 9)),
      );
      expect(
        pageView(s.w, page)
          .all.map((x) => x.id)
          .sort(),
      ).toEqual(PAGES[page].map((x) => x.id).sort());
    }

    // Cadence changes something by itself, and the student takes it back
    const task = s.w.tasks.find((t) => !t.d && !t.rep);
    if (task && chance(0.04)) {
      const old = task.pd ?? null;
      s.do(
        noted(s.b, [{ b: 'tasks', id: task.id, f: { pd: addDays(d, 1), m: task.m + 5 } }], {
          n: 'Moved ' + task.n,
          at: ms,
          d,
          id: nid('c'),
        }),
      );
      const v = whatChanged(saw, s.b, s.p, lookedAt, d, ms + 1);
      ok(v.say);
      v.fresh.forEach((x) => ok(x.n));
      const line = v.fresh.find((x) => x.by === 'cadence' && !x.undone)!;
      if (chance(0.5)) {
        s.do(line.do);
        seen.undone++;
        const t = s.w.tasks.find((x) => x.id === task.id)!;
        expect([t.pd ?? null, t.m]).toEqual([old, task.m]);
      }
      saw = structuredClone(lookOf(s.b));
      lookedAt = ms + 2;
      expect(whatChanged(saw, s.b, s.p, lookedAt, d, ms + 3).fresh).toEqual([]);
    }

    // the road
    const miles = mileViews(s.w, s.p, TRACKS, d);
    for (const m of [...miles.open, ...miles.done, ...miles.parked, ...miles.missed]) ok(m.say);
    for (const m of miles.open) {
      expect(m.left).toBeGreaterThanOrEqual(0);
      const raw = s.p.miles.find((x) => x.id === m.id)!;
      if (raw.src === 'typed' && chance(0.05 * (1 + kind.zeal))) s.do(typeValue(raw, (m.have || 0) + 1, d));
    }
    for (const m of miles.missed) {
      const raw = s.p.miles.find((x) => x.id === m.id)!,
        ways = waysOn(raw, m, d);
      expect(ways.length).toBeGreaterThanOrEqual(2);
      ways.forEach((x) => ok(x.n));
      if (chance(0.3)) {
        s.do(pick(ways).do);
        seen.missed++;
        const now = mileViews(s.w, s.p, TRACKS, d);
        expect(
          now.missed.some((x) => x.id === m.id),
          where,
        ).toBe(false);
        expect(now.open.find((x) => x.id === m.id)?.behind || 0).toBe(0);
      }
    }
    for (const e of eventsToAsk(s.w, d)) if (chance(0.3)) s.do(answerEvent(e, chance(0.5), chance(0.5) ? 'Good' : ''));
    for (const l of ladderViews(s.p, d)) if (l.now && chance(0.02)) s.do(closeRung(l.now, d));

    // the wider views, about once a week
    if (plan && n % 2) {
      const now = w,
        next = plan;
      const v = weekView(next, now);
      expect(v.days).toHaveLength(7);
      for (const x of v.days) {
        ok(x.why);
        expect(x.free).toBeGreaterThanOrEqual(0);
        if (x.off) expect(x.plan, where).toBe(0);
      }
      v.fits.forEach((f) => ok(f.say));
      ok(v.load.say);
      if (v.kept) ok(v.kept.say);
      if (v.aim) ok(v.aim.say);
      ok(todaysCall(now, next).say);
      const five = weekSummary(s.w, s.p, next, miles, d);
      expect(five.length).toBeLessThanOrEqual(5);
      five.forEach(ok);

      const r = rays(s.w, s.p, d);
      expect(r.minutes).toBe(s.w.did.filter((x) => gap(x.d, d) < 28 && x.d <= d).reduce((a, x) => a + x.m, 0));
      expect(r.shown).toBeLessThanOrEqual(r.minutes);
      for (const x of r.days) {
        if (s.w.did.some((y) => y.d === x.d)) expect(x.is).toBe('work');
        if (x.fill) expect(x.is === 'unknown' && x.d >= START && x.d < d).toBe(true);
      }
      const day = pick(r.days).d;
      ok(lookUp(s.w, s.p, day, d).say);
      const lw = lastWeek(s.w, s.p, d);
      if (lw) {
        expect(lw.lines.length).toBeLessThanOrEqual(3);
        [lw.title, ...lw.lines].forEach(ok);
      }
      showed(s.w, addDays(d, -7), d).forEach((x) => ok(x.n + '. ' + x.from));
      const map = road(s.w, s.p, 4, d)!;
      expect(map.now >= 0 && map.now <= 1 && map.years.filter((y) => y.is === 'now').length <= 1).toBe(true);
      for (const ph of s.p.phases) {
        const x = phaseView(ph, s.w, d, miles.open);
        for (const t of x.tasks.late)
          if (chance(0.3)) {
            s.do(pick(lateTask(t, d)).do());
            seen.late++;
            expect(phaseView(ph, s.w, d).tasks.late.some((y) => y.id === t.id)).toBe(false);
          }
      }
      const c = toRead(files, s.p.repo),
        done = checkCode(c.read, s.w, ix, c.later);
      done.say.forEach(ok);
      s.do(saveCheck(s.p.repo!, c.read, done, 'e' + files.length, d));
      expect(toRead(files, s.p.repo).read.length).toBe(c.later);
      seen.slips += repeats(s.p.repo, d).length;
    }
    // trying a move, and making room: slower, so only now and then
    if (plan && n % 3 === 1) {
      const now = s.w,
        q = makePlan(honour(now, d), at, problems),
        row = q.days[0].rows.find((x) => refOf(x, now)),
        ref = row && refOf(row, now);
      if (ref) {
        const to = addDays(d, 2),
          pre = preview(now, at, problems, moveWork(now, ref, to, d), selfKey(ref));
        pre.say.forEach(ok);
        seen.previews++;
      }
      const bad = q.fits.find((f) => !f.fits);
      if (bad && chance(0.5))
        for (const x of makeRoom(now, at, problems, bad.ev.id)) {
          const t = new Student();
          t.b = s.b;
          t.do(x.do);
          expect(makePlan(honour(t.w, d), at, problems).fits.find((f) => f.ev.id === bad.ev.id)!.fits, where).toBe(
            true,
          );
          seen.room++;
        }
    }
  }
  for (const b of Object.values(s.b)) expect(Object.keys(b).length).toBeLessThan(2000);
  return s;
}

describe('a semester with all parts together', () => {
  const N = 63;
  it.each([0, 1, 2, 3, 4, 5, 6])(
    'nine students, group %i',
    (g) => {
      for (let i = g * 9; i < g * 9 + 9; i++) if (!ONLY || i < ONLY) live(i);
    },
    60000,
  );
  it('really did what it was meant to test', () => {
    expect(seen.days).toBe(N * DAYS);
    for (const [k, v] of Object.entries(seen)) expect(v, k).toBeGreaterThan(3);
  });
});
