# aarch64

On [macOS](../../system/README.md#macos) this backend writes AArch64
[object files](#object-file) that C can call into, or [programs](#programs) such as
the [bootstrap filters](../../../lyren/build/native_darwin.md#filters-through-coda).
The [shared code](../../machine/README.md) assigns locations and checks them.

## Registers

| Registers | Use |
| --- | --- |
| x0 to x14 | Values, and the inputs and results of calls. A call may change them all |
| x19 to x25 | Values that live across a call. A function restores those that it uses |
| Slots | Values that found no register |
| v0 to v7, v16 to v28 | [Floats and vectors](#floats-and-vectors), and the inputs and results of calls among them in this order. A call may change them all |
| x15 to x17, v29 to v31 | Scratch registers. x15 can hold the base of a [run of byte accesses or word loads](scales.lyr) |
| x26 to x28 | The room, the units and the memory of a [program](#programs) |
| x18 | The system owns it |
| x29, x30, sp | Frames and return addresses |

## Encoder

[encoder.lyr](encoder.lyr) has one function for each form of an instruction that
the lowerer writes, and [branches.lyr](branches.lyr) has the branches. A literal
takes one to four instructions. The
[suite](../../../tests/compiler/coda/machine/README.md#instructions) compares the
words with those of an assembler, which takes no part in a build.

## Operations

[forms.lyr](forms.lyr) lets sums, differences and comparisons hold 0 to 4095,
that many pages of 4096, or −4095 to −1. A negative comparison uses `cmn`.
Division by zero traps in Coda and gives zero here, so the code checks the
divisor unless it is a nonzero literal. An operation without a use has no
code, except for that test.

A number of 64 bits can take four instructions, one for each quarter. From three on,
`ldr` reads it from [behind the function](behind.lyr) instead, where each number stands
once. That takes one instruction and needs no register before the use, so it also serves
a function with calls. `ldr` gets 1 MiB far, so a function with more than 65,536 bytes
of cells makes its literals in the code. One with more than 64 such numbers makes the
others there.

A module has a literal of its own for each use. Where no instruction holds it and it takes
two or more to make, [alike.lyr](alike.lyr) lets a later use in the same or a dominated block read the
register of the first one. In a function with a call the value may need a register that the
function has to save, and saving and restoring it take two instructions. So such a function
first counts what the later uses of each literal would save and shares only those that save
more than two. A call right in front of a `trap` does not count, because nothing is read
after it, and so a lifted program that reports a failure that way shares at once. At most
four literals of a function are shared.

[early.lyr](early.lyr) takes loops without a call outermost first. It
[moves](../../machine/upward.lyr) one copy of each chosen literal to the end
of the block before the loop. Even a word that one `mov` makes, as a limit that `cmp`
cannot hold, or a [short float](wides.lyr) saves an instruction per use. Among
[32 candidates](candidates.lyr) the weakest of these yields to a literal that takes
more. Up to four words and eight floats go by depth, then by saving. Loops with calls
go innermost first and keep only words that save four instructions per turn.
Functions with more than 1,024 blocks or 4,095 edges stay as they are.

`and`, `or` and `xor` hold a literal in themselves if it is a run of ones that repeats, as
`0x00ff00ff`, `0x7f7f7f7f` or `0xfffffff0`. [patterns.lyr](patterns.lyr) finds the 12 bits
that stand for it. A literal of 64 bits needs two equal halves for that, or ones at its
bottom and zeros above them for `and`.

A power of two as the divisor of an unsigned division turns into a shift or a mask.
For a word and any other literal above 2, [the quotient](quotients.lyr) comes from
the upper half of a 64-bit product by shifting (and adding the dividend when needed),
and the rest is what so many times the literal leaves of the word. That is more
instructions in fewer cycles, and the literal needs no register outside of them. The
other divisions stay, also the rest of a division by 1.

An i32 in a register has zeros above it, since an instruction that writes 32 bits
clears the rest. So an operation that takes the result of `extend_u` takes the word
itself, see [zeros.lyr](zeros.lyr). If something else reads the result, `extend_u` only
needs a move, and none if both values share a register. A literal that comes to an
operation on 64 bits this way is never below zero.

[scales.lyr](scales.lyr) folds a logical shift into `add`, `and`, `orr`, `eor` or the
right side of `sub`. Products and unsigned quotients by powers of two work too.
The shift needs a fixed count, the same width and block, and a single reader.
A low mask after a logical right shift selects a field within the word with `ubfx`.

The [generator](../../../lyren/generate/lowering.md) adds 2^31 to both sides of
a signed comparison of 32 bits so S0 can compare them as unsigned words. This
flips only the sign bit. [scales.lyr](scales.lyr) compares the original
words in signed order when both sums belong to this block and have no other
reader. One side may instead be a literal whose original value fits
[`cmp` or `cmn`](forms.lyr), including a multiple of 4096 or a small negative.
The [tests](../../../tests/compiler/coda/graph/modules/compared.coda) keep
the sums when an edge needs one, a bias differs or the operation is on i64.

For [#3829](https://github.com/ubugeeei-prod/lyren/issues/3829), build
`lyr build --dialect full .x/bench/awfy/bounce.lyr --out .work/bounce` after
`./x boot` on each revision. In `otool -tvV .work/bounce` the tests of position
now compare with 500 and 0 directly. On an M2 Max against `ac8e465f8`, nine
alternating pairs after a warm-up under `/usr/bin/time -l` gave median retired
instruction counts of 755.54 and 644.11 million. Both printed `Bounce 1500`.

## Floats and vectors

A [float](../../graph/floats.md) and a [vector](../../graph/vectors.md) live in v registers,
or in a [slot](../../machine/README.md#where-values-live). A vector takes two words of the
frame. An `f32` can have anything above it, in a register and in a slot. Every aarch64 has
these registers and all instructions that the lowerer writes for them.

A value that lives across a call is in a slot. A [function of
C](../../system/README.md#functions-of-c) keeps the lower half of `v8` to `v15` for its
caller, so no value is there, and an entry has nothing to put aside.

- `fpcr` says how the processor rounds, whether it keeps subnormal numbers and whether an
  operation may fault. A standalone program for Linux sets it where it starts. For
  macOS and for a linked program for Linux, an entry and a program keep the one of their
  caller in their [frame](frame.lyr) and give it back. A function of the system or of C runs
  with that one too; a [function of C](../../system/README.md#functions-of-c) gets its first
  eight floats in `s0` or `d0` to `s7` or `d7`, further ones packed on the stack on macOS or
  in 8-byte slots on Linux, and returns a float in `s0` or `d0`.
- To set `fpcr` and give it back takes far longer than a short function does. So a module that
  cannot tell its mode never touches it. Such a module has [no operation](modes.lyr) on floats
  and no vector, and may still move floats. It also has no import, since a function of C can
  change `fpcr` and the next one gets that of the caller all the same.
- One bit of `fpcr` is set, `DN`. The processor would hand on the bits of a NaN that goes
  in, and with this bit each NaN that an operation gives is the one of the format. So no
  instruction has to look for one.
- `fcvtzu` and `fcvtzs` take the nearest word if the float has none. So the number without
  its fraction is compared with both ends of the word before, and a NaN is not below the
  upper one.
- `fmov` writes a [short float](wides.lyr), such as 1.0 or 0.5, without a register for words.

Most operations on vectors are one instruction, and that writes a register of its own. So an
operand that is still needed takes no copy. These take more:

| Operation | Written as |
| --- | --- |
| `vmul` of `i64` | The products of both lanes, made in registers for words |
| `vfmin`, `vfmax` | `fcmgt` and a choice. `fmin` has another answer for a NaN and for two zeros |
| `vselect` | `bsl`, `bit` or `bif`, whichever writes over an operand that nobody needs, or a copy of the mask and `bsl` |
| A shift by a value | `dup` puts the number in each lane, below zero for a shift to the right, and `ushl` or `sshl` shifts |
| `vbits` | `ushr`, up to three of `usra` that collect the bits of each half, and a sum |
| `shuffle` | One of `zip`, `uzp`, `trn`, `ext`, `rev64` or `dup` if it moves the lanes so. Groups of four bytes move one by one otherwise, from the vector that has more of them in their places. `tbl` does all others, see [shuffles.lyr](shuffles.lyr) |

A `simd f32 8` or a `simd f32 16` of Lyren is two or four vectors, and each operation on it so
many instructions. SVE has longer registers, but how long is known only when a program runs.

### Words that are the bits of a float

An access has words and no floats, so a float in the memory goes through `from_bits` and
`bits`. A word that has no other use
[gets a register for floats](../../machine/README.md#words-that-are-bits-of-floats):
`load64` and `store64` of it are `ldr d` and `str d`, those of 32 bits are `ldr s` and
`str s`, with the same test of the address, and `bits` and `from_bits` move it between
two such registers or are nothing at all.

## References

A [reference](../../graph/references.md#on-a-processor) is an address of code. `adr` computes
it from its own place and gets 1 MiB far. A program can be longer, and a function further
down has no place yet when its reference is written. So `adr` names the function only if that
stands near enough above. For any other one it names a jump two instructions behind itself,
which gets 128 MiB far:

```text
adr x3, .+8
b   .+8
b   FUNCTION
```

A call brings the reference into x15 before the inputs move, and `blr` or `br` takes it from
there. Neither these moves nor the end of the frame uses that register.

## Atomic forms

`ldar` and `stlr` order an [atomic form](../../graph/atomics.md) as `acquire` and `release` do,
and the processor keeps a `stlr` before a later `ldar`, so they serve `seq_cst` too. A
`relaxed` load or store is a plain one. Whatever reads and writes is a loop:

```text
again: ldaxr w0, [x15]
       add   w16, w0, w1
       stlxr w17, w16, [x15]
       cbnz  w17, again
```

- It is as strong as `acq_rel` for every order. Each aarch64 has these instructions. Those of
  version 8.1, which need no loop, are not used.
- The address goes to x15, since these instructions add no offset. Then the loop may need more
  registers than x16 and x17. [atomics.lyr](atomics.lyr) borrows one or two that can have a
  value, and `fmov` keeps that in v30 or v31.
- No instruction in the loop goes to the memory but the two themselves. A literal is written
  there, into the register that `stlxr` answers in.
- The comparison with a word of one or two bytes takes only these of the expected one.
- `tst` looks at the lowest bits of the address, behind a comparison with the end if any.

## Calls and frames

The first 15 words among the inputs and results stand in x0, x1 and so on, and the first 21
floats and vectors in v0, v1 and so on. The others go through words above the [frame of the
entry](frame.lyr), which every function finds with x29. The caller fills them right before
it jumps, and the function empties them first. So one place serves all functions, and a
tail call needs no deeper stack. A module without such values has no such words. This
convention is private to Coda. A tail call takes down the frame and jumps.

A [frame](frame.lyr) has the return address and the registers that the function
restores, then the slots above them. A function that calls nothing and has all values in
x0 to x14 has no frame. The stack pointer stays a multiple of 16. One with no slot whose
calls all go to a `trap` takes its frame and looks for room right before them.

An exported function has an [entry](entry.lyr) with the type
`uint32_t name(const uint64_t *inputs, uint64_t *results)`.

| Answer | Meaning |
| --- | --- |
| 0 | The function returned, and its results are written with zeros above an i32 or an f32. A [float](#floats-and-vectors) is its bits |
| 1 | The function reached a trap |
| 2 | A call found no room, since the stack may grow by 256 KiB. The interpreter calls this `inconclusive room`, not a trap |

The entry keeps x29 on its own frame. So a trap can leave from any depth by
moving x29 to the stack pointer. The functions that it leaves do not restore their
registers then, so the entry keeps them for the caller: each pair of x19 to x28 that
some function of the module changes. Most small modules change none. This is known behind
the last function, so the ways out stand there, and a trap gets to them through a jump
in front of the first one. A program keeps all of them.

## Object file

[object.lyr](../../system/macos/object.lyr) puts the header of a Mach-O file in front of the code
and a symbol for each export behind it. A linker for macOS 13 or later takes
it, and a C program can call the exports.

[exports_main.lyr](../../targets/exports_main.lyr), the target `//coda/targets:exports`, reads
a module and writes the file. On a Mac with Apple silicon, build it with the tools of `./x boot`:

```sh
lyr build //coda/targets:exports --profile dev
tools=$(dirname "$(cat .work/boot-path)")/workspace-tools
P=.work/dev/coda+targets
"$tools/darwin_arm64" < "$P/exports.b0" > "$P/exports.o"
cc "$P/exports.o" -o "$P/exports"
```

Then lower a module and call it. [Try it](../../README.md#try-it) builds `coda_asm`.

```sh
P=.work/dev/coda+targets
.work/dev/coda+graph/coda_asm < coda/examples/sum.coda | "$P/exports" > "$P/sum.o"
cat > "$P/main.c" <<'END'
#include <stdint.h>
#include <stdio.h>

uint32_t sum(const uint64_t *inputs, uint64_t *results);

int main(void) {
  uint64_t inputs[] = {100}, results[1];
  uint32_t end = sum(inputs, results);
  printf("%u %llu\n", end, results[0]);
}
END
cc "$P/main.c" "$P/sum.o" -o "$P/sum" && "$P/sum"
```

This prints `0 5050`. The answers of the tool are those for the
[spots](../../machine/README.md#print-the-spots), with an object file in the place of the
lines. `unsupported instruction` means that the module has an
[action](../../graph/README.md#actions), an [atomic form](../../graph/atomics.md) or a
[thread](../../graph/threads.md), since C brings no memory, streams or units for it. The file is
written last, so a refused module leaves no part of one.

## Programs

[program_main.lyr](../../targets/program_main.lyr) makes a program of a module that has one
export, `main` without inputs and results. Its target is `//coda/targets:aarch64_macos`. Build
it like the tool above and assemble an [example](../../examples/reverse.coda) with the tool of
the [first page](../../README.md#try-it). The program writes its input backwards.

```sh
.work/dev/coda+graph/coda_asm < coda/examples/reverse.coda | "$P/aarch64_macos" > "$P/reverse.o"
cc "$P/reverse.o" -o "$P/reverse"
printf 'hello, world' | "$P/reverse"
```

The answers of the tool are those of `//coda/targets:exports`, with two differences.
`unsupported exports` means that `main` is not the only export or has an input
or a result. A module that is too much for one run gives a
[rest](../../machine/README.md#several-runs) for the next one.

A program ends with a [status and a line](../../system/README.md#how-a-program-ends).

A `lyr build` profile with `optimize := true` and backend `native` (on macOS)
or `aarch64_macos` sends the C0 image through `lift`, `optimize`, and
`aarch64_macos` in [optimize.lyr](../../../lyren/build/optimize.lyr), falling back
to `darwin_arm64` if any step refuses the image, matching
[Linux builds](../x64/README.md#programs-of-lyr-build).

### For Linux

`//coda/targets:aarch64_linux` writes a static program that needs no linker and no library,
or an ELF64 relocatable object file for a linker if the module imports a
[function of C](../../system/README.md#functions-of-c):

```sh
lyr build //coda/targets:aarch64_linux --profile dev
.work/dev/coda+graph/coda_asm < coda/examples/reverse.coda | "$P/aarch64_linux" > "$P/reverse"
chmod +x "$P/reverse"
```

[linux.lyr](linux.lyr) has the steps that only Linux needs, [linked.lyr](linked.lyr) the
AAPCS64 bridges and C-runtime entry for linked programs, and [layout.lyr](layout.lyr) the
fixed addresses of the parts below. The functions have the same code as for macOS.

### Memory and streams

A program has one region of zeros: a stack, then 64 KiB with the buffers, then the pages
of the module. x28 holds the place where these pages begin. On macOS [start.lyr](../../system/macos/start.lyr) maps the
region with `mmap` and opens it with `mprotect`, all but a guard page of 16 KiB below
the stack and what is [behind the memory](outside.md). For Linux it is a part of the file, and it has
64 KiB more for the frame that x29 stands on. On both systems the size of the stack can
[come from the charges](../../system/README.md#linux).

If the module counts units, [access.lyr](access.lyr) compares an address with the size of the memory
before it loads or stores, unless something before it [says that it is inside](../../machine/README.md#accesses-that-are-inside). A word
adds 3 to the address first, in 64 bits, so the sum cannot start again at zero. The
instruction holds the size of up to 255 pages. For a larger memory the size is in x17,
less 3 for a word. An address that is a literal is compared when the code is written. A
`check` or switch can branch on zero directly, including for unsigned `0 < x`
and `x < 1`. A conditional select still needs the flags. For floats, `fcmp` sets C
and V on a NaN. Branches and word results use EQ, MI and LS for `=`, `<` and `≤`.

[streams.lyr](streams.lyr) has a routine that takes one byte of the input and
one that gives a byte to the output, as well as the routines for `send` and
`stop`. Each buffer has 16 KiB. The routines change no other register than x15
to x17, so a value can stay in x0 to x14. The output goes out before the
program waits for more input, before `send`, and at the end. An input that has
ended is not asked again. A program that uses `send` leaves the broken-pipe
signal as it is.

On macOS a program can have [threads](../../system/README.md#threads). Their state, with a table, stands
in the 16 KiB between the buffers and the memory. Each has x26 and x29 for itself and shares x28.

### Wide accesses and ranges

[access.lyr](access.lyr) has the accesses of two and eight bytes as well. In a comparison they
add 1 and 7 to the address first. They need no aligned address.

The [routines](ranges.lyr) take x15 to x17 and save x0 and x1 on the stack.
Before writing, even for zero bytes, `fill` checks its end in 64 bits and `copy`
checks the later start plus the common count in 64 bits to cover both ends.

For more than 32 bytes, `copy` saves the final block in copy order in q31, x0
and x1. Copy two 32-byte blocks per round, then one if needed. Load each
block into q29 and q30 before storing it. Work backwards for a target inside
the source. The saved block and the last store agree wherever they overlap.
For two to 32 bytes the first and last words of two, four, eight or sixteen
bytes cover the range. Both loads precede either store. A single byte needs
just one access on each side. For `fill` the low byte repeats in each word
and the first and last stores may overlap even for a pair.

[Suite 64](../../../tests/compiler/coda/machine/programs.txt) checks individual
ranges and the bytes left after a trap. To sweep counts 0 to 260, 4096 and 65536
at every alignment modulo 32, build the [program](#programs) of
[pairs.coda](../../../tests/compiler/coda/machine/pairs.coda) with only `main`
exported. Each copy starts with a sequence of bytes and checks the destination
against the sequence. A mismatch traps. Run it on Apple silicon with the tool
above.

```sh
sed -E '/^  export @(move|stamp|copy|fill)$/d' tests/compiler/coda/machine/pairs.coda |
  .work/dev/coda+graph/coda_asm | "$P/aarch64_macos" > "$P/pairs.o"
sdk=$(xcrun --sdk macosx --show-sdk-path)
cc -isysroot "$sdk" "$P/pairs.o" -o "$P/pairs" && "$P/pairs"
```

### Units and room

The room is in x26. Each `enter` takes room and each `leave` gives it back.
The remaining units are x27 less the debt that [debts.lyr](debts.lyr)
knows at that instruction. A `spend` adds to that debt. The code pays when
the sum reaches 65,535, before a call, return or explicit trap, and before
streams, range operations and atomic forms. Only a jump or switch whose
destinations are all forward and each have a single incoming edge can
carry debt. Even a loop with no further charges must pay before repeating.

A failing check, access, division, conversion or `enter` with debt goes to
a few instructions that put the debt in w16 and jump to a common exit.
There exhaustion takes precedence over the trap. Each function keeps the
addresses for up to 64 different debts. New targets stand beside their
branches so only a branch to a known address can need the long form.

An import with [reach](../../graph/imports.md#what-a-module-promises)
`memory` or `all` could see a store after the units had run out. The
whole module then pays at each charge. A module without `spend` needs
neither the plan nor the extra exit.

### Measuring deferred charges

On 27 December 2026 the lowerer at `d26a531bf` and the one here lowered the
same modules on an Apple M3 Pro. C0 made the images. The lifter and `all`
made the modules as in [the boot](../../../.x/coda_tools.lyr), which left
out the oversized `inputs` pass when building the optimiser itself.

After a warm-up run of each program, nine pairs ran in alternating order
under `/usr/bin/time -l`. The one-minute load average ranged from 67.6 to
81.7. The table gives median retired instructions and cycles in millions.
Bytes count the object file's `__text` section.

| Work | Instructions | Cycles | Bytes |
| --- | ---: | ---: | ---: |
| C0 on itself | 45.29 → 40.44 | 17.35 → 17.27 | 115460 → 112216 |
| Formatter on `encoder.lyr` | 30.00 → 26.40 | 12.23 → 11.93 | 84152 → 78824 |
| Verifier on lifted C0 | 45.92 → 41.81 | 15.66 → 15.48 | 249860 → 235920 |
| All passes on lifted C0 | 879.85 → 743.64 | 213.62 → 212.85 | 682560 → 648380 |
| Interpreter on `sum 90000` | 164.04 → 140.12 | 30.95 → 32.68 | 307680 → 288900 |

Both versions of each tool wrote the same bytes. The ranges of cycle counts
overlapped on every workload; a 41-pair follow-up at lower load (~25) measured
the interpreter at −14.67% instructions and −0.97% cycles, confirming cycles
are flat within noise while retired instructions (−9% to −16%) and object code
size (−2.8% to −6.3%) drop consistently. When each lowerer had built itself,
lowering C0 took 167.11 and 145.71 million instructions and 48.20 and 44.56
million cycles respectively.

C0 compiled itself in 1,064,133,660 units. To give it a smaller budget, put
`spend` instructions for the surplus at the start of `main` after the passes.
At that budget, one unit below it and 40 equally spaced points in the last
tenth, output, diagnostics and exit status agreed. One unit too few still
gave the whole image, then the program reported exhaustion.

### Measuring zeros and scales

On 27 December 2026 the lowerer at `2eef3d6b7`, the one with [zeros.lyr](zeros.lyr) and
the one with [scales.lyr](scales.lyr) as well lowered the same modules on an Apple M3
Pro. Those of the [library probes](../../../.x/bench/std/README.md) are what `lyr build`
hands to the lowerer. After a warm-up the three programs ran in turns, nine times each and
in both orders, under `/usr/bin/time -l` with a load between 8 and 20. The table has
medians of retired instructions and cycles in millions, and the bytes of `__text`.

| Work | Instructions | Cycles | Bytes |
| --- | ---: | ---: | ---: |
| Powers of large numbers, `powers` | 3200.22 → 3005.53 → 2937.90 | 389.57 → 368.73 → 363.38 | 98400 → 97632 → 97424 |
| Rows that a test draws, `samples` | 16207.07 → 15979.01 → 15879.75 | 2298.67 → 2303.59 → 2295.01 | 72856 → 72608 → 72548 |
| Counts in a map, `tally` | 2518.69 → 2501.44 → 2471.46 | 713.06 → 709.30 → 706.62 | 32200 → 32112 → 32072 |
| A stable sort, `stable` | 3941.21 → 3904.13 → 3875.03 | 654.90 → 656.30 → 644.60 | 24540 → 24492 → 24448 |
| Digits of pi, `digits` | 4621.90 → 4610.01 → 4492.65 | 656.13 → 654.51 → 655.30 | 59188 → 58780 → 58676 |
| All passes on lifted C0 | 733.04 → 732.98 → 730.51 | 180.83 → 181.05 → 180.86 | 629144 → 629144 → 627172 |
| This lowerer on C0 | 141.53 → 142.87 → 143.26 | 37.33 → 37.89 → 37.98 | 420340 → 421656 → 426652 |
| This lowerer on the optimiser | 761.77 → 769.40 → 778.72 | 189.88 → 192.46 → 195.06 | 420340 → 421656 → 426652 |

All three programs of a row wrote the same bytes, apart from the last two rows, where
each lowerer had built itself and writes its own code. Only `powers` and `stable` got
faster beyond doubt. They stayed so when an unused function in front moved the code by 8
to 64 bytes. That alone moved the cycles of
[json_lines.lyr](../../../.x/bench/json_lines.lyr) by up to 12 %, so a small difference in
cycles says little. The lifted modules of C0, the verifier and the optimiser had no
`extend_u`, and only four sums of C0 changed.

### Measuring carried floats

On 28 December 2026 the lowerer at `f8b3e16a4` and the one with
[carried.lyr](../../machine/carried.lyr) lowered the same optimized modules on an Apple
M5 Max. Nine runs of each program took turns in alternating order under
`/usr/bin/time -l`, at a load above 90. The table has medians of retired instructions
and cycles in millions, and the bytes of the object file.

| Program | Instructions | Cycles | Bytes |
| --- | ---: | ---: | ---: |
| nbody | 341.3 → 320.8 | 55.2 → 52.4 | 31085 → 30893 |
| nbody on a record | 333.0 → 312.6 | 54.4 → 51.4 | 30093 → 29901 |
| spectral norm | 834.2 → 824.0 | 169.2 → 168.2 | 34421 → 34405 |
| mandelbrot | 572.6 → 572.6 | 205.3 → 205.0 | 25793 → 25793 |

The instructions of one program stayed within 0.4 %. The ranges of cycles overlap, so
the instructions are what these numbers show. fannkuch-redux, binary trees, heapsort,
the sieve and two programs on text moved by less than 1 %. All wrote the same bytes.

A call leaves no float register alone, so a carried word that lived across one would take
a slot. On 28 December 2026 loops that keep 1, 2 and 8 such words over a call ran 3 000 000
turns each, lowered by the lowerer at `f3c912f23`, by one that carried every word, and by
this one, which keeps a word that an instruction makes a word across a call. In millions of
retired instructions on an Apple M5 Max:

| Words over the call | Before | All carried | This one |
| --- | ---: | ---: | ---: |
| 1, only moved | 44.8 | 47.9 | 41.7 |
| 2, only moved | 56.7 | 62.9 | 50.8 |
| 8, only moved | 135.0 | 152.8 | 110.9 |
| 1, computed with | 62.8 | 59.8 | 57.1 |
| 2, computed with | 93.2 | 86.9 | 80.8 |
| 8, computed with | 279.0 | 248.9 | 231.4 |

Where the word is an input of the block at the head of the loop and is computed with,
the instructions moved by 3 % at most and the cycles for one and two words fell from 54
to 55 million to 23 to 24 million, so such an input is still carried.

So is a word that is computed in front of the call and that an edge takes to such an
input. As a word, the eighth one found no register that the call leaves alone. It went
from a float register through x16 into a slot and came back into a float register, and a
loop with eight such words took 63 million cycles for 55.7 million before.

## Measurement

The following medians are from an Apple M5 Pro on 25 December 2026,
while other work kept the load between 65 and 88. The programs that a table
compares wrote the same bytes and ended with the same status. "Today" is the time
before the boot of a Mac made any tool with Coda.

### Whole programs

C0 made images of five tools. The [lifter](../../lift/README.md) read them, the
[passes](../../graph/README.md#optimize-a-module) `ranges share inputs line inline
ranges share inputs line uncalled dead` changed the modules, and
`//coda/targets:aarch64_macos` lowered them. These programs keep all units, the room and every
check that `ranges` cannot decide. The other programs come from the same images
over the [lowerer of today](../../../lyren/compiler/backends/native/darwin_arm64.md).
The table has millions of instructions and cycles, from 15 runs.

| Program and its work | Today | From Coda | Cycles |
| --- | ---: | ---: | ---: |
| C0 compiles itself | 520.8, 119.0 | 105.8, 24.6 | 4.8 times fewer |
| The formatter, a source of 33,536 bytes | 365.8, 85.7 | 59.4, 16.2 | 5.3 times |
| The verifier, C0 as a module | 797.4, 203.5 | 108.6, 23.9 | 8.5 times |
| The optimizer, all passes on that module | 7,408.9, 1,778.9 | 904.4, 167.6 | 10.6 times |
| The interpreter, `sum 90000` | 3,372.4, 787.8 | 349.6, 60.1 | 13.1 times |

A program that does nothing takes 13.2 and 6.8 of these. For this table both
kinds had buffers for input and output. Without them a program of today makes a
system call for each byte, and then C0 needs 451 million cycles and the
formatter 178.

The object files have a fifth of the size: 98,074 bytes instead of 479,648 for
C0. The way to them takes longer. For C0 the lifter needs 0.11 s, the passes
0.66 s and `//coda/targets:aarch64_macos` 0.19 s, where the lowerer of today needs 0.03 s.

Both kinds were compared on more inputs. The output, the status and the line for
the user agreed each time.

- The formatter read all 3,792 sources of the repository. The other four read
  1,019 inputs, most of them damaged.
- Both kinds got the same smaller budgets, from 100,000 to 1,000,000,000 units.
  In 3,371 of these 4,909 runs the units ran out.
- C0 needs 2,308,544,503 units to compile itself in both forms, and one less is
  too few. Both forms wrote the same part of the image when the units ended at
  40 places in the last tenth of the run.

### What the charges cost

Each program was also made without `spend`, or without `enter` and `leave`. The
table has millions of cycles, from 21 runs.

| Program | No charges | Units | Room | Both | clang, both | clang, none |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| C0 | 20.7 | 23.1 | 21.8 | 24.0 | 24.8 | 17.0 |
| Formatter | 13.8 | 15.1 | 13.9 | 15.5 | 15.7 | 11.0 |
| Verifier | 17.8 | 22.1 | 19.9 | 24.1 | 24.8 | 13.2 |
| Optimizer | 112.3 | 149.7 | 129.0 | 165.5 | 185.8 | 69.2 |
| Interpreter | 40.7 | 53.1 | 46.9 | 59.8 | 74.6 | 39.3 |

So the units cost up to 33 %, the room up to 15 % and both up to 47 %. These runs
predate [joined charges](../../.x/spec/semantics.md#charges). Comparing with the
stack limit at each call cost at most 2 %.

The last two columns are Apple clang 17 at `-O2` on the same modules as C, with
the same checks of addresses. In the first of them the units and the room stand
in fixed registers as here. clang is ahead without the charges, and
[facts about addresses](../../optimizations/facts.md) should close a part of that.

### One function

C0 stores a number as four bytes with a function `save`. When it compiles the
checker of the next dialect, 128,603 bytes of source, a profile counts 418,813
calls and a third of all instructions there.

[save.coda](../../examples/save.coda) is this function, written by hand
with every check of the source. Coda had no memory then, so it returns the four
places and the four bytes. The lowerer makes 34 instructions of it, and the
[passes](../../graph/README.md#optimize-a-module) change none of them.

In a copy of C0 for macOS an adapter took the place of `save`. It moved the
inputs from the stack of B0 into registers, called this code, stored the bytes
and charged the 1,540 records that B0 runs for a call. The table is from 40
runs. Input and output went through a buffer.

| C0 | Instructions | Cycles | User time |
| --- | ---: | ---: | ---: |
| As it is | 704.1 M | 161.5 M | 64.3 ms |
| The same program again | 704.2 M | 161.5 M | 64.7 ms |
| `save` from Coda | 506.6 M, 28 % less | 114.8 M, 29 % less | 45.9 ms, 29 % less |
| `save` from Apple clang 17 at `-O2` | 502.0 M | 114.5 M | 45.6 ms |

All of them wrote the same bytes and left the same fuel. For 40 other sources
the first and the third did so as well.

### Threads

[crew.coda](../../examples/crew.coda) writes 16,000,000 numbers into its memory and adds them
up. The first byte of its input says how many threads share the work, and `main` is one of them.
On 28 December 2026 an Apple M3 Pro with 11 cores ran it 105 times with each number of threads,
after all passes. The runs took turns. Other work kept the load between 330 and 340, so the
times are those of a crowded machine:

| Threads | Median | Half of the runs | Fastest | M instructions | M cycles |
| --- | ---: | --- | ---: | ---: | ---: |
| 1 | 232 ms | 185 to 287 ms | 51 ms | 399.3 | 107.1 |
| 2 | 92 ms | 68 to 116 ms | 20 ms | 398.5 | 105.8 |
| 4 | 49 ms | 34 to 73 ms | 14 ms | 397.1 | 107.1 |

The work stays the same, within 1 % of the instructions. Four threads were faster than one in 104
of the 105 rounds, 4.5 times in the median and 3.1 to 6.7 times in half of them. That is more than
four since a crowded system also gives more of its time to a program with more threads. In 227
rounds a little earlier the fastest runs took 29 and 12 ms, 2.4 times.

Build the [program](#programs) of the module and give it a number:

```sh
.work/dev/coda+graph/coda_asm < coda/examples/crew.coda | "$P/aarch64_macos" > "$P/crew.o"
cc "$P/crew.o" -o "$P/crew"
printf 4 | /usr/bin/time -l "$P/crew"
```

It prints `34359729837768192` for each number from 1 to 8.

A `spawn` of a function that does nothing, with its `join`, takes 93,600 instructions. A loop in C
with `pthread_create` and `pthread_join` takes 95,000, which is the same within the noise. A byte that a program with threads
writes takes 12 to 14 instructions while no other thread is there. Beside three others that write all
the time it takes 340 to 590, for the lock and for the registers that the library may change.

## Files

The programs for this processor are in [targets](../../targets/README.md#programs).

| File | Contents |
| --- | --- |
| [bank.lyr](bank.lyr) | Which registers there are, and what each is for |
| [branches.lyr](branches.lyr) | Branches, and how one gets its distance |
| [zeros.lyr](zeros.lyr) | Operations that read a word where a longer one is asked for |
| [scales.lyr](scales.lyr) | Shifted operands, signed comparisons, [carries](../../../tests/compiler/coda/graph/modules/carry_words.coda) and [rotations](../../machine/rotations.lyr) |
| [patterns.lyr](patterns.lyr) | Runs of ones that `and`, `orr` and `eor` can hold |
| [forms.lyr](forms.lyr) | Which literals an instruction can hold, and switches on flags |
| [encoder.lyr](encoder.lyr) | The instructions as numbers |
| [steps.lyr](steps.lyr) | One step of a value between registers, slots and literals. A register is not loaded from the slot that it was just stored in |
| [frame.lyr](frame.lyr) | The part of the stack that a function uses |
| [modes.lyr](modes.lyr) | Whether a module can tell the mode for floats |
| [operations.lyr](operations.lyr) | Operations, conversions and comparisons on registers |
| [quotients.lyr](quotients.lyr) | Quotients of a word and a literal without division |
| [wides.lyr](wides.lyr) | Where an instruction finds a float or a vector, and how one moves |
| [packed.lyr](packed.lyr) | The instructions on whole v registers |
| [floats.lyr](floats.lyr) | Operations on floats |
| [vectors.lyr](vectors.lyr), [shuffles.lyr](shuffles.lyr) | Those on vectors |
| [atomics.lyr](atomics.lyr) | [Atomic forms](#atomic-forms) |
| [references.lyr](references.lyr) | The address of a function, and a call and a jump to one |
| [access.lyr](access.lyr), [outside.lyr](outside.lyr), [faults.lyr](faults.lyr) | Loads and stores, and who finds an address [outside of the memory](outside.md) |
| [charges.lyr](charges.lyr) | Units and room |
| [debts.lyr](debts.lyr) | Deferred payments and the trap exit |
| [alike.lyr](alike.lyr) | Literals that are made once for several uses |
| [behind.lyr](behind.lyr) | Literals of 64 bits that stand behind their function |
| [early.lyr](early.lyr) | Literals of loops that are made in front of them |
| [lower.lyr](lower.lyr) | The names of the [shared lowerer](../../machine/README.md#registers-only) |
| [streams.lyr](streams.lyr) | The buffers for input and output |
| [ranges.lyr](ranges.lyr) | The routines that copy and fill a range of the memory |
| [start_data.lyr](start_data.lyr) | The loop that copies the [start data](../../system/README.md#start-data) into the memory |
| [macos.lyr](macos.lyr) | What an object file for macOS says about the processor |
| [bridges.lyr](bridges.lyr), [services.lyr](services.lyr) | How a program for Linux calls an [import](../../system/README.md#imports), and what a service of the process does |
| [adapters.lyr](adapters.lyr) | How a program for macOS calls a [function of C](../../system/README.md#functions-of-c) and serves the [services of the process](../../graph/imports.md#services-of-the-process) |
| [handed.lyr](handed.lyr) | What both do before the call: the tests of the ranges, and the inputs as foreign code gets them |
| [linked.lyr](linked.lyr) | How a program for Linux calls a [function of C](../../system/README.md#functions-of-c) under AAPCS64 and starts from the C runtime |
| [entry.lyr](entry.lyr) | The entries of exported functions and the ways out |
| [exports.lyr](exports.lyr) | All code of a module for C |
