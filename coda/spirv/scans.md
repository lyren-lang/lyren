# Wide scan batches

At 16,385 words × 3 rows, the [split scan](teams.md#split-scan-groups)
uses two groups per row. The first scans four complete chunks and
the second sums those chunks to seed its scan of the last five.
Only one word of the last chunk is live. At 16,384 × 2 each of the
four groups per row scans exactly two chunks.

Use the [scan comparison](teams.md#wide-integer-scans) with
`before` built at `35fafe8354`. Repeat in reverse order with
[the initial launch reversed](rows.md#whole-batches-for-four-lanes).
Both runs compare every prefix and check the input after each launch.

```bash
for r in 2 3; do
  for n in 16384 16385 18432 18433 22527 24575 28672 32768 32769 49152 \
    65535 65536 65537 81919 98305 114688 131071 131072 131073 196609 \
    229376 262144 327679 349525 393216 524287 524288; do
    ((n * r <= 1048576)) || continue
    { echo "DP scan $n $r 1 sum"; cat "$D/ops.cw"; } > "$D/in"
    "$before" < "$D/in" > "$D/old.rows"
    "$D/compile_spirv" < "$D/in" > "$D/new.rows"
    "$D/rows" "$D/old.rows" "$D/new.rows"
  done
done > "$D/wide.csv"
```

The Darwin arm64 dev compiler and Apple Clang 21 at `-O2` produced
these results. Medians cover 32 alternating pairs per shape after
six warmups, including transfers and completion. M2 Max via MoltenVK
had 50 of 51 lower medians forward and 51 in reverse. The median
ratio of old to new medians was 1.12 each way. At 131,072 × 3
the forward median rose from 909 to 933.5 µs. The reverse median
fell from 722.5 to 639 µs.

| M2 Max scan | Forward µs | Reverse µs |
| --- | ---: | ---: |
| 524,288 × 2 | 1,937.5 → 1,741.5 | 1,891.5 → 1,674 |
| 349,525 × 3 | 2,964.5 → 2,368 | 1,966.5 → 1,678 |

SwiftShader gave mixed results. It had 38 lower medians forward
and 25 in reverse, with ratios of 1.08 and 1.00. At 114,688 × 2
the reverse median rose from 363 to 466.5 µs. A separate pilot
on 19 two-row widths had six lower software medians forward and
eight in reverse. On M2 Max the same pilot had 18 and 19.

Keep four rows on the single group per row schedule. In a pilot
at 262,144 × 4, two groups per row raised the SwiftShader median
from 1,286.5 to 1,734 µs and from 1,257 to 1,357.5 µs in reverse.
For one row keep four groups. Increasing to eight failed to improve 20 of
24 software medians forward and 18 in reverse.

## One row

The eighth chunk begins at 14,337 words. Divide the eight chunks among
two groups, four per group. The second group sums the first four
chunks to recover its carry before scanning the last four. Only the
eighth chunk is partial. At 14,336 words keep a single group.
The same applies to two or more rows below 16,384 words per row.

Use the same comparison as above with `before` built at `f338f12da1`.
The 64 widths exercise each possible remainder modulo 32 twice.
Reverse both the list and the initial launch order for the second run.

```bash
for ((i=0; i<64; ++i)); do
  echo $((14337 + 32*i + (17*i)%32))
done > "$D/widths"
while read -r n; do
  { echo "DP scan $n 1 1 sum"; cat "$D/ops.cw"; } > "$D/in"
  "$before" < "$D/in" > "$D/old.rows"
  "$D/compile_spirv" < "$D/in" > "$D/new.rows"
  "$D/rows" "$D/old.rows" "$D/new.rows"
done < "$D/widths" > "$D/one.csv"
```

With the same build and timing procedure, including transfers and
completion, both drivers checked 4,096 pairs each. Each ratio below
is the median across widths of the old median divided by the new one.

| Device | Lower medians forward | Ratio | Lower in reverse | Ratio |
| --- | ---: | ---: | ---: | ---: |
| M2 Max via MoltenVK | 62/64 | 1.063 | 62/64 | 1.063 |
| SwiftShader | 40/64 | 1.021 | 38/64 | 1.072 |

At 14,337 words the M2 Max medians in µs fell from 258 to 244
and from 263 to 252. At 15,344 they rose from 231.5 to 236 and
from 229 to 233. At 16,368 they rose from 231 to 237 and from
620.5 to 626.5. The latter width also lost both ways in a pilot.
On SwiftShader at 16,021 the reverse median rose from
691.5 to 792.5.

Four groups would reread twelve chunks in place of four. In a
pilot on these widths they reduced M2 Max medians in 63 cases
each way, but only 19 and 18 on SwiftShader. Splitting two rows
into two groups each also lost on SwiftShader, with just 9 and 18
lower medians among 39 widths. Keep those rows on one group each.

### First launch and reuse

The warm comparison excludes setup. To include it, use the same
two compilers and build the current [row host](../../tests/compiler/coda/spirv/rows.c).
Run once per driver with a separate output directory.

```bash
for n in 14337 14848 15344 15360 16368 16383; do
  { echo "DP scan $n 1 1 sum"; cat "$D/ops.cw"; } > "$D/in"
  "$before" < "$D/in" > "$D/old.rows"
  "$D/compile_spirv" < "$D/in" > "$D/new.rows"
  for ((i=0; i<10; ++i)); do
    left=old right=new
    if ((i % 2)); then left=new right=old; fi
    "$D/rows" --scan-series "$D/$left.rows" "$D/$right.rows" \
      > "$D/$n-$i.csv" || exit 1
  done
done
```

Each process opens a separate session per shader on the primary
device. Time all 2,048 launches per session, starting with empty
recordings. Include pipeline construction, recording, transfers,
submission and completion. Exclude opening the device, reading the
files and checking every input and prefix against the scalar loop.
The shaders take turns launching first on successive rounds.

For a total over N launches, sum the first N entries in each of
columns four and five (nanoseconds). Column four belongs to the
left argument throughout. It runs first on round zero.
Compare the five even runs with the five odd runs **within each
column**. On M2 Max at 14,337 words, the old shader's first launch
took a median 16.57 ms in the first position and 2.15 ms in the second.

At 14,337 words these are median cumulative times in ms, from
one group to two. On M2 Max both positions lost at 32 launches
and gained at 128. SwiftShader still lost in both positions at 128.

| Launches | M2 Max first | M2 Max second | SwiftShader first | SwiftShader second |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 16.57 → 18.56 | 2.15 → 2.61 | 221.85 → 234.20 | 220.33 → 229.40 |
| 32 | 24.91 → 26.25 | 10.38 → 10.48 | 224.74 → 237.38 | 223.38 → 232.31 |
| 128 | 50.02 → 49.52 | 35.27 → 34.02 | 232.96 → 246.31 | 232.98 → 239.86 |
| 512 | 150.91 → 144.41 | 133.92 → 128.77 | 267.44 → 289.98 | 277.77 → 270.26 |
| 2,048 | 564.01 → 526.26 | 542.43 → 513.85 | 413.54 → 414.46 | 421.24 → 391.49 |

Across all six widths, the first launch cost more in 11 of 12
M2 Max comparisons and all 12 on SwiftShader. At 2,048 launches
the split reduced totals in nine and eight comparisons respectively.
At 15,344 words both M2 Max medians still rose, from 520.71 to
529.07 ms and from 498.21 to 519.72 ms. At 16,368 the first fell
from 508.75 to 508.15 ms and the second rose from 477.67 to 500.53 ms.
The warm ratios alone cannot predict a break-even point.
