// Backup, account and deletion.
import { signal } from '@preact/signals';
import { cloud, lockOn, user } from '../../data/account';
import { setMe } from '../../data/actions';
import { durable } from '../../data/local';
import { fromBackup } from '../../data/merge';
import { buckets, change, clearGuest, today, world } from '../../data/store';
import { type Buckets } from '../../model/types';
import { Btn, closeSheet, download, say, Switch } from '../kit';

const del = signal({ sure: false, busy: false }),
  unsent = signal(false);
/** Reads a backup file. Also offered on the welcome page, where there is no menu yet. */
export async function restore(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  try {
    const j = JSON.parse(await f.text()) as { cadence?: number; buckets?: Buckets };
    if (j.cadence !== 1 || !j.buckets?.setup) throw 0;
    const l = Object.entries(j.buckets)
      .filter(([b]) => /^(setup|study|tasks|events|practice|log-20\d\d-\d\d)$/.test(b))
      .map(([b, items]) => [
        b,
        Object.fromEntries(
          Object.values(items)
            .filter((x) => x && x.id && x.k && x.k !== 'lock') // a lock comes from the account, never from a file
            .map((x) => [x.id, x.url && !/^https:\/\//.test(String(x.url)) ? { ...x, url: undefined } : x]),
        ),
      ]);
    if (!l.some(([, x]) => Object.keys(x).length)) throw 0;
    const back = fromBackup(Object.fromEntries(l) as Buckets, buckets.value);
    if (back.length)
      change(back, `Backup restored: ${back.length} ${back.length === 1 ? 'thing' : 'things'} came back`);
    else say('Everything in this backup is already in your plan.');
    closeSheet(true);
  } catch {
    say("That file isn't a Cadence backup.");
  }
}

export function Data() {
  const u = user.value,
    d = del.value;
  const backup = () => {
    download(
      `Cadence backup ${today.value}.json`,
      JSON.stringify({
        cadence: 1,
        at: today.value,
        buckets: Object.fromEntries(
          Object.entries(buckets.value).map(([k, v]) => [
            k,
            Object.fromEntries(Object.entries(v).filter(([id, x]) => id !== 'bridge' && id !== 'lock' && !x.del)),
          ]),
        ),
      }),
    );
  };
  const leave = async (anyway: boolean) => {
    if (anyway) backup();
    try {
      await cloud.value!.signOut(anyway);
      unsent.value = false;
      closeSheet(true);
      say('Signed out. Your plan is in your account.');
    } catch (e) {
      unsent.value = (e as { code?: string }).code === 'unsent';
      if (!unsent.value) say((e as Error).message);
    }
  };
  return (
    <div class="stack">
      {!durable.value && (
        <p class="say bad">
          This browser isn't keeping your data. Free some space or use a normal window, and save a backup file now.
        </p>
      )}
      <Btn wide onClick={backup}>
        Save a backup file
      </Btn>
      <label class="btn wide">
        Restore from a backup file
        <input class="vh" type="file" accept="application/json,.json" onChange={restore} />
      </label>
      {u && (
        <div class="row apart keep">
          <span class="grow">
            <b>Count me anonymously</b>
            <br />
            <small class="soft">
              Sends how many days a week Cadence was opened, under a random number. It helps to see whether Cadence is
              useful.
            </small>
          </span>
          <Switch
            label="Count me anonymously"
            on={world.value.me.count !== 0}
            onFlip={() => setMe({ count: world.value.me.count === 0 ? 1 : 0 })}
          />
        </div>
      )}
      {u && <Lock />}
      <a class="btn wide" href="privacy.html" target="_blank" rel="noopener">
        What is stored, and who can see it
      </a>
      {u && (
        <>
          <p class="soft">
            Signed in as {u.email || u.name}
            {u.ways.length
              ? `, with ${u.ways.map((x) => ({ 'google.com': 'Google', 'github.com': 'GitHub' })[x] || x).join(' and ')}`
              : ''}
            .
          </p>
          {['google', 'github']
            .filter((x) => !u.ways.includes(x + '.com'))
            .map((x) => (
              <Btn
                key={x}
                wide
                onClick={async () => {
                  try {
                    await cloud.value!.addWay(x as 'google');
                    say('Added. Both now open the same plan.');
                  } catch (e) {
                    const y = e as { message: string; quiet?: boolean };
                    if (!y.quiet) say(y.message);
                  }
                }}
              >
                Also sign in with {x === 'google' ? 'Google' : 'GitHub'}
              </Btn>
            ))}
          {unsent.value ? (
            <div class="say bad stack tight">
              <p>
                Some of your last changes haven't reached your account yet. Try again when the connection is better, or
                keep them in a file.
              </p>
              <Btn onClick={() => leave(true)}>Save a backup file and sign out</Btn>
              <Btn onClick={() => leave(false)}>Try again</Btn>
            </div>
          ) : (
            <Btn wide onClick={() => leave(false)}>
              Sign out on this device
            </Btn>
          )}
        </>
      )}
      {!d.sure ? (
        <Btn
          kind="warn"
          wide
          onClick={() => {
            del.value = { ...d, sure: true };
          }}
        >
          {u ? 'Delete my account and plan' : 'Delete my plan'}
        </Btn>
      ) : (
        <div class="say bad stack tight">
          <b>This can't be undone.</b>
          <p>
            {u
              ? 'Your plan and your account are removed from every device and from the server.'
              : 'Your plan is removed from this device.'}
          </p>
          <Btn
            kind="warn"
            disabled={d.busy}
            onClick={async () => {
              del.value = { ...d, busy: true };
              try {
                if (u) await cloud.value!.deleteAccount();
                else await clearGuest();
                closeSheet(true);
                say('Deleted.');
              } catch (e) {
                say((e as Error).message);
              }
              del.value = { sure: false, busy: false };
            }}
          >
            {d.busy ? 'Deleting…' : 'Delete everything'}
          </Btn>
          <Btn
            onClick={() => {
              del.value = { sure: false, busy: false };
            }}
          >
            Keep it
          </Btn>
        </div>
      )}
    </div>
  );
}

// ── locking the plan ─────────────────────────────────────────────────────
const lk = signal<{ busy: boolean; code: string; copied: string; err: string }>({ busy: false, code: '', copied: '', err: '' });
/**
 * Lock my plan: everything is sealed on this device with a code only the student keeps, so the database holds no readable
 * plan, and nobody who runs Cadence can read it. Off unless the student turns it on.
 */
function Lock() {
  const x = lk.value,
    c = cloud.value,
    on = lockOn.value;
  const run = async (f: () => Promise<unknown>) => {
    lk.value = { ...x, busy: true, err: '' };
    try {
      await f();
    } catch (e) {
      lk.value = { ...lk.value, busy: false, err: (e as Error).message };
      return;
    }
    lk.value = { ...lk.value, busy: false };
  };
  if (x.code)
    return (
      <div class="stack tight lock-code">
        <b>Your plan is locked. This is its code:</b>
        <p class="code-big">{x.code}</p>
        <small class="soft">
          Write it on paper or keep it in a password manager. A new phone or laptop asks for it once. Without it, a new device
          can't open your plan, and nobody, not even Cadence, can bring it back. This device keeps working without it.
        </small>
        <label class="field">
          <span>Type its last four letters, to show it is kept</span>
          <input class="in" maxLength={4} value={x.copied} onInput={(e) => (lk.value = { ...x, copied: (e.target as HTMLInputElement).value.toUpperCase() })} />
        </label>
        <Btn kind="main" disabled={x.copied !== x.code.slice(-4)} onClick={() => (lk.value = { busy: false, code: '', copied: '', err: '' })}>
          I have kept it
        </Btn>
      </div>
    );
  return (
    <div class="stack tight">
      <div class="row apart keep">
        <span class="grow">
          <b>Lock my plan</b>
          <br />
          <small class="soft">
            {on
              ? 'Locked. Your plan is sealed on your devices before it is saved, so nobody who runs Cadence can read it.'
              : 'Seal your plan on your own devices before it is saved, with a code only you keep. Then nobody who runs Cadence can read it. A full copy is kept here first, and the lock stays only if every item comes back exactly.'}
          </small>
        </span>
      </div>
      {x.err && <p class="field-err" role="alert">{x.err}</p>}
      {!on ? (
        <Btn wide disabled={x.busy} onClick={() => run(async () => { const code = await c!.lockPlan(); lk.value = { busy: false, code, copied: '', err: '' }; })}>
          {x.busy ? 'Locking, and checking every item…' : 'Lock my plan'}
        </Btn>
      ) : (
        <Btn wide kind="bare" disabled={x.busy} onClick={() => run(async () => { await c!.removeLock(); say('The lock is off. Your plan is saved as plain text again.'); })}>
          {x.busy ? 'Taking the lock off…' : 'Take the lock off'}
        </Btn>
      )}
    </div>
  );
} // prettier-ignore

/** A device that doesn't have the code yet: it asks once. */
const code = signal(''),
  bad = signal('');
export function Unlock() {
  return (
    <form
      class="stack tight"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await cloud.value!.unlockPlan(code.value);
        if (ok) {
          closeSheet(true);
          say('Opened. This device keeps the key now.');
        } else bad.value = "That code doesn't open this plan. Check each group of four.";
      }}
    >
      <p>Your plan is locked. Type its code once, and this device opens it from now on.</p>
      <label class="field">
        <span>The code</span>
        <input class="in" autocomplete="off" spellcheck={false} placeholder="ABCD-EFGH-…" onInput={(e) => (code.value = (e.target as HTMLInputElement).value)} />
      </label>
      {bad.value && <p class="field-err" role="alert">{bad.value}</p>}
      <Btn kind="main" type="submit">
        Open my plan
      </Btn>
    </form>
  );
}
