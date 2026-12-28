# riscv64

This directory writes programs for [Linux](../../system/README.md#linux) on riscv64. The
code uses rv64im: 64-bit registers, multiplication and division. Only a module with
[floats](#floats) needs another [extension](#extensions). The directory has what this processor does its own way. The rest
is [shared](../../machine/README.md#without-flags) with the other processors that have no
flags.

## Registers

| Registers | Use |
| --- | --- |
| x8 to x22 | Values, and the inputs and results of calls. A call may change them all |
| x23 to x29 | Values that live across a call. A function restores those that it uses |
| Slots | Values that found no register |
| x7, x30, x31 | Free for the lowerer inside of one operation or move. A far jump changes x7 |
| x3 to x6 | The frame of the entry, the memory, the units and the room of a program |
| x0, x1, x2 | Zero, the return address and the stack |

## Instructions

[encoder.lyr](encoder.lyr) has the instructions, and [distances.lyr](distances.lyr) says
how a branch holds its distance. A literal takes one to eight instructions. A number in an
instruction has 12 bits with a sign. The
[suite](../../../tests/compiler/coda/machine/README.md#instructions) compares the words
with those of an assembler, which takes no part in a build.

### Branches

| Branch | Reach | Bytes |
| --- | --- | --- |
| With a condition | 4 KiB | 4 |
| Jump or call | 1 MiB | 4 |
| [Far](far.lyr) jump or call | 2 GiB | 8 |
| With a condition, sharing a jump | 4 KiB back to the jump | 4 |
| With a condition, beyond its reach | That of the jump behind it | 8 or 12 |

A branch to code that already stands takes the shortest form that gets there. A call of a
function that comes later cannot know how far it is, so it is always short. Before such
calls get out of reach, the lowerer writes an [island](islands.lyr) between two functions.
It has one far jump for each function that calls wait for, and they go there. There is no
island as long as the code and the next function are surely shorter than 1 MiB together, so
most programs have none.

A conditional branch to distant code that already stands skips a jump on
the opposite condition. When another conditional needs the same destination,
it can branch straight to that jump. The second test uses its own registers
and condition. It reaches the first instruction of the jump, including the
`auipc` of a far pair. [The writer](../../machine/links.lyr) remembers the last
jump and forgets it at the end of the function. The [measuring pass](../../machine/nearby.lyr)
always reserves the full sequence. Sharing can only shorten the final layout,
so a forward branch chosen from the measured distances still reaches.

One function can still be too large. If a jump inside of it goes forward by more than
1 MiB, the answer is `unsupported size`. The same happens if a call waits in front of a
function that long.

## Floats

A [float](../../graph/floats.md) is its bits in a register or slot for words, and an `f32`
has copies of its highest bit above it, like an i32. The [shared
file](../../machine/floats.lyr) brings operands into f0 and f1 and takes the result out
again, and [scalars.lyr](scalars.lyr) has the steps.

- The instructions are those of the extensions F and D, which each processor for a usual
  Linux distribution has. A program of a module without floats has none of them. On a
  processor without F and D the first such instruction ends the program with the signal
  `SIGILL`.
- Each instruction that can round says that it takes the nearest number and a tie to the
  even one, or that it goes toward zero. So no program sets a mode, and there is none that
  loses subnormal numbers.
- The processor gives each NaN that it makes the bits of the format. So a result needs no
  test.
- A conversion to a word takes the nearest one if the float has none. So the float is
  compared with the [numbers right outside](../../machine/limits.lyr) of the word before.

## References

A [reference](../../graph/references.md#on-a-processor) is an address of code. For a
function that already stands, `auipc` and `addi` compute it up to 2 GiB away. A function
further down has no place yet, so the reference is the address of a jump right here that
waits for it (and goes through an [island](#branches) if needed), and the code goes around
that jump.

Before a call through a reference, its address moves to x7, which no move of the inputs and
nothing that takes a frame down changes. Then `jalr` calls or jumps there.

## Atomic forms

[atomics.lyr](atomics.lyr) compiles [atomic forms](../../graph/atomics.md#on-a-processor)
with the extension A (`lr`/`sc`) and `fence`. A module without atomic forms emits none of
these instructions.

- `fence r, rw`, `fence rw, w` and `fence rw, rw` order loads, stores and fences.
- Read-modify-write and compare-and-swap run constrained `lr.w.aqrl`/`sc.w.aqrl` or
  `lr.d.aqrl`/`sc.d.aqrl` loops. Subword forms (`i8` and `i16`) update their byte lane
  inside the enclosing aligned 32-bit word.
- For `min` and `max` a branch goes over one move in the loop, which
  [changes.lyr](../../machine/flagless/changes.lyr) writes for this target and loongarch64. A
  narrow input goes to the upper end of its register before the loop, and the old word in it.
- Registers borrowed for a loop are saved in the unused words of `bank.entry` before the
  loop and restored behind it, so no memory access happens between `lr` and `sc` and no
  float instruction is required.
- Bounds and natural alignment are both checked before any atomic access.

## Streams and imports

[streams.lyr](../../machine/streams.lyr) provides `read`, `write`, `send` and `stop`
(with `send` validating `[address, address + count]` in 64-bit arithmetic before calling
Linux `write`, and `stop` flushing buffered output before exiting with the low byte of its
status). [bridges.lyr](bridges.lyr) binds `linux n` system calls (number in x17,
inputs in x10 to x15, result moved from x10 to x8) and [services.lyr](services.lyr)
implements the four `start`
[services of the process](../../graph/imports.md#services-of-the-process).
[linked.lyr](linked.lyr) lowers `c "symbol"` imports into ELF64 `EM_RISCV` relocatable
object files (`EF_RISCV_FLOAT_ABI_DOUBLE`, `0x4`) with `main`, `R_RISCV_CALL_PLT` call
relocations on `auipc ra, 0; jalr ra, 0(ra)`, PC-relative code references, C runtime stack
switching, `gp`/`tp` and `fcsr` preservation, and LP64D argument passing (first eight
integers in `a0` to `a7`, first eight floats in `fa0` to `fa7`, overflow floats spilling
into remaining `a0` to `a7`, then 8-byte stack slots).

## Programs

`//coda/targets:riscv64_linux` reads a module and writes a program that needs no linker and no
library. QEMU runs it on another processor:

```sh
lyr build //coda/targets:riscv64_linux --profile dev
tools=$(dirname "$(cat .work/boot-path)")/workspace-tools
P=.work/dev/coda+targets
"$tools/darwin_arm64" < "$P/riscv64_linux.b0" > "$P/riscv64_linux.o"
cc "$P/riscv64_linux.o" -o "$P/riscv64_linux"
.work/dev/coda+graph/coda_asm < coda/examples/reverse.coda | "$P/riscv64_linux" > "$P/reverse"
chmod +x "$P/reverse"
printf 'hello, world' | qemu-riscv64-static "$P/reverse"
```

A load or a store adds a number to a register, but not another register. So
[access.lyr](access.lyr) first adds the address to the place of the memory, behind the
[test](../../machine/flagless/bounds.lyr) of the address.

A word may stand at any address. The
[calling convention of Linux](https://docs.kernel.org/arch/riscv/uabi.html#misaligned-accesses)
promises that a load or a store without alignment works in a program, though maybe slowly.
There is no measurement of this target, since an emulator says nothing about speed.

## Extensions

A processor for Linux often has more than rv64im. Whoever builds has to
[name such an extension](../../../lyren/.x/spec/35-abi.md#features-of-the-processor) before
code may use it, and none has a name yet. F and D are the exception: a module with
[floats](#floats) asks for them itself. These would help first:

| Extension | Instructions | Use |
| --- | --- | --- |
| zba | `zext.w`, `add.uw` | `extend_u` in one instruction instead of two |
| c | Instructions of two bytes | Smaller code. The [step](../README.md#what-the-shared-code-needs) of a branch would be 2 |
| zbb | `min`, `max`, `rev8`, `cpop` | Coda has no operation for them yet |
