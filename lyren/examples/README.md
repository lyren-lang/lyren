# Lyren projects

Each project has its own build instructions and tests. The short programs in
[the guide](../../site/guide/examples/) isolate one idea for the Playground.
For individual language features, see the [compiler examples](../compiler/examples/).

## [os](os/README.md)

Boot a disk image and follow keyboard input to a window on the framebuffer.

Type a note, press Tab and pause the timer. Compare the framebuffer before
and after restoring focus. Try the damaged disk test to see where boot stops.

## [browser](browser/README.md)

Follow a CSS declaration through layout to the painted pixels.

Run the tour fixture. Navigate with Tab and Enter, resize the viewport, then
step through history. Compare the recorded trace with the painted frame.

## [js](js/README.md)

Compare interpreted and compiled execution of the same program.

Run `kernel.in` through both modes. For a limit of 64, the loop condition
changes from true to false between 6 and 7. Inspect the exported Wasm
function at that boundary.

## [compiler](compiler/README.md)

Trace an expression to stack instructions and inspect the correctness proof.

Give the compiler `7: x * (2 + 3)`. Both runs produce 35. Folding reduces
the peak stack depth from three to two. Change operand order in the model
to see why the proof needs more than this one example.

## [server](server/README.md)

Trace a request from incoming bytes to a routed HTTP response.

Send the same body to `POST /echo` and `POST /stats`. Follow the split
between parsing the request and choosing how to represent its response.

## [frontend](frontend/README.md)

Follow an input event through a state change and the next render.

Change the ferry departure on the generated board. Follow a connection
from timetable lookup through the transfer calculation to the rendered wait.

## [galois](galois/README.md)

Compute which field elements stay fixed under a group of automorphisms.

Start with a monic irreducible polynomial over the rationals. Use the
composition table to find two maps whose order matters, then compare the
fixed fields of the subgroups they generate.

## [physics](realworld/physics/README.md)

Stack boxes in the plane and in space with the solver design of Box2D v3 and
Box3D, compiled to Wasm. The solver takes four contacts at a time with SIMD.

Build `flat.wasm` and measure how high a pyramid stands after 300 steps. Turn on
rest and see how many boxes the engine no longer solves. The page compares speed
and size with both engines, and [lists what Lyren lacks](realworld/physics/gaps.md).
