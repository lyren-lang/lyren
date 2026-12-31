# Replay matrix products

## Replay integer products

Compare the [dispatch schedule](teams.md#matrix-schedules) with the
standalone square on the same Vulkan device. From the repository root,
continue in the Bash session from [the host guide](../../lyren/std/shader/teams.md#prepare-the-shaders).
Use the same trusted tools, Vulkan device and input module for both runs.
The [replay](../../tests/compiler/coda/spirv/matrix.c) uses trusted
shaders and dimensions in m, k, n order. It updates one input and the
affected row of an independent wrapping CPU product on each round.
It checks both inputs and every output, including partial tiles.

```bash
cc -std=c11 -O2 -Wall -Wextra -Werror $(pkg-config --cflags vulkan) \
  tests/compiler/coda/spirv/matrix.c $(pkg-config --libs vulkan) -o "$D/matrix"
while read -r m k n; do
  for req in KP DP; do
    { echo "$req matmul $m $k $n times"; cat "$D/ops.cw"; } |
      "$D/compile_spirv" > "$D/$req.bin"
  done
  spirv-val --target-env vulkan1.1 "$D/KP.bin"
  tail -c +65 "$D/DP.bin" | spirv-val --target-env vulkan1.1 -
  "$D/matrix" "$m" "$k" "$n" "$D/KP.bin" "$D/DP.bin"
done > "$D/products.csv" <<'SHAPES'
1024 4 1024
4095 3 127
65536 2 5
257 31 259
257 32 259
257 33 259
512 48 512
64 32 1024
112 128 4096
4096 128 112
128 65 512
256 512 512
512 64 512
512 512 512
688 384 384
512 511 512
257 67 259
513 511 513
513 4 511
512 5 512
1 257 4080
2 257 2
1 1024 1024
2 2047 3
3 2049 1
1 2049 3
256 4096 1
1 4096 256
1 1048576 1
2 2049 3
8 2048 8
2 524288 2
SHAPES
```

For 1 × 1,048,576 × 1 the square and dot medians were 44,232.5 and
1,990.5 µs on one M2 Max via MoltenVK and 206,673.5 and 2,667 µs on
SwiftShader. At 256 × 4,096 × 1 they were 981.5 and 404.5 µs on M2 Max.
A forced dot schedule lost on both drivers at 1 × 257 × 4,080, where
the extra groups outweighed the savings in synchronization.

At 2 × 2,047 × 3, the square and dot medians were 517.5 and 210 µs
on M2 Max and 475 and 98 µs on SwiftShader. At 1 × 1,024 × 1,024
they were 631 and 552.5 µs on M2 Max and 5,917.5 and 3,653 µs on
SwiftShader. At 8 × 1,024 × 8 the square won all eight SwiftShader
pilot pairs, so the output limit still excludes that grid.

At 2 × 524,288 × 2 the medians were 30,506.5 and 1,534.5 µs on M2 Max,
and 102,075 and 1,892 µs on SwiftShader. At 8 × 2,048 × 8 they were
572 and 230.5 µs on M2 Max, and 487 and 314.5 µs on SwiftShader.
In a separate eight-pair trial, forcing the grid at 16 × 2,049 × 16
raised the SwiftShader median from 837 to 996 µs.

The CSV gives m, k, n, round, square nanoseconds and dispatch nanoseconds.
Both schedules warm up six times. The next 32 pairs alternate order.
Times include copies and the queue wait, excluding reference arithmetic
and comparison. For 1024 × 4 × 1024 the medians were 525 and 494 µs on
one M2 Max via MoltenVK, and 47,563.5 and 3,430.5 µs on SwiftShader.
For 512 × 512 × 512 the medians were 885 and 752 µs on the M2 Max
(30 of 32 pairs faster), and 72,376 and 13,483 µs on SwiftShader
(32 of 32). At 512 × 511 × 512 medians were 514.5 and 454.5 µs on
M2 Max and 66,100.5 and 11,991 µs on SwiftShader. Correctness tests
require no driver timing.

To compare two dispatch schedules, set `previous` to the path of a
`compile_spirv` built at `a428fa43ecd0`. Reuse the same input module and
host tool as above. With `--dispatch`, the first time column measures
the older dispatch including transfers and the queue wait.

```bash
while read -r m k n; do
  { echo "DP matmul $m $k $n times"; cat "$D/ops.cw"; } > "$D/product.in"
  "$previous" < "$D/product.in" > "$D/previous.bin"
  "$D/compile_spirv" < "$D/product.in" > "$D/current.bin"
  "$D/matrix" --dispatch "$m" "$k" "$n" "$D/previous.bin" "$D/current.bin"
done <<'SHAPES'
2 8193 3
2 8257 1
1 8703 3
1 349525 3
3 349525 1
1 1048575 1
2 524288 2
SHAPES
```

At 1 × 349,525 × 3 the median fell from 2,320.5 to 884 µs on M2 Max
and from 1,143 to 864.5 µs on SwiftShader. Reversing the order of
shapes also favored the new loop. Forcing it at 2 × 524,288 × 2 cost
about 3% on M2 Max in both runs. This aligned case keeps the original
shader and serves as a control.

### Pairs in a column product

For an integer product with one output column, adjacent lanes read
adjacent words from both operands. The first version paired terms at
depths 6,144–8,191 with a partial round. At depth 6,209,
for example, 48 iterations cover the first 6,144 terms. All 64 lanes
take one more term, then only lane zero takes the final term. A multiple
of 64 keeps the original loop. The grid, six barriers and final tree
stay the same.

Repeat the dispatch comparison above against `25560cdf7b` with these
48 shapes. Run again in reverse order, swapping the two files passed
to `--dispatch` and reading the time columns accordingly.

```bash
rows=(2 3 7 16 31 64 100)
for ((i=0; i<24; i++)); do
  k=$((6144 + (83*i + 29) % 2048))
  if (( k % 64 == 0 )); then k=$((k + 1)); fi
  m=${rows[i%8]:-$((1048576 / k))}
  printf '1 %d 1\n%d %d 1\n' "$k" "$m" "$k"
done
```

The median of the 48 ratios of old to new dispatch medians was 1.078
forward and 1.096 in reverse on M2 Max via MoltenVK, with 40 lower
medians in each order. SwiftShader gave 1.090 in both orders, with
48 and 46 lower medians. The replay checks changing inputs and every
output against a wrapping host product. Times include transfers and
completion. For 64 × 6,588 × 1, MoltenVK took 350.5 → 287 µs and
363 → 300 µs. Some losses repeated. At 1 × 7,667 × 1 the same driver
took 220.5 → 231 µs and 223.5 → 233.5 µs.

The dispatch grew from 2,488 bytes to 2,920 or 3,120. To include setup,
use two fresh sessions in the replay, one per shader. Sum each side's
trial times from the first call through 4,096, without warmups. Keep
alternating the order and updating the inputs. Run once in each order
for (m, k) of (1, 6145), (2, 6173), (16, 6422), (64, 6588), (1, 7169),
(1, 8191) and (128, 8191), always with n = 1. Driver caches may persist.

| Driver | First call (ms) | Through 1,024 (ms) | Through 4,096 (ms) | Lower totals |
| --- | ---: | ---: | ---: | ---: |
| MoltenVK | 23.75 → 23.81 | 327.49 → 255.91 | 1184.46 → 901.28 | 14/14 |
| SwiftShader | 47.45 → 58.79 | 136.41 → 128.70 | 307.55 → 286.56 | 11/14 |

These are medians over the 14 pairs. MoltenVK startup depended on launch
order. SwiftShader paid more on every first call and still lost six
pairs after 1,024. Eight terms per lane improved warm times but lost
all 14 SwiftShader pairs after 1,024. Two terms limit that setup cost.

### Pairs in shorter columns and small grids

For a partial round at depths 4,096–8,191, use two terms per iteration
for a column or a dot grid with multiple rows and columns (up to 64
outputs). A single row with several columns keeps the compact loop.
That case gave mixed results, as did pairing complete rounds without
a tail. In a separate trial on 69 aligned shapes only 27 and 25 M2 Max
medians fell.

Repeat the two orders above against `b6b13d88b5`. For columns replace
6144 with 4096 in the loop. For grids run the same 24 depths at each
base (4096 then 6144). For each depth take one (m, n) by cycling through
(2, 32), (32, 2), (4, 16), (16, 4), (3, 7), (7, 3), (8, 8), (2, 2).
Each entry gives the median old/new ratio and the count of lower
dispatch medians out of 48.

| Driver | Columns forward | Columns reverse | Grids forward | Grids reverse |
| --- | ---: | ---: | ---: | ---: |
| M2 Max via MoltenVK | 1.038 (36) | 1.063 (39) | 1.033 (37) | 1.066 (39) |
| SwiftShader | 1.053 (45) | 1.054 (44) | 1.054 (48) | 1.063 (48) |

At 64 × 4,540 × 1 the M2 Max took 310.5 → 258.5 µs and 287 → 252 µs.
At 2 × 4,789 × 32 it slowed from 538.5 to 549 µs and 263.5 to 270 µs.

Repeat the fresh session comparison above with these two groups of
seven shapes in m, k, n order.

- Columns use (1, 4097, 1), (2, 4125, 1), (16, 4374, 1), (64, 4540, 1),
  (1, 5121, 1), (1, 6143, 1) and (128, 6143, 1).
- Grids use (2, 4097, 32), (32, 4125, 2), (8, 4374, 8), (2, 6143, 2),
  (4, 6145, 16), (16, 7753, 4) and (3, 8191, 7).

| Driver and shape | First call (ms) | Through 4,096 (ms) | Lower totals |
| --- | ---: | ---: | ---: |
| MoltenVK columns | 23.56 → 30.74 | 967.53 → 964.61 | 10/14 |
| MoltenVK grids | 52.77 → 34.87 | 1062.12 → 987.24 | 12/14 |
| SwiftShader columns | 45.80 → 57.92 | 319.88 → 354.75 | 10/14 |
| SwiftShader grids | 45.96 → 59.66 | 1462.70 → 1408.35 | 13/14 |

SwiftShader took longer on every first call. For columns its median
total also rose despite ten lower paired totals. This schedule targets
repeated dispatches with a warm pipeline.

### Strip loops

Repeat the dispatch comparison with `previous` built at `5b7a262643` and
the following shapes. The first and last keep the same shader.

```text
1 31 65
16384 32 1
4 32 16384
1 33 65
4 63 16384
1 64 65
```

At 16,384 × 32 × 1 the four-term loop took 372 to 327 µs on M2 Max
and 463.5 to 452 µs on SwiftShader. At 4 × 63 × 16,384 the medians
were 460.5 to 449.5 µs and 2,463 to 2,054.5 µs. At 4 × 32 × 16,384
SwiftShader took 1,009 to 1,099 µs. Reversing the shape order and
which shader launched first gave 808.5 to 688 µs there. Below 32
terms the same loop lost at 3 × 12 × 16,384 on SwiftShader, taking
416.5 to 439.5 µs. This trial used a guard before the four-term loop.

#### Complete strips with 5 to 31 terms

In a row strip the dispatch launches n columns for each of m rows.
In a column strip it launches m rows for each of n columns. If the
long axis is a multiple of 64, every lane owns a live output. With
at least 64 such groups along that axis, read two products per loop
turn and emit one final product for an odd depth. No branch around the
store or masking inside the loop is needed. Shorter axes, partial
strips and rectangles keep their guards. Standalone and native float
shaders retain their schedules.

Compare against `18b2ca8183` with the dispatch replay above. Run the
following 54 shapes, then reverse the shape order and exchange the
two dispatch files. Each session uses six warmups and 32 alternating
pairs with changing inputs, transfers, completion and a host check.

```bash
widths=(4160 8256 12288 16320 31744)
for ((k=5; k<=31; k++)); do
  w=${widths[k%5]}
  printf '%d %d 1\n%d %d %d\n' "$w" "$k" "$((1+k%4))" "$k" "$w"
done
```

| Driver | Lower medians, forward / reverse | Median old/new ratio |
| --- | ---: | ---: |
| M2 Max via MoltenVK | 44 / 41 | 1.021 / 1.031 |
| SwiftShader | 50 / 52 | 1.070 / 1.071 |

At 31,744 × 19 × 1, MoltenVK took 383.5 → 339 µs and 401.5 → 350.5 µs.
At 4 × 27 × 12,288 it took 300 → 524 µs and 279 → 292.5 µs.
Three repeats did not reproduce the large forward loss. All three
still lost in reverse, by 8–8.5 µs. SwiftShader won both orders on
all three repeats.

The two-term loop adds 48 bytes at even depths and 244 at odd depths.
Four terms also helped warm times but raised first-call time on SwiftShader.
Repeat the fresh-session comparison above for 4096 × 8 × 1, 3 × 12 × 16384,
16384 × 15 × 1 and 4 × 31 × 4096, once in each order. The first-call
median on SwiftShader rose from 12.79 to 17.05 ms. Through 4,096 calls
including setup, five of eight totals fell on MoltenVK and seven on
SwiftShader. For 4096 × 8 × 1, both drivers lost in reverse order.

### Direct reads

For a `matrix-8x8` dispatch with k ≥ 32 and m × n ≤ 16,384,
each live lane loads its own inputs. No lane
depends on another lane's writes, so the shader omits the shared
arrays and both barriers. Each step still adds two four-term products
before updating the running sum. The grid and buffer sizes stay the
same. Standalone shaders keep the shared path.

If either output axis ends in a partial tile, one test of both
coordinates guards the whole loop and its store. Only active lanes
enter the loop. Both loop parameters start on that branch. For a
full output tile grid the dispatch needs no guard.

Repeat the dispatch comparison against `df5a6e40a1`. Try these shapes
with wrapping integers and native floats. The last product exceeds
the output limit and uses shared storage in both versions.

```text
64 248 64
64 256 64
64 2048 64
128 256 128
136 256 128
```

At 64 × 2,048 × 64, medians in µs over 32 alternating pairs included
transfers and the queue wait. Reversing the two shaders in the replay
also favored direct reads in all four comparisons.

| Device | Arithmetic | Shared | Direct |
| --- | --- | ---: | ---: |
| M2 Max via MoltenVK | wrapping | 532 | 473.5 |
| M2 Max via MoltenVK | native float | 619 | 456 |
| SwiftShader | wrapping | 6,309 | 2,295 |
| SwiftShader | native float | 5,411 | 1,908.5 |

To isolate the lower depth limit, compare against `aee80e1a4b` with
`64 31 64`, `64 32 64`, `15 39 23`, `128 192 128`, `64 248 64` and
`64 256 64`. The first and last products keep their shaders. At
64 × 248 × 64, M2 Max went from 285.5 to 248.5 µs for native floats
and 287.5 to 273 µs for integers. SwiftShader went from 1,602.5 to
615.5 µs and 2,292 to 1,033 µs, respectively. Reversing the inputs
to the replay also favored direct reads at this shape.

Small products were mixed. At 64 × 32 × 64 the M2 Max integer median
rose from 368.5 to 396 µs, then fell from 242 to 225.5 µs when reversing
the comparison. At 15 × 39 × 23 native floats took 197 to 218 µs and
213 to 227.5 µs on M2 Max.

Forcing direct reads on M2 Max raised the integer median at
128 × 16 × 128 from 190 to 203.5 µs. At 1,024 × 1,024 × 1,024 the
native float median rose from 4,979.5 to 5,259 µs. Large grids can
recover the cost of the barriers through reuse of shared inputs.

#### Partial groups of terms

The loop stops at the largest multiple of eight no greater than k.
For one to seven remaining terms the compiler emits one final pair of
four-term products. Only live terms load words. Both inputs supply
positive zero elsewhere, even for a completely empty second vector.
This keeps the native float dot products and their addition order.

Repeat against `48b3a34cb4` with 15 rows, 23 columns and k from 256
through 263. At 256 the shader stays identical. At 263, seven more
terms require fourteen loads per output. The integer team model
checks all 345 sums and the accesses in the six workgroups.

At 31 × 4,095 × 31, 32 alternating pairs on M2 Max via MoltenVK
gave native float medians of 945 and 688 µs. Reversing arguments
gave 960.5 and 701.5 µs in old and new order. On SwiftShader the
first comparison gave 2,748 and 989.5 µs. Smaller products varied.
At 15 × 257 × 23 the M2 Max float median rose from 610.5 to
628.5 µs and fell from 264.5 to 241 µs on the reverse run.

#### Partial output tiles

Repeat the dispatch comparison against `55590a3a14`. Try 15 × 256 × 24,
16 × 256 × 23 and 15 × 256 × 23 for a partial row, column or both.
At 15 × 257 × 23 the shader still pads the last group of terms.
For [native floats](#replay-native-float-products), use DF and
`real_times` in both requests and pass `--f32 --dispatch`.

At 31 × 4,096 × 31, M2 Max via MoltenVK took 996 to 671.5 µs for
native floats and 1,036.5 to 708 µs for integers over 32 alternating
pairs. Reversing the replay arguments gave 1,006.5 to 675 µs and
1,005 to 668 µs respectively. The change can lose on individual
runs. At 63 × 2,048 × 63 the integer median fell from 939 to 633 µs
but rose from 1,047 to 1,184.5 µs in the reverse run.

### Shallow native float products

For a `DF` dispatch with one to four terms and at least 262,144 outputs,
each active lane reads its own operands and emits one step without a
loop, shared arrays or barriers. The second vector pair contains only
positive zeros. Keep both dot products and the addition to the initial
zero. The 8 × 8 grid and edge guard still give each output one writer.

Use the [native float replay](#replay-native-float-products) with
`--f32 --dispatch` against `927eab1747`. Try 511 × 4 × 513 for one
output below the threshold and 512 × 5 × 512 for one extra term.
Both keep the shared shader.

Over 32 alternating pairs after six warmups, including transfers and
completion, 1,024 × 4 × 1,024 went from 800 to 783.5 µs on M2 Max via
MoltenVK and from 49,193.5 to 4,078.5 µs on SwiftShader. Reversing the
shape and argument order gave 812.5 to 778 µs and 49,555 to 4,358.5 µs.
M2 Max results varied on narrower products. At 8 × 1 × 32,768 the
median fell from 274.5 to 271.5 µs but rose from 422.5 to 534 µs in
reverse. In a pilot with 128 × 4 × 128 it rose from 198 to 202.5 µs.

### Complete shared tiles

Compare `e303d8e67b` with `2d4c85f5c2` to isolate load and store guards.
For the 8 × 8 integer schedule, a multiple of eight on each output
axis fills every group. A multiple of eight on the inner axis fills
the final pair of shared tiles. Only then can the dispatch omit both
load masks and the store guard. In this comparison standalone and
native float paths retained padding. Each final shape tests one partial axis.

```text
64 2048 64
128 2048 128
240 32 240
16 16 24
16 15 24
15 16 24
16 16 23
```

At 64 × 2,048 × 64, medians fell from 629.5 to 522.5 µs on M2 Max
and from 4,615.5 to 4,524.5 µs on SwiftShader. Swapping dispatch
order gave 636.5 to 531 µs and 4,596.5 to 4,541.5 µs respectively.
Short products were mixed. At 240 × 32 × 240, M2 Max took 274.5 to
284 µs in the first run and 296 to 294.5 µs in the second.

For native floats, compare the dispatch at `ca170e4094` with the new
one using [the float replay](#replay-native-float-products) with
`--f32 --dispatch`. The same divisibility check now removes the masks
and store guard. The two shared arrays, both barriers and the order of
the two four-term dot products stay the same. Try the last three shapes
above for partial tiles. Standalone shaders still guard their accesses.

Median times in µs include transfers and completion over 32 alternating
pairs on M2 Max via MoltenVK. The second run reversed both shape and
argument order. Both columns show old to new.

| m × k × n | First run | Reverse run |
| --- | ---: | ---: |
| 136 × 2,048 × 128 | 667.5 → 573 | 684.5 → 580 |
| 256 × 2,048 × 256 | 997.5 → 1,002 | 947 → 957.5 |
| 512 × 512 × 512 | 865 → 813.5 | 871 → 816.5 |
| 1,024 × 1,024 × 1,024 | 4,922 → 3,813 | 5,013.5 → 4,626.5 |

The results depend on the driver. At 136 × 2,048 × 128 on SwiftShader,
the first median rose from 19,400.5 to 19,644 µs and the reverse
median fell from 25,156 to 24,438 µs.

#### Complete output tiles with a partial depth

When m and n are divisible by eight and k ≥ 32, a shared 8 × 8
dispatch can stop the loop at the last multiple of eight. Each
lane then reads its own remaining one to seven terms directly and
pads both operands with positive zero. Each left row still starts
at a multiple of k. No lane reads the shared tiles after the loop.
At this step, partial output tiles still used the guarded loop.

Compare dispatches against `e5c875e8b8` with m = 136, n = 128 and
k from 256 through 263, then 2,047 and 2,049. The first shader stays
unchanged. Use `--dispatch` for integers and `--f32 --dispatch` for
native floats. At k = 2,049, median times over 32 alternating pairs
after six warmups on M2 Max via MoltenVK fell from 717.5 to 562 µs
for integers and 726.5 to 590 µs for floats. Reversing shape and
argument order gave 741 to 594 µs and 692 to 546.5 µs respectively.

The tail adds instructions outside the loop. At k = 260 the reverse
M2 Max integer median rose from 300.5 to 303.5 µs. At k = 257 on
SwiftShader, floats took 3,676 to 3,905 µs and 2,921.5 to 3,027 µs
in reverse. These timings include transfers and completion.

#### Partial shared output tiles

For a shared 8 × 8 dispatch with k ≥ 32, redirect an out-of-range
row to row zero for the left input and an out-of-range column to
column zero for the right input. Do this before the loop. A lane
beyond the last column still supplies a left value to its row.
A lane beyond the last row still supplies a right value to its
column. Combining the two tests here would corrupt live results.
All lanes reach both barriers. Only the final store tests both
coordinates together. Shorter partial tiles and standalone shaders
keep their previous guards.

Compare against `5e4cfefeb3` using the two dispatch modes above.
Include 135 × 2,049 × 127, then align either output dimension to
136 or 128 and finally both. With both aligned the shader stays
unchanged. Also check k = 31 and 32 at m = n = 129.

At 135 × 2,049 × 127 on M2 Max via MoltenVK, the integer median
fell from 708.5 to 555.5 µs and the float median from 720.5 to
580 µs. Reversing shape and argument order gave 787.5 to 659 µs
and 722.5 to 588.5 µs. Each run used 32 alternating pairs after
six warmups, including transfers and completion. On SwiftShader
the integer median rose from 22,966 to 23,723.5 µs and in reverse
from 30,213.5 to 30,570.5 µs. Even on M2 Max the reverse float
median at 255 × 511 × 255 rose from 425.5 to 434.5 µs.

## Replay native float products

Use the same trusted tools and device as above. Put `--f32` first.
Without this flag the replay expects wrapping integer products. The
dispatch header alone cannot tell these products apart.

```bash
while read -r m k n; do
  for req in KF DF; do
    { echo "$req matmul $m $k $n real_times"; cat "$D/ops.cw"; } |
      "$D/compile_spirv" > "$D/$req.bin"
  done
  spirv-val --target-env vulkan1.1 "$D/KF.bin"
  tail -c +65 "$D/DF.bin" | spirv-val --target-env vulkan1.1 -
  "$D/matrix" --f32 "$m" "$k" "$n" "$D/KF.bin" "$D/DF.bin"
done > "$D/native.csv" <<'SHAPES'
1 1 1
9 11 17
31 65 47
1 64 64
64 64 1
64 64 64
256 256 256
512 512 512
SHAPES
```

To compare two dispatches use `--f32 --dispatch` and supply two DF
records for the same shape. As in the integer replay, both inputs
must remain unchanged and every output must be written on every call.

The CPU computes the initial reference in quarter units. Inputs are
multiples of ½ from −1½ to 1½. Each round adds ½ to one left operand
and half the corresponding right row to the affected output row.
The sum of absolute products in quarter units is at most
9 × 1,048,576 + 3 × 38, below 2²⁴. Every partial sum therefore fits
exactly in binary32 even if the device reorders or fuses operations.
The replay accepts either sign of zero. This test covers indexing
and arithmetic on these inputs. It imposes no new rounding rule on
[native float kernels](teams.md#interface).

### Dense native float products

For a complete 16 × 16 [dispatch tile](teams.md#matrix-schedules),
lane 8i + j owns rows i and i + 8 and columns 2j and 2j + 1.
It reads four words from each of two rows and two columns.
Four `OpDot` instructions reuse those operands in row-major output
order. Repeat for the second half of the eight-term step. Add the
two vectors with `OpFAdd` before accumulating into the running vector.
Each component keeps the 8 × 8 shader's addition order. No data
passes between lanes.

Compare `DF` at `ffd9d17060` against `835c8578b2` using
`--f32 --dispatch`. Try 256 × 32 × 256, then increase one output
axis to 264 or k to 33. At those revisions only the first shape
changed. Also check 240 × 32 × 256 below the output threshold
and `KF` at all shapes.

Median µs over 32 alternating pairs after six warmups include
transfers and the queue wait. Reverse runs swap both the order
of shapes and the two dispatch arguments. Each cell shows the
old time followed by the new time.

| Cube | M2 Max via MoltenVK | Reverse | SwiftShader | Reverse |
| --- | ---: | ---: | ---: | ---: |
| 512 | 795 → 640.5 | 534.5 → 454 | 68,097 → 12,446 | 67,061 → 12,017 |
| 1,024 | 4,572 → 3,264.5 | 3,746 → 2,932 | 616,743.5 → 106,734.5 | 578,894 → 105,437.5 |

Near the threshold, 1,024 × 32 × 64 on the M2 Max rose from 195.5
to 205 µs. At 256 × 2,048 × 256 it rose from 960 to 980.5 µs.

#### Incomplete float blocks

When either output axis has a partial tile, use adjacent rows
and columns with the same [edge guards](teams.md#dense-integer-products)
as integer blocks. At k mod 8 ≠ 0 the final step reads only the
remaining one to seven terms from each row and column. Pad both
operands with positive zero and keep both dots, even when no term
remains for the second one. Each left row retains stride k.

Compare against `ffd9d17060` with 257 × k × 259 at k = 32 through
39. Try 255 × 33 × 257 for one output below the threshold and
257 × 31 × 259 for a short contraction. Both retain 8 × 8 tiles.

With the same replay and timings as above, 513 × 256 × 513 fell
from 534.5 to 437 µs on M2 Max and 550.5 to 445.5 µs in reverse.
On SwiftShader it fell from 46,327 to 8,652.5 µs and 54,893.5 to
9,308.5 µs. At 1,001 × 257 × 1,001 the M2 Max medians fell from
1,804 to 1,562 µs and from 1,783.5 to 1,552.5 µs. With both axes
at 1,008 instead, they rose from 1,703.5 to 1,733 µs and from
1,674 to 1,699 µs.
