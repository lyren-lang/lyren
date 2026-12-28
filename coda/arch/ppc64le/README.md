# ppc64le

This directory writes programs for [Linux](../../system/README.md#linux) on ppc64le, the
64-bit processors of IBM Power with the lowest byte of a number first. The code needs a
POWER8 from 2014 or a later one. It uses no vectors.

The functions come from the [shared lowerer](../../machine/README.md#registers-only). The
branches, the frames and the streams are [shared](../../machine/README.md#without-flags)
with the processors that have no flags.

## Registers

| Registers | Use |
| --- | --- |
| r3 to r10 | Values, and the inputs and results of calls. A call may change them all |
| r14 to r27 | Values that live across a call. A function restores those that it uses |
| Slots | Values that found no register |
| r0, r11, r12 | Free for the lowerer inside of one operation or move |
| r28, r29, r30, r31 | The frame of the entry, the room, the units and the memory of a program |
| r1 | The stack |
| r2, r13 | Reserved for the system |

An i32 is in the lower half of a register or a slot, and the upper half can have anything.
Only `extend_u`, `extend_s`, an address and a division with a sign look further than the
lower half, and each makes the upper one first.

r0 stands for the number zero in an address and in an addition of a number. So it is never
the first operand there. The return address is in a register of its own, and goes through
r0 on its way to the stack and back.

## Instructions

[encoder.lyr](encoder.lyr) has the instructions, and [distances.lyr](distances.lyr) says
how a branch holds its distance. The
[suite](../../../tests/compiler/coda/machine/README.md#instructions) compares the words
with those of an assembler. A literal takes one to five instructions. Most operations hold
a number of 16 bits, and an addition and an operation on bits take a second instruction for
32, see [forms.lyr](forms.lyr). [operations.lyr](operations.lyr) writes more than one
instruction in these cases:

- A shift takes one bit more of its count than the width has. So a count in a register
  loses the bits above it first.
- A division by zero gives any number, and so does the smallest number divided by -1. A
  division of 32 bits gets operands of 64, where every quotient fits. For 64 bits a divisor
  of -1 changes the sign of the dividend instead, unless the divisor is another literal.
- There is no instruction for a remainder. It is what the quotient times the divisor leaves.

A comparison leaves its answer in the flags for the branch behind it. If the answer is a
value, `isel` chooses between 1 and 0.

A branch with a condition gets 32 KiB far. Beyond that the opposite one goes around a jump,
which gets 32 MiB far.

When two conditions lead to the same distant target, the second may
reach the jump left by the first. [The writer](../../machine/links.lyr)
remembers the latest such jump only within one function. It always
reserves both instructions when measuring forward distances.

## Floats

A [float](../../graph/floats.md) is its bits in a register or slot for words, with anything
above an `f32`. The [shared file](../../machine/floats.lyr) brings operands into f0 and f1
and takes the result out again, and [scalars.lyr](scalars.lyr) has the steps.

- A program sets `fpscr` to zero where it starts. It rounds to the nearest number then,
  keeps subnormal numbers, and no operation faults.
- A float register has every number as an f64. So the bits of an `f32` go through
  `xscvspdpn` and `xscvdpspn`, which leave a NaN alone. An instruction for `f32` rounds once
  to that width.
- The processor hands on the bits of a NaN that goes in. So a comparison of the result with
  itself follows, and `isel` takes the NaN of the format instead.
- After a comparison with a NaN none of the flags for less, more and equal is set. "At most"
  would be "not more", so `cror` joins the flags for less and equal first.
- A conversion to a word takes the nearest one if the float has none. So the float is
  compared with the [numbers right outside](../../machine/limits.lyr) of the word before.

## References

A [reference](../../graph/references.md#on-a-processor) is an address of code. `bcl 20, 31, .+4`
puts the address behind it into the link register while r0 holds the caller's return
address. For a function that already stands, `addis` and `addi` add the distance to it. A
function further down has no place yet, so the reference is the address of a jump right here
that waits for it, and the code goes around that jump.

Before a call through a reference, `mtctr` puts its address in the count register, which no
move of the inputs and nothing that takes a frame down changes. Then `bctrl` calls or `bctr`
jumps there.

## Atomic forms

[atomics.lyr](atomics.lyr) compiles [atomic forms](../../graph/atomics.md#on-a-processor)
with POWER8 (Power ISA 2.07) `l{b,h,w,d}arx`/`st{b,h,w,d}cx.`, `lwsync` and `sync`.

- `sync` orders sequentially consistent accesses and fences; `lwsync` orders acquire,
  release and acq_rel.
- All four widths (`i8`, `i16`, `i32`, `i64`) use native load-reserved / store-conditional
  instructions directly (`lbarx`/`stbcx.`, `lharx`/`sthcx.`, `lwarx`/`stwcx.`,
  `ldarx`/`stdcx.`).
- Registers borrowed for a loop wait in float registers f0 and f1, where no value lives, so
  no memory access happens between load-reserved and store-conditional.
- `min` and `max` compare in the loop and branch over the move of the input. A narrow input
  goes to the upper end of 32 bits before the loop, and the old word in it.
- Bounds and natural alignment are both checked before any atomic access.

## Streams and imports

[streams.lyr](../../machine/streams.lyr) provides `read`, `write`, `send` and `stop`
(with `send` validating `[address, address + count]` in 64-bit arithmetic before calling
Linux `write` with `CR0.SO` error negation, and `stop` flushing buffered output before
exiting with the low byte of its status). [bridges.lyr](bridges.lyr) binds `linux n`
system calls (number in r0, inputs in r3 to r8, result in r3 with `CR0.SO` error negation
from `encoder.system_call`), [services.lyr](services.lyr) implements the four
`start`
[services of the process](../../graph/imports.md#services-of-the-process), and
[linked.lyr](linked.lyr) lowers `c "symbol"` imports to PowerPC64 ELFv2 relocatable
object files (`e_flags = 2`, global and local `main` entry points with `.TOC.`
relocations, `R_PPC64_REL24` on `bl 0; nop`, 32-byte ELFv2 header with TOC save at
`24(r1)`, C runtime stack switching, FPSCR save/restore with `mffs`/`mtfsf`, and ELFv2
parameter slot passing in `r3`–`r10`, `f1`–`f13`, and `[r1 + 32 + 8 * slot]`).

## Memory

[access.lyr](access.lyr) compares an address with the end of the memory, for the lower half
of its register and without a sign. Then the instruction itself adds r31. A word may stand
at any address. `ld` and `std` hold only a multiple of four, so an access of eight bytes at
any other literal address takes it from a register.

## Programs

`//coda/targets:ppc64le_linux` reads a module and writes a program that needs no linker and no
library. Build and start it [as for riscv64](../riscv64/README.md#programs), with
`qemu-ppc64le-static`. There is no measurement of this target, since an emulator says
nothing about speed.

A call of the system has its number in r0 and may change r0 and r3 to r12. So
[streams.lyr](../../machine/streams.lyr) saves the values among them, which the list `lost`
in [bank.lyr](bank.lyr) names. The page of all processors says
[where that is written](../README.md#what-the-system-may-change).

Linux says in a flag whether a call failed, and the answer is the number of the error then.
The encoder makes that a number below zero, as on the other processors.
