# Vectors and masks in the next-dialect checker

What the [checker](README.md) asks of fixed-width vectors, beside the
[other rules](rules.md). [lane_words.lyr](lane_words.lyr) knows the names of the
operations and [lanes.lyr](lanes.lyr) checks them. The evaluator runs them
[lane by lane](../interpret/operators.md#lanes), and
[`next_coda`](../coda/README.md#vectors-of-lanes) makes instructions on whole vectors of
them.

`simd t n` is a value of `n` lanes of the scalar `t`, and both are part of the
type. The growable `vector t` of [chapter 43](../.x/spec/43-operations.md) is
another type. A lane is an integer of 8, 16, 32, 64 or 128 bits or a floating
number, and the count is a positive decimal numeral. Every other scalar, a
count of zero and one that a letter names are unsupported. `let quad := simd f32 4`
gives such a type another name, as for [other types](fragment.md).

| Form | Rule | Source |
| --- | --- | --- |
| `simd.splat n x` | A vector of `n` lanes that all hold `x`, whose type has to be known: `simd.splat 2 1` is unsupported | `simd.splat 16 key` in the book |
| `v + w`, `v - w`, `v * w` | Two vectors of one type give a third, and each lane is what the operator gives two scalars. Integers wrap | R085 |
| `v / w` | The same for floating lanes. Integers have no `/` in a lane either | R085, R127 |
| `simd.min v w`, `simd.max v w` | In each lane that of `w` if it is less, or greater, than that of `v`, and else that of `v`. So if one of the two is a NaN, or if they are `0` and `-0`, the lane is that of `v` | this page |
| `simd.sqrt v` | The root of each floating lane, rounded once. That of a number below zero is a NaN | this page |
| `simd.eq v w` | A mask of `n` lanes, for integers | the book |
| `simd.lt_u v w` | The same for unsigned integers | the book |
| `simd.lt v w`, `simd.le v w` | A mask, as `<` and `<=` on two scalars, for all numbers. A NaN gives `false` | this page |
| `simd.or m k`, `simd.and m k` | A mask, true where one of two masks of `n` lanes is, or where both are | the book, this page |
| `simd.any m`, `simd.all m` | A `bool`: whether a lane of the mask is true, or each | this page |
| `simd.lane k v` | Lane `k` as one scalar, for a decimal numeral below `n` | this page |
| `simd.shuffle (k, ...) v w` | A vector with as many lanes as the tuple has numerals. Each names a lane of `v`, from 0 to `n - 1`, or one of `w` behind them, up to `2 * n - 1` | this page |
| `simd.bits v`, `simd.from_bits v` | The lanes of a `simd f32 n` as a `simd u32 n` with the same bits, of an `f64` as `u64`, and back | this page |
| `simd.load xs`, `simd.load_unaligned xs` | For a `slice t n` or a loan of one a `simd t n` whose lane `i` is `xs[i]`. It reads those `n` elements and nothing else | chapter 43, the book |
| `simd.store v xs` | Writes lane `i` of a `simd t n` to `xs[i]`, for a `mut (slice t n)`, and gives `()` | chapter 43 |
| `simd.count_true m` | How many lanes of a mask are true, a `nat` | the book |
| `select_lanes m v w` | Lane by lane `v` where `m` is true and `w` elsewhere, for a mask and two vectors of `n` lanes | R086 |

The rows that name this page have no source in the book or in a chapter before
[chapter 43](../.x/spec/43-operations.md) took them over. The two-body examples in
[physics](../examples/realworld/physics/README.md) need each of them.

Lane counts or scalars that differ are a type error at the later operand, and
so is a number beside a vector. So is a lane that the vector does not have. `simd (fast f32) 2` and `simd f32 2` differ as
`fast f32` and `f32` [do](rules.md). No chapter writes the type of a mask, so only
an expression has it. Vectors and masks copy and need no effect.

Rule R086 does not say which vector a true lane takes. The checker and the
evaluator follow the select that the [crosswalk](../.x/spec/20-std-crosswalk.md)
maps from Rust, where it is the first.

## Loads and stores

The evidence that a load or a store stays inside its owner is the length in the type
of the [slice](slices.md), so a slice that hides its length is unsupported and a
range past the end is a type error. A block at a running place is `xs[i..i + 16]`,
whose length is 16, after a guard that proves its end, as `i < slice.len xs ∧ 16 ≤
slice.len xs - i`, or where the row allows `fail bounds`. `simd.store` is a call that borrows its slice alone: loans of the
same elements end, a shared slice is a type error, and a write through a loan of the
caller has the state of its region.

[Chapter 43](../.x/spec/43-operations.md#partition-parallel-execution-and-simd)
asks for alignment or legal unaligned access. A slice promises the alignment of
its element alone, and the book lets a target without a fitting instruction go
lane by lane, which is legal at any such address. So the checker asks for no
alignment, and `simd.load` takes what `simd.load_unaligned` does. Code for either
load or for the store must not assume more. No chapter tells the two loads apart.
If `simd.load` is to promise the alignment of the vector, it needs a type that
states it.

`simd.count_true` gives a `nat` because the book adds it to a count that ends as
the result of `iter.count`, which chapter 43 types as a `nat`.

## What is missing

- A vector from an array without a range, since chapter 10 withholds that view.
- `simd.bitmask`, whose integer type is open, and a vector with one lane changed.
- Sums over the lanes, which have names in the crosswalk but no contract. Shuffles and
  `simd.lane` write one in the order that the program wants.
- `<`, `=`, `&`, `<<` and a prefix `-` on vectors, a mask turned round, `simd.eq` on
  floating lanes and `simd.lt_u` on signed ones wait for a rule.
- A conversion between lanes of integers and floating lanes.
- A write such as `xs[1] := v` to an array whose elements are vectors, which the
  evaluator does not run yet. `simd.store` writes to an array of scalars.
- Native programs for other processors than x86-64. Their lowerers in
  [Coda](../../coda/graph/vectors.md#the-other-tools) and the
  [generator](../generate/README.md) answer `unsupported` for each use of a vector. So
  `lyr build` takes one for WebAssembly and for Linux on x86-64, and `lyr test` takes none.

[RUN.LANE](../.x/tests/evaluation/lanes/vectors.lyr) shows the rules, also those of
[loads and stores](../.x/tests/evaluation/lanes/memory.lyr), of
[masks](../.x/tests/evaluation/lanes/masks.lyr) and of the words that
[move lanes](../.x/tests/evaluation/lanes/parts.lyr), and the
[judgment cases](../../tests/compiler/judgments/README.md) what is unsupported.
