# Changing the number of rows

The [two recordings](teams.md#repeated-calls) can share a compute pipeline
and its layouts on the same device. Require identical shader bytes and
binding count. The entry point, storage descriptor types and push constant
range are fixed. A split also needs both specialization values to match,
the chunk size and the number of partials per row. A direct call never
uses a specialized pipeline.

A new height still needs its own commands, descriptor sets and buffer
ranges. It can borrow [storage](teams.md#alternating-kernels) from the
previous call. Evicting either recording leaves the pipeline with the survivor.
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

## Pipeline timing on Apple M2 Max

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

## Reusing storage across heights

When the largest batch gives way to the smallest, both host buffers fit
the smaller request. Keep their capacities when the next recording takes
them over. Each descriptor exposes just the requested span, including
any input padding. A split still allocates new partials. A run of small
batches can therefore retain more memory than before. Both recordings
together still have the [same limits](teams.md#alternating-kernels).

The replay checks descriptor ranges and cumulative buffer requests.
After the first three calls, no new host buffers are needed. The direct
schedule allocates for 16 + 32 + 64 rows, each needing 16,384 input
words and one output word. The split allocates for 1 + 2 + 3 rows with
171 chunks of 2,048 words per row, plus 171 private partials for each
of the 24 rows processed. Compared with `ba62111a93`, requests fell from
29,361,920 to 7,340,480 bytes direct and from 33,636,480 to 8,421,432
bytes split. These totals exclude driver overhead.

Repeat the timing procedure above with that baseline and the same
shaders. Both versions already share pipelines. Medians in milliseconds
on M2 Max follow, with 16 process pairs per row.

| Driver and schedule | Process | First call | Later calls | Later wins |
| --- | ---: | ---: | ---: | ---: |
| MoltenVK direct | 93.60 → 92.73 | 48.70 → 48.77 | 0.872 → 0.640 | 159/176 |
| MoltenVK split | 97.23 → 93.64 | 48.19 → 47.40 | 0.959 → 0.691 | 165/176 |
| SwiftShader direct | 97.55 → 97.78 | 60.80 → 60.63 | 0.336 → 0.306 | 110/176 |
| SwiftShader forced split | 165.01 → 166.07 | 113.19 → 113.67 | 1.385 → 1.378 | 93/176 |

The clearest improvement was in later MoltenVK calls. Only seven of the
sixteen direct MoltenVK processes finished sooner. Both SwiftShader
process medians rose.
