# Changing the number of rows

The [two recordings](teams.md#repeated-calls) can share a compute pipeline
and its layouts on the same device. Require identical shader bytes and
binding count. The entry point, storage descriptor types and push constant
range are fixed. A split also needs both specialization values to match,
the chunk size and the number of partials per row. A direct call never
uses a specialized pipeline.

A new height still needs its own commands and current descriptor
ranges. It can borrow [storage](teams.md#alternating-kernels) from the
previous call. Evicting either recording leaves the pipeline with the survivor.
This also holds when recording fails after the layouts have been borrowed.
The host retries an allocation failure only after dropping the survivor
and before any submission.

## Replay

After [building the cache test](teams.md#repeated-calls), run the schedules below.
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

Each of these two schedules runs twelve submissions. Cycling through three heights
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
any input padding. Small batches can retain more memory this way.
Both recordings together still have the [same limits](teams.md#alternating-kernels).

The replay checks descriptor ranges and cumulative buffer requests.
After the first three calls, no new host buffers are needed. The direct
schedule allocates for 16 + 32 + 64 rows, each needing 16,384 input
words and one output word. The split allocates for 1 + 2 + 3 rows with
171 chunks of 2,048 words per row. Before sharing partials, each of the
24 rows processed needed another 171 words. Compared with `ba62111a93`,
requests at `4069694a91` fell from 29,361,920 to 7,340,480 bytes direct
and from 33,636,480 to 8,421,432 bytes split. These totals exclude driver overhead.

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

## Alternating widths and heights

The same `--batches` replay also interleaves six calls of each schedule,
starting with the direct sum. Each width cycles through its three heights
twice. On a command miss, the older recording can own exactly the pipeline
the next call needs. Transfer its private shader copy, layouts and pipelines
to the new recording. Rebuild the descriptors and commands for the current
height. If both recordings shared a pipeline, the newer one still owns it
and can lend it as usual.

The twelve calls now create two shader modules, down from twelve at
`7a1c151152`. The test checks descriptor ranges and every sum. A final
direct call injects one allocation error after acquiring the pipeline.
Expect one error on stderr, a fresh setup and exactly one more submission.
The ordinary [scan and sum replay](teams.md#alternating-kernels) checks
that a failed transfer leaves the other kernel usable.

Repeat the [timing procedure](#pipeline-timing-on-apple-m2-max) with
just the twelve interleaved calls, excluding the injected failure.
Keep the checks on results and descriptor ranges. Both initial calls
build pipelines. The last two columns give the medians of the five
remaining calls per width across 16 process pairs. All times are in ms.

| Driver | Process | First direct | First split | Later direct | Later split |
| --- | ---: | ---: | ---: | ---: | ---: |
| MoltenVK | 95.49 → 90.28 | 45.17 → 45.14 | 2.17 → 2.16 | 1.187 → 0.691 | 1.422 → 0.721 |
| SwiftShader | 995.68 → 213.41 | 61.29 → 62.10 | 104.96 → 107.19 | 52.683 → 0.449 | 105.173 → 1.632 |

Fifteen MoltenVK processes and all sixteen SwiftShader processes finished
sooner. Each of the 160 later calls per driver took less time. Both initial
SwiftShader medians rose. The replay forces the split on SwiftShader.
The normal CPU search still skips it. This measures host pipeline reuse
with identical shaders. It does not measure faster shader execution.

## Sharing partial sums

Two split recordings can share their third buffer when both host bindings
fit and the buffer can hold every new partial. Each first pass overwrites
all the partials its second pass reads. The barrier between passes and the
wait between submissions still apply. A third host binding can never
borrow this buffer. Each descriptor uses its own range, and the full
retained capacity counts once toward the session limit.

For the split [replay](#replay), only the first three calls allocate
buffers. Requests for partials fall from 24 × 171 words at `4069694a91`
to 6 × 171, bringing total buffer requests to 8,409,120 bytes. A smaller
batch can retain space for three rows of partials even if it needs one.

Repeat the [timing procedure](#pipeline-timing-on-apple-m2-max) with
just the split schedule against `4069694a91`. For the longer run, repeat
the three heights 40 times, updating the submission and byte checks.
Medians follow for 16 process pairs per row. Calls four onward can reuse
all three buffers. The first three grow the working set.

| Driver | Calls | Process (ms) | First (ms) | From fourth (µs) | Later wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| MoltenVK | 12 | 91.19 → 91.28 | 45.98 → 46.36 | 698.5 → 651.5 | 126/144 |
| MoltenVK | 120 | 382.28 → 377.12 | 44.28 → 44.13 | 657 → 614 | 1657/1872 |
| SwiftShader | 12 | 166.64 → 167.34 | 115.69 → 116.07 | 1328 → 1323.5 | 87/144 |
| SwiftShader | 120 | 520.52 → 519.94 | 114.39 → 113.58 | 1220.5 → 1212 | 987/1872 |

Both short process medians rose. In the long run 14 of 16 MoltenVK
processes finished sooner, with later calls at 594–763 µs before and
557–686 µs after (p10–p90). Only seven SwiftShader processes finished
sooner. The replay forces a split on SwiftShader. Normal CPU selection
is unchanged.

## Moving private buffers on eviction

When a private pipeline moves to a new command, its private buffers
can follow it. Skip the old shared prefix because the survivor owns
those buffers. Also skip the new shared prefix because the survivor
can lend those buffers. For each remaining binding, require enough
capacity for the new range, including padding. Charge the entire
capacity against the 16 MiB limit before transferring ownership.
A setup failure releases the transferred buffers with the new recording.

In the [interleaved replay](#alternating-widths-and-heights), the
sixth call leaves a split input large enough for either schedule.
The seventh can now keep the preceding direct output for 64 rows.
The eighth can keep the split scratch space for three rows. No later
call in the cycle needs a fresh buffer.

After the existing allocation retry, the test opens a fresh device,
runs the direct and split schedules and revisits the direct command.
The next split inherits all three private buffers. Inject a device
error at the end of recording. Expect a second error on stderr, no
submission of that split, and a successful direct call without any
new buffer. The test simulates the error before submission.

Repeat the [timing procedure](#pipeline-timing-on-apple-m2-max) against
`28eddfccd7` for 12 and 120 interleaved calls without the failure tests.
Count successful buffer creations. Check the ranges and sums as before.
Later times start at call seven. Each row gives medians from 16 process
pairs, alternating which executable runs first.

| Driver | Calls | Buffers | Process (ms) | Later calls (µs) | Later wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| MoltenVK | 12 | 21 → 15 | 89.63 → 88.48 | 640 → 607 | 78/96 |
| MoltenVK | 120 | 75 → 15 | 356.58 → 356.22 | 609 → 580 | 1341/1824 |
| SwiftShader | 12 | 21 → 15 | 208.71 → 207.92 | 583.5 → 609.5 | 58/96 |
| SwiftShader | 120 | 75 → 15 | 495.47 → 495.06 | 600.5 → 598 | 952/1824 |

Over 120 calls, requested storage fell from 15,828,024 to 15,749,600
bytes. Ten MoltenVK processes and eight SwiftShader processes finished
sooner. SwiftShader's shorter run had a higher median for later calls.
The replay forces a split on both drivers. CPU tuning still skips it.

## Keeping descriptor sets with a private pipeline

In the [interleaved replay](#alternating-widths-and-heights), each
evicted command has already completed. Its private pipeline fixes the
layout and pass count. Move its descriptor pool and sets along with
the pipeline. Destroy the old command pool and write every descriptor
again before recording. This includes the two different views of the
partial sums. The other live command always keeps separate sets.

Count the sets requested through `vkAllocateDescriptorSets` in
`--batches`. The twelve interleaved calls need one direct set and
two split sets, down from eighteen at `da3c33b76e`. The test checks
the new ranges and sums on every call. After the injected allocation
error, the retry needs one more direct set. The failed recording
releases the pool it inherited.

Repeat the [timing procedure](#pipeline-timing-on-apple-m2-max) for
12 and 120 interleaved calls without failure injection. Compare with
`da3c33b76e`. Reverse the initial process order for a second run of
16 pairs and count sets in both builds on that run. Later calls start
at call seven, after both schedules have reached their largest height.
The process column includes setup and shutdown. Each time is a median.

| Driver | Calls | Run | Process (ms) | Later calls (µs) | Later wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| MoltenVK | 12 | 1 | 90.71 → 92.50 | 611 → 617 | 45/96 |
| MoltenVK | 12 | 2 | 91.13 → 91.22 | 634 → 612.5 | 66/96 |
| MoltenVK | 120 | 1 | 379.60 → 359.05 | 654 → 591 | 1333/1824 |
| MoltenVK | 120 | 2 | 356.98 → 354.19 | 585 → 574 | 1082/1824 |
| SwiftShader | 12 | 1 | 212.64 → 211.44 | 651 → 641.5 | 52/96 |
| SwiftShader | 12 | 2 | 206.36 → 206.45 | 606.5 → 604.5 | 44/96 |
| SwiftShader | 120 | 1 | 492.97 → 494.34 | 587 → 585.5 | 921/1824 |
| SwiftShader | 120 | 2 | 492.37 → 490.77 | 582 → 584.5 | 953/1824 |

Across 120 calls, set requests fell from 180 to three. Buffer requests
stayed at 15. On MoltenVK, 13 then 10 of 16 long processes finished
sooner. In the second run the later calls spanned 530–651 µs before
and 525–644 µs after (p10–p90). Both short process medians rose.
SwiftShader showed no consistent process improvement. The replay
forces the split on SwiftShader. Normal CPU selection is unchanged.

## Replacing one of two commands with the same pipeline

When both commands use the same pipeline, the evicted command still
has its own descriptor pool. Transfer it exactly as for a private
pipeline. Keep the shared pipeline alive until the last owner releases
it. Each surviving command keeps its own descriptor ranges even when
it lends all three buffers.

The [replay](#replay) needs two sets for twelve direct calls and
four for twelve forced splits. After those schedules and the interleaved
checks, run a three-row split and a two-row split on a fresh device.
Fail the one-row recording after writing both sets. Expect a third
simulated error on stderr. The failed command is never submitted. Revisit
the two-row command with 42 in the final input word. Only the second
output changes. The pipeline pair survives until teardown.

Repeat the [timing procedure](#pipeline-timing-on-apple-m2-max) with
each schedule on its own against the private-pipeline change in
[#9943](https://github.com/lyren-lang/lyren/pull/9943). Count set
requests, check the descriptor ranges and time through the output
comparison. Start later calls at call four. Reverse the driver,
schedule and initial process order for the second run. Each cell
reports medians from 16 alternating process pairs.

| Driver | Schedule | Calls | Run | Process (ms) | Later (µs) | Later wins |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| MoltenVK | Direct | 12 | 1 | 84.66 → 86.51 | 601.5 → 600.5 | 77/144 |
| MoltenVK | Direct | 12 | 2 | 86.76 → 87.63 | 615 → 613 | 77/144 |
| MoltenVK | Direct | 120 | 1 | 351.72 → 353.10 | 585 → 578 | 1128/1872 |
| MoltenVK | Direct | 120 | 2 | 353.66 → 349.71 | 589 → 576 | 1151/1872 |
| MoltenVK | Split | 12 | 1 | 96.21 → 93.45 | 636 → 630.5 | 82/144 |
| MoltenVK | Split | 12 | 2 | 90.19 → 92.22 | 614.5 → 627 | 55/144 |
| MoltenVK | Split | 120 | 1 | 385.11 → 386.18 | 612 → 607 | 1178/1872 |
| MoltenVK | Split | 120 | 2 | 386.57 → 382.33 | 609 → 599 | 1201/1872 |
| SwiftShader | Direct | 12 | 1 | 97.73 → 97.27 | 273.5 → 273 | 71/144 |
| SwiftShader | Direct | 12 | 2 | 98.15 → 98.41 | 272 → 279.5 | 60/144 |
| SwiftShader | Direct | 120 | 1 | 327.49 → 326.85 | 254 → 251 | 1000/1872 |
| SwiftShader | Direct | 120 | 2 | 328.32 → 330.06 | 259 → 263.5 | 852/1872 |
| SwiftShader | Split | 12 | 1 | 163.22 → 164.42 | 1174.5 → 1183.5 | 64/144 |
| SwiftShader | Split | 12 | 2 | 165.35 → 166.15 | 1231 → 1261 | 63/144 |
| SwiftShader | Split | 120 | 1 | 526.74 → 523.63 | 1240 → 1233 | 1011/1872 |
| SwiftShader | Split | 120 | 2 | 521.34 → 522.54 | 1204.5 → 1201 | 982/1872 |

Over 120 calls, direct set requests fell from 120 to two and split
requests from 240 to four. Later MoltenVK calls had lower medians
in all four long comparisons. Process times rose in both long
MoltenVK schedules on the first run and fell in both on the second.
Six of eight short process medians rose. The split on SwiftShader
is forced for this replay. CPU tuning still skips it.
