// "My plan as text": to copy, to send, or for an AI that may look at the student's own browser. Also opened by the address #text.
import { signal } from '@preact/signals';
import { parts } from '../data/parts';
import { more } from '../data/more';
import { minute, plan } from '../data/plan';
import { today, world } from '../data/store';
import { planText, type Reach } from '../model/parts/plantext';
import { Btn, Chips, copy, openSheet, say } from './kit';

const reach = signal<Reach>('today'),
  ai = signal(false);
export function openPlanText(r: Reach = reach.value, forAI = ai.value) {
  reach.value = r;
  ai.value = forAI;
  openSheet('My plan as text', () => <PlanText />);
}
function PlanText() {
  const text = planText(world.value, plan.value, parts.value, minute.value, { reach: reach.value, ai: ai.value, finds: more.value.finds });
  const save = () => {
    const a = document.createElement('a'),
      url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.href = url;
    a.download = `cadence-plan-${today.value}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  return (
    <div class="stack">
      <div class="field">
        <span>How much of it?</span>
        <Chips
          label="How much of it"
          options={[
            ['today', 'Today'],
            ['week', 'Seven days'],
            ['all', 'Everything'],
          ]}
          value={reach.value}
          onPick={(v: Reach) => (reach.value = v)}
        />
      </div>
      <div class="field">
        <span>Who will read it?</span>
        <Chips
          label="Who will read it"
          options={[
            [0, 'A person'],
            [1, 'My AI'],
          ]}
          value={ai.value ? 1 : 0}
          onPick={(v: number) => (ai.value = !!v)}
        />
      </div>
      <pre class="plan-text" tabIndex={0} aria-label="The plan as text">
        {text}
      </pre>
      <div class="row">
        <Btn
          kind="main"
          onClick={async () => say((await copy(text)) ? 'Copied. Paste it where you like' : 'Copying was blocked by your browser.')}
        >
          Copy it
        </Btn>
        {typeof navigator.share === 'function' && (
          <Btn onClick={() => void navigator.share({ title: 'My plan', text }).catch(() => {})}>Share it</Btn>
        )}
        <Btn onClick={save}>Save as a file</Btn>
      </div>
      <p class="soft small">
        {ai.value
          ? 'The ids let your AI name exactly what it would change. Your name and email are not in it.'
          : 'Your name and email are not in it. Nothing is sent by itself.'}
      </p>
    </div>
  );
} // prettier-ignore
