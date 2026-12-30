# Generated programs beside C++ and Rust

What a change to native code brings for the [programs of Are We Fast Yet](awfy/README.md)
and how far they still are from the original. All run on the same Apple silicon Mac. That
in C++ is built with `clang++ -O3`. Changes of the passes alone stand in
[optimizer.md](optimizer.md).

## Floating numbers in hardware · 2026-12-27

A generated program called a function on bits for each operation on an `f32` or an `f64`.
The lifter now [knows these functions](../../coda/lift/README.md#floating-numbers) and
writes one instruction for each sum, difference, product, quotient and comparison. The
least of 3 runs, in user milliseconds and in millions of instructions:

| Program | Before | After | C++ |
| --- | ---: | ---: | ---: |
| `mandelbrot` | 475 ms, 12,308 | 142 ms, 734 | 17 ms, 145 |
| `nbody` | 3,259 ms, 79,792 | 988 ms, 20,934 | 8 ms, 118 |
| `cd` | 580 ms, 16,878 | 194 ms, 6,545 | 19 ms, 452 |

The rest of `nbody` is `math.sqrt`, a hundred operations of the library in place of one
instruction, and numbers that go through memory and through integer registers.

The results are the same bits. 200,000 drawn rows of two `f32` and two `f64`, with NaNs,
infinities, subnormal numbers and results near the ends of the range, gave the same for all
fourteen operations in native code, in the functions on bits and in a model with exact
fractions.

## One NaN by the processor · 2026-12-27

On aarch64 a comparison of each result with itself and a choice followed every operation,
to give a NaN the bits of the format. A [bit of its mode](../../coda/arch/aarch64/README.md#floats-and-vectors)
now does that, so three instructions remain of eight. The least of 5 runs, in millions of
instructions and of cycles:

| Program | Before | After | C++ |
| --- | ---: | ---: | ---: |
| `mandelbrot` | 734, 613 | 467, 587 | 145, 75 |
| `nbody` | 20,937, 4,255 | 19,490, 4,104 | 118, 36 |
| `cd` | 6,545, 844 | 6,379, 832 | 452, 82 |

Few cycles go with them, since the processor did both beside the next operation. What an
operation waits for are the moves between the integer registers and the others.

## Recursions with a bound · 2026-12-29

The [original experiment](https://github.com/lyren-lang/lyren/pull/5505)
compared with `155ea1184`, before the [runtime retry](../../lyren/coda/recursion.md).
These figures do not measure the difference between the two Coda paths.

`permute`, `queens` and `towers` call themselves in a program with frames, which
[next_coda](../../lyren/coda/README.md) refused, so the generator compiled them. Their
proofs now bound the calls that nest, and `towers` got one for its disks. One run on
x86-64 under WSL2, in millions of instructions, and the median time of 50 runs of the whole
process in milliseconds:

| Program | Before | After | | Before | After |
| --- | ---: | ---: | ---: | ---: | ---: |
| `permute` | 678.8 | 344.9 | −49 % | 75.1 | 32.0 |
| `queens` | 370.0 | 161.3 | −56 % | 44.8 | 23.5 |
| `towers` | 530.5 | 330.0 | −38 % | 57.8 | 27.9 |

Each call of the cycle still asks for its 64 bytes of room, which the bound makes
certain. Without the question a call would take three instructions less.
