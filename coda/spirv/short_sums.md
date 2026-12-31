# Short integer rows

To sum 129 rows of 25 words, a group per row would launch 129 groups.
The [short row schedule](teams.md#short-rows) launches three.
Each live lane takes three batches of eight and adds the last word.
Only one lane in the third group enters the loop. At 127 rows the
tree still runs. Scans have their own threshold because they store
every prefix.

## Replay sums

Use the [row comparison](rows.md#replay-row-schedules) with a trusted
compiler from `2ee96d8cd0` as `before`. Check every width at a different
row count. The host checks the complete input and each output against
a scalar sum modulo 2³².

```bash
for ((n = 17; n <= 128; ++n)); do
  r=$((128 + (n * 71) % 384))
  { echo "DP sum $n $r 1 sum"; cat "$D/ops.cw"; } > "$D/in"
  "$before" < "$D/in" > "$D/old.rows"
  "$D/compile_spirv" < "$D/in" > "$D/new.rows"
  "$D/rows" --sum "$D/old.rows" "$D/new.rows"
done > "$D/short.csv"
```

Repeat with descending widths and reverse the initial launch order as
in [whole batches](rows.md#whole-batches-for-four-lanes). Each median
includes transfers and completion over 32 pairs after six warmups.

On an M2 Max via MoltenVK, 112 of 112 medians fell forward and 111
in reverse. At 105 × 287 the reverse medians tied at 209 µs. Both
launch positions improved on 109 shapes in each sweep. At 25 × 367
the median fell from 212 to 192 µs forward and from 214 to 193.5 µs
in reverse. The median ratio of old to new medians was 1.057 and
1.056. SwiftShader had 112 lower medians in each order with ratios
of 15.88 and 14.91.

A pilot at 127 × 351 went from 430.5 to 456.5 µs on M2 Max and
from 203 to 194.5 µs in reverse. At 64 rows just 13 of 19 widths
improved in each direction. Keep the tree below 128 rows for widths
from 17 through 128. The cutoff is empirical.

## Prefix scans

For 17–24 words, use a single lane from 512 rows. The lane writes
each running sum before loading the next word. At 18 × 513 the ninth
group has one active lane. At 511 rows keep the tree.

Use the same tools with `before` built from `b4e27e0749`. Compare
every output with a scalar running sum. Reverse both loops and the
initial launch order for the second sweep.

```bash
for ((n = 17; n <= 24; ++n)); do
  for r in 511 512 513 575 641 767 832 959 1023; do
    { echo "DP scan $n $r 1 sum"; cat "$D/ops.cw"; } > "$D/in"
    "$before" < "$D/in" > "$D/old.rows"
    "$D/compile_spirv" < "$D/in" > "$D/new.rows"
    if ((r == 511)); then
      cmp "$D/old.rows" "$D/new.rows"
    else
      "$D/rows" "$D/old.rows" "$D/new.rows"
    fi
  done
done > "$D/prefix.csv"
```

On the M2 Max via MoltenVK, 59 of 64 medians fell forward and 58
in reverse. Both launch positions improved on 55 shapes each way.
Median ratios of old to new medians were 1.04 and 1.05. SwiftShader
had 64 lower medians each way with ratios of 30.11 and 27.93.

At 24 × 1,023 the M2 Max median fell from 214.5 to 205 µs forward
and from 213 to 204 µs in reverse. At 20 × 575 it rose from 385.5
to 492 µs forward. At 22 × 767 it rose from 654 to 812.5 µs in
reverse. The opposite sweep improved at both sizes. A pilot at
18 × 512 rose from 216 to 621 µs but the replay gave 195.5 to
188.5 µs and 199.5 to 189 µs. Treat the cutoff as a device-specific
observation. The smaller pilot below 512 rows showed less consistent
gains across launch positions.

## Smaller scan batches

For widths 25–64 a lane holds at most 16 local prefixes before
the barrier. At 26 × 65 the fifth group has just one live row.
Four lanes handle six words each and the last adds two more.
The other 60 lanes reach the barrier and skip every store.

Build the [row comparison](teams.md#wide-integer-scans) with
`before` from `d57d110f88`. Use the same reverse sweep as for
[whole batches](rows.md#whole-batches-for-four-lanes). The host checks
every prefix modulo 2³² and all input words.

```bash
for ((n = 25; n <= 64; ++n)); do
  for r in 64 $((65 + n * 17 % 63)) $((128 + n * 109 % 384)) 511; do
    echo "$n $r"
  done
done > "$D/scan-batches"
while read -r n r; do
  { echo "DP scan $n $r 1 sum"; cat "$D/ops.cw"; } > "$D/in"
  "$before" < "$D/in" > "$D/old.rows"
  "$D/compile_spirv" < "$D/in" > "$D/new.rows"
  "$D/rows" "$D/old.rows" "$D/new.rows"
done < "$D/scan-batches" > "$D/scan-batches.csv"
```

With the Darwin arm64 dev compiler and Apple Clang 21 at `-O2`,
each median includes transfers and completion over 32 alternating
pairs after six warmups. On M2 Max via MoltenVK, 152 of 160 medians
fell forward and 158 in reverse. Both launch positions improved on
142 and 153 shapes. The median ratio of old to new medians was 1.09
in both directions. SwiftShader improved on all 160 each way with
ratios of 5.55 and 5.70.

At 64 × 511 the M2 Max median fell from 216 to 188.5 µs and from
217.5 to 193 µs in reverse. At 43 × 207 it rose from 239.5 to
258.5 µs forward. At 26 × 64 it rose from 308.5 to 362 µs in reverse.
Repeating the ten cases with a tie or loss gave nine lower medians
forward and ten in reverse. At 45 × 64 the repeat rose from 205 to
206 µs forward.

The width limit is empirical. Extending the same schedule to 85 × 403
in a pilot raised M2 Max medians from 231.5 to 247 µs and from 213 to
225.5 µs in reverse. For 65–96 words keep the 512-row threshold
except for even runs below.

## Even runs

At 64–1,024 rows, pack widths from 72 to 128 that are multiples of
eight. Each lane gets an even number of words and the last lane has
no tail. At 104 × 513 each lane holds
26 prefixes across the barrier. Only the first four lanes of the last
group write results. At 128 × 512 every lane writes 32 prefixes.

Repeat the [smaller batch comparison](#smaller-scan-batches) with
`before` from `1738de3f79`. Replace the loop that writes `scan-batches`
with this one. Reverse both the file and the initial launch order for
the second sweep.

```bash
for n in 104 112 120 128; do
  for r in 512 513 527 528 545 576 607 639 640 672 703 736 767 768 800 833 \
           864 896 927 960 991 1008 1023 1024; do
    echo "$n $r"
  done
done > "$D/scan-batches"
```

For these 96 shapes on the same Darwin setup, M2 Max via MoltenVK
gave 94 lower medians forward and 96 in reverse. The median ratios
of old to new medians were 1.11 and 1.12. At 128 × 512 the medians
fell from 218 to 192.5 µs and from 221.5 to 194 µs. At 112 × 527
the forward median rose from 522.5 to 570.5 µs. The reverse median
fell from 212.5 to 191.5 µs. SwiftShader had 96 lower medians both
ways with ratios of 8.67 and 9.14.

Repeat with these smaller batches.

```bash
for n in 72 80 88 96 104 112 120 128; do
  for r in 64 65 95 127 128 177 223 256 287 378 479 511; do
    echo "$n $r"
  done
done > "$D/scan-batches"
```

M2 Max had 94 of 96 lower medians forward and 96 in reverse, with
ratios of 1.08 both ways. SwiftShader had 96 each way with ratios
of 6.19 and 6.33. At 120 × 64 the forward M2 Max medians tied at
182 µs. At 120 × 287 the forward median rose from 272.5 to 496 µs
and the reverse median fell from 201.5 to 190 µs. A separate repeat
of the four ties or losses across both sets gave lower M2 Max medians
in both directions for all four. At 120 × 287 the repeat gave 208 to
199 µs forward and 205 to 195 µs in reverse.

In a pilot covering every width from 97 to 128 at 512, 1,024 and one
intermediate row count per width, only 45 of 96 M2 Max medians fell
forward and 43 in reverse. Larger batches could lose even with no
tail. At 120 × 8,192 the old to new ratios were 0.96 both ways.

## Six groups

For integer sums of 129–512 words, 96 rows give six groups of
16 rows. At 159 × 97 a seventh group has one live row. Its four
lanes each add 39 words and the first lane adds the last three.
The other lanes still reach the barrier. At 95 rows keep one group
per row.

Compare against `522cb626f2` with the [same loop and reverse
sweep](rows.md#whole-batches-for-four-lanes). Use this list in
place of the original batches.

```bash
{
  for base in 129 225 321 481; do
    for ((i = 0; i < 32; ++i)); do
      echo "$((base + i)) $((96 + (i * 17 + base / 32) % 32))"
    done
  done
  for n in 129 159 255 511 {160..512..32}; do
    for r in 96 97 127; do echo "$n $r"; done
  done
} > "$D/batches"
```

Each of the 176 shapes had six warmups and 32 alternating pairs
per direction. Times include transfers and completion. On M2 Max
via MoltenVK the median fell for 175 shapes forward and all 176
in reverse. The median of the ratios of old to new medians was
1.051 and 1.055. The middle half ranged from 1.038 to 1.068
and 1.041 to 1.071. At 159 × 97 the median fell from 216 to
201.5 µs and from 196 to 184 µs. At 323 × 108 it rose from
203.5 to 206.5 µs forward and fell from 198 to 190.5 µs in reverse.
SwiftShader improved on all shapes in both sweeps, with median
ratios of 4.62 and 4.65.

A pilot starting at 64 rows lost in both directions at 416 × 64,
416 × 65 and 511 × 64 on M2 Max. At 511 × 64 the median rose
from 168.5 to 174 µs and from 318 to 327.5 µs. The six-group
cutoff is empirical.

## Aligned sums

In batches of 128–511 rows, pack sums of 544 through 704 words
in steps of 32. At 544 × 511 each of four lanes reads 17 batches of
eight. The dispatch has 2,044 invocations in 32 groups. The final
four lanes participate in the barrier without writing. At 544 × 127,
545 × 511 and 736 × 511 keep the tree.

Compare against `de8d5c2cd3`. Repeat the [forward and reverse
sweeps](rows.md#whole-batches-for-four-lanes) with this list.

```bash
for n in {544..704..32}; do
  for r in 128 129 191 256 257 383 448 511; do echo "$n $r"; done
  for ((j = 0; j < 8; ++j)); do
    echo "$n $((144 + j * 48 + (n / 32 + 5 * j) % 24))"
  done
done > "$D/batches"
```

With six warmups and 32 alternating pairs per shape, the M2 Max
via MoltenVK had lower medians on 87 of 96 shapes forward and 93
in reverse. Both launch positions improved on 81 and 84 shapes.
The median ratios of old to new medians were 1.042 and 1.039.
The middle half ranged from 1.023 to 1.057 and 1.025 to 1.067.
SwiftShader improved on all shapes in both directions with median
ratios of 5.94 and 5.69. Times include transfers and completion.

At 704 × 129 the M2 Max median fell from 220.5 to 214 µs and from
227 to 219 µs. At 576 × 350 it rose from 1,266 to 1,486 µs forward
and fell from 249.5 to 230 µs in reverse. Repeating all 12 ties or
losses gave eight lower medians forward and 12 in reverse. At
608 × 163 the repeat still rose from 226.5 to 230.5 µs forward.

A wider pilot lost in both directions at 736 × 248 on the M2 Max,
from 228.5 to 233.5 µs and from 222.5 to 228.5 µs. Keep the
512-row minimum above 704 words.

## Addresses in four-lane sums

For a row of 4q + t words, invocation 4r + j starts at (4r + j)q + rt.
This saves one integer multiply when t is zero or one and one add when
t is zero. The first lane of each live row already has the row start.
It adds the last t words after reading its peers. The other lanes still
reach the barrier, including those beyond the final row.

Compare against `98e4cb9881` using the [row tools](rows.md#replay-row-schedules).
Count OpIMul (132) after the 16-word record and five-word module header
on a little-endian host. At 97 rows, widths 132 through 135 give 1, 1,
2 and 2 multiplies, down from two each. The records shrink by 56, 36,
16 and 16 bytes respectively. A literal already present can change the
byte savings.

```bash
for n in 132 133 134 135; do
  { echo "DP sum $n 97 1 sum"; cat "$D/ops.cw"; } > "$D/in"
  for tool in "$before" "$D/compile_spirv"; do
    "$tool" < "$D/in" > "$D/run.gpu"
    wc -c < "$D/run.gpu"
    od -An -v -tu4 -j84 "$D/run.gpu" | awk '
      { for (i = 1; i <= NF; ++i) {
          if (!left) {
            left = int($i / 65536)
            if (!left) exit 1
            if ($i % 65536 == 132) ++mul
          }
          --left
      } }
      END { if (left) exit 1; print mul + 0 }
    '
  done
done
```

This measures generated instructions. Warm calls and first recordings
showed no consistent latency improvement on M2 Max or SwiftShader.
