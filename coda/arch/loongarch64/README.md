# loongarch64

This directory writes programs for [Linux](../../system/README.md#linux) on loongarch64.
It has what this processor does its own way. The rest is
[shared](../../machine/README.md#without-flags) with the other processors that have no
flags.

The base is the one of processors for desktops and servers, with [floats](#floats) and
without vectors. These processors load and store a word at
[any address](#memory).

## Registers

| Registers | Use |
| --- | --- |
| r4 to r17 | Values, and the inputs and results of calls. A call may change them all |
| r23 to r29 | Values that live across a call. A function restores those that it uses |
| Slots | Values that found no register |
| r18, r19, r20 | Free for the lowerer inside of one operation or move |
| r2, r22, r30, r31 | The room, the frame of the entry, the units and the memory of a program |
| r0, r1, r3 | Zero, the return address and the stack |
| r21 | Reserved |

A call of the system may change r12 to r20. So [streams.lyr](../../machine/streams.lyr)
saves the values among them, which the list `lost` in [bank.lyr](bank.lyr) names. The
page of all processors says [where that is written](../README.md#what-the-system-may-change).

## Instructions

[encoder.lyr](encoder.lyr) has the instructions, and [distances.lyr](distances.lyr) says
how a branch holds its distance. A literal takes one to four instructions. The number in
`andi`, `ori` and `xori` has zeros above its 12 bits, and that of the others a sign.
`bstrpick` keeps the lowest bits of a register in one instruction, also for `extend_u`. The
[suite](../../../tests/compiler/coda/machine/README.md#instructions) compares the words
with those of an assembler.

A branch with a condition gets 128 KiB far, and a jump or a call 128 MiB. That is more
than the code of any module.

When two conditions lead to the same distant target, the second may
reach the jump left by the first. [The writer](../../machine/links.lyr)
remembers the latest such jump only within one function. It always
reserves both instructions when measuring forward distances.

## Floats

A [float](../../graph/floats.md) is its bits in a register or slot for words, and an `f32`
has copies of its highest bit above it, like an i32. The [shared
file](../../machine/floats.lyr) brings operands into f0 and f1 and takes the result out
again, and [scalars.lyr](scalars.lyr) has the steps.

- A program sets `fcsr0` to zero where it starts. It rounds to the nearest number then, and
  no operation faults. The processor always keeps subnormal numbers.
- The processor hands on the bits of a NaN that goes in. So a comparison of the result with
  itself follows, and `fsel` takes the NaN of the format instead.
- A conversion to a word takes some word if the float has none. So the float is compared
  with the [numbers right outside](../../machine/limits.lyr) of the word before.
- There is no conversion from or to a word without a sign. An i32 without one is a positive
  number of 64 bits. If an i64 has its highest bit, half of it becomes a float that is
  doubled, with the lost bit kept for the rounding. A float from 2^63 on loses so much
  before the conversion.

## References

A [reference](../../graph/references.md#on-a-processor) is an address of code. For a
function that already stands, `pcaddu12i` and `addi.d` compute it up to 2 GiB away. A
function further down has no place yet, so the reference is the address of a jump right here
that waits for it, and the code goes around that jump.

Before a call through a reference, its address moves to r18, which no move of the inputs and
nothing that takes a frame down changes. Then `jirl` calls or jumps there.

## Atomic forms

[atomics.lyr](atomics.lyr) compiles [atomic forms](../../graph/atomics.md#on-a-processor)
with `ll`/`sc` and `dbar 0`.

- `dbar 0` orders non-relaxed loads and stores, all fences, and brackets every `ll`/`sc`
  loop.
- Read-modify-write and compare-and-swap run `ll.w`/`sc.w` or `ll.d`/`sc.d` loops. Subword
  forms (`i8` and `i16`) update their lane inside the enclosing aligned 32-bit word.
- For `min` and `max` a branch goes over one move in the loop, which
  [changes.lyr](../../machine/flagless/changes.lyr) writes for this target and riscv64. A
  narrow input goes to the upper end of its register before the loop, and the old word in it.
- Registers borrowed for a loop wait in float registers f0 to f3, where no value lives, so
  no memory access happens between `ll` and `sc`.
- Bounds and natural alignment are both checked before any atomic access.

## Streams and imports

[streams.lyr](../../machine/streams.lyr) provides `read`, `write`, `send` and `stop`
(with `send` validating `[address, address + count]` in 64-bit arithmetic before calling
Linux `write`, and `stop` flushing buffered output before exiting with the low byte of its
status). [bridges.lyr](bridges.lyr) binds `linux n` system calls (number in r11,
inputs in r4 to r9, result in r4) and [services.lyr](services.lyr) implements the four
`start`
[services of the process](../../graph/imports.md#services-of-the-process).
[linked.lyr](linked.lyr) lowers `c "symbol"` imports into ELF64 `EM_LOONGARCH`
relocatable object files (`OBJABI_V1 | DOUBLE_FLOAT`, `0x43`) with `main`, `R_LARCH_B26`
call relocations on `bl 0`, PC-relative code references, C runtime stack switching, `tp`
and `fcsr0` preservation, and LP64D argument passing (first eight integers in `a0` to `a7`,
first eight floats in `fa0` to `fa7`, overflow floats spilling into remaining `a0` to `a7`,
then 8-byte stack slots).

## Memory

[access.lyr](access.lyr) adds the address to the place of the memory in the load or the
store itself. The test in front of it is [shared](../../machine/flagless/bounds.lyr).

A word may stand at any address. The
[convention for software](https://github.com/loongson/la-softdev-convention) says that
processors and systems for desktops and servers take such an access. On one that does
not, the system ends the program with the signal `SIGBUS`.

## Programs

`//coda/targets:loongarch64_linux` reads a module and writes a program that needs no linker and no
library. Build and start it [as for riscv64](../riscv64/README.md#programs), with
`qemu-loongarch64-static`.
