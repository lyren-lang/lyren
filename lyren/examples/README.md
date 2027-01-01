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

Count votes over HTTP with a function from a request to a reply.

Follow one vote from its line in `app` to the state of the next request. Then ask the
same function without a port, with a script of requests.

## [frontend](frontend/README.md)

Show votes on a web page whose buttons are values of the type `message`.

Follow one click from `button vote` through `change` to the next page. Then click the
same page without a browser, with a script.

## [galois](galois/README.md)

Compute which field elements stay fixed under a group of automorphisms.

Start with a monic irreducible polynomial over the rationals. Use the
composition table to find two maps whose order matters, then compare the
fixed fields of the subgroups they generate.

## [tally](tally/README.md)

Keep a report correct while the evidence behind it changes.

Remove one of two witnesses and see the same report. Then remove a pair
together and compare it with the sum of both single changes.

## [raytrace](raytrace/README.md)

Trace rays from a camera to balls on a checkered floor and write the picture.

Render a PPM image, or preview it in the terminal with colour half blocks. Set the
mirror bounces to zero and see the large ball turn flat. Then follow one pixel from
`shoot` through `trace` to the three bytes it writes.

## [autograd](autograd/README.md)

Train a classifier for images on an Apple GPU and compare it with MLX and PyTorch.

Run five epochs of MNIST. The losses agree with the other libraries, and the times
do not. Follow one step from the batch to the update of the weights to see why.

## [gradients](gradients/README.md)

Fit a curve, steer a craft and train a network with derivatives from the compiler.

Steer around the pillar first. Move the pillar or the goal, run it again and see another
way around, without a line of calculus to change.

## [editor](editor/README.md)

Edit a file in the terminal with search as you type and colours for Lyren.

Open a `.lyr` file, type a `"""` and watch the rows below it turn green. Then run the
same editor without a terminal from a script of keys, and follow one key from
`editor.press` to the rows it draws.

## [physics](realworld/physics/README.md)

Stack boxes in the plane and in space with the solver design of Box2D v3 and
Box3D, compiled to Wasm. The solver takes four contacts at a time with SIMD.

Build `flat.wasm` and measure how high a pyramid stands after 300 steps. Turn on
rest and see how many boxes the engine no longer solves. The page compares speed
and size with both engines, and [lists what Lyren lacks](realworld/physics/gaps.md).
