// Sharing a subject with classmates: its topics and its exam date, and nothing about the person.
import { signal } from '@preact/signals';
import { canSignIn, cloud, loadCloud, user } from '../data/account';
import { shareText } from '../data/share';
import { change, world } from '../data/store';
import { shortDate } from '../model/dates';
import type { Subject } from '../model/types';
import { openSignIn } from './account';
import { Btn, copy, openSheet, say } from './kit';
import { nextExam, topicsSay as count } from './topics';

const link = signal<{ id: string; url: string; busy: boolean; err: string }>({ id: '', url: '', busy: false, err: '' });
export function openShare(s: Subject) {
  link.value = { id: String(s.share || ''), url: s.share ? urlOf(String(s.share)) : '', busy: false, err: '' };
  if (canSignIn && user.value) void loadCloud();
  openSheet('Share with classmates', () => <Share id={s.id} />);
}
const urlOf = (id: string) => `${location.origin}${location.pathname}#s=${id}`;
function Share({ id }: { id: string }) {
  const s = world.value.subs.find((x) => x.id === id)!,
    e = nextExam(id),
    l = world.value.tops.filter((t) => t.s === id),
    x = link.value;
  const make = async () => {
    link.value = { ...x, busy: true, err: '' };
    try {
      const c = await loadCloud(),
        sid = await c.share(
          {
            n: s.n,
            topics: shareText(l),
            exam: e?.n || '',
            date: e?.d || '',
            from: e?.a || '',
            to: e?.b || '',
            cov: e?.cov || 0,
            gs: e?.gs ? 1 : 0,
          },
          String(s.share || ''),
        );
      change([{ b: 'study', id, f: { share: sid } }]);
      link.value = { id: sid, url: urlOf(sid), busy: false, err: '' };
    } catch {
      link.value = { ...x, busy: false, err: "The link couldn't be made. Check your connection and try again." };
    }
  };
  const words = `${s.n}${e ? `, ${e.n} on ${shortDate(e.d)}` : ''}. All topics are in, add it to your plan: ${x.url}`;
  return (
    <div class="stack">
      <p>
        Your classmates get {s.n} with its {count(l.length)}
        {e ? ` and the exam date, ${shortDate(e.d)}` : ''}, ready to add to their own plan.
      </p>
      <p class="soft">Your name, your progress and everything else stay private.</p>
      {!user.value ? (
        <>
          <p class="say">Sign in first, so that you can update or stop the link later.</p>
          <Btn kind="main" wide onClick={() => openSignIn()}>
            Sign in
          </Btn>
        </>
      ) : x.url ? (
        <>
          <pre class="link">{x.url}</pre>
          <Btn
            kind="main"
            wide
            onClick={async () => {
              const n = navigator as Navigator & { share?: (d: object) => Promise<void> };
              if (n.share) {
                try {
                  await n.share({ text: words });
                  return;
                } catch (err) {
                  if ((err as Error).name === 'AbortError') return;
                }
              }
              say((await copy(words)) ? 'Copied. Paste it in your class group.' : 'Copy the link above by hand.');
            }}
          >
            Send the link
          </Btn>
          <Btn wide disabled={x.busy} onClick={make}>
            Update what the link shows
          </Btn>
          <Btn
            kind="warn"
            wide
            onClick={async () => {
              try {
                await cloud.value!.stopSharing(x.id);
                change([{ b: 'study', id, f: { share: null } }]);
                link.value = { id: '', url: '', busy: false, err: '' };
                say('The link no longer works.');
              } catch {
                say("That didn't work. Check your connection.");
              }
            }}
          >
            Stop sharing
          </Btn>
        </>
      ) : (
        <Btn kind="main" wide disabled={x.busy || !l.length} onClick={make}>
          {x.busy ? 'Making the link…' : 'Make a link'}
        </Btn>
      )}
      {x.err && <p class="say bad">{x.err}</p>}
    </div>
  );
}
