# Frame times

Measured, not guessed. Headless Chrome, 390 × 844, CPU slowed 4× with `Emulation.setCPUThrottlingRate`, no GPU, on a 2-core machine: good for comparing one build with another, not a promise about a real phone. Frames are the gaps between `requestAnimationFrame` calls while a finger drags the wheel left and right for 240 moves. Median of three runs by p90.

## Smooth on a cheap phone (2 January 2027)

Headless Chrome on a 2-core machine with no GPU, CPU slowed with `Emulation.setCPUThrottlingRate`. Frames are the gaps between `requestAnimationFrame` calls; median of three runs. "Dropped" counts missed 60 Hz frames. Read it as before against after: one dropped frame in twenty moves a p95 from 17 to 33, so runs differ by that much on their own.

### Phone, 390 × 844, CPU slowed 6×

| What | before p50 / p95 / max ms (dropped) | after p50 / p95 / max ms (dropped) |
| --- | --- | --- |
| switch week | 17 / 17 / 33 (2) | 17 / 17 / 67 (3) |
| switch subjects | 17 / 17 / 17 (0) | 17 / 17 / 17 (0) |
| switch practice | 17 / 17 / 17 (0) | 17 / 17 / 17 (0) |
| switch roadmap | 17 / 33 / 50 (3) | 17 / 33 / 83 (5) |
| switch today | 17 / 17 / 33 (2) | 17 / 17 / 50 (3) |
| sheet open | 17 / 17 / 33 (1) | 17 / 17 / 33 (1) |
| sheet close | 17 / 17 / 33 (1) | 17 / 17 / 50 (2) |
| add open | 17 / 17 / 17 (0) | 17 / 17 / 17 (0) |
| add close | 17 / 17 / 17 (0) | 17 / 17 / 33 (1) |
| wheel drag | 17 / 17 / 300 (26) | 17 / 33 / 50 (17) |
| wheel fling | 17 / 17 / 33 (3) | 17 / 33 / 50 (10) |
| back to now | 17 / 33 / 33 (4) | 17 / 33 / 50 (7) |
| scroll week | 17 / 17 / 17 (0) | 17 / 17 / 17 (0) |
| scroll subjects | 17 / 17 / 17 (0) | 17 / 17 / 17 (0) |
| session start | 17 / 17 / 717 (57) | 17 / 33 / 117 (14) |
| done + toast | 17 / 17 / 417 (25) | 17 / 17 / 117 (8) |
| tick + toast | 17 / 17 / 417 (25) | 17 / 17 / 83 (7) |
| opening | 17 / 17 / 417 (38) | 17 / 17 / 133 (22) |

### Laptop, 1440 × 900, CPU slowed 2×

| What | before p50 / p95 / max ms (dropped) | after p50 / p95 / max ms (dropped) |
| --- | --- | --- |
| switch week | 17 / 50 / 83 (11) | 17 / 17 / 17 (0) |
| switch subjects | 17 / 33 / 150 (12) | 17 / 17 / 17 (0) |
| switch practice | 17 / 50 / 50 (14) | 17 / 17 / 17 (0) |
| switch roadmap | 17 / 50 / 100 (15) | 17 / 17 / 33 (1) |
| switch today | 17 / 67 / 67 (22) | 17 / 33 / 33 (6) |
| sheet open | 17 / 50 / 67 (18) | 17 / 33 / 33 (4) |
| sheet close | 17 / 17 / 50 (3) | 17 / 17 / 33 (1) |
| add open | 17 / 67 / 67 (19) | 17 / 33 / 33 (5) |
| add close | 17 / 17 / 50 (3) | 17 / 17 / 17 (0) |
| wheel drag | 33 / 50 / 67 (153) | 17 / 33 / 50 (53) |
| wheel fling | 33 / 50 / 67 (45) | 17 / 33 / 50 (12) |
| back to now | 33 / 50 / 50 (31) | 17 / 33 / 50 (12) |
| scroll week | 17 / 17 / 33 (4) | 17 / 17 / 33 (4) |
| scroll subjects | 17 / 33 / 34 (19) | 17 / 33 / 33 (19) |
| session start | 17 / 67 / 283 (47) | 17 / 33 / 33 (6) |
| done + toast | 17 / 50 / 150 (58) | 17 / 33 / 67 (14) |
| tick + toast | 17 / 67 / 233 (43) | 17 / 33 / 33 (7) |
| sidebar fold | 17 / 67 / 67 (19) | 17 / 33 / 50 (10) |
| sidebar open | 17 / 67 / 100 (18) | 17 / 33 / 33 (12) |
| opening | 17 / 50 / 183 (41) | 17 / 33 / 83 (28) |

What the profiler found, in order:

1. The question bank was matched against every subject again on each change of the plan, and then said "something arrived" even when nothing had. Start, Done and the quarter-minute tick each held the page for 0.3 to 0.7 s on the slowed phone.
2. `backdrop-filter` on large surfaces that had only the smooth sky behind them. Removing it changed nothing to look at.
3. View transitions, which take a picture of the whole page, on laptop page changes and on every tick.
4. The column folding: the page was laid out and the wheel drawn anew on every frame of the slide.

Not met: 17 ms p95 on the laptop and 20 ms p95 on the phone for the wheel (and some taps), and no frame over 50 ms on the phone (a page change, Start, Done, a tick and the opening picture still have one long frame). On the wheel the phone's figures are the same before and after within the noise, and the sky now follows it picture by picture. Without a GPU the fade at the wheel's foot (`mask-image`) is the largest cost of a turn; a real device does it on the GPU, and that was not measured here.

The sky's colour: two layers faded over each other cost 0.18 s of main-thread and raster work over 180 frames (phone, 6×), the same change through `@property` colours 1.08 s, because it paints the whole screen on every frame.

## The wheel moves the sky (3 January 2027)

| Build                          | Look                 | median ms | p90 ms | p99 ms | worst ms | frames over 20 ms |
| ------------------------------ | -------------------- | --------- | ------ | ------ | -------- | ----------------- |
| before (wheel only)            | living, light, 12:30 | 16        | 17     | 19     | 22       | 0.3 %             |
| after (sky and row follow)     | living, light, 12:30 | 16        | 18     | 20     | 31       | 0.8 %             |
| before                         | living, dark, 19:30  | 16        | 17     | 21     | 22       | 1.1 %             |
| after                          | living, dark, 19:30  | 16        | 18     | 21     | 25       | 1.3 %             |
| before                         | plain                | 16        | 17     | 17     | 18       | 0.0 %             |
| after                          | plain                | 16        | 17     | 18     | 31       | 0.4 %             |

(How it was then. Now the sky fades between the whole hours, see above.) The sky is painted at most once per ten minutes of the wheel's turn, inside the wheel's own animation frame, and the colour behind the words (`--sky-top`) and the browser bar's colour are left alone while the wheel is held, since changing them restyles the whole page.

Not measured: a real phone, where the blur of the glass panels is done by the GPU.
