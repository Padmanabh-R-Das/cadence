// Settling in, on Today: one small real thing a day for the first week. Done, or put away for good; it never blocks the plan.
import { setMe } from '../data/actions';
import { today, world } from '../data/store';
import { settleNow } from '../model/parts/settle';
import { openAdd } from './forms';
import { Btn, smooth } from './kit';
import { openAI } from './menu/ai';

const GO: Record<string, () => void> = {
  today: () => scrollTo({ top: 0, behavior: smooth() }),
  ai: () => openAI(),
  dates: () => openAdd({ kind: 'exam' }),
  roadmap: () => (location.hash = 'roadmap'),
  practice: () => (location.hash = 'practice'),
  week: () => (location.hash = 'week'),
  briefing: () => (location.hash = 'briefing'),
};
const LABEL: Record<string, string> = {
  today: 'Go to the clock',
  ai: 'Connect',
  dates: 'Add the exam',
  roadmap: 'Open it',
  practice: 'Open Practice',
  week: 'Open Week',
  briefing: 'Open Briefing',
};
export function SettleRow() {
  const x = settleNow(world.value, today.value);
  if (!x) return null;
  const done = () => setMe({ stl: [...((world.value.me.stl as string[] | null) || []), x.id] }, 'Done');
  return (
    <section class="settle" aria-label="Settling in">
      <p class="soft">Settling in, day {x.day} of 7</p>
      <p>
        <b>{x.n}</b>
        <br />
        <span class="soft">{x.why}</span>
      </p>
      <div class="row keep">
        <Btn tight kind="main" onClick={GO[x.go]}>
          {LABEL[x.go]}
        </Btn>
        <Btn tight onClick={done}>
          Done
        </Btn>
        <Btn tight kind="bare" onClick={() => setMe({ stlOff: 1 }, 'Settling in put away')}>
          Put away
        </Btn>
      </div>
    </section>
  );
}
