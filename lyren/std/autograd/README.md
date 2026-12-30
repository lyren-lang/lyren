# Reverse-mode automatic differentiation

`env.std.autograd` records operations on row-major `f32` matrices. A backward pass
gives the gradient of a scalar loss with respect to every input and intermediate
matrix. A scalar is a 1 × 1 matrix.

## Fit a line

For samples 1, 2 and 3, the squared error of predicting `wx` instead of `2x` sums to
`14(w - 2)²`. At zero weight the loss is 56 and its derivative is −56.
[linear.lyr](../../../tests/next/autograd/linear.lyr) computes both.

```lyren full
let env.core.(
  array.(array, slice),
  effect.(attempt, fail),
  failure.(bounds),
  mem.(arena, mut),
  num.(f32),
)
let env.std.autograd

let main :=
  | () -> with attempt
    let room := arena 1024
    let t    := mut (autograd.empty_in room)
    let samples : array f32 3 := [1, 2, 3]
    let offsets : array f32 3 := [-2, -4, -6]
    let x      := autograd.leaf 3 1 samples[0..3] t
    let w      := autograd.scalar 0 t
    let b      := autograd.leaf 3 1 offsets[0..3] t
    let y      := autograd.linear x    w    t
    let diff   := autograd.add    y    b    t
    let square := autograd.mul    diff diff t
    let loss   := autograd.sum square t
    autograd.backward loss t
    (first (autograd.value loss t), first (autograd.grad w t))

let first : slice f32 -> f32 / fail bounds :=
  | data -> data[0]
```

Run the example and the [suite](spec.lyr) from the repository root after `./x boot`.

```sh
lyr=$(cat .work/boot-path)
"$lyr" exec tests/next/autograd/linear.lyr
# value ok (56, -56)
"$lyr" test //std/autograd:spec
```

[train.lyr](../../../tests/next/autograd/train.lyr) uses positive targets and
`autograd.squared_error prediction target t` to compute the same loss in one
step. It reads the gradient, updates the weight with learning rate 1/32, calls
`autograd.clear t` and records the calculation again.
The first step takes the weight from 0 to 1.75.
After ten steps the `f32` weight rounds to 2.

## Tape

| Call | Result |
| --- | --- |
| `empty_in provider` | An empty tape using the caller's storage provider |
| `leaf rows cols data t` | A variable holding a copy of the `slice f32` |
| `scalar x t` | A leaf holding one `f32` |
| `shape x t` | The pair of row and column counts |
| `value x t`, `grad x t` | A borrowed `slice f32` in row order, with the shape of `x` |
| `backward loss t` | Seed a scalar loss with 1 and compute gradients |
| `pull y seed t` | Compute the gradient of the dot product of `y` and `seed` |
| `clear t` | Discard all steps, keeping the buffers for reuse |

Record one operation at a time, passing the mutable tape last. A variable belongs
to the tape that returned it. A clear changes the generation, so an old handle
fails even after another leaf takes its slot. Two different tapes can have the
same slot and generation. Keep their handles separate. Use the functions above to
read the tape and finish using borrowed slices before changing it.

Both dimensions must be positive and their product must fit a `u32` and equal the
number of items. Incompatible shapes, stale or missing slots, invalid class indices
and wrong seed lengths fail with `bounds`. A rejected seed leaves previous gradients
intact. Storage refusal raises `oom` without publishing a partial step. The tape owns
the saved values, gradients and scratch space. Recording may grow them. The default
backward pass allocates nothing and needs no host services.

The tape keeps one gradient slot per visible scalar. Saved partial derivatives
occupy only the value buffer. `scale` stores its factor once, and `relu` and
`exp` get their slopes from their outputs. A new pull zeros only steps reached
by the preceding pull. The tape's `active` field holds the length of the prefix
through that root. Later steps cannot contribute, so reset skips them. A clear
sets the prefix length to zero and keeps the scratch buffer at its largest size.
Use `empty_in` to construct tapes. Code that inspects a step directly must use
`start` for values and `adj` for gradients. Prefer `value` and `grad` to indexing
these buffers.

## Operations and laws

Each successful pull replaces the previous gradients. It visits the recorded steps
in reverse order, adding each contribution to its input's gradient. Thus `mul x x`
with seed `g` gives `2gx`, including when `x` itself was computed. Unreachable steps
have zero gradient and their rules do not run. A fresh leaf has zero gradient.

| Call | Value | Contribution for output gradient G |
| --- | --- | --- |
| `add a b t` | A + B | G, G |
| `sub a b t` | A − B | G, −G |
| `mul a b t` | A × B elementwise | G × B, G × A |
| `divide a b t` | A / B elementwise | G / B, −G × (A / B) / B |
| `scale x by t` | X × by | G × by |
| `sum x t` | Sum of all entries | G at every entry |
| `squared_error x y t` | Sum of (X − Y)² over all entries | 2 G (X − Y), −2 G (X − Y) |
| `linear x w t` | X Wᵀ | G W, Gᵀ X |
| `through rule x t` | First member of `rule xᵢ` at each entry | G times the second member |
| `relu x t` | max(0, X) | G above zero, 0 elsewhere |
| `exp x t`, `log x t` | Exponential and natural logarithm | G × exp(X), G / X |
| `sigmoid x t` | S = 1 / (1 + exp(−X)) | G × S × (1 − S) |
| `silu x t` | X × S | G × (S + X × S × (1 − S)) |
| `softplus x t` | log(1 + exp(X)) | G × S |
| `cross_entropy scores labels t` | Mean negative log probability of the chosen class in each row | G × (softmax − one-hot labels) / rows |

For the first four operations B may have one row or as many rows as A. Its width
must divide the width of A. B repeats across the row, then down the rows if needed.
The gradient sums over all copies. In `linear`, X and W must have equal widths.
Each row of W produces one column of the output.

`squared_error` requires identical shapes. It records one scalar and recomputes
the differences in reverse, multiplying each by the seed before doubling.
Use separate `sub`, `mul` and `sum` calls when you need intermediate values
or gradients, or want to broadcast a target.

The formulas describe real derivatives at finite, differentiable inputs. Arithmetic
rounds to `f32` and can give infinities or NaNs. The
[activation rules](activation.lyr) evaluate `exp`, sigmoid, SiLU and softplus
in `f64`. For inputs in [−80, 80] they use short series after range
reduction. Close to an `f32` rounding midpoint they retry with the full
[math](../next/math.md) functions. Arguments outside that interval also take
the full path. The [rounding test](../../../tests/next/autograd/rounding.lyr)
compares both values and gradients with those formulas.

Cross entropy takes one zero-based `u32` label per row and subtracts the
largest score before exponentiation. When the target has the largest score,
`log1p` keeps [small losses and their gradients](../../../tests/next/autograd/confident.lyr).
[The classifier](../../../tests/next/autograd/classifier.lyr) checks a tie at
10,000. [The other examples](../../../tests/next/autograd/transcript.txt) check
unequal scores, rejected labels and activation derivatives in both execution modes.
The CLI transcript runs them independently of the package suite.

## Matrix products

[products.sgemm](products.lyr) computes `C = A B + beta C`. The product descriptor
gives the dimensions after transposition, A of shape m × k and B of shape k × n.
The kernel checks all three slice lengths before writing. With zero beta it ignores
the old contents of C. Forward evaluation uses beta 0 and the two backward products
use beta 1 to add to existing gradients.

The portable kernel selects strides once and accumulates two rows by four
columns at a time. One row uses four sums, and a single column can be computed
as a row of the transposed product. It preserves the order of the dot product
and rounds the multiplication and addition separately. The
[scalar comparison](../../../tests/next/autograd/products.lyr) checks the
portable and SIMD kernels on 24,000 cases. These cover dimensions from 0 to
9, additional output widths from 14 to 23, all four transpose pairs and three
beta values. The [benchmark](../../../.x/bench/autograd.md) gives the
[performance KPIs](../../../.x/bench/autograd.md#performance-kpis) for a full pass.

To supply a [kernel](products.lyr), pass it first to `linear_with` for recording
and to `pull_with` or `backward_with` for the reverse pass. It must implement the
same products. A failing custom kernel can leave partial gradients. Repeat the pull
with a working kernel before reading them.

The interface follows the matrix convention of
[Blood's autograd](https://github.com/mizchi/blood_libs/tree/main/pkgs/autograd).
For forward derivatives of a scalar function see [dual numbers](../next/math.md#slopes).

### SIMD

For a native Coda build, import `env.std.autograd.lanes` and supply
[lanes.sgemm](lanes.lyr) to both passes. Each lane accumulates one dot
product in the same order as the portable code. Four rows share a load
of four weights, or sixteen for contiguous data. The portable kernel
covers short rows and columns. This choice needs no external library.

### Apple Accelerate

On Apple silicon with the Xcode command line tools, import
`let env.std.(autograd, autograd.accelerate)`. Use
`autograd.linear_with accelerate.sgemm x w t` and
`autograd.backward_with accelerate.sgemm loss t` for a scalar loss, or
`autograd.pull_with accelerate.sgemm y seed t` for a matrix output.
These send the forward product and both gradient products to
`cblas_sgemm`. Existing `linear`, `backward` and `pull` calls stay portable.

Run the [example](../../../tests/next/autograd/accelerate.lyr) from the root
after `./x boot`. The seven checks cover availability, forward values,
both gradients, shared inputs, subranges and zero beta or inner dimension.

```sh
lyr=$(cat .work/boot-path)
LYREN_LD="$PWD/lyren/std/autograd/darwin/ld.sh" \
  "$lyr" exec --native tests/next/autograd/accelerate.lyr
# value ok (true, true, true, true, true, true, true)
```

Use the same `LYREN_LD` setting with `"$lyr" build --dialect full`.
The [linker script](darwin/ld.sh) compiles the [C adapter](darwin/shim.c)
and links the system Accelerate framework. The adapter is copied unchanged
from [autograd_accelerate at ba6ffbd](https://github.com/mizchi/blood_libs/tree/ba6ffbd82acda5dba0d328756ebfcccfc034f61f/pkgs/autograd_accelerate)
under the [MIT license](darwin/LICENSE). Both calls use the
[native import contract](../../coda/README.md#native-calls).
The adapter borrows the slices for the duration of the call. The C stack
limit of 1 MiB including Accelerate is an assumption. The
[build cache](../../build/README.md) keys the linker by path. If you edit the
adapter or linker in place, use a new linker path to force a fresh link.

[accelerate.sgemm](accelerate.lyr) checks the dimensions before calling C.
An empty dimension or a declined call takes the portable path. This fallback
still requires a linked program. `accelerate.available ()` reports the
linked adapter's status. The interpreter and other targets cannot run these
imports. Accelerate may use fused operations and a different reduction
order, so allow for rounding in both outputs and gradients.
