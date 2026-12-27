# What Lyren still lacks for a physics engine

Porting [these engines](README.md) ran into the points below. Each was tried
again at `909c976`. A program here is a file next to a world that exports
`run: func(n: u32) -> u32`, built with `lyr build --world`.

| Point | What it costs here |
| --- | --- |
| [Vectors](#vectors) | Two versions of a function, and `lyr test` |
| [A NaN is fixed where its bits are read](#a-nan-is-fixed-where-its-bits-are-read) | 7 % to 14 % of the time as Wasm |
| [Native programs](#native-programs) | All of them, since the back ends refuse vectors |
| [Memory of a world](#memory-of-a-world) | Scenes of 5,000 bodies, and any use frame by frame |
| [Missing operations on f32](#missing-operations-on-f32) | Code in [real.lyr](real.lyr) that a single instruction could replace |

Two points of the first list are gone. Compiled code had no SIMD, and repaired a NaN
after each operation. Now `simd f32 4` becomes one `v128`, and
[a repair waits](../../../../coda/graph/floats.md) until something can see the bits.
Together they made the pyramid of 820 boxes 4.6 times as fast in the plane and
4.8 times in space.

## Speed

### Vectors

The [vectors of the checker](../../../elaborate/lanes.md) compile through Coda, and
only as Wasm:

| Wanted | What happens | In its place |
| --- | --- | --- |
| A native program, or `lyr test` | `N38`. The generator has no vectors, and the native back ends of Coda refuse them | A component |
| `simd.count_true` | `N38`, since its result is a `nat` | `simd.any`, `simd.all` |
| `&`, `\|`, `<<` and `<` on lanes | `N31` | `simd.min` and `simd.max` for a sign, `simd.lt` and `simd.le` for `<` |
| `fma` on lanes | `N31` | A product and a sum |
| The sum of all lanes | No name | Two shuffles, `lanes.sum` |
| One function for `f32` and for lanes | No spelling | [real.lyr](real.lyr) beside [lanes.lyr](lanes.lyr), and [space.lyr](space.lyr) beside [wide.lyr](wide.lyr) |

`simd f32 8` compiles too, to two vectors of Wasm. The engines take four lanes, since
a bundle that is only partly full costs as much as a full one.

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

`wasm-opt -O3` saves 3 % to 12 % of the time and `-Oz` half of the size. That shows how
much a few passes could bring:

- None of the 754 loads in space uses the offset field of the instruction. Each
  field of a body costs an add.
- All loads declare an alignment of 1, although the arrays are aligned.
- One function has 610 locals. Inlining is generous, and nothing merges locals.

### Copies at a call with two clauses

A loan of an array should cost one word. This loop copies the array for each turn,
because two clauses match on it:

```lyren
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
words, floats and arrays. This one fails with `N38`, since the back ends for processors
[refuse vectors](../../../../coda/graph/vectors.md#the-other-tools):

```lyren
let main : () -> u32 / (state, diverge) :=
  | () -> (
    let w := mut (stack.array u32 16);
    w[3] := 1;
    let v := simd.load w[0..4] + simd.splat 4 (u32 1);
    simd.lane 3 v
  )
```

The engine that solves one contact at a time still builds natively. The pyramid of 820
boxes in the plane takes it 1.57 ms per step, more than twice its time as Wasm, against
0.32 ms for Box2D. Its floats live in integer registers between operations. So a back
end needs registers for floats first, and then vectors in them. A pass that takes a
vector apart into four words would let the engine here build before that.

No way to build has threads that share an array.

## Limits on the size of a program

- The parser takes 32,768 tokens for all files of a program together. The engine in
  space has 3,880 lines, and 100 small functions more bring it over that limit. There is
  no room for joints or a third shape.
- The checker had 2 MiB of memory, and the engine in space filled them when the checker
  got tables for its names. The answer was `N33`, without a word about memory.
  [memory.lyr](../../../elaborate/memory.lyr) now has 3 MiB.
- Coda counts at most 8,192 calls in a program. The engine in space has more than 4,096,
  where the limit was before.
- `lyr test` has no vectors, so it cannot run the tests of either engine.
- `lyr exec` stops at its limit of steps before a scene ends.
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
