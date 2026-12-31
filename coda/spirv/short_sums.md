# One lane per short integer row

At 25 words and 129 rows a group per row would launch 129 groups.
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
above 16. The cutoff is empirical.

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
