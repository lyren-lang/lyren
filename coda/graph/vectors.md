# Vectors

[Coda graphs](README.md)

`v128` is a 128-bit vector whose lane shape is specified per operation (subset of [F5](../.x/spec/vectors.md)). Supported by verifier, interpreter, passes, [WebAssembly](#in-webassembly), and [x86-64 / aarch64](#on-x86-64-and-aarch64); [other backends](#the-other-tools) do not yet support it.

```text
coda 2 {
  memory 1
  export @sum
  @sum(%0: i32, %1: f32) → f32 {
  ^0:
    %2 := ld128 [%0]
    %3 := splat.f32 %1
    %4 := vmul.f32 %2, %3
    %5 := shuffle [8, 9, 10, 11, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5, 6, 7], %4, %4
    %6 := vadd.f32 %4, %5
    %7 := lane.f32 %6[0]
    %8 := lane.f32 %6[1]
    %9 := %7 +. %8
    ← %9
  }
}
```

## Instructions

Shapes `L`: `i8` (16), `i16` (8), `i32` (4) use `i32` scalars (zero-extended on extract, low bits on insert); `i64` (2) uses `i64`; `f32` (4), `f64` (2) use floats. Lane `0` is lowest bits / lowest address. Masks are all-ones or all-zeros per lane (no distinct type).

| Instruction / Action | Semantics | Shapes `L` |
| --- | --- | --- |
| `v128(a, b, c, d)` | Literal from 4×32-bit words (lowest first) | – |
| `splat.L a` / `lane.L v[k]` / `set_lane.L v[k], a` | Broadcast / extract / replace lane `k` | All |
| `shuffle [k0..k15], v, w` | 16 byte indices in `0..31` across `v` then `w` | – |
| `vadd.L`, `vsub.L`, `vmul.L` | Lane-wise `+`, `-`, `×` (int or float) | All |
| `vdiv.L`, `vsqrt.L`, `vfmin.L`, `vfmax.L` | Float `÷.`, `√`; `vfmin`/`vfmax` return `w` if `w < v` (or `v < w`) else `v` (preserves `v` on NaN or `±0`, unlike IEEE min) | Floats |
| `vand`, `vor`, `vxor`, `vselect m, v, w` | Bitwise ops; `vselect` picks bit from `v` where `m == 1` else `w` | – |
| `vshl.L v, b`, `vshr_u.L`, `vshr_s.L` | Shift lanes by `i32` `b mod lane_width` | Ints |
| `veq.L`, `vlt_u.L`, `vlt_s.L` / `vfeq.L`, `vflt.L`, `vfle.L` | Lane-wise comparison returning mask (float NaN → zeros) | Ints / Floats |
| `vbits.L v` | `i32` whose bit `i` is MSB of lane `i` | All |
| `ld128 [a]` / `st128 [a], v` | Unaligned 16-byte load / store (only vector ops that can trap) | – |

Each lane matches [scalar semantics](README.md#instructions) and [canonical NaN](floats.md#instructions). Functions, blocks, and [references](references.md) allow `v128`; exports and [imports](imports.md) forbid it (`T4` invalid shape or vector import; `T5`/`D6` bad lane/byte/shape; `G2` type mismatch; `G13@exports.NAME` vector export).

## In the interpreter

Frames allocate 8 bytes/value, storing upper vector halves past frame end—reducing max [memory](README.md#run-a-module) by 6 pages to 210. [vectors.lyr](vectors.lyr) lowers to [number.lyr](number.lyr) and [floats.lyr](floats.lyr) with step costs: `v128`/`ld128`/`st128` = 1; `splat`/`lane`/`set_lane` = 2; `shuffle` = 5; `vand`/`vor`/`vxor` = 9; `vselect` = 13; `vdiv`/`vsqrt` = `1 + 9×lanes`; others = `1 + 3×lanes`.

## In the passes

`share` CSEs identical vector ops (including shape/lane/shuffle); `dead` removes unused ones; inlining handles them normally; only [`abreast`](#loops-in-lanes) and [`across`](#loops-around-others) introduce vectors (enabled via `all lanes` or `bare lanes`, not plain `all`).

### Straight-line packs

When no loop vectorizes, [slp.lyr](slp.lyr) packs 4-store `st32` runs in one block (single-threaded modules only; 1 reported change per pack or loop):
- Each lane copies or applies the same `+`/`-`/`×`/`&`/`|`/`⊕` to a loaded word and either a second load or shared scalar (`splat.i32`), at literal addresses `+0, +4, +8, +12` (first address checked against last valid 16-byte start even at 65,536 pages).
- Emits `ld128`(s) + op + `st128` at the final store when: each load and computed result has exactly 1 [use](regroup.lyr) across the function; no other loads, traps, calls, or effects intervene; and each input `x` vs output `y` satisfies `y ≤ x` or `y - x ≥ 16` (rejecting any forward overlap).
- [Suite 52](../../tests/compiler/coda/graph/forwarding.txt) checks [slp.coda](../../tests/compiler/coda/graph/modules/slp.coda) → [slp_less.coda](../../tests/compiler/coda/graph/modules/slp_less.coda), [slp_edges.coda](../../tests/compiler/coda/graph/modules/slp_edges.coda), and [vector_loops.txt](../../tests/compiler/coda/graph/vector_loops.txt): `abreast dead` cut `340 → 210` cells, `all lanes` cut Wasm `438 → 313` B. On 64-word `aarch64_macos` loops (490561 + 3653i, odd factors `524289..3`, Apple M4 Max, median of 32 runs): `4.57 → 3.64 ms` (mul), `4.35 → 3.65 ms` (add).

### Loops in lanes

[abreast.lyr](abreast.lyr) + [lanewise.lyr](lanewise.lyr) vectorize 2-block counted loops (header counts as in [`ahead`](checks.md#checks-in-front-of-a-loop); all header inputs step by literals, excluding float reductions; all accesses are `ld32`/`st32` or `ld64`/`st64` advancing by exact width; allowed body ops: `+.`/`-.`/`×.`/`÷.`/`√`/`bits`/`fbits` or `+`/`-`/`×`(no `i64`)/`&`/`|`/`⊕`; no `div`/`rem` even if unused; skipped at 65,536 pages where wrap differs from vector trap). Skipped if [entry distance](checks.md#short-loops) rules out minimum trips (e.g., `n & 7 < 8`). Emits 4 blocks before falling back to the scalar loop:
1. **First:** Checks trips `≥ 8 + floor(alias_tests / 2)`.
2. **Second:** Runs runtime alias checks and splats loop-invariant operands.
3. **Head / Turn:** Vector loop using `ld128`/`vmul`/etc. (stores flush before next load or block end for batched [NaN checks](#one-nan); trapping runs may differ in written bytes).

**Static dependence analysis** (for any pair with a store, checking whether the later access lies `1..15` bytes above the earlier; `0` and `≥ 16` are safe because stores emit in-order within a round):
- Tracks per-stream [affine forms](bounds.md#scalar-evolution) (substituting single-entry arguments; keeping original forms across multi-edge switches) and a second scale-[projected](affine.lyr) form (16×10 B in [across.lyr](across.lyr) latch scratch; accepts constant gap if original difference leaves 2 terms: [scaled starts](../../tests/compiler/coda/graph/dependences.md#scaled-starts)). Bitwise bases refine via [nested masks](../../tests/compiler/coda/graph/dependences.md#nested-masks) (`r + t*j` → `m*r + p` step `m*t`, keeping original value IDs).
- **Entry arcs & strides ([affine_gaps.lyr](affine_gaps.lyr)):** Tests each order separately on [entry arcs](checks.md#short-loops) (2 words/stream in 128 B pending-store scratch: [bounded addresses](../../tests/compiler/coda/graph/loops.md#bounded-addresses)). Independent arcs ([independent strides](../../tests/compiler/coda/graph/loops.md#independent-strides)) check whether the wider progression hits `j*n .. j*n + 14` via Euclidean remainder reduction ([finite strides](../../tests/compiler/coda/graph/dependences.md#finite-strides)). Single-variable differences ([relative gaps](../../tests/compiler/coda/graph/loops.md#relative-gaps), [masked bases](../../tests/compiler/coda/graph/loops.md#masked-bases), [address steps](../../tests/compiler/coda/graph/loops.md#address-steps), [strided gaps](../../tests/compiler/coda/graph/loops.md#strided-gaps)) test `(last - 1) % stride < 15`; full-word arcs probe `0..14` via odd modular [inverse](bounds.lyr) in ≤ 15 steps ([wrapped gaps](../../tests/compiler/coda/graph/loops.md#wrapped-gaps)).
- **Shifted residues & equality:** Shifts unsafe distances to `0..14` (one-way: `-1`) or `0..30` (both orders: `+15`) and checks [residue](bit_facts.lyr) mod `gcd_pow2(scales)` (e.g., `4x` vs `20x` gives `16x`, min `15` clears both). Both-order tests allow `0` only if residue admits `15` (`max == 2^32 - 1`) and index range reaches `0` ([equal starts](../../tests/compiler/coda/graph/dependences.md#equal-starts)). If [confined](bounds.lyr) proves every shifted gap lies in `0..cap` (excluding `0` for two-way), keeps loop scalar ([unavoidable dependences](../../tests/compiler/coda/graph/loops.md#unavoidable-dependences)).
- **Test deduplication:** Normalizes `(bases, coeffs, offset)` up to sign in a 64 B hash table in [abreast.lyr](abreast.lyr) (merging opposite single-way tests into one two-way test; up to 40 distinct tests, then stays scalar).
- When [cloning](fast.lyr), [rings.lyr](rings.lyr) forgets only prior-loop values (and first-round addresses) so later loops still see outer definitions.

### Target profiles

Appending a target to `all lanes` or `bare lanes` substitutes [plan](fusion.md#when-to-keep-a-map-separate) + target pass for `fuse` + `abreast`, and for `x64` also [`seek_x64`](reduction.md#sixteen-bytes-in-a-vector) for `seek` (preserved across resumed requests and [memo](memo.md); [program.lyr](../../lyren/cli/program.lyr) uses `bare lanes aarch64` on macOS and `all lanes x64` on Linux):

| Target | Pass | Pressure budget | Max vectors/test |
| --- | --- | ---: | ---: |
| `aarch64` | `vec_a64` | 20 | 2 |
| `x64` | `vec_x64` | 10 | 2 |
| `wasm` | `vec_wasm` | 20 | 4 |

- **256-bit AVX2 pairing (`vec_x64`):** For single-stream `x64.avx2` functions, [tiles.lyr](tiles.lyr) prices 2 adjacent halves (even for dynamic lengths since entry checks `≥ 8`), emitting paired loads → paired ops → paired stores in [lanewise.lyr](lanewise.lyr) so [x64 AVX2](../arch/x64/README.md#avx2) fuses them (never reordered across distinct streams; see [lane_widths.coda](../../tests/compiler/coda/graph/modules/lane_widths.coda)).
- **Multi-vector unrolling:** Priced by [tiles.lyr](tiles.lyr) for known counts `≤ 65,535`, ≤ 2 header inputs, blocks `≤ 96` B, no alias tests (pressure = inputs + streams + `body/12`; ties favor fewer copies; addresses offset `+16` per copy; stores flush before next load group). Checked by [Suite 52](../../tests/compiler/coda/graph/forwarding.txt) on [scheduling.coda](../../tests/compiler/coda/graph/modules/scheduling.coda) → [scheduling_less.coda](../../tests/compiler/coda/graph/modules/scheduling_less.coda) (`update`: 4, `walk`: 2 + 3 scalar, `vary`: 1). On 64-word in-place mul, 2 vectors/test won on M4 Max and 4 won in V8.
The [native program builder](../../lyren/cli/program.lyr) requests
`bare lanes aarch64` for macOS and `all lanes x64` for Linux on x86-64.
Both x86-64 profiles end with [`products`](share.lyr). In
[the mix function](../../tests/compiler/coda/graph/modules/product_order.coda),
an XOR reads the low product before `mul_high_u`. The high half uses the same
inputs in either order, so it can come just after the low half. Both inputs are
already available and every use of either result still follows its definition.
The pass stays in one block, crosses only pure operations that cannot trap and
checks [frame space](pressure.lyr) for the longer life. A block input that the
operations in between read for the last time stays where it is, because it
would live across the `mul` in `rax` or `rdx` and the lowerer would save it
and load it again in the chain of the product
([`product_input`](../../tests/compiler/coda/graph/modules/product_input.coda)).
The [lowerer](../arch/x64/products.lyr) can then produce both halves with one `mul`.

The Wasm profile is explicit. The graph keeps 128-bit vectors.
Four i32 or two f64 lanes form a vector. On a 64-word in-place multiply, two vectors
per test reduced time on an M4 Max. Four did better in V8.

For a single stream in a function that requires `x64.avx2`, `vec_x64`
also prices [two halves](tiles.lyr) in one 256-bit register. Use the
same pressure budget and body limits as below. Charge for a second
address and load and count the entire scalar remainder. An unknown
length can use both halves since the entry test requires eight elements.
The vector test always requires a whole group. No access reaches into
the tail. [Dispatch](features.md) remains explicit.

The [writer](lanewise.lyr) puts the two loads together, then the two
copies of each operation, then both stores. A splat supplies both halves.
The [x64 lowerer](../arch/x64/README.md#avx2) can combine each pair.
The halves touch disjoint bytes of the same stream. A proof of
independence over 16 bytes between different streams cannot license this
reordering. Keep their original order. [This map](../../tests/compiler/coda/graph/modules/lane_widths.coda)
exercises a 256-bit body, the plain 128-bit path and a scalar tail.

For separate vectors the writer prices copies only for a known initial count
up to 65,535, at most two header inputs, both blocks at most 96 bytes
each and no alias tests. It estimates pressure per copy from the input
and stream counts plus half the body size in six-byte units. The budgets
are heuristic. The [cost comparison](tiles.lyr) counts vector work,
shared loop control, the full scalar remainder and a code size penalty.
A tie favors fewer copies. The full group must fit at run time.

The addresses in each stream advance by one element per lane. Form
each address from the first vector's address plus 16 bytes per copy.
Flush all stores before each new group of loads, including when the
address is a carried pointer. Advance the original loop inputs by the
total lanes covered. The old scalar loop executes any remainder.

[Suite 52](../../tests/compiler/coda/graph/forwarding.txt) compares
`all lanes wasm` on [scheduling.coda](../../tests/compiler/coda/graph/modules/scheduling.coda)
to the [expected graph](../../tests/compiler/coda/graph/modules/scheduling_less.coda).
`update` takes four vectors per test. `walk` takes two and finishes three
scalar rounds. `vary` keeps a single vector for its dynamic count.

### Loops around others

[across.lyr](across.lyr) + [crosswise.lyr](crosswise.lyr) outer-loop-vectorize nests (e.g., convolutions with inner float reductions; ≤ 200 blocks, ≤ 12 ranges; inner-most qualifying loop wins; requires no `chk`/calls/actions, so targets `next_coda` output while `abreast` covers both `lift` and `next_coda`). [alike.lyr](alike.lyr) classifies values across 2 or 4 outer lanes:
- **Uniform** (e.g., `k`, `weight k`): scalar, `splat`ted as needed; switches take one path.
- **Strided** (e.g., `j + k`): tracks lane 0; switch checks lane 0 and last lane, restarting the round in scalar loop on divergence (safe because stores only appear with jump-only paths to round end).
- **Varying** (`x`, `s`): `v128` ops; diamond switches lower to `vselect`.
Range bounds and store-overlap checks run once before the vector loop; all accesses to a stored range share one address per round.

## In WebAssembly

Requires [128-bit SIMD](https://webassembly.github.io/spec/core/) (no relaxed SIMD). All ops map 1-to-1 except `vmul.i8` (two `i16x8` products + narrow) and `vlt_u.i64` (`i64x2.lt_s` with flipped sign bits).

### One NaN

[nans.lyr](nans.lyr) canonicalizes NaNs (for Wasm and x86-64) only when bit patterns can escape to `st128`, `bits`, returns, calls, references, imports, non-mask integer bitwise/shift/bitmask ops, or shuffles/selects feeding them (arithmetic, comparisons, and `f2s` ignore NaN payload). Block inputs canonicalize before use (if all paths carry arithmetic-produced NaNs, preserving loaded payloads) so loops avoid per-iteration overhead. In Wasm, canonicalization defers until bit-read or block end, testing up to 8 vectors at once behind one cold branch ([slots.lyr](slots.lyr) drops overwritten locals).

## On x86-64 and aarch64

- **`//coda/targets:x64_linux`:** 14 `xmm` registers + 16-byte slots, baseline SSE2 ([multi-op table](../arch/x64/README.md#floats-and-vectors)); functions requiring [AVX2](features.md) fuse pairs into [256-bit `ymm` ops](../arch/x64/README.md#avx2).
- **AArch64 (macOS, Linux, C):** [21 `v` registers](../arch/aarch64/README.md#floats-and-vectors), baseline NEON, mostly 1-instruction ops, hardware canonical NaNs (`DN`).

## The other tools

Board, `riscv64`, `loongarch64`, `ppc64le`, `s390x` lowerers, and `narrow` query [kinds.lyr](kinds.lyr) and report `unsupported vector` whenever `v128` or any vector op appears (even in unreachable functions; planned lowering in [vectors.md](../.x/spec/vectors.md#5-lowering)).

**Scope limits:** No 256-/512-bit types (Lyren lowers [`simd f32 8`/`16`](../../lyren/coda/README.md#vectors-of-lanes) as 2/4 `v128`s); no `fma`, lane int↔float conversions, saturating adds, or horizontal sums (producers use `lane`/`set_lane`).
