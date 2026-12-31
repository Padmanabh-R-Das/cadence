// The wheel is quiet until the student turns its sound on: a class or a hostel room isn't surprised.
import { expect, it } from 'vitest';

it('the sound of the wheel is off by default', async () => {
  const { soundOn } = await import('../src/ui/sound');
  expect(soundOn.value).toBe(false);
});
