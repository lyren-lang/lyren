# x86-64

This directory lowers a [module](../../graph/README.md) with a `main`. With the files for
[Linux](../../system/README.md#linux) that is a static program, and with those for
[Windows](#windows) a program there. The choice of registers and the witness are those of
[the machine path](../../machine/README.md).
[Each boot](#the-tools-of-a-boot) makes the filters of `lyr` this way.

```sh
for tool in lift:lift graph:optimize targets:x64_linux; do
  lyr build "//coda/$tool" --profile release
done
P=.work/release/coda
"$P+lift/lift" < tool.b0 > tool.cw
{ echo all; cat tool.cw; } | "$P+graph/optimize" | "$P+targets/x64_linux" > tool
chmod +x tool
```

A large tool needs [more than one request](../../graph/README.md#size-of-a-request) to
`optimize`.

A program reads its input, writes its output and
[ends](../../system/README.md#how-a-program-ends) as the interpreter says. Beside filters
the lifter takes [a process](../../lift/README.md#processes) that only writes to its
streams and ends with a status. It refuses one that uses any other call of the system.

## The tools of a boot

On Linux `./x boot` makes the compiler, the checkers, the formatters and all other
filters of the package with Coda, see [pack.lyr](../../../.x/pack.lyr). It makes Coda
three times, since most of this work is that of `optimize` on itself:

1. The lowerer `filter` writes `lift` and this lowerer as slow programs.
2. These write all three tools without a pass. Such an `optimize` gives the same answers as
   a slow one for a third of the instructions.
3. These write all three with all passes. They stay in the directory `coda` of the install.

The filters stand in the [same queue](../../../lyren/bootstrap/b0/native/README.md#coda-in-a-boot)
as the third Coda, and those that come before it take the second one.

If Coda refuses a filter, the boot takes `filter` for it and says so. Programs that call
the system, such as `lyr` itself, have their own linker.

The modules of the filters go from [lift](../../lift/README.md#wire-v2) to this lowerer in
[Wire v2](../../graph/wire.md), also on a Mac.

The first two of these come from a lowerer without passes. They are several times
slower, so the [places of their tables](../../graph/wire.md#places-in-a-boot) have to be
literals.

If a tool does something wrong, find out first whether Coda is the reason. This makes
all of them with `filter`:

```sh
LYREN_BOOT_DIRECT=1 ./x boot
```

Run the tool again. If it is right now, the fault is in the lifter, in a pass or in
this lowerer. The [comparison of both ways](../../../lyren/build/tests/README.md) can
narrow it down to an input.

| Answer of the lowerer | Meaning |
| --- | --- |
| `P...`, `G...` | The [refusal](../../graph/README.md#refusals) of the module |
| `W...` | The [witness](../../machine/README.md#witness) refused the spots |
| `unsupported exports` | The module has another export than `main`, or `main` has inputs or results |
| `unsupported size` | The code does not fit into its space, or a function passes more than 488 values |

## Programs of lyr build

`lyr build FILE` makes the program of a unit in the full dialect this way too, also when
the generator writes it, see [its programs](../../../lyren/generate/program.md#through-coda).

A profile with `optimize := true` and the backend `native` or `x64_linux ()` makes
its binaries this way. The profile `release` of this repository is one.

```sh
lyr build //tono:solver --profile release
```

[optimize.lyr](../../../lyren/build/optimize.lyr) runs the three tools of the
package. If one of them refuses the image, `lower` makes the program, and a line
says why. Here a list with 1,100 numbers needs more
[words of the stack](../../lift/README.md#answers) than the lifter follows:

```text
   Plain  //app:main  lift unsupported record 1273
   Built  /home/user/demo/.work/release/app/main  221763 bytes
```

With `lyr --ai` it is `{"plain":"lift unsupported record 1273"}`.

The program computes the same as one of `lower`, which calls the system for each
byte of output. Here the bytes wait until the program reads more input, ends or has
filled its buffer. So leave `optimize` out if another process has to follow the
progress of a long computation.

## Registers

| Registers | Use |
| --- | --- |
| rax, rcx, rdx, r8, r9, r10, rsi, rdi | Values, and the inputs and results of calls in this order. A call may change them all |
| rbx, rbp, r12, r13 | Values that live across a call. A function restores those that it uses |
| xmm0 to xmm13 | [Floats and vectors](#floats-and-vectors), and the inputs and results of calls among them in this order. A call may change them all |
| r11, xmm14, xmm15 | Free for the lowerer inside of one operation |
| r14, r15 | The room and the units that are left. A module that counts no units, as `lyr build` makes them, keeps a value over a call in r15 |

An operand can also be in its slot or, as a literal, in the instruction. So no literal of a
word needs a register, and that of a float [stands elsewhere](#large-literals). The first
operand becomes the result, so it moves there first unless it is already in that place. A
shift by a value needs cl. A division and `mul_high_u` need rax and rdx.
[products.lyr](products.lyr) tracks which values live in rax, rcx and rdx across each
block so those operations only put a register aside when its value outlives them, and
fuses an adjacent 64-bit `mul` and `mul_high_u` on the same operands into one `mul`.
A fused product can restore an i32 sum in rax or rdx with one 32-bit
`lea` if both inputs outlive the sum in other registers in the same block.
This preserves wrapping addition even when the sum addresses several loads.
See [across_product](../../../tests/compiler/coda/graph/modules/bounded.coda).
A function with one of these gives rax and rdx to other values last, see
[the choice of spots](../../machine/README.md#how-a-spot-is-chosen).

A word divided by a literal needs neither. The upper half of a product of 64 bits is
[the quotient](quotients.lyr), and the rest is what so many times the literal leaves of
the word.

An i32 has zeros above it in every register and slot. So an operation that takes the
result of `extend_u` takes the word itself, see [zeros.lyr](zeros.lyr). A shift of 64 bits to
the right by 32 or more leaves zeros there as well, so the `wrap` behind it needs no code.
A constant mask with a zero upper half also makes `wrap` redundant when
the result stays in the same register. An `and` that keeps the lowest one or two bytes,
or the lower half of a word, is one move that extends with zeros.

A switch, a check or a division that asks whether a value is zero needs no `test` behind
the `add`, `sub`, `and`, `or`, `xor`, `inc` or `dec` that just made it, since ZF says so
already. A shift by zero leaves the flags alone, a product leaves ZF open, and `lea` and
`movzx` set nothing. [forms.lyr](forms.lyr) keeps where the last such instruction ends.

When [values](values.lyr) or [moves](moves.lyr) brings an i32 to a register, a
32-bit load restores those zeros. Between low registers it saves the REX prefix.
[Marks](../../graph/marks.lyr) keeps the i32 tag in the bits that a vector uses
for its lane mask. The low two bits still give the register class. In a parallel
move the target spot identifies the value to copy. The temporary spot that
breaks a cycle has no such value, so the move to it keeps the full word.
Stores to frame slots also write all eight bytes.

A [load with one reader](fused.lyr) can supply the memory operand of
a word addition, subtraction, AND, OR or XOR. Only the right operand of
subtraction can come from memory. The destination must leave the address
intact while it takes the other operand. Up to three independent word operations or
literals can intervene if the address is fixed or stays live through the
reader. An adjacent product pair still shares one `mul` and counts as two
instructions in that limit. Division, remainder and actions stop the search.
The access keeps the usual distance, bounds and fault handling in
[actions.lyr](actions.lyr).

## Floats and vectors

A [float](../../graph/floats.md) and a [vector](../../graph/vectors.md) live in registers of
their own, or in a [slot](../../machine/README.md#where-values-live). A vector takes two words
of the frame. An `f32` can have anything above it, in a register and in a slot. All that such
a program needs is SSE2, which every processor of this kind has.

A value that lives across a call is in a slot, since a call may change all of these
registers. A slot need not start at a multiple of 16, so an instruction on a vector gets such
an operand in a register first.

- A program starts with `ldmxcsr`. It rounds to nearest, keeps subnormal numbers and faults
  at nothing, whatever the system had set. Linux gives this register back as it was. A
  [function of C](../../system/README.md#functions-of-c) runs with what its runtime had set,
  gets its first eight floats in `xmm0` to `xmm7` and further ones on the stack, and
  returns a float in `xmm0`.
- The processor hands on the bits of a NaN that goes in, and one that it makes has a sign.
  So a comparison of the result with itself follows where something can
  [see the bits](../../graph/vectors.md#one-nan), and a NaN becomes the one of the format. For a
  float that happens [behind the function](behind.lyr), so a number passes a branch that does
  not go.
- `ucomisd` calls two floats equal if one is a NaN. The predicates of `cmpsd` do not.
- `cvttsd2si` has one answer, the smallest number, for all that does not fit. So the
  conversions to words compare again before they trap.
- There is no conversion of an unsigned word of 64 bits. If its highest bit is set, half of
  the number is converted and doubled, with the lost bit kept for the rounding.

Most operations on vectors are one instruction, or two if the first operand is still needed.
These take more, because SSE2 lacks them:

| Operation | Written as |
| --- | --- |
| `vmul` of `i8` and `i32` | Products of every second lane, put together again |
| `vmul`, `vlt_s` and `vlt_u` of `i64` | The same on words, one lane after the other |
| `vshr_s` of `i64` | `vshr_u`, with the highest bit turned before and after |
| Shifts of `i8` | Those of 16 bits, for the lower and the upper bytes on their own |
| `vlt_u` of the others | `pcmpgtd` with the highest bit of both turned, or whether `psubus` leaves something |
| `veq` of `i64` | The comparison of both halves |
| `vselect` | `w xor ((v xor w) and m)`, since a blend came later |
| `shuffle` of groups of four bytes | One to three of `shufps`, `pshufd` and `unpcklps`, see [shuffles.lyr](shuffles.lyr) |
| A `shuffle` of sixteen consecutive bytes of both vectors | One `vpalignr` in the new form. Otherwise two moves by bytes and one `por` |
| Any other `shuffle` | The longest pieces, out of the memory. `pshufb` would do it, with SSSE3 |

### Words that are the bits of a float

An access has words and no floats, so a float in the memory goes through `from_bits` and
`bits`. A word that has no other use
[gets a register for floats](../../machine/README.md#words-that-are-bits-of-floats):
`load64` and `store64` of it are `movsd`, those of 32 bits are `movss`, with the same test of
the address, and `bits` and `from_bits` move it between two such registers or are nothing at
all. An `f32` can have anything above it, so a store of one writes four bytes and no more. A
NaN that still waits for its repair gets it before `bits`, as for any other use of the bits.

The [lowerer](lower.lyr) records the register kinds before the
[address pass](distances.lyr) reuses the table of types. Then
[needs.lyr](../../machine/needs.lyr) finds what each block needs from above.
Only now can [carried.lyr](../../machine/carried.lyr) see a word that lives
across a call in another block. It can stay in a saved register for words
instead of going to the stack. The [marks](../../graph/marks.lyr) still
tell an i32 from an i64.

### Large literals

No instruction on floats holds a literal. But one can read its second operand at a distance
from its own place. So the bits of a literal stand [behind the function](behind.lyr), once
for all instructions of the function that need them, and each reads them from there. That
works at any address, and also in a program that a linker completes. Before, a literal took two
instructions more, and 15 bytes in each place.

A word of 64 bits that no instruction holds stands there as well. An operation reads it as its
second operand, where it went through r11 before.

A function keeps up to 64 numbers. One that has no room any more goes through r11, and a zero is
made in its register. A comparison for `feq` has a byte behind the address of its operand, so the
distance would count from the wrong place, and its literal comes into a register first.

### AVX2

A function that [needs `x86_64.avx2`](../../graph/features.md) has the instructions of AVX, and
all others have those of SSE2. A program with a `feature` asks the processor once,
[before anything else](cpu.lyr): `cpuid` 7 for AVX2, and `xgetbv` for whether the system keeps
the upper halves of the registers. The answer waits in the memory of the program. `linked`
does the same, a library for C answers 0.

**Three operands.** The result goes to a register of its own, so most copies are gone. An
operand can stand in the memory at any address. [vex.lyr](vex.lyr) has the form of each
instruction.

**Two vectors in one register.** A `simd f32 8` of Lyren is two vectors, and each operation on it
stands twice in the module, one right behind the other. [joins.lyr](joins.lyr) finds such
operations, and both together are one instruction on a `ymm`. Their results are a
[pair](../../machine/pairs.lyr): one value for the choice of spots, whose halves are the vectors
of the module.

- A pair begins with two loads, which can stand further apart, and goes on through all
  operations but products of `i8` and `i64`, unsigned comparisons of `i64` and a `shuffle` of
  single bytes.
- What both operations read has to fill both halves. A literal, a `splat` or a load does so where
  it is defined. Anything else comes together in front of the instruction, which joins only
  as many of these as it has real pairs, except `vsqrt` and `vdiv`, whose latency pays for
  bringing their operands together.
- What goes over an edge, into a call or into a reference is no half of a pair. So a sum of
  eight lanes that goes around a loop stays two vectors.
- Two stores one behind the other whose addresses are 16 apart become one.
- A pair without a register has two slots side by side. One store writes both, since the
  processor hands what it has just stored on to a load only if one store wrote all of it.
  With two stores the engine for the plane took 11 % to 15 % longer.

**The way out.** An instruction of SSE2 behind one of AVX waits if the upper halves are not
clear. So `vzeroupper` stands in front of each call and at each end of such a function, if it
has pairs.

| Scene, one step | SSE2 | AVX2 |
| --- | ---: | ---: |
| [Plane](../../../lyren/examples/realworld/physics/README.md#speed-as-a-native-program), 820 boxes in a pyramid | 0.190 ms | 0.169 ms |
| Plane, 5,050 boxes in a pyramid | 1.598 ms | 1.512 ms |
| Plane, 5,000 bodies in a pile | 1.463 ms | 1.414 ms |

The solver there reads the speeds of each body from another place, so four lanes come from four
loads and eight shuffles, and only half of the shuffles become one instruction for two. An
element of an array also keeps two or three instructions for its address. They do not get
fewer with wider registers.

## References

A [reference](../../graph/references.md#on-a-processor) is an address of code, and `lea`
computes it from its own place. The call goes through the register or slot where the reference
lives, if that keeps it until then:

- An input that goes to a register can replace a reference in one of the first registers.
- The end of the frame comes before a `tail_ref`. It gives a register that lives across calls
  back to the caller, and the slots are gone.

In these cases [references.lyr](references.lyr) first writes the reference to the fixed place
of the [layout](layout.lyr) that `floats` use as well, and the call goes through that one. Nothing between the two uses it.

## Atomic forms

A plain `mov` orders an [atomic form](../../graph/atomics.md) as strongly as `acquire` for a
load and as `release` for a store. An instruction with `lock`, and `xchg` without it, is one
point in the order of all threads.

- A `seq_cst` store is an `xchg`. With a `mov` a later load of this thread could come before it.
- A subtraction changes the sign of its operand and takes `lock xadd`.
- No instruction gives the old word of `and`, `or` or `xor`. If somebody reads it,
  [atomics.lyr](atomics.lyr) goes round `lock cmpxchg` until nobody has written between.
- `cmpxchg` compares with rax. What rax has for the function waits in a fixed place of the
  [layout](layout.lyr) meanwhile, and so does rdx if r11 has the address.
- Only a `seq_cst` fence is an instruction, `mfence`. The lowerer moves no access over the others.
- `test` looks at the lowest bits of the address first. A word outside of the memory faults as
  [every access](#memory) does.

## Memory

The parts of a program have [fixed addresses](layout.lyr). Nothing is below the
stack, and nothing for 4 GiB and 16 MiB behind the start of the memory unless the module
asks for it. So the code compares no address and no stack pointer. An access outside of
the memory faults, and [linux.lyr](linux.lyr) has a handler on a second stack that
ends the program as a trap. A fault below the stack means that it is full, which only a
module without a [room](../../system/README.md#linux) can reach. An
access at a literal address is decided when the program is lowered. An instruction holds an
address below 2^31, so a literal behind that goes through a register.

### Constant offsets

[compute.lyr](compute.lyr) uses `inc` or `dec` for an in-place offset of one
in either direction. This saves the immediate byte. Only the sum is needed.
Both instructions preserve carry, so arithmetic that tests carry still uses
`add` or `sub`. A sum in another register can still use `lea`.

### Scaled sums

`add x (mul y 4)` is one `lea`, if nothing else reads the product and it stands in the same
block. The factor can be 2, 4 or 8, also as a shift. [scales.lyr](scales.lyr) finds these sums. An
array of words has one for each element with a computed index. This took 6 % to 8 % off
the time of the [engine for the plane](../../../lyren/examples/realworld/physics/README.md).

Both targets [recognise rotations](../../machine/rotations.lyr) in the same
walk. An or of a left shift and a logical right shift of one word becomes
`ror` by the count of the right shift. Both shifts must be in this block,
used only here and have the width of the or. The literal counts, taken
modulo that width, must add to it. A turn by one needs no immediate byte.

### Sums of a comparison

`add x (lt_u y z)` is `cmp y, z` and `adc x, 0`, and so is `add x (eq y 0)`, which asks
whether `y <u 1`. The comparison has to stand right in front of the sum and have no other
reader. The compared `y` needs a register or a slot, so a comparison of two literals
stays separate. The addend `x` cannot be a literal, since making a zero changes the carry
flag.
[scales.lyr](scales.lyr) marks the two, and the sum writes both instructions. Other
comparisons still make 1 or 0 first.

### Distances

An instruction adds a number to the address of its access. So `load8 (add p 4)` needs no sum
if `p + 4` stays below 2^32. Behind that a sum of i32 begins again at 0, and the one of the
instruction does not. A `check` of `p < L` shows it, or a `switch` whose only way to a block
is the one for `p < L`, if `L + 4` is at most 2^32. The access takes `p` then and has 4 as its
[distance](distances.lyr). It may take any earlier value with such a limit, for example
`p + 8` in place of `p + 12`. If nothing else reads the sum, it is not computed.

An access at `p` shows it as well. Behind it `p` is less than the size of the memory, since it
would have trapped. So the first field of a record is enough for all fields behind it, and
only the first one may have to compute its sum.

A value can have a limit without a comparison. A byte is at most 255 and half a word
at most 65,535. An unsigned quotient or remainder, a mask or a shift to the right
can also give a bound. The bounds on two operands can limit a sum or a product.
So `load32 (add (mul (load8 q) 4) 512)` needs no sum either. A sum, product or
shift to the left gives no bound if it might wrap.
When no earlier comparison gives a suitable address, the lowerer asks
[uppers.lyr](../../machine/uppers.lyr) for a bound on the base. It can follow each
way into a loop as well as the parts of the address. A counter that can go below zero
may still reach a small address by wrapping. The [rounds cases](../../../tests/compiler/coda/graph/modules/rounds.coda)
exercise both sides of that limit.

A [guard on the last address](../../machine/spans.lyr) can also justify a
distance. It must rule out a wrap when adding the literal to the address.
The operand of a wide sum can already be a word of 32 bits here, since
[zeros.lyr](zeros.lyr) removes the extension.

A sum that something else needs stays as it is, and its accesses take it. An access with no
such limit keeps its sum, too. If that something was only a comparison of a check that an
[access makes](#checks-that-an-access-makes), the sums get a second look without it.

### Checks that an access makes

A `check` of `s < L` needs no code if an access at s behind it leads outside of the memory for
every s from L on. For four bytes at the distance D that is so if `L + D + 4` is more than the
size of the memory. The access faults then, and a fault is a trap as well. Its address is the
sum of s and D in 64 bits, which stays inside of the 4 GiB and 16 MiB where nothing is. On
[Windows](#windows) the program reserves 4 GiB and 128 KiB, and the memory lies so high that D is
at most 65,535.

[covers.lyr](covers.lyr) looks for the access among the next 12 instructions of the block, and
four literals count as one. A store may stand between, since no byte of the memory counts
after a trap and no module with threads gets here. A call, a charge, an input, an output or an
atomic form may not, since someone could see that it ran. The
[lifter](../../lift/README.md) puts the memory that a program of the full dialect works in at
the end, so there a check of its size is such a check.

## Wide accesses and ranges

An access of two or eight bytes needs no aligned address. It faults like any other, also if
only its last byte is outside, and then no byte has changed. So a literal of 64 bits that
the instruction cannot hold goes through a register. Two stores of its halves could leave
the first one behind.

`copy` and `fill` have a [routine](ranges.lyr) each, which takes its operands from the same
three places as `send` and keeps all registers. It adds the count to each address in 64
bits and compares the ends with that of the memory. A range that is not inside is a trap
before the first byte changes. A handler could not do this, since the fault would come in
the middle. `copy` moves the last bytes first if the target starts inside of the source, so
the result is that of a snapshot. Either way 32 bytes or more go in lines of 32, through the
two registers of 128 bits that the lowerer keeps for itself. A store across two lines of the
cache takes the time of two, so from the second one on each stands at a multiple of 16. What
is left at the end goes like a short range.

A short range is in registers before its first byte changes: 8 to 31 bytes as four words, two
from each end, and fewer in one or two pieces. These may overlap. A text or a record has
another length each time, and a loop over its words would make the processor guess where it
ends. With lengths of 8 to 31 bytes drawn at random a `copy` takes 2.4 ns, and with such a
loop it took 7.2.

The string instructions of the processor take long to start, so `copy` leaves only 1,024
bytes or more to them. It does not where the target stands less than 64 bytes in front of
the source, as when an item goes out of a vector and the others move up. The processor
moves one byte after another there: 8,192 bytes took 2,061 ns, and lines take 101. `fill`
always uses them.

## Units

A program has 312,500,000 units for each page of memory, at least for 16 pages. To
pay for each `spend` costs a subtraction and a branch, so the code
[owes](debts.lyr) them for a while. The lowerer knows the debt of each place in the
code. It is paid before a call, a tail call, input and output, and on an edge to a
block that starts with another debt. A function may return with a debt that its
callers know. One with a [reference](#references) to it returns with none.

The subtraction branches to the handler if the result is negative. Where a short
`jl` reaches an earlier `jl` to that handler, it can go there instead. Neither jump
changes the flags. The first payment can also use a short branch if there are
five bytes to spare before the function. [The lowerer](lower.lyr) aligns each
function to 32 bytes. It puts a jump to the handler in those last five bytes
of padding for a module that counts units. Only a direct branch serves as a
target, so it takes at most two jumps to leave the program.

Nobody can see the difference. Output waits for the payment. A trap with an open
debt goes over a stub that pays first, and if the units are not there, the run had
ended before the trap. A function has room for the stubs of 64 debts behind its code.
Each stub loads its debt into r11d. Where a short jump can reach the jump of an earlier
stub that goes straight to the handler, it skips the earlier load and uses that jump.
A trap with a further debt has its stub right behind the check, and the branch of a check
that holds leads over it. An access has no branch, so a table behind the code says
which debt holds from which address on, and the handler looks it up.

## Bytes for a stream

`send` and `stop` are rare, and each of them asks the system for something. So they have
one [routine](streams.lyr) each, which writes the output that waits first. `send` puts its
operands into [three fixed places](layout.lyr) and calls the routine, which keeps all
registers but the one for the answer. No value has to move for it. The routine compares
the end of the bytes with that of the memory, since the system would only say that an
address is bad.

## Streaks

To read or write a byte asks for units and looks at the buffer. Where a block moves
several bytes and only computes in between, its code is there [twice](streaks.lyr). The
[first one](bursts.lyr) pays for all of them and looks once whether the buffer has so many
bytes, or room for them. If one of the two is missing, it takes nothing and the second
one goes on byte by byte. So a program still ends at the same byte.

Four bytes `a + 256 * b + 65536 * c + 16777216 * d` come from the buffer as one word
there, and two as half of one. Four bytes that divisions take from a word go out as
that word. What nobody else needs is not computed. To take 16 bytes from the input
into the memory this way costs 44 instructions, and 184 without it.

## Room

The [room](../../graph/README.md#actions) that is left matters only to a function that
is called or returned to. So r14 [follows](rooms.lyr) `enter` and `leave` no earlier
than that. An `enter` compares, and only if the function has not yet asked for as many
bytes on the same path. A function that calls nothing never changes r14. If a call or `room`
follows in any case, one subtraction does both.

This takes for granted that every function gives back what it took. The programs of C0
do. For a module with another function r14 follows each `enter` and `leave`.

## Workers

A module can import numbers from `linux` that no system has. The program answers them itself:

| Number | Inputs | Answer |
| --- | --- | --- |
| 2048 | A place in the shared memory and a word | The word that stood there. The new one takes its place in one step |
| 2049 | A place there, a range and its length | 0. The bytes of the range are there |
| 2050 | A place there | The word |
| 2051 | A place there, a range and its length | 0. The bytes from there are in the range |
| 2052 | A file plus one or 0, and how many bytes of the memory are in use | 0 in the new worker, and its number from 1 to 16 or an error in the first thread |
| 2053 | The number of a worker, a range and its length | The status, and in the upper half how long the whole result is |
| 2054 | A range and its length | None in a worker, which ends with this result and status 0. An error in the first thread |

All of them give an `i64`. A module with other inputs is an `unsupported imports`, and so is
one with an import of C, since a linker starts and ends that program in another way. On another
processor the number goes to Linux, which has no such call.

A *worker* is a thread that goes on right behind the import, with a
[copy](workers.lyr) of the stack, the numbers and the memory. So it differs from the
[threads](../../graph/threads.md#workers) of `spawn`. The code is there once and names
the addresses of the first copy. That of a worker is a fixed distance away, which FS holds,
and FS is zero in the first thread. So each instruction with an address has one byte more in
such a program, see [copies.lyr](copies.lyr), and any other program stays as it was.

The block of a worker has 5 GB of addresses, from below its stack to behind the last address
that an access can have. The system gives no memory for them, but `ulimit -v` counts them. Only the
stack and the pages of the module are there, so an access outside of these faults as in the
first thread, and ends the worker with status 1.

The copy leaves out each page that is zero. A program often names all of its memory as used
and has touched little of it, so `/proc/self/pagemap` says which pages are there at all. The
first thread only reads these. If it cannot open or read that file, it reads all of them.

The first thread waits for all workers before the process ends, however that comes. A worker
closes its file at its end, whatever ends it. The number 57, `fork`, works in the first
thread only, and its child has no worker. If one of the files 0 to 2 is closed when the program
starts, `/dev/null` takes its place, so that no other file of a worker gets that number.

The shared memory has 8 MiB, which the system gives when a thread uses them. A place outside
of it traps, and so does a word that is not at a multiple of four. All that a thread wrote
before it swapped a word is there for each thread that has read this word.

A program of 16 MiB starts and joins a worker in [about 0.1 ms](../../../.x/bench/workers.md).

## Places of code

Each function begins at a [multiple of 32](lower.lyr). The processor takes code from memory
and from its cache of decoded instructions in pieces of 32 bytes, so a loop is faster or
slower by where it stands. Without this a function that got 72 bytes shorter made a search
in the program behind it 5 percent slower, although each instruction was the same. Code gets
2 to 3 percent larger. The [measurements](../../../.x/bench/optimizer.md#where-functions-begin--2026-12-27)
have both.

A conditional edge with moves has a branch around the moves and the jump to
the target. [The lowerer](lower.lyr) uses a two-byte branch when the function
has no late NaN repairs and the edge has at most three moves. A cycle takes
one extra step and needs at least two moves, so there are at most four
steps. Each takes at most 24 bytes, enough for two stores of a literal to
a stack slot or a vector load and store. The payment of units takes at
most 13 bytes, the change of room 7 and the jump 5. Together these take at
most 121 bytes of the 127 that the branch can skip. Longer plans and
functions that can need repairs keep the four-byte displacement.

On a backward jump to a pure two-way `switch` header (at most a fused comparison and
eight unspotted literals, with no fuel charges) whose back-edge into the loop needs
no moves or room changes, [lower.lyr](lower.lyr) can repeat the test in place of the
unconditional jump. The way out stands behind each copy. Its moves and NaN repairs
together may number at most eight. A float can need both, or only a repair where
it keeps its spot.

## Measurements

The same images through the lowerer of a build, which writes
[compact programs](../../../lyren/compiler/backends/native/README.md#compact-linux-programs),
and through Coda with the passes above. The times are the shortest of 31 runs on a
shared virtual machine, and the answers are the same byte for byte.

| Program and input | Instructions | With Coda | Time | With Coda |
| --- | ---: | ---: | ---: | ---: |
| C0 compiles itself | 102.0 M | 21.8 M | 7.8 ms | 3.0 ms |
| [Tono](../../../tono/README.md), 292 sessions of a client | 339.0 M | 69.2 M | 26.7 ms | 6.8 ms |
| Tono, goals with bounds | 28.2 M | 6.4 M | 2.5 ms | 1.0 ms |
| Tono, integers that wrap | 122.4 M | 25.0 M | 8.9 ms | 2.7 ms |

Since then streaks have saved C0 another 6 % of the instructions, and Tono 2 % to 6 %.

The code of C0 has 112 KB instead of 261 KB. About 12 % of its instructions still
charge units, and 6 % ask for room. Without any input it takes 0.1 ms to start and to
end.

## Windows

The functions of a module are the same code for [Windows](../../system/README.md#windows) and
for Linux. Only what stands around them differs:

- The [start](windows.lyr) asks for the memory, and the two routines for the streams call
  `ReadFile` and `WriteFile`. A system call of Linux changes no register but `rcx`, `r11` and
  the one for the answer, and the code around a stream relies on that. A function of Windows may change
  `rdx`, `r8` to `r10`, `xmm0` to `xmm5` and the upper half of each `ymm`, so the routines
  put these aside. They save upper halves only if the module has a function that needs
  [AVX2](#avx2) and the processor has it.
- The [handler](exceptions.lyr) gets a record of the registers and changes in it where the
  program goes on.
- The [bridge](win64.lyr) of an import puts its first four inputs into `rcx`, `rdx`, `r8` and `r9`, or
  into `xmm0` to `xmm3` for a float at that place. The others go to the stack above 32
  bytes that belong to the function.

[Suites 90 and 91](../../../tests/compiler/coda/windows/README.md) make such programs, and
CI starts them on Windows.

## Files

[x64_linux.files](../../targets/x64_linux.files) and
[x64_windows.files](../../targets/x64_windows.files) list the variants for tools that join
the files of the unit.

| File | Contents |
| --- | --- |
| [bank.lyr](bank.lyr) | Which registers there are, and what each is for |
| [forms.lyr](forms.lyr) | Operations that a power of two turns into another one |
| [encoder.lyr](encoder.lyr) | The instructions as bytes |
| [quotients.lyr](quotients.lyr) | Quotients of a word and a literal without a division |
| [products.lyr](products.lyr) | Live tracking for rax/rcx/rdx and fused 64-bit `mul`/`mul_high_u` |
| [branches.lyr](branches.lyr) | Branches, and how one gets its distance |
| [layout.lyr](layout.lyr) | How a program divides its memory |
| [debts.lyr](debts.lyr) | Units that the code has not paid yet |
| [rooms.lyr](rooms.lyr) | Room that the code has not subtracted yet |
| [frame.lyr](frame.lyr) | The part of the stack that a function uses |
| [values.lyr](values.lyr) | Where an instruction finds its operands |
| [behind.lyr](behind.lyr) | [Numbers](#large-literals) and repairs of NaNs behind the code of a function |
| [early.lyr](early.lyr) | Non-zero float literals of call-free loops that `flt`/`fle` read in a register |
| [zeros.lyr](zeros.lyr) | Operations that read a word where a longer one is asked for |
| [distances.lyr](distances.lyr), [scales.lyr](scales.lyr) | Accesses that add a literal to their [address](#distances), [scaled sums](#scaled-sums) and rotations |
| [covers.lyr](covers.lyr) | Checks that an [access](#checks-that-an-access-makes) makes as well |
| [cpu.lyr](cpu.lyr) | Which [features](#avx2) the processor has |
| [joins.lyr](joins.lyr), [vex.lyr](vex.lyr) | Two vectors in one register, and the instructions of AVX |
| [moves.lyr](moves.lyr) | Moves that happen at once |
| [compute.lyr](compute.lyr) | Operations and comparisons |
| [wides.lyr](wides.lyr) | Where an instruction finds a float or a vector, and how one gets the NaN of Coda |
| [packed.lyr](packed.lyr) | The instructions of SSE2 on vectors |
| [floats.lyr](floats.lyr) | Operations on floats |
| [vectors.lyr](vectors.lyr), [shuffles.lyr](shuffles.lyr) | Those on vectors |
| [references.lyr](references.lyr) | The address of a function, and where a call through one finds it |
| [atomics.lyr](atomics.lyr) | [Atomic forms](#atomic-forms) |
| [actions.lyr](actions.lyr) | Memory, streams, checks and charges |
| [streaks.lyr](streaks.lyr) | Several bytes in a row: which instructions belong together, and which of them are left out |
| [bursts.lyr](bursts.lyr) | The code for them |
| [lower.lyr](lower.lyr) | The functions: their blocks, calls and edges |
| [ranges.lyr](ranges.lyr) | The routines that copy and fill a range of the memory |
| [streams.lyr](streams.lyr) | The buffers for input and output, and what sends bytes and stops. As long as the buffer has a next byte or room for one, no call is needed, see [actions.lyr](actions.lyr) |
| [linux.lyr](linux.lyr) | What Linux has to know about the processor, and the handler for faults |
| [copies.lyr](copies.lyr), [workers.lyr](workers.lyr) | The numbers of [workers](#workers), what they change for the code around them, and their routines |
| [bridges.lyr](bridges.lyr), [services.lyr](services.lyr) | How a program calls an [import](../../system/README.md#imports), and what a service of the process does |
| [crossing.lyr](crossing.lyr), [start_data.lyr](start_data.lyr) | What the bridges to any foreign function share, and the copy of the [start data](../../system/README.md#start-data) |
| [windows.lyr](windows.lyr), [exceptions.lyr](exceptions.lyr), [win64.lyr](win64.lyr) | What [Windows](#windows) has to know about the processor, the handler for faults, and the call of a function there |
| [linked.lyr](linked.lyr) | How a program that a linker completes starts, calls a [function of C](../../system/README.md#functions-of-c) and ends |

[Suite 69](../../../tests/compiler/coda/linux/README.md) starts such programs and
compares them with the interpreter.
