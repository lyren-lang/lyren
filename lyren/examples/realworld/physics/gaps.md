# What Lyren still lacks for a physics engine

Porting [these engines](README.md) ran into the points below. Each was tried
again at `909c976`. A program here is a file next to a world that exports
`run: func(n: u32) -> u32`, built with `lyr build --world`.

| Point | What it costs here |
| --- | --- |
| [Vectors](#vectors) | Two versions of a function, and `lyr test` |
| [Wider registers](#wider-registers) | A second solver for the plane, and none for space |
| [One mask for each row](#one-mask-for-each-row) | Nobody notices a column that is too large |
| [A NaN is fixed where its bits are read](#a-nan-is-fixed-where-its-bits-are-read) | 7 % to 14 % of the time as Wasm |
| [Native programs](#native-programs) | Processors other than x86-64 and aarch64, whose back ends refuse vectors |
| [Memory of a world](#memory-of-a-world) | Scenes of 5,000 bodies, and any use frame by frame |
| [Missing operations on f32](#missing-operations-on-f32) | Code in [real.lyr](real.lyr) that a single instruction could replace |

Two points of the first list are gone. Compiled code had no SIMD, and repaired a NaN
after each operation. Now `simd f32 4` becomes one `v128`, and
[a repair waits](../../../../coda/graph/floats.md) until something can see the bits.
Together they made the pyramid of 820 boxes 4.6 times as fast in the plane and
4.8 times in space.

## Speed

### Vectors

The [vectors of the checker](../../../elaborate/lanes.md) compile through Coda, as Wasm and
for x86-64 and aarch64:

| Wanted | What happens | In its place |
| --- | --- | --- |
| `lyr test` | `N38`, since the generator has no vectors | A program or a component |
| `simd.count_true` | `N38`, since its result is a `nat` | `simd.any`, `simd.all` |
| `&`, `\|`, `<<` and `<` on lanes | `N31` | `simd.min` and `simd.max` for a sign, `simd.lt` and `simd.le` for `<` |
| `fma` on lanes | `N31` | A product and a sum |
| The sum of all lanes | No name | Two shuffles, `lanes.sum` |
| One function for `f32` and for lanes | No spelling | [real.lyr](real.lyr) beside [lanes.lyr](lanes.lyr), and [space.lyr](space.lyr) beside [wide.lyr](wide.lyr) |

### Wider registers

`simd f32 8` and `simd f32 16` compile too, and become two or four vectors of 128 bits. Each
operation then takes two or four instructions, unless the function has the evidence that the
processor has [AVX2](../../../elaborate/features.md). Then two of them become one instruction
with 256 bits. The engine for the plane [does that](README.md#two-bundles-with-avx2). What
is still in the way:

- **Space does not have it yet.** Until December 2026 Coda took at most 32,760 nodes in the
  tree of a program, and the engine has 31,602. Now it takes 65,520, and the parser 65,536
  tokens. A copy of the compiler with such limits ran the same two bundles at once in space.
  It gave the same bits and saved 6 % to 9 % of each step.
- **No number of lanes as an input.** `simd f32 n` with a letter `n` is an unsupported type.
  So [flat_twice.lyr](flat_twice.lyr) repeats [flat_solver.lyr](flat_solver.lyr) for eight
  lanes.
- **No `fma`.** It would be one instruction there. Its results have other bits than a product
  and a sum, so a program has to ask for it.
- **AVX2 is the only name.** AVX-512 and the features of aarch64 have none yet.

### One mask for each row

An engine reads its rows from memory, so it has to show that an index is in range. It did
that with `w[(row + column) & mask]`, and the compiler kept the `&` for each column. The
checker also knows the largest sum of two masked numbers. So the arrays now have room for one
row behind the last one, and an access is in range like this:

```lyren
let env.core.(
  array.(array),
  mem.(ref),
  num.(u32),
)

let words := 65600

let word : ref (array u32 words) -> u32 -> u32 -> u32 :=
  | w row k -> w[(row & 65535) + (k & 63)]
```

A column is nearly always a numeral, and then nothing is left of the second mask. All columns
of a row share the first one. A program for the pyramid had 845 `&` in the plane and 1,057 in
space, and has 430 and 419. It is 3 % to 4 % smaller. In milliseconds per step, both measured
in turns:

| Scene | A mask for each access | One for each row | Saved |
| --- | ---: | ---: | ---: |
| Plane, 820 boxes in a pyramid | 0.169 | 0.165 | 2.6 % |
| Plane, 5,050 boxes in a pyramid | 1.498 | 1.444 | 3.6 % |
| Plane, 5,000 bodies in a pile | 1.401 | 1.358 | 3.1 % |
| Space, 820 boxes in a pyramid | 0.585 | 0.569 | 2.8 % |
| Space, 5,050 boxes in a pyramid | 5.304 | 5.168 | 2.6 % |
| Space, 5,000 bodies in a pile | 4.189 | 4.110 | 1.9 % |

As Wasm a step takes 1 % to 5 % less. The masks of the rows still cost something. A script
that removes them as well leaves every bit as it is, and saves another 5 % to 6 % in the
plane and 2 % to 6 % in space.

A rule of the optimizer would need no change of the source. One that took columns out of
`(row + k) & mask` saved 1 %, since it seldom knows which bits of a row are zero. It changed 2
of 381 other programs and made neither smaller, so Coda has no such rule.

What is still in the way:

- **A type for columns.** A column of 64 or more comes back as another one, and nobody
  notices. `refine u32 (| k -> k < 64)` would make the checker refuse it, and needs no mask.
  But Coda answers `N38` for an input of a refined type. A row could have such a type, too,
  and then a function would not have to mask the row that it is given.
- **Room for the proofs.** The searches for all proofs of a program may take 23,040 steps
  together. With a refined column at each access, those of either engine take more, and
  the first column behind that limit gets an `N31`. A copy of the checker with room for
  60,000 steps proved every column of both engines. While this was written, it also found
  a row and a column in the wrong order, which no test and no digest had noticed.

### A NaN is fixed where its bits are read

[Chapter 15](../../../.x/spec/15-numeric.md) wants the positive quiet NaN from
strict arithmetic, and Wasm leaves the bits of a NaN open. Only a program that reads
the bits can see the difference. So the compiler repairs a number on its way into
memory, into a call, into `bits.u32` or out of the world: in 205 places in the plane and
393 in space. Before, all 897 and 1,919 operations of the first engines had a repair.

An array holds words and no `f32`, so each number that a step writes counts as read. A
script that removes all repairs leaves the digest of every scene as it is, and gives
these times in milliseconds per step:

| Scene | As built | No repair |
| --- | ---: | ---: |
| Plane, pyramid of 820 boxes | 0.203 | 0.174 |
| Plane, pile of 5,000 bodies | 0.694 | 0.642 |
| Space, pyramid of 820 boxes | 0.758 | 0.711 |
| Space, pile of 5,000 bodies | 1.563 | 1.442 |

An array of `f32` could avoid that, since loading a number as `f32` shows no bits. So
could the fast profile of chapter 15, but nothing turns an `f32` into a `fast f32` or
back. The pile is measured over its first 100 steps in the plane and 60 in space.

### Missing operations on f32

| Wanted | What happens | In its place |
| --- | --- | --- |
| Square root | No name | One lane of `simd.sqrt`, `real.root` |
| `u32` to `f32` | No name | A sum of bits, for counts below 2^23, `real.of` |
| `f32` to `u32` | No name | A large number added, and its bits, `real.nearest` |
| `fma` | `N38` | A product and a sum |
| Smaller, larger, magnitude, rounding | No name for one number | Guards and masks of bits |
| `x = y` | `N31` in a guard | Two comparisons, or `bits.u32` |
| `decide_bool (x < y)` | `N31` | `match () with` and a guard |

Wasm has one instruction for each of the first three and for the fifth. It has none
for `fma` outside of relaxed SIMD, and that needs a decision before Coda takes it:
`rigid` became 4 to 11 times as slow as Wasm through an `fma` that turned into a call for
each lane. The fast profile of chapter 15, which may but need not fuse, would fit such a
solver.

### What the Wasm looks like

Coda once wrote each value to a local of its own, and `wasm-opt -O3` saved 6 % to 12 % of the
time and `-Oz` half of the size. Now values [wait on the stack](../../../../coda/graph/webassembly.md),
and a function goes [to the place of its only call](../../../../coda/graph/tails.md#the-place-of-the-only-call).
The two save at most 4 % each. This is left for passes of Coda:

- The engine in space has 82 functions, where it had 110, and `wasm-opt -O3` leaves 48. 30
  of them still have a single call. Nearly all of those calls are in the function that is
  exported. It builds a scene and steps it, and has the 96 blocks that Coda allows.
- 239 of the 1,059 loads in space still add something to their address by themselves: an
  index, or a number where nothing shows that the sum stays below 2^32.
- All loads declare an alignment of 1, although the arrays are aligned. The engines of today
  make the same code of both.

### Copies at a call with two clauses

A loan of an array should cost one word. This loop copies the array for each turn,
because two clauses match on it:

```lyren
let env.core.(
  array.(array),
  effect.(diverge, state),
  mem.(mut, ref, stack),
  num.(u32),
)

let words := 4096

let {pub} run : u32 -> u32 / (state, diverge) :=
  | n -> (
    let m := mut (stack.array u32 words);
    m[3] := n;
    sum m 0 n 0
  )

let sum : ref (array u32 words) -> u32 -> u32 -> u32 -> u32 / diverge :=
  | w i last n when i < last -> sum w (i + 1) last (n + w[i & 4095])
  | _ _ _ n -> n
```

`run(3)` gives 0, and `run(10)` traps for lack of memory. With one clause and
`match () with` inside, `run(1000)` gives 1000. The engines are written that way
wherever a loop takes an array as `ref`.

## Memory of a world

[frames.lyr](../../../coda/frames.lyr) gives a function at most 1 MiB for its arrays, and
no option of `lyr build --world` changes that. An array of 262,144 words fails with
`N38`, unsupported memory. The copy of this engine for 5,000 bodies in space has 24 MiB
of arrays.

An export starts with empty memory and cannot take or return an array. So a host
cannot keep a world, step it and draw it. This is what stands between the example
and a game. An export cannot fail either, so [the counter of lost bodies](README.md)
is a number that somebody has to ask for.

## Native programs

A program without a world goes through Coda too, if the module needs no more than
words, floats, vectors and arrays. This one builds on x86-64 and aarch64, and prints
`value 2`. The back ends for other processors
[refuse vectors](../../../../coda/graph/vectors.md#the-other-tools), and then it is `N38`:

```lyren
let env.core.(
  effect.(diverge, state),
  mem.(mut, stack),
  num.(u32),
  simd.(simd),
)

let main : () -> u32 / (state, diverge) :=
  | () -> (
    let w := mut (stack.array u32 16);
    w[3] := 1;
    let v := simd.load w[0..4] + simd.splat 4 (u32 1);
    simd.lane 3 v
  )
```

Floats and vectors have registers of their own there. Before, a float lived in an integer
register between two operations, and the engine that solves one contact at a time took 1.57
ms per step for the pyramid of 820 boxes in the plane. The one with vectors takes
[0.14 ms](README.md#speed-as-a-native-program) now.

- For riscv64, loongarch64, ppc64le and s390x a back end needs such registers, too.
- `lyr build --memory N` goes around Coda and answers `N38` for a vector. Without the
  option it works.
- The arrays of a function have [the same limit](#memory-of-a-world) as in a world.

No way to build has threads that share an array.

## Limits on the size of a program

- The parser takes 65,536 tokens for all files of a program together. It took half as many
  until December 2026. The engine in space and all its tests are longer than that was, so
  the tests are three programs.
- The checker had 2 MiB of memory, and the engine in space filled them when the checker
  got tables for its names. The answer was `N33`, without a word about memory.
  [memory.lyr](../../../elaborate/memory.lyr) now has 3 MiB.
- Coda scans up to 16,384 call edges in the tree. The engine in space has more than 4,096,
  where the limit was before.
- `lyr test` has no vectors, so it cannot run the tests of either engine. They run as
  [a program](flat_native.lyr) of `lyr build` or in a Wasm host.
- `lyr run --interpret` stops at its limit of steps before a scene ends.
- `lyr test` does not run a world. The tests need a Wasm host.

## Language

- **An array of f32.** `stack.array f32 16` gives `N31`, unsupported type. Every
  float here goes through `bits.f32` and `bits.u32`.
- **Names for tuples.** `let quad := simd f32 4` and `let row := array u32 16` name a
  type, but `let v2 := (f32, f32)` gives `N31`. So pairs of floats have no name.
- **One function for two lengths.** An array of `n` words for any `n` has no
  spelling, and a loan of a slice does not take the elements of an array. The grid,
  the rest and the step exist twice for this reason, about 1,200 lines each.
- **Records with arrays.** `{words := stack.array u32 16, used := n}` gives `N31`.
  A world would be such a record.
- **Guards.** `n = 4 ∧ 1 < n` reads as `n = (4 ∧ 1 < n)` and fails with `N30`.
  There is no `≠`.
- **An update as a body.** `| w n -> w[3] := n` gives `N14`. The fix is
  `(w[3] := n;)`, which the message says.
