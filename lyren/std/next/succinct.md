# Packed sets and sequences

[Library modules](README.md) · [Laws](../../.x/spec/46-library-laws.md#packed-sets-and-sequences) · [Benchmarks](../../../.x/bench/succinct.md)

Use `bit_set` for a changing subset of a fixed universe. When the set is
complete, move it to a `bit_vector` to count bits before a position (rank) or
find the position of an occurrence (select).

```lyren
let env.core.mem.(arena, mut)
let env.std.(bit_set, bit_vector)

let r := arena 1000

let main :=
  | () -> (
    let s := mut (bit_set.empty_in r 65);
    let _ := bit_set.insert       1  s;
    let _ := bit_set.insert       32 s;
    let v := bit_vector.freeze_in r  s;
    (bit_vector.rank1 32 v, bit_vector.select1 1 v, bit_vector.next0 32 v)
  )
```

The answer is `(1, some 32, some 33)`. Position 32 is outside the first
32 bits. It is the second one, with occurrence number 1. The next zero is
at 33.

Positions, counts and items are `u32`. Positions and occurrences start at
zero. Rank clips its exclusive end to the length. A search with no answer
gives `none`. Like the [jsimd collection](https://github.com/mizchi/jsimd/tree/main/packages/jsimd/src),
these modules distinguish a mutable bitmap from a rank index. The Lyren
implementations use [word operations](bits.md) and explicit providers.

## Membership, rank and select

| In [bit_set](bit_set.lyr) | Result |
| --- | --- |
| `empty_in p n` | An empty set over [0, n) |
| `len s`, `size s` | Universe length and number of members respectively |
| `insert i s`, `remove i s` | Whether membership changed, false outside the universe |
| `contains i s`, `next i s` | Membership and the first member at or after i |
| `word j s` | Word j, starting at bit 32j, lowest bit first and zero past the end |
| `clear s` | Remove all members and keep the storage |
| `union b a`, `intersect b a`, `difference b a`, `symmetric_difference b a` | Update a in place. Difference removes the members of b. Unequal lengths give false and leave a alone |
| `intersection_size b a` | The number of shared members, or none for unequal lengths |

A set stores one word per 32 bits, rounding up. Membership and single edits
touch one word. Set updates and clearing walk slices one word at a time.
Coda can [vectorize these loops](../../../coda/graph/vectors.md#loops-in-lanes)
to process four words in parallel, leaving a scalar tail.
Both size queries count eight words at a time with four calls to
`u64.count_ones`. Remaining words use `u32.count_ones`. The
[AArch64 backend](../../../coda/arch/aarch64/population.lyr) can lower
both to byte counts and a horizontal sum. See the
[native measurements](../../../.x/bench/succinct.md#hardware-population-counts).
The last word has zeros above the universe. Freezing takes ownership of these words, so the
[old name cannot be used again](../../../tests/next/succinct/moved.lyr).

| In [bit_vector](bit_vector.lyr) | Result |
| --- | --- |
| `freeze_in p s` | An index over the bits of s, with counts allocated from p |
| `len v`, `count_ones v` | Length in bits and number of ones |
| `get i v` | True for a one, false for a zero or past the end |
| `rank1 end v`, `rank0 end v` | Number of ones or zeros in [0, end) |
| `select1 k v`, `select0 k v` | Position of occurrence k of the chosen bit |
| `next1 i v`, `next0 i v` | First matching position at or after i |
| `prev1 i v`, `prev0 i v` | Last matching position at or before i |

Each block of 16 stored words (512 bits) adds one 32-bit cumulative count
of ones. The last word can include padding. [Rank][paired] counts two adjacent
32-bit words at a time with `u64.count_ones`. It masks the pair containing
the exclusive end, reading a missing high word as zero. It reads at most
four pairs from the nearer boundary of an indexed block or eight pairs
from the start of an unindexed tail.

Select estimates the block from the overall density and checks the counts
on either side. On a miss, it estimates again within the half containing
the occurrence, then uses binary search if needed. It scans one block,
two words at a time, and [finds the bit][offset] within a pair without a
loop. If a single word remains, the requested occurrence must be in it.

[paired]: ../../../.x/bench/succinct-languages.md#rank-with-64-bit-pairs
[offset]: ../../../.x/bench/succinct.md#select-without-a-loop-over-ones

Neighbor queries check the current word first. Predecessors can fall back
to rank and select. Successors skip runs of empty blocks by searching for
the last block with the same prefix count. Zero queries derive their counts
from positions and one counts.
The length excludes all padding, including when looking for the last zero.

## Integer sequences

Choose by what needs to stay in order.

- [packed_vector](packed_vector.lyr) stores n unsigned values in
  `ceil(n * w / 32)` words. `zeros_in p w n` takes widths 0 through 32.
  Width zero stores only zeros. `set i x v` changes a field in one or two
  words. An invalid index or a value too wide gives false without a write.
  `at i v` gives the value or none. `width v` and `len v` give w and n.
- [elias_fano](elias_fano.lyr) takes a nondecreasing slice with duplicates
  through `from_in p xs`. For n items with maximum M, the low width w is the
  largest integer with n × 2^w ≤ M, or zero when none exists or n is zero.
  The low w bits go into a packed vector. Item i sets bit i + (xs[i] >> w)
  in a bit vector. Select recovers the high bits. Two zero delimiters bound
  the bucket to search in the low fields.
- [wavelet_matrix](wavelet_matrix.lyr) takes a slice in any order through
  `from_in p xs`. Each bit of the maximum's width contributes one level of
  n bits. The builder packs 32 bits per word and merges adjacent levels
  where they share a word. Stable partitioning from high bit to low bit
  preserves the order of equal items. Two scratch rows of n words serve the
  whole build. The matrix keeps one indexed bit vector across all levels.
  The builder records the cumulative number of ones through each level in
  `ends` as it packs the bits. Queries read these boundaries without another
  rank lookup. The counts take one `u32` per level, at most 32 words plus
  vector overhead. An all-zero row needs no levels.

Both indexes provide `len` and `at` in the original order. Neither retains
a loan of the input slice.

| In [elias_fano](elias_fano.lyr) | Result |
| --- | --- |
| `rank x s` | Number of items strictly below x |
| `next_geq x s` | Least item at least x |
| `predecessor x s` | Greatest item strictly below x |

| In [wavelet_matrix](wavelet_matrix.lyr) | Result |
| --- | --- |
| `rank x end m` | Occurrences of x before end |
| `select x k m` | Original position of occurrence k of x |
| `range_freq lo hi min max m` | Count in [lo, hi) with values in [min, max). The value bounds are `u64` so max can be 4294967296 |
| `quantile lo hi k m` | Item k in sorted order within [lo, hi) |
| `predecessor lo hi x m` | Greatest item strictly below x within [lo, hi) |

Reversed ranges and endpoints beyond the row give none. Empty ranges have
frequency zero and no quantile or predecessor. See the [ordered](../../../tests/next/succinct/sequence.lyr)
and [unsorted](../../../tests/next/succinct/matrix.lyr) examples.

## Storage and checks

Construction uses the supplied provider and can fail with `oom`. Invalid
widths, descending Elias–Fano input and indexed lengths beyond 4294967295
bits fail with `bounds`. Queries take shared loans without allocating.
Updates require an exclusive loan. Keep the returned indexes immutable.
The present dialect exposes record fields. Writing those fields directly
can invalidate counts or positions.

After `./x boot`, the Linux task `./x library_tests` replays the
[transcript](../../../tests/next/succinct/transcript.txt). To try individual
cases on Linux or Apple silicon, run these commands from the repository root.

```bash
lyr=$(cat .work/boot-path)
"$lyr" exec --interpret tests/next/succinct/vector.lyr
"$lyr" exec --native tests/next/succinct/laws.lyr
"$lyr" exec --native tests/next/succinct/ordered.lyr
"$lyr" exec --native tests/next/succinct/ranges.lyr
"$lyr" exec --native tests/next/succinct/updates.lyr
```

The first native check compares rank and select with running counts and
checks neighbors in both directions, including runs of 3,072 equal bits.
It gives `(0, 0, 0, 0)`. The second checks 1,000 groups of three equal
values and gives `(3000, 0)` for the length and number of discrepancies.
The third counts directly in every nonempty interval of 17 items. It also
checks access, rank and select with 31, 32 and 33 items so the levels
cross word boundaries at different offsets. It gives `(0, 0)`. The last checks
all four set operations and their counts against multiples of three and five
for every length from 0 to 1,025. It gives `0` discrepancies.
