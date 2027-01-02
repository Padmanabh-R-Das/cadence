# Frame times

Measured, not guessed. Headless Chrome, 390 × 844, CPU slowed 4× with `Emulation.setCPUThrottlingRate`, no GPU, on a 2-core machine: good for comparing one build with another, not a promise about a real phone. Frames are the gaps between `requestAnimationFrame` calls while a finger drags the wheel left and right for 240 moves. Median of three runs by p90.

## The wheel moves the sky (3 January 2027)

| Build                          | Look                 | median ms | p90 ms | p99 ms | worst ms | frames over 20 ms |
| ------------------------------ | -------------------- | --------- | ------ | ------ | -------- | ----------------- |
| before (wheel only)            | living, light, 12:30 | 16        | 17     | 19     | 22       | 0.3 %             |
| after (sky and row follow)     | living, light, 12:30 | 16        | 18     | 20     | 31       | 0.8 %             |
| before                         | living, dark, 19:30  | 16        | 17     | 21     | 22       | 1.1 %             |
| after                          | living, dark, 19:30  | 16        | 18     | 21     | 25       | 1.3 %             |
| before                         | plain                | 16        | 17     | 17     | 18       | 0.0 %             |
| after                          | plain                | 16        | 17     | 18     | 31       | 0.4 %             |

The sky is painted at most once per ten minutes of the wheel's turn, inside the wheel's own animation frame, and the colour behind the words (`--sky-top`) and the browser bar's colour are left alone while the wheel is held, since changing them restyles the whole page.

Not measured: a real phone, where the blur of the glass panels is done by the GPU.
