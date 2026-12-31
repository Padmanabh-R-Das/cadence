// The small sounds of the dial: a dry tick for each five minutes, a fuller one for the hour. Made here, no files. Off with one tap.
import { signal } from '@preact/signals';

const KEY = 'cadence-sound';
export const soundOn = signal(
  (() => {
    try {
      return localStorage.getItem(KEY) === '1'; // off until the student turns it on: a class or a hostel room is quiet
    } catch {
      return false;
    }
  })(),
);
export function flipSound() {
  soundOn.value = !soundOn.value;
  try {
    localStorage.setItem(KEY, soundOn.value ? '1' : '0');
  } catch {
    /* fine */
  }
  if (soundOn.value) ticking(true);
}
let ctx: AudioContext | null = null,
  last = 0,
  noise: AudioBuffer | null = null;
export function ticking(hour = false) {
  try {
    if (navigator.userActivation?.hasBeenActive ?? true) navigator.vibrate?.(hour ? 9 : 4); // before the first tap Chrome refuses, with an error
  } catch {
    /* fine */
  }
  if (!soundOn.value || !navigator.userActivation?.hasBeenActive) return; // a browser lets a page sound only after the first tap
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const t = ctx.currentTime;
    if (t - last < 0.022) return;
    last = t;
    if (!noise) {
      noise = ctx.createBuffer(1, 220, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 34);
    }
    const s = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain();
    s.buffer = noise;
    f.type = 'bandpass';
    f.frequency.value = hour ? 1700 : 3100;
    f.Q.value = 1.5;
    g.gain.value = hour ? 0.3 : 0.14;
    s.connect(f).connect(g).connect(ctx.destination);
    s.start(t);
  } catch {
    /* no sound here */
  }
}
/** Two soft notes: the planned time is over. */
export function chime() {
  if (!soundOn.value) return;
  try {
    ctx ??= new AudioContext();
    [523.25, 659.25].forEach((hz, i) => {
      const o = ctx!.createOscillator(),
        g = ctx!.createGain(),
        t = ctx!.currentTime + i * 0.22;
      o.frequency.value = hz;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
      o.connect(g).connect(ctx!.destination);
      o.start(t);
      o.stop(t + 1);
    });
  } catch {
    /* no sound here */
  }
}
