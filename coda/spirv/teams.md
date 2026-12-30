# Cooperative kernels and loop offload

See [Lyren calls and Vulkan examples](../../lyren/std/shader/teams.md) for
a runnable pipeline. These are optional requests to [compile_spirv](README.md).
The compiler checks the whole Wire v2 module and disallows imports. It
checks one selected export against the requested operation before writing
any bytes. The export's name alone conveys no information about its behavior.

## Interface

Start with a request line, for example `DP scan 65 2 1 sum\n`.
Only [`auto`](#recognizing-a-loop) needs additional permission lines.
Use single ASCII spaces, decimal dimensions and a final LF. The two initial
letters are adjacent.

- `A` reports the schedule and arithmetic. `K` returns a shader. `D` returns
  a 64-byte [LGP2 record](README.md#grid-dispatch-record) and the shader.
  [Device search](#subgroup-sums-and-device-search) uses a separate record
  with two shaders and has no standalone `K` form.
- `P` selects i32 words with arithmetic modulo 2³². `F` explicitly accepts
  native binary32 arithmetic, including device-dependent rounding, division,
  contraction, subnormal handling, NaNs and reassociation. Parallel sums
  and dot products can differ from a serial fold. Use the existing
  [strict maps](README.md#binary32-arithmetic) for reproducible Coda f32
  results. Neither existing maps nor grids change their precision.

All dimensions are in 1..1,048,576 except the XOR mask in 0..63.
The row count r is at most 65,535 and m at most 524,280. Products giving
buffer lengths must fit in 1,073,741,823 words. The example host has
[smaller limits](../../lyren/std/shader/grid.md). The request names one
export using 1..96 printable non-space ASCII characters excluding comma.

| Fields after the two letters | Export | Read bindings in order | Write binding | Launch width × height |
| --- | --- | --- | --- | --- |
| `exchange n r mask name` | identity | r × n | r × n | n × r |
| `sum n r 1 name` | addition | r × n | r | [64 × r or r × 1](#short-rows) |
| `subgroup n r 1 name` | i32 addition | r × n | r | 64 × r |
| `tune n r 1 name` | i32 addition | r × n | r | 64 × r |
| `scan n r 1 name` | addition | r × n | r × n | [64 × r](#wide-integer-scans), [r × 1](#short-rows) or [256/r × r](#four-scan-groups) |
| `matmul m k n name` | multiplication | m × k, k × n | m × n | [by schedule](#matrix-schedules) |
| `vector n 1 1 name` | point expression | n per argument | n | ⌈n/4⌉ × 1 |
| `auto n 1 1 name` | word loop | see below | n or 1 | ⌈n/4⌉ or 64 × 1 |

Use row-major storage, one word per element, including the bits of an
f32. Bind the inputs starting at binding 0 in set 0 and the output next,
all disjoint. Supply the launch width as the push constant. Dispatch
**exactly** ⌈width/64⌉ × height × 1 groups, with local size 64 × 1 × 1.
The record describes this launch, with depth and job count both one.
Kernels mask partial tiles but rely on the host for the number of groups.
A record and its shader must stay together.

## Workgroup invariants

[The wrapper](cooperative.lyr) checks the one-block identity or the single
binary operation on the two arguments. [Workgroup code](workgroup.lyr)
owns both control and synchronization. It uses up to two arrays of 64
words in Workgroup storage. Every `OpControlBarrier` has Workgroup execution
and memory scopes and AcquireRelease | WorkgroupMemory semantics.

Loop tests use only a constant extent and the same tile origin in every
lane. Stores under varying predicates rejoin before any subsequent barrier.
Padding lanes select a safe input address before forming a pointer,
participate in every barrier and suppress their outputs. Missing values
contribute zero wherever they can affect an output.
All peers finish publishing before any read and finish reading before a
slot is reused. No barrier depends on an arbitrary user branch, and no
operation needs synchronization across workgroups.

- [Exchange](collectives.lyr) reads the input at column `x XOR mask`.
  Since the mask is below 64, the group number stays the same. Apply
  XOR before adding the row offset, even when rows are unaligned. In
  a partial group the peer may be absent even if the destination
  exists. Such a lane writes zero. The checked identity and disjoint
  bindings allow the load to bypass shared storage and barriers.
- Except for [short rows](#short-rows) and [split scans](#four-scan-groups),
  one group owns a row. A sum accumulates
  every 64th element per lane and combines partials at decreasing XOR
  distances down to 1. Only lane zero writes the result. A scan combines
  successively longer prefixes and adds the preceding chunk's carry.
- For shared tiles, [matrix multiplication](matrix.lyr) loads 8 × 8 words per input
  per step of the inner dimension. Lane (i,j) computes one result using two
  four-element vector products or native `OpDot` instructions per step.
- [Vector maps](vectors.lyr) group four consecutive scalars per invocation.
  One to three inputs and one result have the selected type. The single
  block can use inputs, literals and [point operations](point.lyr). Integer
  operations are addition, subtraction, multiplication, bitwise AND, OR and
  XOR. Native float operations are addition, subtraction, multiplication
  and division. Memory still uses scalar loads and stores. For vector
  and offloaded maps, 64 lanes cover 256 elements. Only a multiple of
  256 allows every access to skip the guard. For example, 260 elements
  form 65 whole vectors but leave 63 lanes idle in the second group.

### Partial vectors

For r = n % 4, a vector starting below n has its first r words.
It has all four if it starts below n − r. Share these tests across
all inputs and the two runs of stores. With r = 0 only the second
run is needed. Select index zero for each absent component before
forming any pointer. Its value cannot affect a live component because
every point operation acts independently on each component.

For example, compare the byte counts of the trusted records from
two builds using the [row replay setup](#wide-integer-scans).

```bash
for n in 1048572 1048575 1048576; do
  { echo "DP vector $n 1 1 times"; cat "$D/ops.cw"; } |
    "$D/compile_spirv" > "$D/$n.product"
  wc -c < "$D/$n.product"
done
```

At 1,048,575 elements the two-input product went from 2,552 to
1,916 bytes and from twelve unsigned comparisons to two. In 32
alternating pairs on one M2 Max via MoltenVK, the median submission
and wait with resident buffers fell from 301.5 to 288.5 µs. Including
host copies gave 1,330.5 and 1,325.5 µs. On SwiftShader the resident
median rose from 815.5 to 822 µs.

### Short rows

For plain integer `DP` sums and scans use r × 1 when n ≤ 16 and r ≥ 64.
Sums also use this grid for 17–24 words and at least 512 rows. Lane x
owns row x, checks x < r before reading at x × n and adds in order.
A scan stores every prefix. A sum stores the last total at x. Neither
needs a loop or shared storage. Other row sums and scans keep 64 × r
except for [split scans](#four-scan-groups). This includes standalone
shaders, tuned bundles, subgroups and native floats.

Build [rows.c](../../tests/compiler/coda/spirv/rows.c) as in
[the scan comparison](#wide-integer-scans). Set `before` to a trusted
compiler at `459e61e90904`. Only the launch dimensions may differ.

```bash
for op in sum scan; do
  flags=()
  if [[ $op == sum ]]; then flags=(--sum); fi
  for dims in '16 64' '16 65' '8 8191' '16 65535' '17 61680'; do
    [[ $op == scan && $dims == '17 61680' ]] && continue
    { echo "DP $op $dims 1 sum"; cat "$D/ops.cw"; } > "$D/short.in"
    "$before" < "$D/short.in" > "$D/old.rows"
    "$D/compile_spirv" < "$D/short.in" > "$D/new.rows"
    "$D/rows" "${flags[@]}" "$D/old.rows" "$D/new.rows"
  done
done
```

Medians in µs of 32 alternating pairs including transfers and completion
on an M2 Max via MoltenVK and on SwiftShader, respectively. At 16 × 65,535
sums went from 973 to 666.5 and 173,440 to 564. Scans went from 1,299.5
to 1,191 and 174,390.5 to 841. At 17 × 61,680 sums went from 962.5 to
670.5 and 164,151.5 to 517.5. Small jobs can lose. At 18 × 512 the
M2 Max sum took 530 and 531.5.

### Row schedules

[The planner](schedule.lyr) compares the number of barriers, breaking
ties by shared storage. With one shared array a reduction of depth d
needs 2d − 1 barriers. Alternating two arrays takes d. The first stage
writes the left array. After every publication, all lanes synchronize
before reading. The following stage writes the other array. Its barrier
also orders the preceding reads before the next overwrite. A one-stage
tree therefore needs only one array. A row of one integer needs none.

With a group per row of up to 64 integers, remove the loop and round the active width up
to a power of two. All 64 lanes still participate. Integer scans of
65 through 511 words use four stages per 64-word chunk. First combine
up to four consecutive words ending at each lane, then up to four
such runs at offsets 0, 4, 8 and 12. Missing predecessors contribute
zero. Doubling twice gives prefixes of up to 32 and 64 words.

Both this scan and the [wide scan](#wide-integer-scans) publish the
last stage's operands on the right tile. Entries 31 and 63 hold the
two half sums. Each lane can add them to its previous carry after the
last barrier. The next chunk writes the left tile first. Its first
barrier orders every carry read before the next write to the right
tile. Native floats keep the six doubling stages and two extra barriers
for broadcasting lane 63, preserving their addition order.

For example, compare `KP sum 4 65535 1 sum` and `KP scan 4 65535 1 sum`
on [these functions](../../tests/compiler/coda/graph/modules/gpu_team.coda).
Validate for Vulkan 1.1 and count `OpControlBarrier` in the disassembly.
The sum went from 11 barriers to 2 and the scan from 14 to 2. On an
Apple M4 Max with MoltenVK, median time per submission went from 453
to 329 µs and 247 to 192 µs respectively. Measure 14 alternating rounds
of 12 submissions after three warmups, waiting for queue idle each time.
Use a separate recording for each shader, with no transfers in the timed
region. At 64 words and 8,192 rows the sum was about 157 µs in both and
the scan went from 168 to 171 µs. These timings depend on the device.

### Wide integer scans

Each lane accumulates eight consecutive prefixes in registers for rows
of 512 to 8,191 words, and 32 for longer rows. The group scans 64 lane
totals and adds the carry from the preceding chunk of 512 or 2,048 words.
Subtracting the lane total gives the offset for each local prefix modulo
2³². This would change floating-point results, so floats and shorter
rows keep the single-word path.

Split a partial chunk at the row length modulo the lane width. Lane starts
are multiples of that width, so each run is wholly inside or outside the
row. Use one predicate per run to select a safe base and guard its stores.
Both paths rejoin before the next chunk. An absent run reads from the first
lane of the same row. Its sum cancels in the subtraction above. All valid
prefixes precede it and no next chunk needs the carry.

All lanes reach six doubling stages. With one group per row, 1,048,576
words take 3,072 barriers, down from 4,096 with a separate broadcast.
At 1,024 × 1,024 the 32-word version lost on M2 Max. With eight words,
median times in µs on M2 Max via MoltenVK and SwiftShader respectively
were 1,010 → 984.5 and 9,536.5 → 7,658.5 at 512 × 2,048, 289 → 209 and
161.5 → 79 at 4,096 × 1, and 1,207.5 → 1,019.5 and 5,568.5 → 1,971.5
at 8,191 × 128. At 513 × 2,044 the M2 Max median rose from 1,042 to 1,045.

To [compare two compilers](../../tests/compiler/coda/spirv/rows.c), start
with the [host setup](../../lyren/std/shader/teams.md#prepare-the-shaders).
Set `before` to the trusted executable from before the scan change.
Use the same Wire module for both compilers.

```bash
cc -std=c11 -O2 -Wall -Wextra -Werror $(pkg-config --cflags vulkan) \
  tests/compiler/coda/spirv/rows.c $(pkg-config --libs vulkan) -o "$D/rows"
for dims in '512 2048' '513 2044' '4096 1' '8191 128' '8191 2' '8192 2' '8193 2' '10239 2' '349525 3' '1048576 1'; do
  { echo "DP scan $dims 1 sum"; cat "$D/ops.cw"; } > "$D/request"
  "$before" < "$D/request" > "$D/old.rows"
  "$D/compile_spirv" < "$D/request" > "$D/new.rows"
  for file in old new; do
    tail -c +65 "$D/$file.rows" | spirv-val --target-env vulkan1.1 -
  done
  "$D/rows" "$D/old.rows" "$D/new.rows"
done > "$D/scans.csv"
```

After six warmups the CSV gives width, rows, round and two durations in
nanoseconds (old, new). The 32 pairs alternate order, including copies
and queue completion. Each round changes every row and checks every
prefix and both input copies. On one M2 Max via MoltenVK, the median
for 1,048,576 × 1 went from 14,046 to 2,087 µs. SwiftShader went from
43,321 to 3,754.5 µs. Those figures predate the carry change.

To isolate the carry change, compare with the preceding wide scan and
include `8191 128`. In a separate 32-pair run, 1,048,576 × 1 took
3,946.5 → 3,519.5 µs on M2 Max and 3,634.5 → 3,422.5 µs on SwiftShader.
At 8,191 × 128 the four stages gave 1,195 → 1,153.5 µs on M2 Max and
6,831 → 4,750 µs on SwiftShader. At 349,525 × 3 the M2 Max medians
were close at 2,497 and 2,470.5 µs.

To isolate the grouped tail checks, use the preceding six-stage scan
and include `8224 2`, `12305 2` and `1048575 1`. In 32 pairs the median
for 349,525 × 3 went from 2,684 to 2,442 µs on M2 Max and 2,090.5 to
1,763.5 µs on SwiftShader. For 1,048,575 × 1 the M2 Max took 3,635.5
then 3,719.5 µs while SwiftShader went from 5,037.5 to 3,525.5 µs.
The tail change alone leaves rows divisible by 2,048 untouched.

### Four scan groups

For `DP scan` with one or two rows of at least 16,384 words each,
launch four groups in total. A row uses g = 4/r groups. Let C be
its length in 2,048-word chunks, rounded up. Group j within a row
owns chunks from ⌊jC/g⌋ up to but excluding ⌊(j+1)C/g⌋. Clip the
last chunk to the row. Rounding each range length up independently
can put the fourth group past the end of a nine-chunk row.

Each group sums all earlier chunks of its row to initialize its carry.
Every earlier chunk is complete. Lanes read 16 words at stride 64 in
each half chunk, then combine their totals with a six-stage tree.
The reduction uses the right tile last. The scan writes the left tile
and reaches a barrier before reusing the right one. Groups share only
read-only input and write disjoint intervals. No group waits for another.

This trades extra reads for shorter scan chains. Keep one group per row
for three or more wide rows. In a pilot with four groups per row on
SwiftShader, 131,073 × 7 took 1,253.5 µs against 962.5 µs with one.

Use [the comparison above](#wide-integer-scans) with a compiler from
before the split and include `16385 1`, `16384 2`, `524287 2` and
`349525 3`. In 32 alternating pairs at 1,048,576 × 1 the M2 Max median
went from 1,946.5 to 1,657 µs and SwiftShader from 3,432 to 2,064 µs.
At 524,287 × 2 the M2 Max went from 2,388.5 to 2,019 µs. SwiftShader
went from 2,160 to 2,530.5 µs despite a small win in 17 of 32 pairs.

### Subgroup sums and device search

`KP subgroup 129 2 1 sum` uses the same per-lane serial fold as `sum`.
All 64 lanes, including zero-padded lanes, reach both barriers. Lane zero
clears a shared accumulator before the first one. Each subgroup uses
`OpGroupNonUniformIAdd` with Reduce, then `OpGroupNonUniformElect` selects
one writer of that sum. Writers use relaxed `OpAtomicIAdd` at workgroup
scope. The second barrier makes the completed sum visible before lane
zero writes it. Both barriers have AcquireRelease and WorkgroupMemory.
The number of subgroups and the size of a partial subgroup do not enter
the calculation. Addition modulo 2³² permits any grouping.

The shader declares GroupNonUniform and GroupNonUniformArithmetic.
For `DP subgroup` the host checks [compute support and feature flags](https://docs.vulkan.org/refpages/latest/refpages/source/VkPhysicalDeviceSubgroupProperties.html)
before creating a pipeline. Use `DP tune` to include the portable tree
on devices without subgroup arithmetic. `AP` explains either plan.

`DP tune` emits four ASCII bytes `LGA1` in place of the LGP2 magic.
The other 15 little-endian u32 fields describe a single row reduction
with width 64, height r, depth 1 and one job. Binding 0 has n × r readable
words and binding 1 has r writable words. Limit r to 16,384 and n × r to
1,048,576 to fit the [host](../../lyren/std/shader/teams.md#tuning-row-sums).
Two complete SPIR-V 1.3 modules follow in order, the standalone tree
and subgroup shaders. Each has its own header, ID space and one function.
Walk instruction lengths past each five-word header through its
`OpFunctionEnd`. There is no padding or trailer. The host accepts at most
8,192 words across the pair. It checks the framing.
Validate both modules before using a trusted bundle.

Integer trees use a u32 `OpSpecConstant` (ID 0, default n) for width when
n ≥ 65,536 or when n ≥ 32,768 and r ≤ 4. Only the tuning host overrides it
for [two passes](../../lyren/std/shader/teams.md#split-wide-rows), each with a full tree.

Integer `sum` and `subgroup` batch 512 words from n ≥ 8,192. For `sum`
with 4,096 ≤ n < 8,192, at most 64 rows and n mod 64 ≠ 0, batch 256.
Each lane adds every 64th word. Substitute zero for missing terms.
For a tree with 1–128 words left, handle them first to save checks
in full batches. Allow up to 384 when n ≥ 131,072 and r ≥ 2. Round
the live width down to a batch boundary. For n = 131,073 the second
pass must read only 65 partials. Wrapping addition permits reordering.
Native floats keep their loop. See [folds](#automatic-folds) and
[countdowns](#countdown-batches).

Compare 32 alternating pairs including copies and completion. With
`rows --sum` as for [short rows](#short-rows), at 4,225 × 8 the median
fell from 261 to 228 µs on M2 Max via MoltenVK and 98 to 89.5 µs on
SwiftShader. At 7,937 × 8 the M2 Max median rose from 247.5 to 251.5 µs.
In the [split replay](../../lyren/std/shader/teams.md#split-wide-rows)
at 349,525 × 3, M2 Max batching took 2,993 → 1,087.5 µs. Handling the
tail first took 771 → 545 µs in another run. Splitting was faster still.

For a subgroup sum with n ≥ 8,192, find the length of the last batch
as 1 + ((n − 1) mod 512). Every earlier batch is full. Each complete
stripe of 64 words in that last batch can therefore skip its bounds
comparison and both selects in every batch. At 8,257 words the last
batch has 65 words. All lanes read the first stripe directly. Only lane
zero may read the second stripe, and no lane may read the other six.
At 8,192 words all eight stripes are complete. A tree can run with an
overridden width, so its default length alone cannot justify these reads.

Compare `DP subgroup` with `rows --sum` as for [short rows](#short-rows),
using a compiler at `b9e4db814c` for the control. For the cached choice,
use [`DP tune` with `rows --tuned`](../../lyren/std/shader/teams.md#split-wide-rows).
At 1,048,576 × 1 on SwiftShader, the subgroup median of 32 alternating
pairs fell from 1,069 to 913 µs. The cached choice used subgroups and
fell from 999 to 845 µs. At 16,384 × 64 the cached choice switched to
the tree and rose from 398.5 to 406.5 µs. On M2 Max via MoltenVK the
million-word subgroup median barely changed (1,688 to 1,686 µs).
Both tuned bundles chose the same two-pass tree there.

For the partial batches use `794547fcaf` as the control. At 1,048,575 × 1
on SwiftShader the subgroup median fell from 1,069 to 949.5 µs and the
cached median from 1,116 to 1,019 µs. Reversing the sweep gave 1,187.5
to 1,103 µs and 997.5 to 887.5 µs. On M2 Max the subgroup median rose
from 1,463 to 1,520.5 µs in the first sweep and fell from 1,708.5 to
1,701 µs in reverse. Both tuned searches kept the split tree.

### Matrix schedules

`AP` reports the schedule for `DP`. Use the launch dimensions in the
returned record. A standalone shader (`KP` or `KF`) always uses the
original 8 × 8 mapping, as does a native float dispatch.

| Schedule | Width × height | Output per workgroup |
| --- | --- | --- |
| `matrix-8x8` | 64⌈n/8⌉ × ⌈m/8⌉ | 8 rows × 8 columns |
| `matrix-16x16` | 64⌈n/16⌉ × ⌈m/16⌉ | 16 rows × 16 columns |
| `matrix-dot` for vectors | 64 × (m × n) | one scalar |
| `matrix-dot` for other products | 64n × m | one scalar |
| `matrix-1x64` | n × m | 64 adjacent columns |
| `matrix-64x1` | m × n | 64 adjacent rows |
| `matrix-2x32`, `matrix-4x16`, `matrix-16x4`, `matrix-32x2` | 64⌈n/w⌉ × ⌈m/h⌉ | h rows × w columns |

For integer products with 257 ≤ k < 2,048, assign a group to each
scalar when the output contains at most ⌊k/64⌋ words. At k ≥ 2,048
the limit is 64 words. For a single row or column with k ≥ 1,024
allow up to 65,535 words. Lane i accumulates terms i, i + 64 and
so on. Guard both operands at the tail. Combine the 64 partials with
the [integer tree](#row-schedules) and let lane zero store the result.
Each group waits at six barriers regardless of k.

When k ≥ 8,192 and k is not a multiple of 64, the loop processes
512 terms at a time. Every lane reads eight pairs in bounds, spaced
64 terms apart. Emit the remaining complete rounds directly, then
guard both loads in the final partial round. Each lane keeps the
same order of additions. Shorter or aligned products keep the compact
loop with one term per lane and iteration.

A vector uses the group row as the only free output index. Longer
vectors would exceed the height limit and keep the square schedule.
For a matrix the group row selects the left row and the group column
selects the right column. Each group rereads both inputs independently,
so keep shared tiles for larger matrices.

For other integer results with at most four rows or columns, compare the
workgroup counts after rounding up each dimension. Switch to a strip
along the longer axis only if it halves the number of groups or better.
Keep the square tile for k above 256, and for strided reads across
several output columns when k exceeds 8. Strips accumulate one output
per lane without barriers. Inline up to four terms and loop over longer
products. From k = 64, guard the entire strip lane before either load.
Accumulate four terms per iteration, then emit the last zero to three
terms directly. At 1 × 256 × 4,096, 32 alternating pairs including copies
took 486 → 436.5 µs on M2 Max and 771 → 656.5 µs on SwiftShader.

For a short axis of two to four outputs and k up to eight, also
compare a [rectangular tile](../graph/tiles.lyr) of 64 lanes. Split the
lane into row and column by division and remainder with the tile width.
Guard both coordinates before every memory access. Require fewer groups
than strips and at least a third fewer groups than squares. If a strip
already beats the square, the rectangle must save at least a quarter
of its groups. This avoids switching for just one fewer partial group
on a very long axis. The launch record and shader use [one shape](plan.lyr).

For calibration, compare both layouts on the same matrices using the
[timing procedure above](#row-schedules) with 10 rounds of 8 submissions.
On Apple M4 Max, `DP matmul 1 1 262144 times` took 512 → 162 µs and
`DP matmul 65536 8 4 times` took 221 → 172 µs. Forcing a strip on
`65536 16 4` instead took 199 → 226 µs and on `256 256 256` took
410 → 692 µs. Both keep the square schedule. The choice is a static
heuristic. Check other devices before changing it.

### Shallow integer products

When both output axes exceed four, consider a strip for k ≤ 4 and at
least 262,144 output words. The lane can expand the entire dot product
without shared tiles or barriers. Use adjacent columns (`matrix-1x64`)
when n > 8 and the launch height m fits 65,535. For n ≤ 8 use adjacent
rows (`matrix-64x1`). Keep the 8 × 8 square if the strip needs more
workgroups after rounding, or if either limit fails. Shorter outputs can
lose even when the group counts tie. On one M2 Max, a forced row strip
for 257 × 4 × 63 took 199.5 µs against 193 µs for the square over 96 pairs.

### Dense integer products

The [scheduler](schedule.lyr) uses 16 × 16 tiles for m and n at least
128, m × n ≥ 65,536 and k ≥ 64. Native floats keep their original order
of operations. For each inner index two left and two right words supply
four wrapping products, accumulated in a vector. Loop over complete
batches of four indices, then emit the remaining k mod 4 outer products.
Both left rows retain stride k. Lanes need no shared storage or barriers.

When both output axes divide evenly into tiles, lane 8i + j owns columns
2j and 2j + 1 in rows i and i + 8. Otherwise the same lane starts at row
2i and column 2j and covers a 2 × 2 square. Skip the lane before loading
either input if its starting row or column lies outside the matrix.

On an odd axis, a pair starting at the final coordinate reads the last
two coordinates and writes only the second. For a 257 × 259 output,
the bottom right lane reads rows 255 and 256 and columns 257 and 258.
It stores only (256, 258). The adjacent lanes own the other three cells.
This keeps the four-product loop unchanged and every input read in bounds.

The lower limit leaves at least 256 groups with the four-index loop.
In the [replay](#replay-integer-products), at 256 × 512 × 512 the
median fell from 541 to 457 µs on M2 Max via MoltenVK and from
31,352 to 5,654.5 µs on SwiftShader. At the limit, 128 × 65 × 512
took 228 to 220 µs and 4,523.5 to 627 µs, respectively. Forcing the
same schedule below the limit at 128 × 512 × 256 raised the M2 Max
median from 323 to 336 µs. That shape keeps the 8 × 8 square.

At 513 × 511 × 513, comparing the previous square dispatch at
`c56f858756` with the guarded tile using `matrix --dispatch` gave
886 to 764 µs on M2 Max and 66,020.5 to 11,034 µs on SwiftShader.
All 32 pairs on each device favored the guarded tile.

### Replay integer products

Compare the dispatch with the standalone square on the same Vulkan
device. Start in the Bash session from [the host guide](../../lyren/std/shader/teams.md#prepare-the-shaders).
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

## Recognizing a loop

`AP auto n 1 1 name` checks a permitted export and reports the schedule
that `KP` or `DP` would emit. For [Lyren source](../../lyren/std/shader/teams.md#offload-an-ordinary-loop)
use `let {pub} name := gpu.offload f` and the `V` output of `next_coda`.
An ordinary library or program never opts in.

For hand-written Coda, insert one ASCII `kernel name\n` per permitted
export between the request and the unmodified Wire module. For example,
send `DP auto 129 1 1 sum\nkernel sum\n` then the assembled sum module.
The reader accepts up to 4096 entries. It requires exactly one match
for the selected name. Missing permission gives `unsupported missing kernel`
even for analysis. Duplicate matches give `unsupported kernel entry`.
These lines express the caller's intent. The compiler still checks
dependence, and the caller must trust the module.

`TP auto n 1 1 name` packages a seeded countdown for
[typed dispatch](../../lyren/std/next/gpu.md). Other schedules are refused.
The first twelve bytes are ASCII `LGT1`, the one-based line number of
the selected descriptor and the iteration count n, both little-endian
u32. The rest is the corresponding `DP` output, a 64-byte LGP2 record
and the shader. The launch width is 64 even when n differs.

The first argument is specialized to n.
[Detection](offload.lyr) traces SSA definitions, checks the
entry, test, exit and backedge, and limits the body to total i32 expressions
from the point subset and the accesses below. Examples are in
[gpu_auto.coda](../../tests/compiler/coda/graph/modules/gpu_auto.coda)
and [sum.coda](../examples/sum.coda).

| Schedule | Recognized iteration | Inputs → output in words | Launch width |
| --- | --- | --- | --- |
| `auto-map4` | ascending prefix update | n → n | ⌈n/4⌉ |
| `auto-fold` | ascending prefix sum of terms | n → 1 | 64 |
| `auto-closed` | polynomial countdown with optional seed | 0 or 1 → 1 | 64 |
| `auto-countdown` | descending sum of terms | none → 1 | 64 |
| `auto-countdown` | self tail call with a seed | 1 → 1 | 64 |

The four-block ascending loop starts at zero, uses unsigned `i < n` and
increments by one. It reads once at byte address `4*i`. An update stores
once to the same address after the load. A fold carries a zero-initialized
sum and does not store. The prefix must fit the declared memory. The bound
on n prevents address wrap, so two distinct iterations cannot touch the
same word. Supply the **live memory prefix** after initialization as input.
For an update, replace just that prefix with the result. The shader does
not instantiate the module's memory or replay its data segments.

A countdown starts at n and exits on zero. A self tail call takes a
seed. A loop has an initial sum of zero or a seed from its second input.
For a [polynomial sum](../graph/reduction.md#polynomial-sums) through
degree five, the compiler evaluates the contribution at n. Only lane
zero reads the optional seed and writes the result. This schedule needs
no workgroup storage, loop or barrier. It keeps the dispatch and bindings.

Other countdowns can use a tree reduction for a unary loop with zero
initial sum or a seeded tail call. Each step subtracts one and adds a
term of the current count. When checking that term, the compiler leaves
the accumulator unbound so a second use refuses offload. Addition modulo
2³² permits regrouping the contributions and adding the seed once.

Unknown control flow, potential traps, shifted stores, other effects and
native float recurrences are refused. There is no implicit device choice,
cost model or CPU fallback. The schedule alone makes no speed guarantee.

### Countdown batches

For n ≥ 8,192 with a partial 64-lane stripe and a verified body of at
most 96 bytes before the terminator, start with the lowest n % 512
counts. Each lane adds terms 64 apart in that remainder. Mask the
whole term for absent counts. A missing count can wrap below zero,
and even the term at zero may be nonzero. The remaining loop adds
eight terms per lane, starting at n and stopping above the remainder.
The seed still enters once after the tree. Complete stripes, smaller
inputs and larger bodies keep the original loop.

Use the [row replay setup](#wide-integer-scans) and an earlier compiler
in `before`. Compare typed records for [sixth powers](../../tests/compiler/coda/graph/modules/higher.coda).
The timer covers opening and checking the record, submitting work and
flushing the reply to a temporary file. It excludes starting a process.
The replay varies the seed and checks each reply against a scalar loop.

```bash
"$D/coda_asm" < tests/compiler/coda/graph/modules/higher.coda > "$D/higher.cw"
for n in 8191 8192 8193 8641 8703 16383 131073 349525 1048575 1048576; do
  { echo "TP auto $n 1 1 sixth"; echo 'kernel sixth'; cat "$D/higher.cw"; } > "$D/in"
  "$before" < "$D/in" > "$D/old.tp"
  "$D/compile_spirv" < "$D/in" > "$D/new.tp"
  "$D/rows" --sixth "$D/old.tp" "$D/new.tp"
done > "$D/sixth.csv"
```

In 32 alternating pairs on one M2 Max via MoltenVK, the median at
1,048,575 fell from 941 to 188 µs. On SwiftShader it fell from 1,991
to 333.5 µs. Both won all 32 pairs at that size. Small changes were
noisier. At 8,641 the M2 Max won 21 pairs but the separate medians
rose from 257 to 406 µs. At 1,048,576 the records were identical.

### Automatic folds

For at least 8,192 inputs, a fold batches eight contributions per lane
when its verified loop body occupies at most 96 bytes before the terminator.
This compiler limit caps code growth. Longer expressions keep the
single-term path. Each lane visits positions 64 apart with a separate
index and input for every term. Mask the whole contribution at each
missing position. For example, `input[i] + i` can still contribute i if
only the load returns zero.

If 1 through 384 words remain after the complete 512-word batches,
evaluate those words first with their original indices. Use their sum
as the initial carry. The loop over complete batches then needs no
bounds checks. Keep the original loop for a longer tail. Duplicating
seven or eight stripes can outweigh the saved work. At 524,287 words
an eight-stripe trial lost all 32 pairs on one M2 Max.

Use the [scan comparison](#wide-integer-scans) setup and an earlier
compiler in `before`. The `--indexed` check expects the single row of
[indexed_fold.coda](../../tests/compiler/coda/graph/modules/indexed_fold.coda).
It computes the wrapping sum independently after every input change.

```bash
"$D/coda_asm" < tests/compiler/coda/graph/modules/indexed_fold.coda > "$D/index.cw"
for n in 8191 8192 8193 8576 8577 8703 16383 65536 131073 262145 349525 524287 \
         524288 1048065 1048575 1048576; do
  { echo "DP auto $n 1 1 indexed"; echo 'kernel indexed'; cat "$D/index.cw"; } > "$D/in"
  "$before" < "$D/in" > "$D/old.rows"
  "$D/compile_spirv" < "$D/in" > "$D/new.rows"
  "$D/rows" --indexed "$D/old.rows" "$D/new.rows"
done > "$D/indexed.csv"
```

In the initial comparison against the single-term loop, the median
of 32 alternating pairs including copies and completion at 1,048,575
words went from 8,225.5 to 2,630 µs on an M2 Max via MoltenVK
and from 2,290 to 1,242.5 µs on SwiftShader. At 1,048,576 it
went from 3,163.5 to 2,592.5 µs and from 2,233.5 to 1,222 µs respectively.
The M2 Max medians at 8,193 were close at 299 and 296.5 µs.

Against the eight-term loop with checks, taking the tail first at
349,525 words took the M2 Max median from 2,125.5 to 1,267.5 µs and
SwiftShader from 412 to 391 µs. At 1,048,065 words the medians fell
from 8,124.5 to 2,068.5 µs and from 1,169.5 to 1,109.5 µs. At 8,193
SwiftShader went from 45.5 to 46.5 µs. The records at 524,287 and
1,048,575 words were unchanged.
