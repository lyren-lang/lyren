# Matrix products

`env.std.linalg` holds the kernels that [autograd](../autograd/README.md) computes
with, on row-major `f32` matrices.

| Module | Holds | Runs on |
| --- | --- | --- |
| [products](products.lyr) | The interface of a product kernel and the portable one | Everything |
| [lanes](lanes.lyr) | The same product with SIMD | Native Coda programs |
| [accelerate](accelerate.lyr) | The same product by Apple's BLAS | Apple silicon, [linked](#link-the-adapter) |
| [activation](activation.lyr), [loss](loss.lyr) | Elementwise functions and softmax cross entropy with their slopes | Everything |

## Kernels

[products.sgemm](products.lyr) computes `C = A B + beta C`. The product descriptor
gives the dimensions after transposition, A of shape m × k and B of shape k × n.
The kernel checks all three slice lengths before writing. With zero beta it ignores
the old contents of C.

The portable kernel selects strides once and accumulates two rows by four
columns at a time. One row uses four sums, and a single column can be computed
as a row of the transposed product. It preserves the order of the dot product
and rounds the multiplication and addition separately. The
[scalar comparison](../../../tests/next/linalg/products.lyr) checks the
portable and SIMD kernels on 24,000 cases. These cover dimensions from 0 to
9, additional output widths from 14 to 23, all four transpose pairs and three
beta values.

In [lanes.sgemm](lanes.lyr) each lane accumulates one dot product in the same
order as the portable code. Four rows share a load of four weights, or sixteen
for contiguous data. The portable kernel covers short rows and columns.

[accelerate.sgemm](accelerate.lyr) checks the dimensions before calling C.
An empty dimension or a declined call takes the portable path. Accelerate may
use fused operations and a different reduction order, so allow for rounding.

## Link the adapter

`accelerate` needs Apple silicon and the Xcode command line tools. Name the
[linker script](darwin/ld.sh) in `LYREN_LD` for the build of a program that
imports it, as in the [example](../autograd/README.md#apple-accelerate).

The [build cache](../../build/README.md) keys the linker by its path. After an
edit in `darwin`, use another path to the script, or the old adapter stays.

The adapter borrows the slices for the duration of a call. The C stack limit of
1 MiB including the framework is an assumption. The interpreter and other
targets cannot run this import. [shim.c](darwin/shim.c) is copied unchanged from
[autograd_accelerate at ba6ffbd](https://github.com/mizchi/blood_libs/tree/ba6ffbd82acda5dba0d328756ebfcccfc034f61f/pkgs/autograd_accelerate)
under the [MIT license](darwin/LICENSE).
