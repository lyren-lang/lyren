# Rigid bodies in the plane and in space

Drop 5,000 boxes into a well, or watch a pyramid of 5,050 boxes stand. Two
physics engines in the full dialect run the scenes that Box2D and Box3D use
to measure themselves, and both compile to Wasm without a line of C. They solve
four contacts at a time with SIMD, and are [faster](#speed-and-size-as-wasm) there
than the SIMD builds of Box2D and Box3D. As [native programs](#speed-as-a-native-program)
they are about as fast as both.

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
lyr build --world solid_spec.wit solid_spec.lyr --out solid_spec.wasm
```

`lyr test` cannot run the tests, since the generator behind it
[has no vectors](gaps.md#vectors). So they are components, and any host for components
can call them. With Wasmtime 52, each test from 0 to 14 in the plane and from 0 to 12 in
space has to answer `true`:

```bash
for test in $(seq 0 14); do
  wasmtime run --invoke "passes($test)" flat_spec.wasm
done
for test in $(seq 0 12); do
  wasmtime run --invoke "passes($test)" solid_spec.wasm
done
```

On Linux with x86-64 the same tests also run as a [native program](#speed-as-a-native-program).
It answers `value 0` if all of them pass, and otherwise has bit `k` set for each test `k`
that does not:

```console
$ lyr build flat_native.lyr --out flat_native && ./flat_native
   Built  flat_native  56864 bytes through Coda
value 0
$ lyr build solid_native.lyr --out solid_native && ./solid_native
   Built  solid_native  100736 bytes through Coda
value 0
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

```lyr
let w := mut (stack.array u32 flat_words);
let c := mut (stack.array u32 pair_words);
flat_world.start w 0.0 (0.0 - 10.0) 0.016666668 true;
let floor := flat_world.add w 0.0 (0.0 - 1.0) 0.0 50.0 1.0 0.0 0.0;
let ball := flat_world.add w 0.0 5.0 0.0 0.0 0.0 0.5 1.0;
flat_world.set_material w ball 0.6 0.8;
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
- A branch becomes a choice in each lane. `simd.min` and `simd.max` clamp an impulse,
  and `select_lanes` takes the spring only where a point has sunk in.
- Contacts with a fixed body have colors of their own, and come last in each round.
- The last color takes the contacts of a body that has used up all others. Each of
  them has a bundle for itself.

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
- Four contacts are solved at a time. The original solves eight, for which Wasm needs
  two vectors.

## Speed and size as Wasm

Mean milliseconds per step on one thread, setup excluded. Lower is better.

| Scene, steps | Lyren | Lyren, `wasm-opt -O3` | Lyren, one contact at a time | Box2D, scalar | Box2D, SIMD | rigid, SIMD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Plane, 820 boxes in a pyramid, 600 | 0.198 | 0.189 | 0.616 | 0.762 | 0.423 | 0.183 |
| Plane, 5,050 boxes in a pyramid, 200 | 1.685 | 1.581 | 4.087 | 5.594 | 3.181 | 1.333 |
| Plane, 5,000 bodies in a pile, 300 | 1.528 | 1.348 | 2.477 | 4.004 | 2.647 | 1.006 |
| Plane, 820 boxes in a pyramid, rest, 600 | 0.031 | 0.028 | 0.071 | 0.137 | 0.075 | 0.024 |
| Plane, 5,000 bodies in a pile, rest, 300 | 1.612 | 1.411 | 2.513 | 4.050 | 2.717 | 1.031 |

| Scene, steps | Lyren | Lyren, `wasm-opt -O3` | Lyren, one contact at a time | Box3D, scalar | Box3D, SIMD | rigid, SIMD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Space, 820 boxes in a pyramid, 200 | 0.712 | 0.691 | 1.982 | 2.698 | 1.308 | 0.583 |
| Space, 5,050 boxes in a pyramid, 60 | 5.985 | 5.747 | 13.738 | 20.038 | 10.928 | 4.394 |
| Space, 5,000 bodies in a pile, 200 | 5.038 | 4.603 | 7.977 | 13.996 | 9.797 | 3.716 |
| Space, 820 boxes in a pyramid, rest, 600 | 0.107 | 0.103 | 0.272 | 0.466 | 0.270 | 0.070 |
| Space, 5,000 bodies in a pile, rest, 200 | 4.935 | 4.483 | 8.005 | 14.455 | 9.524 | 3.562 |

Lyren is 1.7 to 2.5 times as fast as the SIMD builds of Box2D and Box3D. `rigid` solves
eight contacts at once, with two vectors of Wasm for eight numbers, and stays 1.1 to
1.6 times as fast as this port of it.

The column with one contact at a time is this engine as it was before, built with the
same compiler. Four contacts at a time bring a factor of 1.6 to 3.1. The rest of the way
from the first version, which took 0.914 ms for 820 boxes in the plane and 3.383 ms in
space, is [the repair of a NaN](gaps.md#a-nan-is-fixed-where-its-bits-are-read), which
now happens only where a program reads the bits.

`rigid` needed a change for this. Wasm has no instruction for `fma`, so the library
as published calls a function for each lane there, and a step takes 4 to 11 times as
long as in the table. The table has a copy with a product and a sum in its place.

| Bytes of Wasm | Built for speed | Smallest | Smallest, gzip |
| --- | ---: | ---: | ---: |
| Lyren, plane | 66,610 | 32,846 | 10,561 |
| Box2D | 215,263 | 179,230 | 80,601 |
| `rigid`, plane | 165,853 | 79,028 | 34,626 |
| Lyren, space | 113,002 | 62,621 | 18,826 |
| Box3D | 543,020 | 471,024 | 211,792 |
| `rigid`, space | 328,653 | 142,816 | 58,410 |

Sizes do not compare like for like. Box2D and Box3D also hold joints, more
shapes, continuous collision and an allocator, and `rigid` holds the runtime of
Blood. The smallest build uses `-Oz` or `--opt z` where a compiler has it, then
`wasm-opt -Oz`.

## Speed as a native program

A unit whose `main` steps an engine, as [flat_native.lyr](flat_native.lyr) does, builds with
`lyr build` for x86-64 and aarch64. Its vectors then live in the registers of the
processor. Mean milliseconds per step on x86-64, as above:

| Scene, steps | Lyren | Lyren as Wasm | Box2D | rigid |
| --- | ---: | ---: | ---: | ---: |
| Plane, 820 boxes in a pyramid, 600 | 0.213 | 0.198 | 0.212 | 0.065 |
| Plane, 5,050 boxes in a pyramid, 200 | 1.829 | 1.693 | 1.986 | 0.460 |
| Plane, 5,000 bodies in a pile, 300 | 1.601 | 1.541 | 1.587 | 0.504 |
| Plane, 820 boxes in a pyramid, rest, 600 | 0.032 | 0.030 | 0.040 | 0.009 |
| Plane, 5,000 bodies in a pile, rest, 300 | 1.658 | 1.610 | 1.609 | 0.533 |

| Scene, steps | Lyren | Lyren as Wasm | Box3D | rigid |
| --- | ---: | ---: | ---: | ---: |
| Space, 820 boxes in a pyramid, 200 | 0.613 | 0.711 | 0.743 | 0.171 |
| Space, 5,050 boxes in a pyramid, 60 | 5.641 | 6.197 | 7.125 | 1.673 |
| Space, 5,000 bodies in a pile, 200 | 4.602 | 4.781 | 6.136 | 1.724 |
| Space, 820 boxes in a pyramid, rest, 600 | 0.093 | 0.107 | 0.132 | 0.022 |
| Space, 5,000 bodies in a pile, rest, 200 | 4.668 | 4.878 | 6.248 | 1.359 |

Lyren is as fast as Box2D here and 1.2 to 1.4 times as fast as Box3D. Both of them find AVX2
when they start and solve eight contacts at once. Lyren solves four, with SSE2, since a
program [cannot ask for more](gaps.md#wider-registers) yet. `rigid` has eight lanes and
`fma` in one instruction, and is 2.7 to 4.4 times as fast.

Every scene ends with the same bits as in Wasm. A program with one scene has 49,920 bytes in
the plane and 92,928 in space, without any library. For aarch64 it has 49,684 and 83,924.
Those ran in an emulator, with the same bits as well, so there is no time for them yet.

### How this was measured

- Intel Xeon with AVX-512, a virtual machine with 4 cores, Linux. Node 22.24
  runs the Wasm, after a warm-up. The best of two or three runs counts.
- Lyren at `909c976` with the vectors that came with this engine, Box2D at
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
