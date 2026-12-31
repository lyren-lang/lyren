# Replay row schedules

Compare the [short row schedules](teams.md#short-rows) using two
trusted compilers and one device. The first dispatch supplies the
logical row count. Put the group-per-row schedule first.

Build [rows.c](../../tests/compiler/coda/spirv/rows.c) as in
[the scan comparison](teams.md#wide-integer-scans). Set `before` to a trusted
compiler at `459e61e90904`. Only the launch dimensions may differ.

```bash
for op in sum scan; do
  flags=()
  if [[ $op == sum ]]; then flags=(--sum); fi
  for dims in '16 64' '16 65' '8 8191' '16 65535' '17 61680' '24 1025' \
      '32 32768' '65 512' '65 16131' '127 8256' '128 8192'; do
    [[ $op == scan && ${dims% *} -gt 24 ]] && continue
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

With `8595f21b5b` as the control, 32 × 32,768 took 706 to 563 µs
on M2 Max and 87,561 to 480.5 µs on SwiftShader. The M2 Max favored
the loop in only 16 of 32 pairs, but the medians for both
[launch positions](../../lyren/std/shader/teams.md#check-the-effect-of-launch-order)
improved. At 63 × 16,384 the M2 Max median rose from 653.5 to
694.5 µs. Reversing the initial order gave 763 to 715 µs.

Compared with `c63e3ca416`, 65 × 512 sums took 218 to 207.5 µs on
M2 Max and 1,563.5 to 82 µs on SwiftShader. At 65 × 16,131 the medians
were 621.5 to 579.5 µs and 45,090.5 to 424 µs. At 127 × 8,256 the
M2 Max took 594.5 to 689.5 µs. The first and second launch medians
each improved slightly. Reversing both shape and initial launch order
gave 631.5 to 593 µs there, but 582.5 to 596 µs at 128 × 8,192.

Comparing scans against `39894722a1`, 17 × 61,680 took 1,350.5 to
1,248 µs on M2 Max and 173,850 to 949 µs on SwiftShader. At 24 × 1,025
the medians were 241 to 230.5 µs and 3,060.5 to 85.5 µs. Some gains
were small or absent. At 23 × 8,192 the M2 Max took 328 to 331.5 µs.

## Four lanes per row

Repeat the scan comparison with `before` built at `3033becd40`.
Use these shapes to cover the original limits, all four
remainders, partial groups and unchanged neighboring grids.

```bash
for dims in '24 512' '25 511' '25 512' '26 513' '31 33825' '32 32768' \
    '47 22310' '63 16644' '64 513' '64 16384' '65 512'; do
  { echo "DP scan $dims 1 sum"; cat "$D/ops.cw"; } > "$D/scan.in"
  "$before" < "$D/scan.in" > "$D/old.rows"
  "$D/compile_spirv" < "$D/scan.in" > "$D/new.rows"
  "$D/rows" "$D/old.rows" "$D/new.rows"
done
```

At 32 × 32,768 the M2 Max median fell from 1,137 to 978.5 µs and
SwiftShader from 94,004 to 6,171 µs. At 63 × 16,644 M2 Max went
from 1,020 to 1,046 µs and SwiftShader from 49,716.5 to 3,639 µs.
Reversing both the shape order and the first shader to launch
gave 1,132.5 to 986 µs and 1,089.5 to 1,105.5 µs respectively
for those two shapes on M2 Max. Each measurement includes transfers
and completion. The replay checks every prefix against the CPU.

To isolate scans of 65–96 words, use the same loop with `before`
built at `32b0acdb61` and these dimensions. A lane now keeps up to
24 local prefixes before adding the carry.

```text
65 511
65 512
65 513
66 512
67 513
68 512
71 14768
95 513
96 512
97 512
127 8256
```

At 96 × 512 the M2 Max median fell from 357 to 317 µs and SwiftShader
from 3,243.5 to 437 µs. At 95 × 513 M2 Max rose from 265 to 281.5 µs
while SwiftShader fell from 2,772.5 to 392.5 µs. At 71 × 14,768 M2 Max
also rose, from 1,363 to 1,461.5 µs. Extending the range to 127 × 8,256
in a pilot raised M2 Max from 1,217.5 to 1,349.5 µs
and from 1,245.5 to 1,413 µs with shape and launch order reversed.
This wider case keeps the group per row.

For sums, use `41673c0cc0` as the control. Compare the same grids
just outside the cutoffs and check partial groups and all remainders.

```bash
for dims in '129 511' '129 512' '129 513' '130 512' '131 513' '132 513' \
    '129 8128' '256 512' '511 2052' '512 512' '512 2048' '513 2044'; do
  { echo "DP sum $dims 1 sum"; cat "$D/ops.cw"; } > "$D/sum.in"
  "$before" < "$D/sum.in" > "$D/old.rows"
  "$D/compile_spirv" < "$D/sum.in" > "$D/new.rows"
  "$D/rows" --sum "$D/old.rows" "$D/new.rows"
done
```

At 256 × 512 the M2 Max median fell from 239.5 to 211.5 µs and
SwiftShader from 1,748 to 180 µs. Reversing the order of shapes gave
241.5 to 212 µs and 2,000 to 272.5 µs respectively. Larger batches
were mixed on M2 Max. At 512 × 2,048 the median rose from 574 to
585.5 µs on M2 Max and fell from 6,764.5 to 828 µs on SwiftShader.
Each replay checks every row against a wrapping scalar sum.

### Whole batches for four lanes

Compare `DP sum` with a control compiler at `7ca136a1d3`. Build the
current `rows` host. The first file supplies the logical row count.
At 768 × 597 the control launches 597 groups. Four lanes per row
need 38 groups. Each lane takes 24 batches of eight inputs. Only
five rows in the last group are live. The other lanes still reach
the barrier.

```bash
for ((n = 544; n <= 1024; n += 32)); do
  limit=$((524288 / n))
  for r in $((512 + (n / 32) % 16)) $(((512 + limit) / 2)) "$limit"; do
    if ((r <= limit)); then echo "$n $r"; fi
  done
done | uniq > "$D/batches"
while read -r n r; do
  { echo "DP sum $n $r 1 sum"; cat "$D/ops.cw"; } > "$D/in"
  "$before" < "$D/in" > "$D/old.rows"
  "$D/compile_spirv" < "$D/in" > "$D/new.rows"
  "$D/rows" --sum "$D/old.rows" "$D/new.rows"
done < "$D/batches" > "$D/batches.csv"
```

For the reverse sweep, reverse the lines of `batches` and use
`j ^ (round & 1) ^ 1` for the launch order in `compare_rows`. Keep
the file arguments in order. Each run checks every wrapping sum
and the unchanged inputs over six warmups and 32 alternating pairs.

On M2 Max via MoltenVK, 35 of 46 medians fell forward and 37 in
reverse. At 768 × 597 the median in µs went from 282.5 to 268 and
from 283 to 267. At 768 × 520 it rose from 322.5 to 326.5 forward.
On SwiftShader all 46 medians fell in each sweep. The median of the
per-shape ratios of old to new medians was 6.94 and 6.80 there,
compared with 1.02 and 1.03 on the M2 Max.

A pilot used the same grid at `r = 786432 / n` for these 16 widths.
On M2 Max no median fell forward and five fell in reverse. Keep one
group per row above the input limit and for widths above 512 with an
incomplete batch.

### Fewer sum rows

Compare against `99b173991c`. At 159 × 129 the old dispatch used
129 groups. Now nine groups suffice. Each lane sums 39 words and
the first lane adds the last three. Only one row is live in group
eight. For 96–127 rows see [six groups](short_sums.md#six-groups).

Use the loop and reverse sweep above with this list. The first
36 shapes have whole batches. The next 93 cover all nonzero
remainders modulo 32 at three widths each.

```bash
{
  for ((n = 160; n <= 512; n += 32)); do
    for r in 129 293 479; do echo "$n $((r + n / 32 % 16))"; done
  done
  for ((i = 1; i <= 31; ++i)); do
    for base in 128 288 480; do
      echo "$((base + i)) $((128 + (base + 13 * i) % 384))"
    done
  done
} > "$D/batches"
```

All 129 medians fell in each direction on the M2 Max via MoltenVK
and on SwiftShader. The median ratio of old to new medians was 1.06
and 1.07 on M2 Max, 7.11 and 7.33 on SwiftShader. At 288 × 302 the
M2 Max median fell from 223 to 207 µs and from 204.5 to 191 µs in
reverse. Both launch positions improved on 128 shapes per sweep.
Individual runs varied. A pilot at 302 × 214 rose from 479 to 486.5 µs
forward and fell from 222.5 to 213 µs in reverse. For 544–1,024 words at
the same three row counts per width, only 31 of 48 improved in both
positions forward and 26 in reverse on M2 Max. See the [narrower
range](short_sums.md#aligned-sums).

## Wide native float sums

Continue with the same trusted tools as above. Build `before` from
`9f7157980e` and rebuild [rows.c](../../tests/compiler/coda/spirv/rows.c)
with the new `--f32` option. Compare two DF records on the same device.

```bash
for dims in '8191 1' '8192 1' '8193 1' '8319 2' '16383 1' '131073 2' \
            '349525 3' '1048575 1' '1048576 1'; do
  { echo "DF sum $dims 1 real_sum"; cat "$D/ops.cw"; } > "$D/sum.in"
  "$before" < "$D/sum.in" > "$D/old.rows"
  "$D/compile_spirv" < "$D/sum.in" > "$D/new.rows"
  "$D/rows" --f32 "$D/old.rows" "$D/new.rows"
done
```

The replay checks both inputs and sums on every call. Inputs start at
integers from zero through seven. Each round increments one input per
row, so the largest possible total is 7 × 1,048,576 + 38. Every partial
sum fits exactly in binary32. The reference adds integers and compares
the result bits. This test alone cannot detect a change in addition order.

After six warmups, the median of 32 alternating pairs at 349,525 × 3
fell from 2,681.5 to 745 µs on M2 Max via MoltenVK and from 903.5 to
489 µs on SwiftShader. Timings include copies and queue completion.
Reversing the shape and argument order gave 2,667 to 742.5 µs and
1,626.5 to 769 µs respectively. At 8,319 × 2 on M2 Max the median
rose from 251 to 260 µs, then fell from 216.5 to 206 µs in reverse.
At 1,048,576 × 1 both compilers emit the same shader.

## Single-chunk scans

Use the [scan comparison](teams.md#wide-integer-scans) with `before` built
from `d3e0ee3f53`. The 64 lanes scan their local totals in four stages.
At 511 words the old loop synchronized 32 times. The new shader needs
four barriers. At 512 words both use four, but the new shader also skips
the loop header and carry reads.

```bash
for dims in '128 512' '129 512' '193 5433' '256 4096' '257 512' '384 2730' \
            '511 512' '511 2052' '512 2048' '513 512'; do
  { echo "DP scan $dims 1 sum"; cat "$D/ops.cw"; } > "$D/scan.in"
  "$before" < "$D/scan.in" > "$D/old.rows"
  "$D/compile_spirv" < "$D/scan.in" > "$D/new.rows"
  "$D/rows" "$D/old.rows" "$D/new.rows"
done
```

After six warmups the median of 32 alternating pairs at 511 × 512 fell
from 345.5 to 332.5 µs on M2 Max via MoltenVK and from 2,943 to 1,793 µs
on SwiftShader. Reversing both shapes and arguments gave 322.5 to 310.5
and 2,905.5 to 1,772.5 µs respectively. The replay checks every prefix
against a wrapping scalar sum and includes transfers and completion.

At 512 × 2,048 the M2 Max median rose from 984 to 991.5 µs while
SwiftShader fell from 7,538.5 to 6,815 µs. On M2 Max a repeat at this
shape gave 911.5 to 912 µs. At 193 × 5,433 the reverse run regressed
from 1,418 to 1,596.5 µs but a reverse repeat went from 983 to 955.5 µs.

To isolate scans with two words per lane, repeat the loop with `before`
from `0fb191f41e` and the shapes below. At 65–96 words and 512 or more
rows, `DP` still packs several rows into a group. Use `1738de3f79` as
the second compiler so that 96 × 511 and 128 × 512 still use one group
per row. See [even runs](short_sums.md#even-runs) for the newer schedule.

```text
65 2
65 511
66 511
96 511
97 512
98 10699
127 512
128 512
128 8192
```

At 128 × 512, M2 Max via MoltenVK went from 222.5 to 218 µs and
SwiftShader from 2,233 to 1,777 µs. Reversing both orders gave
227.5 to 223.5 and 2,031 to 1,696.5 µs respectively. At 98 × 10,699
the M2 Max median rose from 1,118.5 to 1,122.5 µs forward and from
1,028 to 1,028.5 µs in reverse.

## Integer sum comparisons

Use the [row replay setup](teams.md#wide-integer-scans). Compare 32
alternating pairs including copies and completion. With `rows --sum`
at 4,225 × 8 the median fell from 261 to 228 µs on M2 Max via MoltenVK
and from 98 to 89.5 µs on SwiftShader. At 7,937 × 8 the M2 Max median
rose from 247.5 to 251.5 µs.
In the [split replay](../../lyren/std/shader/teams.md#split-wide-rows)
at 349,525 × 3, M2 Max batching took 2,993 → 1,087.5 µs. Handling the
tail first took 771 → 545 µs in another run. Splitting was faster still.

Compare `DP sum` against `647c1cd4c0` with `rows --sum`. At 8,192 × 32
the tree shrank from 3,408 to 2,864 bytes. SwiftShader took 246 to
234 µs and M2 Max took 249 to 254 µs. At 65,535 × 5 the respective
medians fell from 165.5 to 158.5 µs and from 301 to 297.5 µs.
The M2 Max result reversed to 370.5 and 374.5 µs in a second sweep.

Compare `DP subgroup` with `rows --sum`, using a compiler at
`b9e4db814c` for the control. For the cached choice,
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

## Subgroup tails

Use the [row replay setup](teams.md#wide-integer-scans) with `before`
from `cb305b57b7`. The tail loop reads up to 64 words per turn with
padding. The main loop then reads eight complete stripes per turn.
Both loops feed the same subgroup reduction. For 349,525 words the
tail has 341 words. Its six turns leave 682 full batches.

```bash
for dims in '8192 1' '8193 1' '8320 2' '8321 2' '131073 1' '131456 1' \
            '131457 1' '349525 3' '524289 1' '1048575 1'; do
  for op in subgroup tune; do
    flag=--sum
    if [[ $op == tune ]]; then flag=--tuned; fi
    { echo "DP $op $dims 1 sum"; cat "$D/ops.cw"; } > "$D/sum.in"
    "$before" < "$D/sum.in" > "$D/old.rows"
    "$D/compile_spirv" < "$D/sum.in" > "$D/new.rows"
    "$D/rows" "$flag" "$D/old.rows" "$D/new.rows"
  done
done
```

With six warmups and 32 alternating pairs including transfers and
completion, the median direct subgroup time at 524,289 × 1 fell from
1,703 to 1,000 µs on M2 Max via MoltenVK and from 620 to 563.5 µs on
SwiftShader. With shape and argument order reversed the medians went
from 1,710 to 1,007.5 and from 588.5 to 535.5 µs respectively. At
1,048,065 × 1 SwiftShader rose from 1,389.5 to 1,408.5 µs forward and
fell from 1,294 to 1,168.5 µs in reverse.

The cached choice can differ. At 349,525 × 3 the direct M2 Max median
fell from 1,357 to 979.5 µs. Both bundles chose the unchanged split tree
at this shape. Their medians were 551.5 and 512.5 µs forward and 525 µs
each in reverse. Read the selected path on stderr before attributing a
change in tuned timings to a particular shader.

### Medium subgroup sums

Use the [subgroup replay](#subgroup-tails) with a control at
`a8a3fbb934`. For `subgroup`, pair each width below with 2, 13 and 63
rows in that order. Reverse both lists and swap the files for the
second sweep.

```text
4103 4159 4161 4223 4287 4289 4379 4479 4481 4547 5055 5421 6273 6883 7511 7999 8177
```

At 8,177 words the first 15 batches are full. In the last batch each
lane reads seven words and the first 49 lanes read an eighth. The
subgroup reduction and the two barriers stay the same.

With 32 alternating pairs per shape, 48 of 51 direct medians fell
on M2 Max via MoltenVK in each order. On SwiftShader 51 fell forward
and 50 in reverse. At 8,177 × 63 the medians in µs went from 307 to
290.5 and 303 to 289 on M2 Max, and from 521.5 to 413.5 and 623.5 to
521 on SwiftShader. At 4,161 × 2 the M2 Max median rose from 510.5
to 664.5 forward and fell from 214 to 205.5 in reverse.

For `tune`, compare 8,191 × 64. On M2 Max both orders switched from
the subgroup to the unchanged tree. The cached medians went from
269.5 to 265 and 270 to 268 µs. The second comparison favored the
new bundle in only 14 of 32 pairs.

For 2,048–4,095 words, repeat with a control at `e61dd4f795` and
these widths. For `tune` use only 2 and 63 rows.

```text
2055 2175 2197 2399 2497 2571 2687 2825 2999 3069
3079 3135 3221 3415 3555 3585 3771 3871 4009 4089
```

Of 60 direct comparisons, 56 medians fell on M2 Max and 54 in reverse.
On SwiftShader 60 and 58 fell. At 4,089 × 63 the M2 Max medians in µs
went from 241 to 235.5 and 245 to 238.5. SwiftShader went from 375 to
341.5 and 338 to 305. At 2,055 × 63 M2 Max rose from 208.5 to 212.5
and 210 to 210.5. Of 40 cached medians on M2 Max, 34 fell forward
and 25 in reverse. On SwiftShader 29 and 36 fell.

### Three to six stripes before the loop

For widths from 8,192 through 131,071, compare against `abfe4a1d6a`.
Use the subgroup replay above with these dimensions in place of the
fixed list. Reverse the list and exchange the two arguments to
`rows` for the second run.

```bash
for base in 8192 16384 32768 65536 130560; do
  for tail in 129 191 192 193 255 256 257 321 383 384; do
    n=$((base + tail))
    printf '%s %s\n' "$n" 1 "$n" "$((1048576 / n))"
  done
done
```

At 65,665 × 1 the subgroup shader reads two complete stripes and one
word before the loop. The 128 full batches need no checks. With
`--sum`, M2 Max medians in µs went from 314 to 253 and 359 to 297.
SwiftShader went from 84.5 to 77 and 137 to 134. Results varied.
At 16,576 × 63 M2 Max rose from 651.5 to 666.5 and 734.5 to 772.
At 8,575 × 1 SwiftShader rose from 54 to 54.5 and 62 to 72.

For `--tuned`, use the same shapes with tails of 129, 257 and 384.
At 65,665 × 1 both bundles picked the unchanged split tree on M2 Max
in both orders. The cached medians went from 196 to 188 and from
194 to 203.5 µs. A faster direct shader need not change the choice.

### Medium tree sums

For fixed-width sums of 4,096–8,191 words, compare against
`df36e22025` with the [subgroup replay](#subgroup-tails).
Use `sum` and `--sum` for these shapes. Reverse both the shape order
and the file arguments for a second sweep.

```bash
for base in 4096 4608 5120 5632 6144 6656 7168 7680; do
  for tail in 131 178 195 251; do
    for rows in 1 13 64; do echo "$((base + tail)) $rows"; done
  done
done
```

At 7,811 words the last 131 words occupy three stripes. All lanes
read two words and the first three lanes read one more. Fifteen
iterations of eight reads per lane cover the first 7,680 words.
Only the third stripe needs a mask. The old loop ran 31 times and
checked two stripes each time.

In 32 alternating pairs per shape with transfers and completion,
67 of 96 direct medians fell on M2 Max via MoltenVK and 79 in reverse.
On SwiftShader 64 and 60 fell. At 7,811 × 13 the M2 Max median in µs
went from 242 to 227.5 and from 235.5 to 214.5, with 29 wins each way.
At 5,827 × 64 it rose from 323.5 to 404 and from 329.5 to 331.5.
Other CPU checks ran during part of the sweep.

For cached choices use `tune` and `--tuned` with 13 rows. M2 Max had
26 of 32 lower medians forward and 13 in reverse. SwiftShader had 22
and 9. At 7,811 × 13 the first M2 Max comparison selected two trees
and went from 229 to 204 µs. In reverse both chose the unchanged
subgroup and took 204 and 205 µs. There was no consistent cached gain.

For 2,048–4,095 words, repeat with a control at `236bc3c46c`.
Use these widths with 1, 11 and 64 rows. At 2,049 words each lane
reads four words in each of eight full batches. Lane zero adds the
last word in a separate loop. At 2,177 words the last 129 words
fit three stripes, so the main loop takes four turns of eight reads.

```text
2055 2111 2113 2175 2241 2303 2305 2417 2547 2597 2717 2883
3011 3103 3261 3379 3437 3569 3627 3711 3857 3971 4089
```

Of 69 direct medians, 62 fell on M2 Max and 56 in reverse.
SwiftShader had 66 and 64. At 4,089 × 64 the M2 Max medians in µs
went from 260 to 252.5 and 260.5 to 257. SwiftShader went from
497.5 to 403.5 and 386 to 342. At 2,883 × 64 M2 Max rose from
229.5 to 231.5 and 230 to 234.

With 11 rows and cached choices, 20 of 23 medians fell on M2 Max
forward and 7 in reverse. SwiftShader had 11 and 9. All four
comparisons at 4,089 × 11 selected the unchanged subgroup shader
for both bundles.

### Three full batches and a partial stripe

Use the [subgroup replay](#subgroup-tails) with a control at
`ce5607221b`. For each width below, compare 2, 11 and 63 rows
with `subgroup`, then repeat with `sum`. Use `tune` for 11 rows.
Run each sweep again in reverse shape order with the files swapped.

```text
1537 1549 1585 1599 1601 1611 1663 1665 1683 1703 1727 1741 1777
1791 1793 1831 1855 1859 1911 1919 1921 1953 1983 1985 1999 2041
```

At 1,665 words both paths start with two complete stripes and one
word in lane zero. Three turns of eight reads per lane cover the
remaining 1,536 words. At 1,537 words only lane zero has a tail.
The tree takes six turns of four reads and the subgroup takes three
turns of eight. A pilot on 1,024–1,535 words gave lower M2 Max
medians on only 18 of 36 subgroup and 19 of 36 tree shapes forward.
Keep those narrower rows on the original loop.

With six warmups followed by 32 alternating pairs including transfers
and completion, these counts had a lower median in each sweep.

| Dispatch | M2 Max via MoltenVK | Reverse | SwiftShader | Reverse |
| --- | ---: | ---: | ---: | ---: |
| Subgroup | 78/78 | 76/78 | 58/78 | 62/78 |
| Tree | 66/78 | 71/78 | 74/78 | 75/78 |
| Cached choice | 23/26 | 23/26 | 25/26 | 21/26 |

At 1,665 × 63 the M2 Max subgroup medians in µs fell from 215.5 to
208.5 and 205 to 200.5. The tree went from 211 to 208 and 214.5 to
209. At 1,665 × 11 cached calls took 182 to 176 and 182 to 175.5.
The new bundle chose the tree forward and the subgroup in reverse.
At 1,859 × 2 the tree rose from 195 to 199 and 194 to 197.
The subgroup at 1,741 × 11 fell from 185.5 to 176.5 forward but
rose from 758.5 to 924.5 in the reverse sweep on the shared host.

### Up to 128 rows

Use the [subgroup replay](#subgroup-tails) against `0c52a94989`.
For `subgroup` and then `sum`, pair each width with 65, 96 and
128 rows in that order. Use `tune` with just 96 and 128 rows.
Reverse both the shapes and the file arguments in each second run.

```text
1537 1665 1919 2047 2049 2363 3055 4095
4097 4225 4479 4571 6145 7423 8035 8191
```

Each row still occupies one workgroup. At 8,191 × 128 every group
reads 127 full stripes. Only lanes 0–62 have a word in the last
stripe. The tree takes four stripes per turn and the subgroup
takes eight. At 8,128 × 128 there is no partial stripe and both
shaders keep the original loop.

After six warmups, compare 32 alternating pairs including transfers
and completion. The table counts shapes with a lower median.

| Dispatch | M2 Max via MoltenVK | Reverse | SwiftShader | Reverse |
| --- | ---: | ---: | ---: | ---: |
| Subgroup | 45/48 | 44/48 | 48/48 | 46/48 |
| Tree | 36/48 | 39/48 | 48/48 | 48/48 |
| Cached choice | 27/32 | 20/32 | 31/32 | 32/32 |

At 1,665 × 128 the M2 Max subgroup medians in µs went from 237 to
218.5 and 237.5 to 223. The tree went from 244 to 234 and 247 to
228.5. At 1,919 × 96 the tree rose from 240.5 to 246 and 235.5 to
243. At 8,191 × 128 the subgroup rose from 585.5 to 632 forward
and fell from 613 to 602.5 in reverse. Both runs split the pairs
16 to 16. SwiftShader favored the new subgroup in all 32 pairs
each way, from 1,068 to 783 and 993 to 786.

To test removing the row limit, omit the row check in `terms`.
Pair each width below with 129 rows and then ⌊1,048,576 / width⌋
rows. The direct tree improved on only 22 of 40 M2 Max shapes
forward and 27 in reverse. At 5,121 × 129 the subgroup went from
494.5 to 532 and 485.5 to 527 µs. Keep the limit at 128 rows.

```text
1551 1681 1793 1917 2039 2055 2237 2561 2911 3347
3999 4107 4423 4893 5121 5631 5881 6391 7103 8051
```

## Fixed-width tree tails

Use the [subgroup replay](#subgroup-tails) with `sum` in place of
`subgroup` and a control built at `e65702e4da`. For the direct tree
use all the shapes below. For `tune` use tails of 130 and 240. Reverse
the list and swap the two files passed to `rows` for the second sweep.

```bash
for base in 10240 20480 30720 36864 40960 49152 57344 64512; do
  rows=3
  if (( base >= 32768 )); then rows=7; fi
  for tail in 130 157 192 209 240 256; do
    n=$((base + tail))
    printf '%s %s\n' "$n" "$rows" "$n" "$((1048576 / n))"
  done
done
```

At 32,897 × 5 the tree reads three stripes before the loop. Only
lane zero has a word in the third stripe. The 64 full batches can
skip all checks. At 32,897 × 4 the host can specialize the width for
two passes. The tree still checks the live width on every iteration.

Of 96 direct tree shapes, 87 had lower medians on M2 Max via MoltenVK
and 88 in reverse. SwiftShader had 81 and 82 respectively. At 64,752 × 7
the M2 Max medians in µs went from 449.5 to 356.5 and 443.5 to 353.
SwiftShader went from 256 to 238.5 and 321.5 to 317.5. Each comparison
used 32 alternating pairs with transfers and completion. Some shapes
lost. At 41,200 × 25 the M2 Max took 607 to 720 µs in the first sweep
and 635.5 to 600.5 µs in reverse. With five or six stripes a pilot
regressed in both orders at 49,024 × 5. Keep those inside the loop
at that width.

The cached choice can differ. At 64,752 × 7 on M2 Max the original
bundle chose the tree forward and the subgroup in reverse. The new
bundle chose the unchanged subgroup twice. The cached medians fell
on 23 of 32 shapes forward and 11 in reverse. On SwiftShader they
fell on 15 and 18. These runs show no consistent gain from tuning.

### Five and six stripes on shorter trees

For a fixed tree at 8,513 words, read the last 321 words before
the loop. All lanes read five words and lane zero reads one more.
This leaves 16 batches of 512 with no padding checks. A specialized
tree at 16,768 × 4 must still use its live width. At 16,768 × 5
the width is fixed and the last six stripes are complete.

Repeat the [direct tree comparison](#fixed-width-tree-tails) against
`e9097587d9` with these shapes. For the cached comparison use only
tails of 258 and 365. Reverse the list and swap arguments as above.

```bash
for base in 9216 12288 15872 18432 21504 24576 27648; do
  for tail in 258 301 320 321 365 384; do
    n=$((base + tail))
    printf '%s 7\n%s %s\n' "$n" "$n" "$((1048576 / n))"
  done
done
```

Of 84 direct medians, 74 fell on M2 Max via MoltenVK and 72 in
reverse. SwiftShader had 59 and 57. At 27,906 × 7 the M2 Max median
fell from 283 to 249 µs and from 312.5 to 265.5 µs in reverse.
At 16,256 × 7 it rose from 216 to 218.5 µs and from 228 to 231 µs.
The cached choice gave mixed results. On M2 Max 17 of 28 medians
fell forward and eight in reverse. SwiftShader had 11 and 19.

A broader pilot included a base of 31,232. Only three of those 12
M2 Max medians fell forward and two in reverse. At 31,616 × 7 the
median rose from 265 to 283 µs and from 271 to 287 µs in reverse.
Keep the previous schedule from 28,672 words. The cutoff is empirical.
A separate sweep with 5 and 16 rows and tails of 257, 318, 340 and
383 gave 69 of 80 lower direct medians in both orders on M2 Max
below the cutoff. It also found wins above it. Of 40 excluded shapes,
35 improved forward and 34 in reverse. The bases for that sweep were
8,704, 11,264, 13,312, 14,336, 16,896, 19,456, 23,040, 25,600, 26,624,
28,160, 28,672, 29,696, 30,208, 30,720 and 32,256.

### Five and six stripes on medium trees

Use the [medium tree replay](#medium-tree-sums) against `aca21e0700`
with these dimensions. For cached choices use only the 13-row cases.

```bash
for base in 1536 2048 3072 4096 5120 6144 7168 7680; do
  for tail in 257 291 321 382; do
    for rows in 1 13 128; do echo "$((base + tail)) $rows"; done
  done
done
```

At 8,001 words the previous tree read 65 tail words in a separate
loop and took 31 turns of four reads per lane. Read 321 words first
and the other 7,680 in 15 turns of eight reads. Every lane reads
five tail words. Lane zero also reads the last word. A row of 8,064
words is aligned and keeps the single-stripe loop.

Of 96 direct medians, 81 fell on M2 Max via MoltenVK and 73 in
reverse. SwiftShader had 72 and 59. At 8,001 × 13 the direct M2 Max
median fell from 216 to 202 µs and from 215.5 to 202.5 µs in reverse,
winning all 32 pairs each way. At 6,465 × 128 it rose from 535.5 to
615 µs and fell from 635.5 to 632.5 µs in reverse. The cached choice
had 29 of 32 lower medians on M2 Max forward and 12 in reverse.
SwiftShader had 19 and 18. At 8,001 × 13 the new M2 Max bundle
chose the tree forward and the unchanged subgroup in reverse.
