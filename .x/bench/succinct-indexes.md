# Dense and sparse sets, reachability and source positions

[Benchmarks](README.md) · [Source](succinct_indexes.lyr) · [Set API](../../lyren/std/next/succinct.md) · [Text API](../../lyren/std/next/text.md#indexed-places)

## Reproduce

Run after `./x boot` from the repository root. Each row ends with a check
on the result. The middle field is the batch time in nanoseconds.

```bash
set -e
lyr=$(cat .work/boot-path)
work=$(mktemp -d .work/indexes.XXXXXXXX)
"$lyr" build --dialect full --memory 64 .x/bench/succinct_indexes.lyr --out "$work/run"
awk '$1 == "|" && $4 ~ /^[0-9]+$/ { print $2, $4 }' .x/bench/succinct-indexes.md > "$work/checks"
for i in {1..35}; do
  "$work/run" > "$work/sample-$i"
  awk 'NF == 3 { print $1, $3 }' "$work/sample-$i" | diff -u "$work/checks" -
  grep -qx 'value ()' "$work/sample-$i"
done
```

## Workloads and checks

- Two sets of 1,048,576 bits contain the multiples of three and five,
  starting at zero. Sum the union count 128 times, either directly or by
  updating and then counting. Repeating the update leaves the union unchanged
  after the first pass. Each count is 349,526 + 209,716 − 69,906.
- In 2²⁴ positions take the multiples of 4,096 and of 8,192. Count their
  intersection 32 times. All 2,048 members of the second set are common.
  Both Roaring directories have 256 sparse buckets. This input measures
  the array merge path. Construction is outside the timed interval.
- For rank and select on the first sparse input, count down from 65,536
  to one. Let s be the low 32 bits of i × 2654435761. Rank at s >> 8 is
  ⌈(s >> 8) / 4096⌉. Selection at s >> 20 is (s >> 20) × 4096. Start
  each check at zero and accumulate 31 × check + answer modulo 2³².
- Close the 512-vertex chain with edges i → i + 1. The sum of row sizes
  after closure is 512 × 511 / 2. Only the closure itself is timed.
- Repeat `"abc日本🙂xy\n"` 256 times. The resulting 4,096 bytes have 257
  lines. Time construction separately. Query 16,384 positions s >> 20
  with the same countdown and recurrence, using 10 × line + column for
  each answer. For byte i, line is 1 + ⌊i / 16⌋. Column is one plus the
  number of complete scalars in the first i mod 16 bytes of the line.

## Apple M5

Development build based on `8e4c6e4ebd`, macOS 26.6.2, native AArch64.
These are the initial measurements before [optimizing sparse queries](sparse-queries.md).
The table shows milliseconds per batch, median [25th, 75th percentile]
over 32 runs after three warm-ups. Quartiles use linear interpolation.
Rows run in source order in each process. The line index build takes only
one or two timer ticks in most runs.

| Batch | Check | ms |
| --- | ---: | ---: |
| union_size | 62635008 | 0.7380 [0.7280, 0.7422] |
| union_then_size | 62635008 | 0.9180 [0.9047, 0.9223] |
| dense_intersection | 65536 | 3.0390 [3.0120, 3.0680] |
| roaring_intersection | 65536 | 0.0900 [0.0880, 0.0930] |
| dense_rank | 1525555065 | 0.1880 [0.1747, 0.1950] |
| sparse_rank | 1525555065 | 1.0840 [1.0730, 1.0915] |
| dense_select | 3749285888 | 0.1560 [0.1540, 0.1593] |
| sparse_select | 3749285888 | 0.6110 [0.6048, 0.6172] |
| closure | 130816 | 0.5030 [0.4828, 0.5325] |
| lines_build | 257 | 0.0020 [0.0010, 0.0020] |
| lines_indexed | 4223258471 | 0.3550 [0.3380, 0.3700] |
| lines_scan | 4223258471 | 1.9285 [1.9040, 1.9420] |

The fused union count was 1.24× faster by the ratio of medians.
For these inputs, counting the sparse intersection was 33.8× faster with
Roaring. Repeated text lookups were 5.43× faster with the index, excluding
construction. These comparisons depend on the density and the query mix.

Dense rank and select were 5.77× and 3.92× faster respectively. The storage
tradeoff goes the other way. Counting occupied `u32` elements of each
vector gives the following payloads, excluding headers, spare capacity,
allocator overhead and the original positions.

- Dense uses 524,288 words and 32,768 block counts, or 2,228,224 bytes.
- Elias–Fano uses 11 low bits per item (1,408 words), a high vector of
  12,286 bits (384 words) and 24 block counts, or 7,264 bytes.
