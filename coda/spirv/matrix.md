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
416.5 to 439.5 µs. Keep the one-term loop for depths 5 through 31.

### Complete shared tiles

Repeat the dispatch comparison with `previous` built at `e303d8e67b`.
For the 8 × 8 integer schedule, a multiple of eight on each output
axis fills every group. A multiple of eight on the inner axis fills
the final pair of shared tiles. Only then can the dispatch omit both
load masks and the store guard. The standalone and native float paths
retain padding. The last three shapes each exercise one partial axis.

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
