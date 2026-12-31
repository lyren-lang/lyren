# Changing the number of rows

The [two recordings](teams.md#repeated-calls) can share a compute pipeline
and its layouts on the same device. Require identical shader bytes and
binding count. The entry point, storage descriptor types and push constant
range are fixed. A split also needs both specialization values to match,
the chunk size and the number of partials per row. A direct call never
uses a specialized pipeline.

A new height still needs its own commands, descriptor sets and buffer
ranges. Evicting either recording leaves the pipeline with the survivor.
This also holds when recording fails after the layouts have been borrowed.
The host retries an allocation failure only after dropping the survivor
and before any submission.

## Replay

After [building the cache test](teams.md#repeated-calls), run two schedules.
The first cycles through 16, 32 and 64 rows of 16,384 words. The second
forces a split with one, two and three rows of 349,525 words, always
using the three-row shader. As in the [split test](teams.md#split-wide-rows),
only the height and binding sizes change. The device search still skips
splitting on CPU devices.

```bash
for dims in '16384 64' '349525 3'; do
  { echo "DP sum $dims 1 sum"; cat "$D/ops.cw"; } |
    "$D/compile_spirv" | tail -c +65 > "$D/${dims%% *}.spv"
done
"$D/cache" --batches "$D/16384.spv" "$D/349525.spv"
```

Each schedule runs twelve submissions. Cycling through three heights
evicts the oldest command every time. The test checks every row against
a wrapping host sum and compares the uploaded inputs. Each schedule
creates one shader module, down from twelve at `df51c32450`. Teardown
destroys one pipeline for the direct schedule and two for the split.

## Timing on Apple M2 Max

In a private copy run each schedule in its own process. Compare the same
calls against the earlier header, omitting assertions on cache internals
and keeping all result checks. Time `submit_bindings` with a monotonic
clock. This includes setup, input upload, submission and completion.
The process time includes generation, result checks and shutdown too.
Warm each host once, then alternate order for 16 process pairs per driver.
Driver caches can persist. Medians in milliseconds follow.

| Driver and schedule | Process | First call | Later calls | Later wins |
| --- | ---: | ---: | ---: | ---: |
| MoltenVK direct | 99.87 → 98.51 | 48.13 → 51.78 | 1.411 → 0.892 | 171/176 |
| MoltenVK split | 109.53 → 98.82 | 53.17 → 49.24 | 1.777 → 1.000 | 175/176 |
| SwiftShader direct | 682.17 → 99.21 | 61.97 → 61.80 | 53.127 → 0.371 | 176/176 |
| SwiftShader forced split | 1322.39 → 167.78 | 114.56 → 114.92 | 106.435 → 1.411 | 176/176 |

The first call always creates the pipeline. These measurements cover
repeated changes of height. They give no prediction for a single launch
or a series of identical commands.
