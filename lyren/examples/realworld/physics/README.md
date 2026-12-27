# Rigid bodies in the plane and in space

Drop 5,000 boxes into a well, or watch a pyramid of 5,050 boxes stand. Two
physics engines in the full dialect run the scenes that Box2D and Box3D use
to measure themselves, and both compile to Wasm without a line of C.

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
lyr test lyren/examples/realworld/physics/flat_spec.lyr
cd lyren/examples/realworld/physics
lyr build --world flat.wit flat_main.lyr --out flat.wasm
lyr build --world solid.wit solid_main.lyr --out solid.wasm
lyr build --world solid_spec.wit solid_spec.lyr --out solid_spec.wasm
```

The tests in space go through Wasm, since the generator behind `lyr test`
[cannot compile that engine](gaps.md#limits-on-the-size-of-a-program). Any
host for components can call them. With Wasmtime 52, each test from 0 to 11
has to answer `true`:

```bash
for test in 0 1 2 3 4 5 6 7 8 9 10 11; do
  wasmtime run --invoke "passes($test)" solid_spec.wasm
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
| `*_grid.lyr` | A grid finds the pairs whose boxes overlap |
| `*_shape.lyr`, [solid_face.lyr](solid_face.lyr) | Which points two bodies share |
| [solid_contact.lyr](solid_contact.lyr) | From points to what the solver reads |
| `*_solver.lyr` | Push bodies apart, then take back the push's speed |
| `*_rest.lyr` | Put still bodies to rest, one by one |
| `*_step.lyr` | The order of all this |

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

- An exported function starts with empty memory and has 1 MiB. So a call runs
  a whole scene, with up to 1,023 bodies in the plane or 511 in space.
- `start` fixes the time step. Bodies cannot be removed.
- The pins, voxels and threads of the original are not here.
- One contact is solved at a time. The original solves eight with SIMD.

## Speed and size as Wasm

Mean milliseconds per step on one thread, setup excluded. Lower is better.

| Scene, steps | Lyren | Lyren, `wasm-opt -O3` | Box2D, scalar | Box2D, SIMD | rigid, SIMD |
| --- | ---: | ---: | ---: | ---: | ---: |
| Plane, 820 boxes in a pyramid, 600 | 0.914 | 0.850 | 0.760 | 0.422 | 0.182 |
| Plane, 5,050 boxes in a pyramid, 200 | 6.090 | 5.615 | 5.564 | 3.196 | 1.233 |
| Plane, 5,000 bodies in a pile, 300 | 3.452 | 3.167 | 3.967 | 2.653 | 1.097 |
| Plane, 820 boxes in a pyramid, rest, 600 | 0.103 | 0.095 | 0.137 | 0.075 | 0.024 |
| Plane, 5,000 bodies in a pile, rest, 300 | 3.525 | 3.204 | 3.999 | 2.682 | 1.032 |

| Scene, steps | Lyren | Lyren, `wasm-opt -O3` | Box3D, scalar | Box3D, SIMD | rigid, SIMD |
| --- | ---: | ---: | ---: | ---: | ---: |
| Space, 820 boxes in a pyramid, 200 | 3.383 | 3.138 | 2.675 | 1.274 | 0.578 |
| Space, 5,050 boxes in a pyramid, 60 | 23.178 | 21.271 | 19.637 | 10.484 | 4.436 |
| Space, 5,000 bodies in a pile, 200 | 11.543 | 10.739 | 13.562 | 8.704 | 3.496 |
| Space, 820 boxes in a pyramid, rest, 600 | 0.466 | 0.427 | 0.466 | 0.223 | 0.069 |
| Space, 5,000 bodies in a pile, rest, 200 | 11.734 | 10.986 | 13.986 | 9.773 | 3.653 |

Lyren takes between 0.8 and 1.3 times as long as the scalar builds of Box2D and
Box3D, and 1.2 to 2.7 times as long as their SIMD builds. `rigid` solves eight
contacts at once, with two vectors of Wasm for eight numbers, and is 3 to 7 times
as fast as this port of it. [Two gaps in compiled code](gaps.md#speed) explain that:
there are no lanes, and each operation repairs its NaN.

`rigid` needed a change for this. Wasm has no instruction for `fma`, so the library
as published calls a function for each lane there, and a step takes 4 to 11 times as
long as in the table. The table has a copy with a product and a sum in its place.

| Bytes of Wasm | Built for speed | Smallest | Smallest, gzip |
| --- | ---: | ---: | ---: |
| Lyren, plane | 67,194 | 35,341 | 9,457 |
| Box2D | 215,263 | 179,230 | 80,601 |
| `rigid`, plane | 165,853 | 79,028 | 34,626 |
| Lyren, space | 134,256 | 71,795 | 18,617 |
| Box3D | 543,020 | 471,024 | 211,792 |
| `rigid`, space | 328,653 | 142,816 | 58,410 |

Sizes do not compare like for like. Box2D and Box3D also hold joints, more
shapes, continuous collision and an allocator, and `rigid` holds the runtime of
Blood. The smallest build uses `-Oz` or `--opt z` where a compiler has it, then
`wasm-opt -Oz`.

Without Wasm, the same source is much further behind. The pyramid of 820 boxes in
the plane takes 15.9 ms per step as a program of the generator, against 0.32 ms
for Box2D and 0.064 ms for `rigid`. Floats there are
[software](gaps.md#native-programs).

### How this was measured

- Intel Xeon with AVX-512, a virtual machine with 4 cores, Linux. Node 22.24
  runs the Wasm, after a warm-up. The best of two or three runs counts.
- Lyren at `a324dda`, Box2D at `1b7aa84`, Box3D at `804557e`, Blood 0.0.23 with
  `--release --opt 3 --lto full`, Zig 0.17.1 as the C compiler with `-O3`,
  Binaryen 134.
- Four substeps of a step of 1/60 second in every engine. Sleep is off, except in
  the rows with rest.
- These scenes need more than 1 MiB. So the speed of Lyren comes from a compiler
  with `heap_pages` and `heap_bytes` in
  [heap.lyr](../../../coda/heap.lyr) set to 512 pages, and from copies of this
  engine with room for 8 times as many bodies in the plane and 32 times as many in
  space. The sizes are those of the unchanged compiler and sources.
- The SIMD builds of Box2D and Box3D read their SSE2 code through a small header
  that maps it to Wasm SIMD.
- `bench/physics_wasm.py` in [blood_libs](https://github.com/mizchi/blood_libs)
  builds the other engines, runs all scenes and prints these tables. It takes a
  component from here with `--add rigid2:lyren=flat.wasm`.
- The machine varies. Take differences below 10 % as none.

A fast engine that lets boxes sink would win for the wrong reason. In space, the
top box of 100 layers starts at 99.50 m, settles to 98.80 m within 60 steps, as
in Box3D, and is at 98.83 m after 600. The deepest overlap in the pile after 600
steps is 0.22 m, against 0.19 m in `rigid`. In the plane it is 0.29 m against
0.28 m.
