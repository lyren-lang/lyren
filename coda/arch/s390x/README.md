# s390x

This directory writes programs for [Linux](../../system/README.md#linux) on s390x, the
64-bit processors of IBM Z. The code needs a z13 from 2015 or a later one. It uses no
vectors. The functions come from the [shared lowerer](../../machine/README.md#registers-only).

## The order of bytes

This processor has the highest byte of a number first, and a module always has the lowest
byte of a word first. Four places know about that:

- A load or a store of two, four or eight bytes in the [memory](#memory) of a program turns
  them around, in the same instruction. `copy` and `fill` do not, since they store a word as
  they loaded it, or one with the same byte at all places.
- What the lowerer keeps for itself, such as a slot, has the order of the processor.
- The [encoder](encoder.lyr) writes an instruction with its highest byte first.
- `first_byte` in [linux.lyr](linux.lyr) says how the
  [header of the file](../../system/linux/object.lyr) has its numbers.

So a program answers with the same bytes as on any other processor. The compiler of C0
makes itself again there, and what it writes is the same as on this one.

## Registers

| Registers | Use |
| --- | --- |
| r2 to r7 | Values, and the inputs and results of calls. A call may change them all |
| r8 to r10 | Values that live across a call. A function restores those that it uses |
| Slots | Values that found no register |
| r0, r1 | Free for the lowerer inside of one operation or move. A division takes both |
| r11, r12, r13 | The room, the units and the memory of a program |
| r14, r15 | The return address and the stack |

An i32 is in the lower half of a register or a slot, and the upper half can have anything,
since an instruction for 32 bits leaves it alone. Only `extend_u`, `extend_s` and an
address look further than the lower half, and each makes the upper one first.

r0 stands for the number zero in an address, so no address goes there.

## Instructions

An instruction has two, four or six bytes. [encoder.lyr](encoder.lyr) has them, and the
[suite](../../../tests/compiler/coda/machine/README.md#instructions) compares its bytes
with those of an assembler. A literal takes one or two instructions, and most operations
hold one of 32 bits, see [forms.lyr](forms.lyr). [operations.lyr](operations.lyr) writes
more than one instruction in these cases:

- A product, or an operation with a literal that has no register of its own for the result,
  first moves an operand there.
- A shift takes six bits of its count. For 32 bits a count in a register loses the sixth one
  first.
- A division has its dividend in r0 and r1. A divisor in r0 goes to memory, and the
  instruction takes it from there.
- The processor faults if a quotient does not fit. A dividend of 32 bits gets 64 before the
  division, so its quotient always fits. For 64 bits a divisor of -1 changes the sign of
  the dividend instead, unless the divisor is another literal.

A comparison leaves its answer in the condition code for the branch behind it, or for an
instruction that writes 1. A [branch](branches.lyr) within −65,536 to +65,534
bytes can use a four-byte `brc`. The longer `brcl`, calls and addresses take
six bytes. All distances count halfwords from the instruction itself.

The [first pass](../../machine/nearby.lyr) measures forward branches. Only
the second records a reference to a later function. Each pending long
instruction holds the previous link in its last four bytes. A short branch
keeps the distance back to that link in its last two bytes. If the distance
does not fit, the branch stays long. See the [instruction
cases](../../../tests/compiler/coda/machine/words.s390x.txt) for both limits.

## Floats

A [float](../../graph/floats.md) is its bits in a register or slot for words, with anything
above an `f32`. The [shared file](../../machine/floats.lyr) brings operands into f0 and f2
and takes the result out again, and [scalars.lyr](scalars.lyr) has the steps. The
instructions are those for binary floats. The processor has others for its older format.

- A program sets the control register with `sfpc` where it starts. It rounds to the nearest
  number then, and no operation faults. The processor always keeps subnormal numbers.
- A float register has an `f32` in its upper half. So its bits move there by a shift.
- The processor hands on the bits of a NaN that goes in. So a comparison of the result with
  itself follows, and `locgr` takes the NaN of the format instead.
- A conversion to a word leaves the fourth condition code if the word does not have the
  number, also for a NaN. The branch to the trap looks at that.

## References

A [reference](../../graph/references.md#on-a-processor) is the address of its function.
`larl` computes it from anywhere in the code, for functions both before and after it.

Before a call through a reference, its address moves to r0, which no move of the inputs and
nothing that takes a frame down changes. The processor does not branch to r0, so once the
inputs are in place and any frame is gone, the address moves to r1 and `basr` calls or `br`
jumps there.

## Atomic forms

[atomics.lyr](atomics.lyr) compiles [atomic forms](../../graph/atomics.md#on-a-processor)
with `cs`, `csg`, single-access loads and stores, and `bcr 14, 0`.

- Only sequentially consistent stores and fences emit `bcr 14, 0`; `cs` and `csg` serialize
  all accesses themselves.
- Because s390x is big-endian while Coda memory is little-endian, atomic loads and stores
  use naturally aligned single-access instructions (`llgc`, `llgh`, `llgf`, `lg`, `stcy`,
  `sth`, `st`, `stg`) and byte-swap in registers with `lrvr` and `lrvgr`.
- 32-bit and 64-bit `atomic_cas` are a single `cs` or `csg` on byte-swapped operands; RMW
  and subword (`i8`, `i16`) forms loop on `cs`/`csg` over their big-endian lane in the
  enclosing aligned 32-bit word. Registers borrowed for a loop wait in float registers f0
  to f5, where no value lives.
- `min` and `max` compare in the loop and branch over the move of the input. A narrow input
  goes to the upper end of 32 bits before the loop, and the old word in it.
- Bounds and natural alignment are both checked before any atomic access.

## Streams and imports

[streams.lyr](streams.lyr) provides `read`, `write`, `send` and `stop` (`send` takes the
stream in r1, the address in r0 and the count in memory at `steps.divisor`, checks
`[address, address + count]` in 64-bit arithmetic before calling Linux `write`, and leaves
the result in r0; `stop` flushes buffered output before exiting with the low byte of its
status). [bridges.lyr](bridges.lyr) binds `linux n` system calls (number in r1, inputs
in r2 to r7, result in r2), [services.lyr](services.lyr) implements the four
`start`
[services of the process](../../graph/imports.md#services-of-the-process), and
[linked.lyr](linked.lyr) lowers `c "symbol"` imports to big-endian z/Architecture
ELF64 relocatable object files (`R_390_PLT32DBL` with addend `+2` on `brasl %r14, 0`,
PC-relative `larl` code references, C runtime stack switching with `old_mmap`/`mprotect`,
FPC save/restore with `efpc`/`sfpc`, and ELF64 parameter passing in `r2`–`r6`,
`f0`/`f2`/`f4`/`f6`, and 8-byte stack slots starting at `160(%r15)`).

## Memory

[access.lyr](access.lyr) compares an address with the end of the memory, for the lower half
of its register and without a sign. Nothing is added to it before that, since the sum could
start again at zero. Then the instruction itself adds r13. A word may stand at any address.

[ranges.lyr](ranges.lyr) has the [routines](../../machine/README.md#ranges-of-the-memory) for
`copy` and `fill`. Only r0 and r1 are free for operands, so the count waits in a word of the
program.

The numbers of a program and the words for values without a register stand in front of the
memory, close enough for an instruction to hold the distance, see [steps.lyr](steps.lyr).

## Programs

`//coda/targets:s390x_linux` reads a module and writes a program that needs no linker and no
library. Build and start it [as for riscv64](../riscv64/README.md#programs), with
`qemu-s390x-static`. There is no measurement of this target, since an emulator says nothing
about speed.

A call of the system has its number in r1 and changes only r2, which gets the answer.
