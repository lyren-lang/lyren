# Rigid bodies in the plane and in space

Drop 5,000 boxes into a well, or watch a pyramid of 5,050 boxes stand. Two
physics engines in the full dialect run the scenes that Box2D and Box3D use
to measure themselves, and both compile to Wasm without a line of C. They solve
four contacts at a time with SIMD, and are [faster](#speed-and-size-as-wasm) there
than the SIMD builds of Box2D and Box3D. As [native programs](#speed-as-a-native-program)
they are 1.3 to 1.8 times as fast as both.

They port the design of [rigid](https://github.com/mizchi/blood_libs/tree/main/pkgs/rigid),
a library for Blood, which shares its solver with
[Box2D v3](https://github.com/erincatto/box2d) and
[Box3D](https://github.com/erincatto/box3d). The notice of `rigid` is in
[LICENSE.txt](LICENSE.txt). All state lives in two arrays of words, so a step
allocates nothing.

[What Lyren still lacks](gaps.md) for such a program lists each obstacle, with a
short program for those that are hard to picture.

## Build, test and run

With a current workspace `lyr`, run these commands from the repository root.

```bash
cd lyren/examples/realworld/physics
lyr build --world flat.wit flat_main.lyr --out flat.wasm
lyr build --world solid.wit solid_main.lyr --out solid.wasm
lyr build --world flat_spec.wit flat_spec.lyr --out flat_spec.wasm
for spec in solid solid_contact solid_crowd; do
  lyr build --world ${spec}_spec.wit ${spec}_spec.lyr --out ${spec}_spec.wasm
done
```

`lyr test` cannot run the tests, since the generator behind it
[has no vectors](gaps.md#vectors). So they are components, and any host for components
can call them. The tests in space are three components, since a program with all of them is
longer than the [parser reads](gaps.md#limits-on-the-size-of-a-program). With Wasmtime 52
each test has to answer `true`:

```bash
for test in $(seq 0 14); do
  wasmtime run --invoke "passes($test)" flat_spec.wasm
done
for test in $(seq 0 4); do
  wasmtime run --invoke "passes($test)" solid_spec.wasm
  wasmtime run --invoke "passes($test)" solid_contact_spec.wasm
done
for test in $(seq 0 2); do
  wasmtime run --invoke "passes($test)" solid_crowd_spec.wasm
done
```

On Linux with x86-64 and on a Mac with Apple silicon the same tests also run as
[native programs](#speed-as-a-native-program). Each answers `value 0` if all of its tests
pass, and otherwise has bit `k` set for each test `k` that does not:

```bash
for tests in flat solid solid_contact solid_crowd; do
  lyr build ${tests}_native.lyr --out ${tests}_native && ./${tests}_native
done
```

`flat.wasm` and `solid.wasm` export one function. It builds a scene, runs it
and gives one number: the height of the last body after 300 steps here.

```console
$ wasmtime run --invoke 'measure(0, 40, 300, false, 0)' flat.wasm
39.38514
```

| Argument | Meaning |
| --- | --- |
| `scene` | 0 for a pyramid of boxes, 1 for a pile that falls between walls |
| `size` | The boxes in the lowest row, or the bodies of the pile |
| `count` | How many steps of 1/60 second to run |
| `rests` | Whether bodies may rest |
| `which` | 0 height, 1 depth of the deepest contact, 2 contacts, 3 pairs that wait, 4 bodies at rest, 5 bodies and pairs without room, 6 digest of all places |

## Write a scene

A world is an array of its bodies and an array of its pairs, both of zeros.
[flat_scene.lyr](flat_scene.lyr) and [solid_scene.lyr](solid_scene.lyr) build
larger ones.

```lyren full
let env.core.(
  bool.(true),
  mem.(mut, stack),
  num.(u32),
)

let fall :=
  | () ->
    let w := mut (stack.array u32 flat_words)
    let c := mut (stack.array u32 pair_words)
    flat_world.start w 0.0 (-10.0) 0.016666668 true
    let floor := flat_world.add w 0.0 (-1.0) 0.0 50.0 1.0 0.0 0.0
    let ball  := flat_world.add w 0.0 5.0 0.0 0.0 0.0 0.5 1.0
    flat_world.set_material w ball 0.6 0.8
    flat_step.steps w c 60
```

A shape in the plane is a box with rounded corners. Without a size of its own
it is a ball, and with one side it is a capsule. In space, a body is a box or
a ball. Without density, a body stays where it is, or moves on at the speed
that `set_velocity` gives it.

## How a step works

| Files | Work |
| --- | --- |
| [flat.lyr](flat.lyr), [pair.lyr](pair.lyr), [solid.lyr](solid.lyr), [patch.lyr](patch.lyr) | Which word holds what |
| [lanes.lyr](lanes.lyr), [wide.lyr](wide.lyr) | Four numbers, and four vectors in space, side by side |
| [bundle.lyr](bundle.lyr) | Which four contacts are solved at the same time |
| [eight.lyr](eight.lyr), [flat_twice.lyr](flat_twice.lyr) | [Two bundles at once](#two-bundles-with-avx2) in the plane |
| `*_grid.lyr` | A grid finds the pairs whose boxes overlap |
| `*_shape.lyr`, [solid_face.lyr](solid_face.lyr) | Which points two bodies share |
| [flat_contact.lyr](flat_contact.lyr), [solid_pairs.lyr](solid_pairs.lyr) | From pairs that overlap to contacts, and back |
| [solid_contact.lyr](solid_contact.lyr) | From points to what the solver reads |
| `*_solver.lyr` | Push bodies apart, then take back the push's speed |
| `*_rest.lyr` | Put still bodies to rest, one by one |
| `*_step.lyr` | The order of all this |

### Four contacts at a time

Two contacts of one body cannot be solved at the same time, since the second one has
to see the speed that the first one left. So each contact gets a color that no other
contact of its two bodies has, and four contacts of one color form a bundle.
[bundle.lyr](bundle.lyr) keeps a word for each body with one bit for each color, so the
lowest color that is free for both bodies takes a few operations. A contact keeps its
color for as long as each step solves it.

- The words of a contact lie in columns: the four gaps of a bundle side by side, then
  the four masses. One load of 16 bytes fills a vector.
- The words of a body lie in rows, since a contact needs all speeds of a body at once.
  `lanes.gather` loads the rows of four bodies and turns them into columns with eight
  shuffles, and `lanes.scatter` writes them back the same way.
- A lane without a contact is all zeros and names body 0, whose inverse mass is zero.
  So its impulse is zero, and no code asks which lanes are in use.
- `(row & mask) + column` is in range, since each array has room for one row more than the
  mask can reach. So [all columns of a row share one mask](gaps.md#one-mask-for-each-row).
- A branch becomes a choice in each lane. `simd.min` and `simd.max` clamp an impulse,
  and `select_lanes` takes the spring only where a point has sunk in.
- Contacts with a fixed body have colors of their own, and come last in each round.
- The last color takes the contacts of a body that has used up all others. Each of
  them has a bundle for itself.

### Two bundles with AVX2

A processor with AVX2 has registers for eight numbers. The engine for the plane asks for it
with [`cpu.find avx2`](../../../elaborate/features.md), and then solves two bundles of one
color at a time. No body is in both, so the order of the two does not matter, and each scene
ends with the same bits either way.

- A bundle keeps its four lanes. So a color with one bundle left costs what it did, and the
  arrays look the same with and without AVX2. The two bundles need not lie side by side:
  `eight.load8` takes the rows of both, and [Coda](../../../../coda/arch/x64/README.md#avx2)
  joins two loads into one register.
- [flat_twice.lyr](flat_twice.lyr) says once more what [flat_solver.lyr](flat_solver.lyr)
  says for four lanes, since [no function has a number of lanes](gaps.md#wider-registers)
  among its inputs.
- The list of the bundles marks those that come in twos, so the solver asks nothing about
  colors.
- The last color stays with one bundle at a time, since its contacts share a body.

### Soft steps, margins and rest

- A step has four substeps. Each solves the contacts with soft springs, moves
  the bodies, then solves once more without springs, as
  [Soft Step](https://box2d.org/posts/2024/02/solver2d/) does.
- The boxes for the grid have a margin, so most bodies keep theirs for many
  steps. A pair whose boxes overlap waits until its gap can close.
- A contact keeps its shape until its points have moved by 2 cm in space or
  1 cm in the plane. This is faster, and a pyramid of 100 layers in space
  only stands with it.
- The impulses of a step stay with the body and not with the contact. The
  next step adds them once for each body.
- A body rests when it has been still for 30 steps. It keeps the sum of what
  its neighbours do to it, and wakes when that changes.
- A speculative margin catches fast bodies: a gap that can close within the
  step counts as a contact. A gap below the margin always does. The margin is
  four times the slop of 5 mm, plus what gravity moves a body in one step beyond
  the slop.

Angular velocity counts as a length, multiplied by the radius of gyration. So
one inverse mass per body answers a push and a twist alike.

## Limits

- An exported function starts with empty memory and has 1 MiB for its arrays. So a
  call runs a whole scene, with up to 1,023 bodies in the plane or 511 in space.
- `start` fixes the time step. Bodies cannot be removed.
- The pins, voxels and threads of the original are not here.
- A world has room for 2,944 contacts in the plane and 1,024 in space. `lost` counts the
  bodies and pairs without room.
- Four contacts are solved at a time, and eight only in the plane with AVX2. The original
  solves eight everywhere, for which Wasm needs two vectors.

## Speed and size as Wasm

Mean milliseconds per step on one thread, setup excluded. Lower is better.

| Scene, steps | Lyren | Lyren, `wasm-opt -O3` | Lyren, one contact at a time | Box2D, scalar | Box2D, SIMD | rigid, SIMD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Plane, 820 boxes in a pyramid, 600 | 0.174 | 0.174 | 0.524 | 0.759 | 0.424 | 0.194 |
| Plane, 5,050 boxes in a pyramid, 200 | 1.510 | 1.480 | 3.517 | 5.528 | 3.211 | 1.309 |
| Plane, 5,000 bodies in a pile, 300 | 1.252 | 1.231 | 2.139 | 3.940 | 2.645 | 1.016 |
| Plane, 820 boxes in a pyramid, rest, 600 | 0.027 | 0.026 | 0.060 | 0.136 | 0.076 | 0.025 |
| Plane, 5,000 bodies in a pile, rest, 300 | 1.283 | 1.258 | 2.180 | 4.016 | 2.704 | 1.061 |

| Scene, steps | Lyren | Lyren, `wasm-opt -O3` | Lyren, one contact at a time | Box3D, scalar | Box3D, SIMD | rigid, SIMD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Space, 820 boxes in a pyramid, 200 | 0.637 | 0.627 | 1.635 | 2.700 | 1.279 | 0.617 |
| Space, 5,050 boxes in a pyramid, 60 | 5.548 | 5.700 | 11.607 | 19.479 | 10.377 | 4.787 |
| Space, 5,000 bodies in a pile, 200 | 3.950 | 3.927 | 6.777 | 14.021 | 8.968 | 3.600 |
| Space, 820 boxes in a pyramid, rest, 600 | 0.095 | 0.093 | 0.226 | 0.462 | 0.218 | 0.078 |
| Space, 5,000 bodies in a pile, rest, 200 | 4.004 | 3.933 | 6.838 | 13.248 | 8.657 | 3.576 |

Lyren is 1.9 to 2.8 times as fast as the SIMD builds of Box2D and Box3D. `rigid` solves
eight contacts at once, with two vectors of Wasm for eight numbers, and stays up to
1.2 times as fast as this port of it.

Since values [wait on the stack](../../../../coda/graph/webassembly.md) and no frame asks for
room, the Wasm has a little more than half of the bytes that it had and takes 4 % to 17 % less
time. The first steps gain more. The quick compiler that Node starts with keeps each local in
memory, and with that one alone a step of 820 boxes takes 27 % less time in the plane and 43 %
less in space.

The column with one contact at a time is this engine as it was before, built with the
same compiler. Four contacts at a time bring a factor of 1.7 to 3.0. The rest of the way
from the first version, which took 0.914 ms for 820 boxes in the plane and 3.383 ms in
space, is [the repair of a NaN](gaps.md#a-nan-is-fixed-where-its-bits-are-read), which
now happens only where a program reads the bits.

`rigid` needed a change for this. Wasm has no instruction for `fma`, so the library
as published calls a function for each lane there, and a step takes 4 to 11 times as
long as in the table. The table has a copy with a product and a sum in its place.

| Bytes of Wasm | Built for speed | Smallest | Smallest, gzip |
| --- | ---: | ---: | ---: |
| Lyren, plane | 25,784 | 26,444 | 9,776 |
| Box2D | 215,263 | 179,230 | 80,601 |
| `rigid`, plane | 165,853 | 79,028 | 34,626 |
| Lyren, space | 51,896 | 54,961 | 18,932 |
| Box3D | 543,020 | 471,024 | 211,792 |
| `rigid`, space | 328,653 | 142,816 | 58,410 |

Sizes do not compare like for like. Box2D and Box3D also hold joints, more
shapes, continuous collision and an allocator, and `rigid` holds the runtime of
Blood. The smallest build uses `-Oz` or `--opt z` where a compiler has it, then
`wasm-opt -Oz`. Lyren keeps its own modules
[short](../../../../coda/graph/webassembly.md#a-program-that-stays-short), so that step makes
them 3 and 6 percent longer. It repeats itself more, though, and gzip gets 11,392 and 21,680
bytes without it.

## Speed as a native program

A unit whose `main` steps an engine, as [flat_native.lyr](flat_native.lyr) does, builds with
`lyr build` for x86-64 and aarch64. Its vectors then live in the registers of the
processor. Mean milliseconds per step on x86-64, as above:

| Scene, steps | Lyren | Lyren as Wasm | Box2D | rigid |
| --- | ---: | ---: | ---: | ---: |
| Plane, 820 boxes in a pyramid, 600 | 0.136 | 0.173 | 0.215 | 0.065 |
| Plane, 5,050 boxes in a pyramid, 200 | 1.229 | 1.517 | 1.924 | 0.481 |
| Plane, 5,000 bodies in a pile, 300 | 1.174 | 1.241 | 1.564 | 0.511 |
| Plane, 820 boxes in a pyramid, rest, 600 | 0.022 | 0.026 | 0.039 | 0.009 |
| Plane, 5,000 bodies in a pile, rest, 300 | 1.226 | 1.277 | 1.597 | 0.535 |

| Scene, steps | Lyren | Lyren as Wasm | Box3D | rigid |
| --- | ---: | ---: | ---: | ---: |
| Space, 820 boxes in a pyramid, 200 | 0.525 | 0.636 | 0.741 | 0.172 |
| Space, 5,050 boxes in a pyramid, 60 | 5.019 | 5.526 | 6.884 | 1.613 |
| Space, 5,000 bodies in a pile, 200 | 3.748 | 4.044 | 5.993 | 1.724 |
| Space, 820 boxes in a pyramid, rest, 600 | 0.079 | 0.094 | 0.128 | 0.022 |
| Space, 5,000 bodies in a pile, rest, 200 | 3.742 | 4.019 | 5.946 | 1.359 |

Lyren is 1.3 to 1.8 times as fast as Box2D here and 1.4 to 1.6 times as fast as Box3D. Both of
them find AVX2 when they start and solve eight contacts at once, and Lyren does so
[in the plane](#two-bundles-with-avx2). In space it [still solves four](gaps.md#wider-registers).
`rigid` has eight lanes everywhere and `fma` in one instruction, and is 2.1 to 3.6 times
as fast.

Eight lanes save less than one might think. The same programs with AVX2 out of sight, in
milliseconds per step:

| Scene | Four lanes | Two bundles with AVX2 | Saved |
| --- | ---: | ---: | ---: |
| Plane, 820 boxes in a pyramid | 0.166 | 0.135 | 18 % |
| Plane, 5,050 boxes in a pyramid | 1.478 | 1.214 | 18 % |
| Plane, 5,000 bodies in a pile | 1.264 | 1.176 | 7 % |

Only the arithmetic of the solver has eight lanes. The speeds of the 16 bodies still come from
their rows and go back one by one, and each column of the contacts loads in two halves. Four
substeps take about two thirds of a step in these pyramids, and a sixth in the first 150
steps of the pile. The rest finds pairs and points.

Every scene ends with the same bits as in Wasm. A program with one scene has 46,570 bytes in
the plane, of which 7,169 are for AVX2, and 76,305 in space, without any library. For
aarch64 it has 41,328 and 76,996. Those ran in an emulator, with the same bits as well, so
there is no time for them yet.

### How this was measured

- Intel Xeon with AVX-512, a virtual machine with 4 cores, Linux. Node 22.24
  runs the Wasm, after a warm-up. The best of two or three runs counts.
- Lyren at `290ad498c` with the compiler that came with these tables, Box2D at
  `1b7aa84`, Box3D at `804557e`, Blood 0.0.23 with `--release --opt 3 --lto full`,
  Zig 0.17.1 as the C compiler with `-O3`, Binaryen 134.
- Four substeps of a step of 1/60 second in every engine. Sleep is off, except in
  the rows with rest.
- These scenes need more than 1 MiB. So the speed of Lyren comes from a compiler
  whose `fr_max_bytes` in [frames.lyr](../../../coda/frames.lyr) is 64 MiB, and from
  copies of this engine with room for 8 times as many bodies in the plane and 32 times
  as many in space. The sizes are those of the unchanged compiler and sources.
- The SIMD builds of Box2D and Box3D read their SSE2 code through a small header
  that maps it to Wasm SIMD.
- `bench/physics_wasm.py` in [blood_libs](https://github.com/mizchi/blood_libs)
  builds the other engines, runs all scenes and prints these tables. It takes a
  component from here with `--add rigid2:lyren=flat.wasm`.
- The native programs are from the compiler that came with this table. A second program
  without steps gives the time for the setup, which is subtracted. Box2D and Box3D are the
  same versions with the release settings of Clang, and all of them use one thread. The best
  of three runs counts, and Wasm ran in the same hour.
- The machine varies. Take differences below 10 % as none.

A fast engine that lets boxes sink would win for the wrong reason. In space, the
top box of 100 layers starts at 99.50 m, settles to 98.79 m within 60 steps, against
98.80 m in Box3D, and is at 98.83 m after 600. The deepest overlap in the pile after 600
steps is 0.27 m in the plane, against 0.28 m in `rigid`. In space it is 0.28 m, against
0.19 m in `rigid` and 0.15 m with one contact at a time. It goes up and down between
0.19 m and 0.28 m from step 400 to step 700, as the pile settles.
