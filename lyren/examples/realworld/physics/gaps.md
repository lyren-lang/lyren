# What Lyren still lacks for a physics engine

Porting [these engines](README.md) ran into the points below. Each was tried
again at `a324dda`. A program here is a file next to a world that exports
`run: func(n: u32) -> u32`, built with `lyr build --world`.

| Point | What it costs here |
| --- | --- |
| [No SIMD in compiled code](#no-simd-in-compiled-code) | A factor of 2 to 4 as Wasm, once the next point is gone |
| [A NaN is fixed after each operation](#a-nan-is-fixed-after-each-operation) | 27 % to 44 % of the time as Wasm |
| [Native programs](#native-programs) | A factor of 10 against a hardware float |
| [Memory of a world](#memory-of-a-world) | Scenes of 5,000 bodies, and any use frame by frame |
| [Missing operations on f32](#missing-operations-on-f32) | Code in [real.lyr](real.lyr) that a single instruction could replace |

## Speed

### No SIMD in compiled code

The checker and the evaluator take `v * v + v` on lanes of `f32`. The generator and
Coda have no lanes, so a solver for several contacts at a time cannot be built. The
library [rigid](README.md#speed-and-size-as-wasm) shows what that would bring. It has
the same design with eight lanes and is 3 to 7 times as fast on the same Wasm engine,
or 2 to 4 times against the port without the repairs of the next section. SIMD makes
Box2D and Box3D 1.4 to 2.1 times as fast as their own scalar builds.

```lyren
let {pub} run : u32 -> u32 :=
  | n -> (match (simd.count_true (simd.eq (simd.splat 4 n) (simd.splat 4 n))) with
    | 4 -> 1
    | _ -> 0
  )
```

```text
warning[N38] Not compiled yet: unsupported expression
```

Lanes of `f32` also cannot be compared, `N31` for `simd.eq`, and no operation
moves a value from one lane to another. The solver needs both: a clamp for the
friction, and the change between the order of bodies and the order of lanes.

### A NaN is fixed after each operation

[Chapter 15](../../../.x/spec/15-numeric.md) wants the positive quiet NaN from
strict arithmetic, and Wasm leaves the bits of a NaN open. So Coda follows each
add, multiply, divide and square root with a compare and a `select`: 897 times in
the plane and 1,919 times in space.

Only a program that reads the bits can see the difference. That happens at
`bits.u32` and at the edge of the world. The engines read bits in 164 and 329
places. A script that moves the repair there leaves the digest of every scene as it
is, and gives these times in milliseconds per step:

| Scene | As built | Repair where bits are read | No repair |
| --- | ---: | ---: | ---: |
| Plane, pyramid of 820 boxes | 0.915 | 0.617 | 0.536 |
| Plane, pile of 5,000 bodies | 3.455 | 2.502 | |
| Space, pyramid of 820 boxes | 3.405 | 1.913 | 1.8 |
| Space, pile of 5,000 bodies | 11.562 | 7.762 | |

With this change alone, the engine would beat the scalar build of Box2D and Box3D
in every scene. It also makes the Wasm 16 % to 17 % smaller.

### Missing operations on f32

| Wanted | What happens | In its place |
| --- | --- | --- |
| Square root | No name | Newton steps from an estimate, `real.root` |
| `u32` to `f32` | No name | A sum of bits, for counts below 2^23, `real.of` |
| `f32` to `u32` | No name | A large number added, and its bits, `real.nearest` |
| `fma` | `N38` | A product and a sum |
| Smaller, larger, magnitude, rounding | No name | Guards and masks of bits |
| `x = y` | `N31` in a guard | Two comparisons, or `bits.u32` |
| `decide_bool (x < y)` | `N31` | `match () with` and a guard |

Wasm has one instruction for each of the first three and for the fifth. It has none
for `fma`, and that needs a decision before Coda takes it: `rigid` became 4 to 11 times
as slow as Wasm through an `fma` that turned into a call for each lane. The fast
profile of chapter 15, which may but need not fuse, would fit such a solver.

### What the Wasm looks like

`wasm-opt -O3` saves 7 % of the time and `-Oz` half of the size. That shows how
much a few passes could bring:

- None of the 1,007 loads in space uses the offset field of the instruction. Each
  field of a body costs an add.
- All loads declare an alignment of 1, although the arrays are aligned.
- One function has 572 locals. Inlining is generous, and nothing merges locals.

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

`run(60)` gives 60, and `run(100)` traps for lack of memory. With one clause and
`match () with` inside, `run(1000)` works. The engines are written that way
wherever a loop takes an array as `ref`.

## Memory of a world

[heap.lyr](../../../coda/heap.lyr) fixes the memory of a world at 16 pages, and
no option of `lyr build --world` changes it. An array of 262,144 words fails with
`N38`, unsupported memory. A pile of 5,000 bodies in space needs about 8 MiB.

An export starts with empty memory and cannot take or return an array. So a host
cannot keep a world, step it and draw it. This is what stands between the example
and a game. An export cannot fail either, so [the counter of lost bodies](README.md)
is a number that somebody has to ask for.

Memory of a called function stays taken until the export returns:

```lyren
let {pub} run : u32 -> u32 / (state, diverge) :=
  | n when 0 < n -> run (n - 1) + fill n
  | _ -> 0

let fill : u32 -> u32 / state :=
  | n -> (
    let w := mut (stack.array u32 65536);
    w[n & 65535] := 1;
    w[n & 65535]
  )
```

`run(3)` gives 3, and `run(4)` traps, although only one array is alive at a time.
For the same reason, [solid_spec.lyr](solid_spec.lyr) runs one test per call.

## Native programs

A program without a world that has an array of its own does not go through Coda.
This one goes to the generator, whose floats are software:

```lyren
let main : () -> () / (state, diverge) :=
  | () -> (
    let w := mut (stack.array u32 16);
    w[3] := 1;
  )
```

The pyramid of 820 boxes in the plane takes 15.9 ms per step that way. Coda's own
back end for x86-64, called directly on the module of the world, takes 1.57 ms
with floats in hardware. In space, it takes 4.05 ms. The rest of the way to the
0.32 ms of Box2D is SIMD, the repair of NaN again, and floats that live in integer
registers between operations. Pull requests
[3646](https://github.com/ubugeeei-prod/lyren/pull/3646),
[3705](https://github.com/ubugeeei-prod/lyren/pull/3705),
[3708](https://github.com/ubugeeei-prod/lyren/pull/3708) and
[3714](https://github.com/ubugeeei-prod/lyren/pull/3714) work on storage for
programs, by the design in
[3569](https://github.com/ubugeeei-prod/lyren/issues/3569).

Neither way has threads that share an array.

## Limits on the size of a program

- The parser takes 32,768 tokens, 32,760 nodes and 131,071 bytes for all files of
  a program together. The engine in space is about 3,500 lines and 124,785 bytes,
  and its tests bring it to 127,858. There is no room for joints or a third shape.
- `lyr test` cannot compile the engine in space. A function that returns a record
  of vectors reaches `N39`, the limit on frame words.
- `lyr exec` stops at its limit of steps before a scene ends.
- `lyr test` does not run a world. The tests in space need a Wasm host.

## Language

- **An array of f32.** `stack.array f32 16` gives `N31`, unsupported type. Every
  float here goes through `bits.f32` and `bits.u32`.
- **Names for types.** `let row := array u32 16` and `let v2 := (f32, f32)` give
  `N31`. So signatures repeat `mut (array u32 solid_words)`, and pairs of floats
  have no name.
- **One function for two lengths.** An array of `n` words for any `n` has no
  spelling, and a loan of a slice does not take the elements of an array. The grid,
  the rest and the step exist twice for this reason, about 1,200 lines each.
- **Records with arrays.** `{words := stack.array u32 16, used := n}` gives `N31`.
  A world would be such a record.
- **Folders.** `let env.sub.one` does not find `sub/one.lyr`, so all modules of a
  program share one folder.
- **Guards.** `n = 4 ∧ 1 < n` reads as `n = (4 ∧ 1 < n)` and fails with `N30`.
  There is no `≠`.
- **An update as a body.** `| w n -> w[3] := n` gives `N14`. The fix is
  `(w[3] := n;)`, which the message says.

## Tools

- `lyr fmt` breaks a call at the first long argument in parentheses. In code with
  many numbers this gives lines such as `) (`, three lines over 88 columns and a
  file over 666 lines, which `./x lint` then reports. The files here are laid out
  by hand, and `lyr fmt --check` lists them.
