# Bounds of numbers

[Coda graphs](README.md#optimize-a-module)

The `ranges` pass tracks unsigned `[min, max]` bounds for `i32` and [`i64`](#words-of-64-bits) values. [bounds.lyr](bounds.lyr) transfers intervals across ops, `load8` (`0..255`), `load16` (`0..65535`), `check` (nonzero), and switch edges (propagating up to 5 ops back, e.g., `x < 10 == 1` → `x ≤ 9`; default excludes all cases). Facts hold in single-predecessor targets and dominated blocks; block params join incoming edges in one pass ([scalar evolution](#scalar-evolution) handles single back-edges).

| Derived fact | Rewrite |
| --- | --- |
| Single possible result | Replace with literal |
| Result equals an input (e.g., `x & 15`, `x % 16` for `x < 10`) | Replace with input |
| Non-wrapping sum | Fold `x + n < x` to `0` |
| `check` operand nonzero | Remove `check` |
| Switch case impossible | Drop edge; collapse if 1 edge remains |
| Switch default unreachable | Drop dead cases and default; promote last live case to `_` |

Divisions stay while divisor can be `0`. An `i64` mask can guard a shift count, as in the [wide masks](../../tests/compiler/coda/graph/modules/wide_masks.coda). Per-block work caps may leave some tests undecided.

## Bounds from callers

`callers` walks the module twice. The first walk starts every function
with unrestricted inputs. At each direct call or tail call it reads the
unsigned interval of each `i32` or `i64` argument under the current path conditions.
The [input table](interface.lyr) keeps the smallest lower bound and the
largest upper bound across those sites. An unrestricted argument rules out a bound even
if every other site supplies a constant.

Take a [recursive call](../../tests/compiler/coda/graph/modules/arguments.coda)
that passes `x + 1` only where `x <u 7`. That edge supplies `[1, 7]`
for any input. A caller passing `x & 3` supplies `[0, 3]`. Together
these imply `[0, 7]`, so the check for a value below eight can go. The
proof of the recursive edge uses no assumption about incoming arguments.
Changing the step to two makes eight reachable and preserves the check.

Intervals alone lose what two arguments have in common: calls with `(0, 1)` and `(1, 2)`
leave room for `(1, 1)`. So each call also says which of its first four `i32` arguments
are below which others ([call_orders.lyr](call_orders.lyr)), by their intervals, by a
fixed step between them that does not wrap, or by a comparison on the way. An order that
every call shows holds in the function, as `i <u j` does in a
[loop over pairs](../../tests/compiler/coda/graph/modules/ordered_arguments.coda) that
goes on with `(i, j + 1)` and `(i + 1, i + 2)`. One call with an equal pair, a step that
may wrap or a caller that nobody sees keeps the comparison. Orders are unsigned, and those
of `i64` arguments are not kept.

In the usual order this finds fewer loops than it could, since `jumps` has made loops of
most functions that call themselves last. With one more `callers` in front of `jumps`
[NBody](../../.x/bench/awfy/nbody.lyr) lost the comparison of `i < j` in each round, and
took 16.9 ms on an Apple M3 Pro as before (the median of 25 runs in turn). Eight programs
of that suite had no other change. So the order stays as it is. The pass itself takes
154 ms in place of 142 on the verifier of Coda.

Exports, imports, references and thread starts keep unrestricted inputs.
An input without a known caller also stays unrestricted. If the input
rows run out or a caller is too large to inspect, discard the whole
summary. The second walk gives entry values the completed bounds without
changing signatures. The upper halves of an `i64` interval stand in a table
beside the rows. It keeps a rewrite only when it removes a check or
decides a switch. In the usual order this runs after the last `ranges`,
before `line` and `checks`. The small order stays local at that point.

The pass reuses the rows of [given.lyr](given.lyr) and the block scratch
space of [ranges.lyr](ranges.lyr). It has no per-function memo entry.
[Resuming a pass](groups.md#a-pass-in-several-requests) rebuilds the
summary from all callers, including those before the resume position.

## Words of 64 bits

An `i64` has an unsigned interval and a pair of masks, each made of whole words.
[wide_bounds.lyr](wide_bounds.lyr) has the rules from two inputs to a result and
back. [notes.lyr](notes.lyr) keeps both facts in a row of 32 bytes. A function has
room for 2,047 rows, and later words have no facts. A branch adds a row, and the
number of the old one comes back behind it.

| Operation | What the result keeps |
| --- | --- |
| `+`, `-` | The interval, unless the widths of the operands add up to `2^64` or the result crosses zero |
| `×` | The interval if the upper half of the greatest product is zero. That half is also the result of `mul_high_u`, so a [checked product](../../tests/compiler/coda/graph/modules/wide_guards.coda) of two widened `i32` needs no check |
| `&`, `\|`, `⊕`, shifts by a known count | Each bit that the inputs fix |
| `÷u`, `remu` | The interval for a divisor that is not zero. A division stays where the divisor can be zero |
| `÷s`, `rems`, `≫s` | The unsigned rule where no operand has the first bit |
| `zext`, `sext`, `wrap` | The low half. `zext (wrap x)` is `x` if the upper half of `x` is zero |

In a module with addresses of 64 bits, `zext (w + k)` becomes `zext w + k` for a literal `k`
below 2^24 if the greatest `w` on the way to there leaves room for it. An index has 32 bits, so
only this brings the places of `xs[i]` and `xs[i + 1]` to one address and a distance, for
[`share`](README.md), [`gather`](checks.md#bytes-that-make-a-word) and the displacements
of the lowerers. Without the proof the sum stays in 32 bits: at `w = -1` the index is 0, and the
one of 64 bits would lie 16 GiB further. In
[wide_neighbors](../../tests/compiler/coda/graph/modules/wide_neighbors.coda), `too_far` asks
for `i <u -1` and reads at `i + 2`, and it stays.

A test learns something about the word that it reads and about what gave that word, but not
about what else was made of it. So a test of a half word asks the word of 64 bits behind it
again, also through an `&`: behind `x <u n` the test `wrap (x & 0xffffffff) <u n` is decided.
The low halves have the order of the words only while the upper half is fixed. For
`x <u 0x1_0000_0003` the low half can be anything, as the
[rows](../../tests/compiler/coda/graph/modules/wide_recall.coda) `two_tops` show.

A comparison folds where its answer is the same for all words that both facts allow.
Its edges narrow both operands and up to five operations behind them. `<s` is
`<u` with the first bit of both words the other way round. It says nothing about the
unsigned interval of a word that can have either sign: `x <s 10` allows `-1`.
A sum `x + y <u x` is 0 if the greatest operands do not wrap, and in
[wide_guards](../../tests/compiler/coda/graph/modules/wide_guards.coda) two words below
`2^63` pass, while `2^63 - 1` and `2^63 + 1` keep the test.

[wide_loops.lyr](wide_loops.lyr) takes a header with one edge back that adds a
literal `k` to an input or subtracts it. All visits keep the bits below the lowest one
of `k`, also behind a wrap. An order needs more. The comparison at the end of the
header has to guard the way to the edge back, and its other operand has to come from
in front of the loop:

- **`v <u limit`, `v <s limit`:** If the last word that enters the body plus `k` does not
  wrap, no visit does. So `v` lies between the first word and that sum. Signed words need
  a first word without a sign and a sum below `2^63`. A step down is the mirror image.
- **`v ≠ limit`:** `v` cannot pass the limit if `k` is 1 or both words are known and `k`
  divides their distance. The first word has to stand on the right side.

In [wide_loops.coda](../../tests/compiler/coda/graph/modules/wide_loops.coda), a step of 3
below `2^64 - 3` ends at `2^64 - 1` at most and one below `2^64 - 2` can wrap, so only
`up_near` loses its test. `moving` changes the limit too, `doubled` has no fixed step and
`wrong_way` walks away from its limit. They keep their tests. Loops with several edges
back have no facts about an `i64`, and neither have trip counts.

## Floats

`ranges` keeps bounds of floats as well, for comparisons with literals and with each other.
[float_keys.lyr](float_keys.lyr) gives each number the key that stands for its place in the
order, so the row of an `i64` holds them. Both zeros have one key, and a NaN lies behind the
infinities.

A comparison with a NaN does not hold. So only one that held says something, and its bounds
leave out every NaN. `¬(x <. 0.0)` says nothing. [real_facts.lyr](real_facts.lyr) decides a
comparison only if neither operand can be a NaN. `widen` takes the bounds of an `f32` along,
and every other operation on floats gives a number of which nothing is known.

This removes the range test of a conversion behind a guard that says as much.
[float_guards.coda](../../tests/compiler/coda/graph/modules/float_guards.coda) has both
kinds of guards.

[real_facts.lyr](real_facts.lyr) and [exact_cmp.lyr](exact_cmp.lyr) also lower float
comparisons (`feq`, `flt`, `fle`) whose operands come from lossless `from_u`/`from_s`
conversions (or `widen` of an exact `f32` conversion) directly to integer comparisons:
every `i32`/`u32` is exact in `f64`, an `i32`/`u32` proved within `[-2^24, 2^24]` (such
as `u16` or sign-extended `i16`) is exact in `f32`, and an `i64`/`u64` proved within
`[-2^53, 2^53]` is exact in `f64`. Comparisons against float constants decode NaN,
infinities, out-of-range values and fractional thresholds with exact floor/ceil rounding
to either a constant `0`/`1` or one integer comparison. Lossy conversions (`u32 -> f32`,
unbounded `i64 -> f64`, or `widen` of a lossy `f32`) stay in floating point.
[exact_int_cmp.coda](../../tests/compiler/coda/graph/modules/exact_int_cmp.coda) checks
these positive and negative controls.

## Bits of a word

[bit_facts.lyr](bit_facts.lyr) models an `i32` as `(must, may)` where `x & must == must` and `x & may == x` (`(x, x)` = exact, `(0, 4294967295)` = top, `may - must` = free bits):
- **Interval ↔ mask:** `between` keeps common leading bits (`8..11` → `(8, 11)`, `7..8` → `(0, 15)`). Masks provide unsigned bounds; intersect with operand bounds for `and_bits`/`or_bits`. For `xor_bits`, any free input bit yields a free output bit.
- **Low bits:** If the lowest free bit is at `s`, `x - must` is divisible by `2^s`. Sums keep the shorter fixed suffix; literal products scale the difference (zero mod `2^32` fixes the whole word; [proved laws](../rules/README.md#proved)).
- **Two variable factors:** For `x` in `(a, b)` and `y` in `(c, d)`, `x*y - a*c = (x-a)*y + a*(y-c)` is divisible by the common power of two of the lowest set bits of `(b-a)*d` and `b*(d-c)` (wrapping to 0 mod `2^32` vanishes; using only `must` would miss free-bit products).

[ranges.lyr](ranges.lyr) tracks masks across [joins](#bits-at-a-join) and loop inputs, treating [repeated operands](../../tests/compiler/coda/graph/modules/repeated_bits.coda) `x + x` as a shift and `x * x` as a square (distinct values with equal masks do not). Wasm [address spans](spans.lyr) use intervals. [fold.lyr](fold.lyr) queries [expression_bits.lyr](expression_bits.lyr) (3 levels of `i32` arithmetic/masks/XOR/shifts, comparisons `0..1`, byte/half loads; equal operands share masks even at depth limit) at `(p /u 4) * 4` ([word parts](../../tests/compiler/coda/graph/forward.md#word-parts)); `may % 4 == 0` proves word alignment. [product_bits.coda](../../tests/compiler/coda/graph/modules/product_bits.coda) tests `round`, `partial` (mod 4 can be 2), and `lookup` (low byte ≤ 252 drops `< 253` but keeps `< 252`). Verify new rules in [suite 52](../../tests/compiler/coda/graph/README.md#passes) with positive/negative controls; branch facts apply only where dominated.

## Chains of bit operations

`fold` goes down from each `and`, `or`, `xor`, logical shift and product by a power of two
through operations of the same kinds, sums, differences and changes of the width, at most six
of them. [bit_chains.lyr](bit_chains.lyr) keeps three words on the way: which bits of the
result come from the value at hand, which of those are the other way round, and which bits are
1 whatever comes. So any value on the way with the same type and the bits in their places
gives the result by one `and` and one `or` or `xor` at most. What
[expression_bits.lyr](expression_bits.lyr) knows of its bits often saves one of them or both:

| Code | Result |
| --- | --- |
| `((x & 511) \| t) ⊕ t`, where `t` is a bit above | `x & 511` |
| `((a & 15) \| ((b & 0xfff) ≪ 4)) ≫u 4` | `b & 0xfff` |
| `((x ≪ 2) + 64) & 63` | `(x ≪ 2) & 63` |
| `((x & 0xff) \| 0x300) ⊕ 0x100` | `(x & 0xff) \| 0x200` |
| `((x & 0xf0f) \| 0xf0) & 0xff0` | `(x & 0xff0) \| 0xf0` |

An operation on two values is no obstacle if one of them is known in each bit that matters. A
sum and a difference also need that they carry into none of these: the other word has no bit
up to the highest one, or both never meet in a bit, or a difference takes away only what is
always there. `(x + 0x10000) & 0xffff` passes, `(x + 0x10000) & 0x1ffff` does not.

The deepest value with the fewest operations wins. One operation has to replace two or more,
and two have to replace three that nobody else reads. Where somebody else reads a
value between, that one stays. Below it only a result without any operation counts, since a
new operation would save nothing, and `ranges` can know more of the nearer value on a path. A new literal of 64 bits has to fit 32
bits with a sign, or else the one that it replaces does not either and goes. On x86-64 any
other one needs an instruction and a register of its own, so `(x ≪ 3) ≫u 3` stays in 64 bits
where nothing is known of `x`, and becomes `x & 0x1fffffff` in 32.

[known_bits](../../tests/compiler/coda/graph/modules/known_bits.coda) has each of these and the
nearest case that stays, and [shifts_back](../../tests/compiler/coda/graph/modules/shifts_back.coda)
the shifts that only move a word and bring it back.

## Carries

Adding `(a, b)` and `(c, d)`: any bit free in either input is free in the independent sum; at fixed positions, carry-in is minimized by `a + c` and maximized by `b + d`. Keep the result bit iff `a + c` and `b + d` agree there (survives wrap). In [carry_bits.coda](../../tests/compiler/coda/graph/modules/carry_bits.coda), `loop` keeps bits 1–2 clear across zero (`+8k`), while `ends` (`0`/`1` + `0`/`1`) keeps its check since mixed sums are odd.

## Borrows

Subtracting `(c, d)` from `(a, b)`: free input bits stay free; at fixed positions, compare `a - d` (max borrow) and `b - c` (min borrow), surviving wrap. In [borrow_bits.coda](../../tests/compiler/coda/graph/modules/borrow_bits.coda), `-1` from `...010`/`011` clears bit 2, whereas `...000`/`001` in `borrow` can yield `111`. In `coupled`, independent masks for `x` (`...000`/`001`) and `3 - x` fix bit 2 while the affine form `2*x - 3` fixes bit 0, folding bits 0 and 2 to `5`.

## Aligned addresses

For `k > 0` and `k | p`, `(p /u k) * k == p` ([fold.lyr](../rules/fold.lyr), post-wrap). Checked before [scale rules](#scaled-indices) on `udiv`/`shr_u` fed into `mul`/`shl`/self-`add` (`k = 2`) with matching fixed `k` and zero [remainder mask](#bit-slices) (covers powers of two; `may` divisibility alone fails for non-powers like `x & -16` mod 12).
- [doubled_parts.coda](../../tests/compiler/coda/graph/modules/doubled_parts.coda): `aligned` restores even addresses; `loop` recovers 31-bit `i` from `((i + i) | 1) ≫u 1`; `wrapped` loses the high bit.
- [aligned_indices.coda](../../tests/compiler/coda/graph/modules/aligned_indices.coda): `joined` (multiples of 4), `loop` (`+16` across zero), and `path` (replaces product on divisor-8 arm only; keeps division so `0` still traps).

### Matching shifts

Unsigned `shr_u`/`shl` scale by `2^(count mod 32)`, sharing [count bits](bit_facts.lyr) while keeping unknown factors distinct from shift-by-0 (`k = 1`, preserving div-by-0 traps). [aligned_shifts.coda](../../tests/compiler/coda/graph/modules/aligned_shifts.coda): `joined` (`≫u 35` then `≪ 3`), `counts` (matching low bits `00101`), `variable` (shift by 2 or 3 keeps both).

### Recovering an index

`(i * k) /u k == i` when `k > 0` and unsigned `i * k` does not wrap (including non-power strides like 12; fixed shifts act as `2^n`; variable strides must use the exact divisor SSA value). Overflow is tested via [bounds.lyr](bounds.lyr) on `max(i) * max(k)` *before* wrapping (e.g., `2 * 2147483648` wraps to `0`; [proof](../rules/fold.lyr)).
- [scaled_indices.coda](../../tests/compiler/coda/graph/modules/scaled_indices.coda): `path` folds only below `1431655766` (last safe `×3` is `4294967295`; next wraps to `2`); `loop` exposes and drops the duplicate check; `possible` keeps div when stride may be `0`.
- Variable-stride benchmark: export `loop`, add stride param `(low_byte | 1)`, mask count with `8388607`, replace `*4`/shift with `*stride`/`÷u stride` for `8388607` turns → low word of `8388607 × 8388606 / 2`.

### Fields of a record

For `i * k + r` (either addition order) with `r < k` and no overflow (`max(r) ≤ 4294967295 - max(i)*max(k)`), `÷u k` yields `i` and `remu k` yields `r` ([proof](../rules/fold.lyr) `cuts`; shares [stride test](#recovering-an-index)).
- [record_parts.coda](../../tests/compiler/coda/graph/modules/record_parts.coda): `stride` (offsets `0..15`, strides `16..31`) folds both; `past` (`r = 12` hits next record) and `limit` (`1431655765 × 3 + 1` wraps) keep both.
- Timing variant: set bit 7 of stride, add low 7 bits of a 3rd param, accumulate quotient + remainder (adds `8388607 × offset`).

### Packed fields

If `2^s | p` and `r < 2^s`, the low `s` bits of `p + r`, `p | r`, and `p ⊕ r` equal `r` (disjoint bits, no carry; [fold.lyr](../rules/fold.lyr)). Matches `remu k` or `& (k - 1)` for power-of-two `k`, `max(r) < k`, and zero [remainder mask](#bit-slices) of `p` (other masks use [separated bits](#separated-bits); non-powers use [record fields](#fields-of-a-record)).
- [packed_fields.coda](../../tests/compiler/coda/graph/modules/packed_fields.coda): `toggled` survives high-bit shift wrap; `partial` (`4+5` mod 8 = `1`) and `spare` (missing bit 2) stay.
- Timing `loop`: widen low masks to `8388607` and high mask to `-8388608` (`8388607` turns → low word of `8388607 × 8388606 / 2`); compare both size and runtime (fewer Wasm ops ≠ faster after JIT).

### Separated bits

For arbitrary mask `m` and operand `may` masks `a`, `b`: if `a & m == a` and `b & m == 0` (either order), masking `+`, `|`, or `⊕` with `m` yields the first operand (no bit overlap or carry). [masked_parts.coda](../../tests/compiler/coda/graph/modules/masked_parts.coda): `base` (clears tag), `scattered` (alternating bits); `missing`/`extra` stay. Timing `loop` (mask `8388607`): low word of `4 × n × (n - 1)`.

### Packed indices

Upper part of `(i × k) | r` or `(i × k) ⊕ r` (via `shr_u` or fixed power-of-two `udiv`) equals `i` when `k = 2^s`, `r < k`, and `i × k` fits (reduces to [record fields](#fields-of-a-record); fails for non-powers like `(1×3) ⊕ 1 == 2`, or variable `{2,3}`). [packed_indices.coda](../../tests/compiler/coda/graph/modules/packed_indices.coda): `toggled` (low 5 count bits = `2`), `wrapped` (`2^28 ≪ 4` loses index). Timing `loop` (mask `8388607`) matches [packed fields](#packed-fields).

## Scaled indices

Multiplying by `2^s` shifts both masks left (discarding shifted-out bits; negative powers subtract from `0` via [borrows](#borrows)). For nonzero `k` with lowest set bit `u`, if `k - u` or `k + u` is a power of two, two independent shifted masks combine via [sum](#carries)/difference (pure analysis; `k = 1` reuses the row; other `k` use the fixed suffix).
- [stride_bits.coda](../../tests/compiler/coda/graph/modules/stride_bits.coda): `×4` on `...000`/`001` drops `< 5`; `×12` (shifts 2+3) clears bits 4–5 for `...0000`/`0001`; `overlap` (`3×12 = 36`) keeps `< 32`; `translated` (`x ∈ [2^31+256, 2^31+287]`, `8*x - 2048 ≤ 248`) keeps strict `< 248` and widens to `256` if interval grows by 1.

## Bit slices

Fixed-count shifts (low 5 count bits fixed) apply [number.lyr](number.lyr) to `must` and `may` directly (`shr_s` replicates sign). Fixed nonzero power-of-two `udiv`/`remu` copy high/low slices (signed div/rem do not). Prefix-only bounds tighten intervals without allocating a mask row; nonzero `shl` retains its low-zero mask; shift by `32k` preserves prefix. [bit_slices.coda](../../tests/compiler/coda/graph/modules/bit_slices.coda): `index` (`≫u 35` after clearing bit 5 clears bit 2), `count` (`...00011`), `zero` (`8` or `0` keeps div-by-zero trap).

## Products of affine forms

Align [affine forms](affine.lyr) to a shared SSA base written `r + d*k` from fixed low bits (free bit 0 → `r=0, d=1`; handles [tagged products](../../tests/compiler/coda/graph/runs.md#tagged-products)). For `(p + m*k)(q + n*k)`, base value is `p*q`, first difference `m*q + n*p + m*n`, second difference `2*m*n`. All products share residue mod the greatest power of two dividing both differences ([`low_quadratic`](../rules/fold.lyr), reduced mod `2^32`); keep the longer suffix vs independent masks. [affine_products.coda](../../tests/compiler/coda/graph/modules/affine_products.coda): `index` (`i*(i+1) & 3` is even, drops `< 3`, keeps `< 2`), `distinct` (`i` vs `j+1`), `wrap` (`×2^31` → `0`).

## Squares

Specializes affine products for identical operands `r + d*k`: base `r^2`, first diff `2*r*d + d^2`, step `2*d^2` ([`low_square`](../rules/fold.lyr); e.g., odd squares ≡ `1 mod 8`; `3^2` and `5^2` match mod 16 but `7^2 = 49` breaks it). If `r == 0`, `k^2 mod 4 ∈ {0,1}`, clearing bits below `d^2` and the bit above `d^2` (`(0 - d^2) - 2*d^2`; `d ≥ 65536` → `0`). [square_bits.coda](../../tests/compiler/coda/graph/modules/square_bits.coda): `index`, `joined` (`2`/`6` → low 5 bits `4`), `different` (distinct odds can give `3 mod 8`).

## Bits at a join

[value_facts.lyr](value_facts.lyr) joins masks across incoming edges (`must = must1 & must2`, `may = may1 | may2`; e.g., `16*x+5` and `1` keep suffix `01`). Tags in `stand.spare` index 4,095 rows in `stand.grafted` (reset per function; `0` falls back to intervals; only the first edge starts a row so unknown edges are never hidden; branch narrowings use the [undo stack](notes.lyr) without mutating rows).

- **Inward rounding:** Before `i32` binary ops or edges, path intervals round inward to mask-allowed words (e.g., `x & 1025 < 1024` → `{0, 1}`, dropping 2-element check at `i` and 3-element check at `i+1`; `(x & 1024) | 1 < 1024` → `1`, whereas `x & 1025` can be `0` and keeps division; wrap rules still hold, so `i - 1 ∈ {0, 2^32-1}`). Rounding up drops bit 0, increments prefix if bound is odd and bit 0 is forbidden, then picks the lowest allowed bit (rounding down complements word and swapped masks; discordant bounds stay unchanged and temporary).
- **Switches & [`capacity`](bit_facts.lyr):** Cases are filtered by path interval/exclusions and `(k, k)` mask fit (e.g., `x & 5` excludes `2`, `3`). Intervals ≤ 32 enumerate live keys; longer intervals check for a lone match (`x & 1024 < 1024` → `0`, keeping the guard) and drop default when named live cases cover all mask-allowed keys (e.g., `0,1,1024` cover `x & 1025 < 1025`). `capacity` counts allowed suffixes bit-by-bit (tracking total, `< lo`, and `> hi` until shared prefix), capping `count - 1 mod 2^32` (`0xffffffff` for full/empty) at case count before `+1`.

## Scalar evolution

[affine.lyr](affine.lyr) represents `i32` as `scale * base + offset mod 2^32` (≤ 8 sums, diffs, muls, left shifts, or [bitwise literal offsets](../../tests/compiler/coda/graph/dependences.md#literal-fields); [`x + x`](../../tests/compiler/coda/graph/modules/twice_index.coda) doubles scale; shared by [even.lyr](even.lyr), [abreast](vectors.md#loops-in-lanes), [path differences](../../tests/compiler/coda/graph/loops.md#path-differences)/[fixed gaps](../../tests/compiler/coda/graph/forward.md#fixed-gaps), and [unsigned order](../../tests/compiler/coda/graph/loops.md#unsigned-order) across wraps).

For a header with several latches, [latches.lyr](latches.lyr) links each
dominated incoming jump using the block numbering space before rewrite.
The list must account for every unseen edge. Start with the residue of
the forward inputs. For each input `x`, require each jump to return
`x + delta` in i32 arithmetic. An unknown step loses the fact for that
input. Take the gcd of the seed variation, all steps and `2^32`.
This preserves the low bits through arbitrary choices of latch, including
wraparound. The other inputs may still evolve independently. This proof
gives no order or trip count. In [several_steps](../../tests/compiler/coda/graph/modules/several_steps.coda),
the seed 1 and steps 4 and 8 imply `x % 4 == 1` and `x <= 4294967293`.
A step of 5 destroys both conclusions.

[evolution.lyr](evolution.lyr) analyzes single-backedge non-entry headers (`seed + k * step`; step `0` keeps seed; nonzero step preserves bits below its lowest set bit). The second half of `stand.grafted` (4,095 slots) stores `(min_seed, step)` per input plus optional seed-interval widths (reusing latch field; dropped if out of slots while fixed seeds and low bits remain).
- **Cancellation & residues:** Substituting `m*(seed + k*step) + p` cancels equal `k` coefficients even across wraps or unknown trips (e.g., `x` step 1 vs `4*x+3` step 4 keeps diff `3` after `×4`; equal bounds on distinct seeds do not). A gap `d + k*s` keeps residue `d mod 2^v2(s)` (or [stream rule](vectors.md#loops-in-lanes) on non-recurrences, e.g., `19x+7-3x` ends in `0111`, `8x+1-(12y+3)` in `10`). Combine affine suffix with higher [borrow](#borrows) bits; nonzero residue or disjoint `must`/`may` proves `≠` (eliminating exits, though not establishing `<u`); nonzero multiple of `unit` (lowest set bit of `may`) has unsigned min `≥ unit` (never negate `may`; e.g. `11` allows `1`).
- **Trip counts:** [trip_counts.lyr](trip_counts.lyr) reads single-case (`0`/`1`) `i32` comparison switches whose [body edge](../../tests/compiler/coda/graph/forward.md#nested-loop-domains) dominates the sole back-edge and whose limit is literal or header-dominating. Round entry seeds/limits ([stepped inputs](../../tests/compiler/coda/graph/loops.md#stepped-inputs) walk `2^k` via [affine_gaps.lyr](affine_gaps.lyr): e.g., `x & 1027 < 1024` gives ≤ 3 turns from `0` step `1`, or from `1027` step `-1`). False-enters-body swaps operands and increments inclusive limit/gap (rejects `2^32 - 1`). Countdowns reflect `x ↦ most - x`.
- **Overshoot & bounds:** For `seed + n*step < limit`, overshoot allowance is `step - g + ((-r) mod g)` when `g | step` and gap ≡ `r mod g` ([exit residues](../../tests/compiler/coda/graph/loops.md#exit-residues); `step - 1` generally). Trips in `[L, H]` (`H > 0`) bound header `0..H`, body `0..H-1`, exit `L..H` (`[0, 1]` encodes always-empty). On single entry, subtract affine forms (`ceil(d/step)`, checking no wrap; [varying gaps](../../tests/compiler/coda/graph/loops.md#entry-turns) clip to `max_limit - min_seed` and intersect [positive part](../../tests/compiler/coda/graph/loops.md#minimum-trip-counts)). Each saved input shifts its seed interval to the first turn and checks step headroom by division before multiplying (e.g., `i: 0+1 < [0,15]`, `j: 3+4` → `j ≤ 59` in body, `≤ 63` on exit, dropping `< 60`).

The comparison need not stand in the header. If the header's own test gives no count,
`ranges` looks at up to eight blocks above the latch for one that every turn passes, with an
unsigned order between a header input and a word from in front of the loop. That bounds the
turns from above only, since a run may leave before it gets there. So in
[later_tests.coda](../../tests/compiler/coda/graph/modules/later_tests.coda) the guard
`16 ≤ i ∧ i < 64` on an index that starts at 16 loses its first half. A limit that changes
in the loop, a way around the second test and a step that can wrap each keep both.

### Stopping at equality

For `≠`-true / `=`-false loops, finds first `n` with `step * n ≡ limit - seed (mod 2^32)` (exact difference: constants or fixed entry distance; wrap-safe). Both sides may advance: split into entry form and per-turn rate (`left_step - right_step` vs `right - left`; e.g., `2i+5` vs `j` from `x`, `2x+20` with steps `4, 3` gives distance `15`, rate `5`, meeting at turn `3`). Cancel common terms before path constants (only pre-header facts; check step before reading seed). Divide out shared powers of two (odd distance → unreachable), invert odd step mod reduced `2^w` via 5 Newton doublings in [bounds.lyr](bounds.lyr), multiply, and take least residue (e.g., `0 - k*2^30` hits `2^30` at turn `3`, period `4`). Positive `n` sets exit bounds; unreachable/zero yields no positive count.

### Relative indices

Subtracting two same-turn affine expressions gives a progression `(entry_diff, diff_of_scaled_steps)` evaluated over the loop turn interval (checking wrap from first to last turn, intersecting with subtraction bounds; excluding `0` proves `≠` but not `<u`). Example: `i` step 1, `j` step 6 → `j - 4*i` starts at 3, step 2, 4 turns → `3..9` in body (drops `< 10`), `11` on exit.

## Items of a window

[window.lyr](window.lyr) proves unsigned order for comparisons and [div/rem](../../tests/compiler/coda/graph/runs.md#guarded-parts):
- `n ≥ c` and [`x < n - c`](../../tests/compiler/coda/graph/runs.md#shortened-length) → `x + d < n` for `d ≤ c` (`d < c` for `≤`).
- `x < n` and [`c < n - x`](../../tests/compiler/coda/graph/runs.md#remaining-length) → `x + d < n` for `d ≤ c`.
- `x + 3 < n` → `x < n` iff `x ≤ 2^32 - 4` or `x + 3 ≥ 3` (else [`x = 2^32 - 3, n = 1`](../../tests/compiler/coda/graph/runs.md#earlier-items) wraps).
Walks ≤ 4 affine ops per side, switches in ≤ 32 blocks, and the last 2 [checked comparisons](../../tests/compiler/coda/graph/runs.md#checked-orders) on the path.

A guard can also disprove a comparison. With unsigned `a ≤ n`, the test
`n < i` is false if `a = i + d` and the addition cannot wrap. A wrapped
sum is strictly below `d` and requires `i ≥ 2^32 - d`. Either endpoint's
bounds may exclude that case. This gives no nonzero divisor for `n ÷u i`.

The guard can also bound a shorter length, as in `4 ≤ n` and `i ≤ n - 4`.
By `4 ≤ n` the difference does not wrap, so `i + d ≤ n` for each `d ≤ 4`, and
none of these sums wraps. That denies `n < i` and `n < i + 4`, the tests of
`xs[i..i + 4]`. Behind `3 ≤ n` and `i < n - 3` the same holds, since a strict
test is worth one more. Without `4 ≤ n` nothing follows: for `n = 3` the
difference is `2^32 - 1`, and `i = 0` passes the guard. `n < i + 5` stays too.
The [shifted guards](../../tests/compiler/coda/graph/modules/shifted_guard.coda)
have each case, also with a difference computed before its guard, and the
[rows](../../tests/compiler/coda/graph/subranges.txt) weaken one step of each.
A `vec.len` of a source is a load. The pass `loads` makes them one value unless
a store that may overlap stands between them, and then the two tests are about
different numbers.

If an earlier xor inverts the guard before the branch, [notes.lyr](notes.lyr)
can drop a later check of the xor where the operands cannot be equal.
The [slice cases](../../tests/compiler/coda/graph/modules/slice_guard.coda)
include wrap, a join with an unguarded path and a zero divisor.

## Transitive bounds

The walk keeps one candidate from each end of the comparison.
For `x < y`, a left candidate needs an upper bound on a middle word
and a right candidate needs a lower bound on one. Match the middle
words exactly. Each strict comparison adds a gap of one, a negated
unsigned comparison adds zero in the reverse direction. A path
through `x < m ≤ y` or `x ≤ m < y` proves the result. Two weak
comparisons allow equality. See the
[mixed orders](../../tests/compiler/coda/graph/runs.md#mixed-orders).

A gap of two also proves `a + 1 < y` since `a + 1 ≤ m < y` precludes
wrap. With `a = 4, m = 5, y = 6` the same argument fails for `a + 2`.
Likewise `i + 1 < m < y` proves `i + 2 < y` even if the first sum
wrapped. See [between.coda](../../tests/compiler/coda/graph/modules/between.coda).

## Points inside an interval

On a path with `a ≤ c`, consider the unsigned word

    x = a + floor((c - a) / d)

For a known `d > 1`, the difference is exact and the quotient is
between zero and `c - a`. The sum cannot wrap. If `a < c`, the
quotient is strictly less than `c - a`, so `x < c`. On a weak edge
the proof gives only `x ≤ c`. Either result carries the original
gap to the next comparison. A logical right shift by `k` divides
by `2^(k mod 32)`. Counts 0 and 32 give no strict improvement.

[value_facts.lyr](value_facts.lyr) checks the sum in either order
and both endpoints of the subtraction. [window.lyr](window.lyr)
uses the relation at the comparison, leaving the computation and
any earlier traps in place. In a two-probe search the walk from
the second probe can see `quarter < middle` before `c ≤ length`.
Keep the latter as well, so the earlier `a < c` can establish
`quarter < c ≤ length` directly. See the
[split point tests](../../tests/compiler/coda/graph/runs.md#split-points).

## Guards that wrap

For an eight-byte window the caller tests `s ≤ n`, where `s = (i + 8) mod 2^32`.
The callee tests `7 < n` and `i < n - 7`. Together those tests say that the
mathematical sum `i + 8` fits in `n`. Once the caller test passes, the remaining
question is whether the addition wrapped, equivalently whether `s < 8`.

- At `i = 2^32 - 4` and `n = 5`, the caller sees `4 ≤ 5`. The first callee test fails.
- At `i = 2^32 - 8` and `n = 2^32 - 1`, the caller sees `0 ≤ n`. The first callee
  test passes and the second fails. A loop starting at zero and advancing by
  eight can reach this index.

Without a proof that excludes wrap, `ranges` keeps the callee tests. A caller
that checks `8 ≤ n` and `i ≤ n - 8` establishes both facts directly. See
[guard_pairs.coda](../../tests/compiler/coda/graph/modules/guard_pairs.coda)
and the [run cases](../../tests/compiler/coda/graph/runs.md#guards-that-wrap).
