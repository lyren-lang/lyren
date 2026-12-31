# One lane per short integer sum

At 25 words and 129 rows a group per row would launch 129 groups.
The [short row schedule](teams.md#short-rows) launches three.
Each live lane takes three batches of eight and adds the last word.
Only one lane in the third group enters the loop. At 127 rows the
tree still runs. Scans have their own threshold because they store
every prefix.

## Replay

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
