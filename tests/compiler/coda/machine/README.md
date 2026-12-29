# Machine code of Coda

[Suite 55](replay.lyr) checks the parts of the
[path to aarch64](../../../../coda/arch/aarch64/README.md), and
[suite 64](programs.lyr) starts whole [programs](#programs).

## Spots

The suite builds the allocator and looks at the spots that it chooses. The
modules are those of the [graph](../graph/modules/), and `sum` is
the [example](../../../../coda/examples/sum.coda). Two were written for this
suite: [kept](../graph/modules/kept.coda) has a loop whose two ways back
give different inputs, and [full](../graph/modules/full.coda) returns its
27 inputs in the opposite order.

For each module [revisited.lyr](revisited.lyr) saves the tables from a fresh
check and inverts every bit in their cells before each of two walks.
[WebAssembly](../../../../coda/graph/wasm.lyr) surveys the blocks directly.
[Native lowering](../../../../coda/machine/revisit.lyr) records them while
pricing the function. Both must find the same end and restore the homes and
types of values, every block row and the order of the reachable blocks.
In [joins](../graph/modules/joins.coda) only four of five blocks are reachable.
The price must match a separate walk as well.

[spots.txt](spots.txt) states the spots of every value.

```text
NAME | MODULE | ANSWER
```

"; " stands between the lines of the answer. When a line changes, check whether
a value gets the register that it arrives in or goes to. Only `slots`,
`lightest_stays`, `loops_weigh`, `exit_not_weighed`, `carried_weighs` and
`fresh_weights` use slots.

In [across_words](../graph/modules/across_words.coda), `after` reads its first
input in a `wrap` and its second on the right of `mul_high_u`. Both have to
survive the call to `split` in x19 and x20. Its two results can stay in x0
and x1. The [wrong allocator](refused.txt) `lost_second` sees only the first
operand and loses the right one at the call.

In [weights_reset](../graph/modules/weights_reset.coda), eight words live across
a call and seven registers can keep them. Each word has one definition and
one use. Returning a word twice raises its weight from two to three. In `left`
this saves value 0 and sends 1 to the stack. In `right` it saves 1 and sends 0
to the stack. The intervening function `idle` needs no weights.

In [carried_weight](../graph/modules/carried_weight.coda), a loop counts down
in value 2, an input of its first block. A rare block keeps eight words across
a call to `grow`, and the next block reads each of them three times. They all
outlive their block, so only the weights decide. The counter keeps x19, and so
does value 50 that it becomes, and words 20 and 22 go to the stack. If the
inputs of the first block of a loop weighed as little as the other values of
the loop, the counter would go to the stack and each turn would store and load
it.

## Wrong allocators

[refused.txt](refused.txt) shows that the witness notices a wrong choice. Each
line builds the allocator with one mistake.

```text
NAME | OLD => NEW | MODULE | ANSWER
```

The first OLD in the joined source becomes NEW. The answer ends with the
[refusal](../../../../coda/machine/README.md#witness) of the witness. The mistakes
leave a register free that a value still uses, forget a call, take a register of
the system, hide one from the frame, and lose a need, a use or a wish.
`semantics_spill` is a row of the
[execution scenarios](../../../../coda/.x/tests/semantics.jsonl).

In [hash](../graph/modules/hash.coda), the two inputs of `rotate` occupy
`x0` and `x1`. The first constant takes `x14`, the last free register.
`last_free_unmarked` records its use at index zero in the frame table. The
witness must report W3 at that constant even though it defines just one
value. The `even_spots_unmarked` case hides `x1` at spot 2, the last of
the two inputs, while `x0` and `x14` still have their frame entries.
The `inputs_together` case needs W2 for a collision between block inputs.

The [sum example](../../../../coda/examples/sum.coda) has no pairs. If
`no_block_inputs` skips the inputs, the jump at the end of block 0 cannot
pass the argument on. If `no_results` skips the results of instructions,
the jump at the end of block 3 cannot pass the two new sums back to the loop.

In [calls](../graph/modules/calls.coda), `sum` calls `halves` for two
results, adds them for one result and calls `nothing` for none. If
`no_second` gives only the first half a spot, the addition cannot read the
other one. The sum must also survive the call that returns nothing.

In [kept](../graph/modules/kept.coda), block 1 starts at value 3 and uses
value 2. It needs 2 again on the next turn. If `too_early` frees its spot
at the addition, the edge to block 3 loses the value. The last block
starts at 6 and uses 5. Losing either boundary
breaks the first instruction that reads the value. Following just one use
misses the return in [entries](../graph/modules/entries.coda). Following just
one way into the join in [repeated](../graph/modules/repeated.coda) loses
what the other way must bring.

In block 1 of `kept`, the addition reads value 2 for the last time in
the block. Block 3 can lead back to that addition. Ignoring the needs
of successors frees its register too early, which the witness catches
at the edge out of block 1.

In [hash](../graph/modules/hash.coda), `mix` uses its first input between
two calls to `rotate`. Recording only the last call loses that input. In
block 2 of `ways` in [through](../graph/modules/through.coda), the product
immediately before the call must survive it. Starting the result range one
value too early loses the product.

The first call is recorded by form. The search for later calls asks
`words.leaves`. In [referred_less](../graph/modules/referred_less.coda),
`shared` returns the result of its first indirect call after making another.
Missing the second call loses that result.

A mistake that no module of a line shows can still pass. So add a line with each
new rule of the allocator, and see that it is refused.

## Instructions

[words.txt](words.txt) states the words of the
[encoder](../../../../coda/arch/aarch64/README.md#encoder) for aarch64,
[words.riscv64.txt](words.riscv64.txt), [words.loongarch64.txt](words.loongarch64.txt) and
[words.ppc64le.txt](words.ppc64le.txt) those for riscv64, loongarch64 and ppc64le.
[bytes.txt](bytes.txt), [words.s390x.txt](words.s390x.txt) and
[words.thumbv7m.txt](words.thumbv7m.txt) state the bytes for x86-64, s390x and the
Cortex-M3, whose instructions have different lengths.

```text
REQUEST | ASSEMBLY | CODE
```

[encode.lyr](encode.lyr) answers the request. It names a function of the encoder
and its numbers, and a variant of `requests` for each processor calls the
function. The assembly was written from the meaning of the request.
On riscv64, ppc64le and loongarch64, [repeat_if](repeat.lyr) emits two
conditionals and reports just the second. Its branch can reach a jump up
to 4, 32 or 128 KiB behind it respectively. One instruction further back
requires a fresh jump.
The inputs give the distance back to the first jump, the distance to the
second destination, an offset for the first destination and a mode. Mode 0
writes normally, 1 measures, 2 starts a fresh function and 3 leaves it.
On s390x, `short_if` gives a condition, origin, destination and a link gap
in halfwords. The last four bytes include the opcode for a short branch.
The encoder checks the previous link before it reports the patched bytes.
LLVM 22.1.8 assembled the expected instructions for these requests and
the s390x branch boundaries.

The code for the other requests comes from
an assembler: Apple clang 17.0.0, and GNU as 2.42 for the five others. GNU as 2.38 gave the
codes for floats and for calls through an address on aarch64 and x86-64, and GNU as 2.42 those of the others. It also gave
those of the accesses of two bytes, of the loads and stores with an address in a register
and of `rep movsb` and `rep stosb`. The codes for whole v registers of aarch64 are those of
`llvm-mc` 18.1.3 and, for pairs with writeback, Apple clang 21.0.0. The suite needs no
assembler. To compare the last two columns again on macOS, print both and look for a
difference:

```bash
work=$(mktemp -d)
here=tests/compiler/coda/machine
cut -d'|' -f2 $here/words.txt | tr ';' '\n' > "$work/a.s"
clang -c -arch arm64 "$work/a.s" -o "$work/a.o"
otool -X -t "$work/a.o" | cut -d' ' -f2- | tr -s ' ' '\n' | grep . \
  > "$work/clang"
cut -d'|' -f3 $here/words.txt | tr -s ' ' '\n' | grep . > "$work/table"
diff "$work/clang" "$work/table"
```

In the assembly of x86-64 an `@` is the place of the line itself:

```bash
{
  echo .intel_syntax noprefix
  awk -F'|' '{ gsub(/@/, "s" NR, $2); print "s" NR ":" $2 }' $here/bytes.txt
} > "$work/b.s"
clang -c -arch x86_64 "$work/b.s" -o "$work/b.o"
otool -X -t "$work/b.o" | cut -d' ' -f2- | tr -s ' ' '\n' | grep . \
  > "$work/clang"
cut -d'|' -f3 $here/bytes.txt | tr -s ' ' '\n' | grep . > "$work/table"
diff "$work/clang" "$work/table"
```

Apple clang does not know the next four. On Ubuntu the packages
`binutils-riscv64-linux-gnu`, `binutils-loongarch64-linux-gnu`,
`binutils-powerpc64le-linux-gnu` and `binutils-s390x-linux-gnu` have an assembler. For loongarch64 leave out the first line and
the options of `as`:

```bash
p=riscv64
{
  echo .option norelax
  cut -d'|' -f2 $here/words.$p.txt | tr ';' '\n'
} > "$work/c.s"
$p-linux-gnu-as -march=rv64im -mabi=lp64 "$work/c.s" -o "$work/c.o"
$p-linux-gnu-objdump -d "$work/c.o" | awk '/^ *[0-9a-f]+:/ {print $2}' > "$work/gnu"
cut -d'|' -f3 $here/words.$p.txt | tr -s ' ' '\n' | grep . > "$work/table"
diff "$work/gnu" "$work/table"
```

For ppc64le leave out the first line as well, take the option `-mpower8`, and join the
four bytes of each word, which `objdump` shows apart:

```bash
p=ppc64le
cut -d'|' -f2 $here/words.$p.txt | tr ';' '\n' > "$work/e.s"
powerpc64le-linux-gnu-as -mpower8 "$work/e.s" -o "$work/e.o"
powerpc64le-linux-gnu-objcopy -O binary -j .text "$work/e.o" "$work/e.bin"
od -An -v -tx4 --endian=little "$work/e.bin" | tr -s ' ' '\n' | grep . > "$work/gnu"
cut -d'|' -f3 $here/words.$p.txt | tr -s ' ' '\n' | grep . > "$work/table"
diff "$work/gnu" "$work/table"
```

For s390x take the option `-march=z13` and the bytes of a line:

```bash
p=s390x
cut -d'|' -f2 $here/words.$p.txt | tr ';' '\n' > "$work/d.s"
$p-linux-gnu-as -march=z13 "$work/d.s" -o "$work/d.o"
$p-linux-gnu-objcopy -O binary -j .text "$work/d.o" "$work/d.bin"
od -An -v -tx1 "$work/d.bin" | tr -s ' ' '\n' | grep . > "$work/gnu"
cut -d'|' -f3 $here/words.$p.txt | tr -s ' ' '\n' | grep . > "$work/table"
diff "$work/gnu" "$work/table"
```

For the Cortex-M3 the package is `binutils-arm-none-eabi`. The assembly has the syntax that
is the same for all processors of Arm. It says with `.n` or `.w` how many bytes an
instruction has where the assembler could choose:

```bash
p=thumbv7m
{
  printf '%s\n' '.syntax unified' .thumb
  cut -d'|' -f2 $here/words.$p.txt | tr ';' '\n'
} > "$work/f.s"
arm-none-eabi-as -mcpu=cortex-m3 "$work/f.s" -o "$work/f.o"
arm-none-eabi-objcopy -O binary -j .text "$work/f.o" "$work/f.bin"
od -An -v -tx1 "$work/f.bin" | tr -s ' ' '\n' | grep . > "$work/gnu"
cut -d'|' -f3 $here/words.$p.txt | tr -s ' ' '\n' | grep . > "$work/table"
diff "$work/gnu" "$work/table"
```

Each function has lines for its smallest and largest numbers and for different
registers in every place. A branch also has to give back the number with which
it waits.

## A model of the processor

The suite runs on Linux and x86-64, so it cannot start the code.
[processor.lyr](processor.lyr) is a model of aarch64 for the instructions that
the lowerer writes. It takes a word apart as the manual of the processor does
and shares nothing with the encoder. [state.lyr](state.lyr) has the registers
and [memory.lyr](memory.lyr) the loads and stores. The arithmetic is that of the
interpreter, whose results [suite 3](../graph/runs.md) compares with
Python.

[scalars.lyr](scalars.lyr) has the instructions for floats. The caller of the model rounds
toward zero, loses subnormal numbers and has one NaN for all. The model stops if the code
computes with a float before it has set its own way, and if it returns or calls a function of
the system without giving that back. It hands on the bits of a NaN, as the processor does
if the code has not asked for one NaN, and stops at a conversion to a word that does not have the number.
It keeps all sixteen bytes of each v register for the single and paired loads
and stores in [copy](../../../../coda/arch/aarch64/README.md#wide-accesses-and-ranges).
For copies of 33 to 64 bytes, both blocks are loaded before either is stored.
The direction mutations use 65 bytes so that the first store can change the
next load when the loop runs the wrong way. Each loop iteration moves
two blocks. At 96 bytes the saved block exactly covers the rest. At 97
the copy needs one more block or it misses a byte. Moving that extra
block at 65 can run past the end of memory. Lengths 129 and 193 need
two and three iterations, including with a one-byte gap between starts.
Operations on [vector lanes](../../../../coda/graph/vectors.md) run in the
[suite for Linux](../linux/README.md) on aarch64.

The model has one thread, so a fence does nothing, and programs that start
[threads](../../../../coda/system/README.md#threads) run [on a Mac](../../darwin/README.md#programs-with-threads) only. Every other `stlxr` fails, as if somebody
else had written to the word, and the code has to try again. The largest memory has no room
here, so the line of [atomics.txt](../graph/atomics.txt) about its end runs only on Linux.

The model stops at any word that it does not know, and at a load or store
outside of the inputs, the results, the stack in use and the memory that the
program asked for. Registers and the stack start with odd numbers. At the end
the caller's registers have to be as they were, and an i32 has to have zeros
above it.

[simulate.lyr](simulate.lyr) lowers a module and runs a
[request](../../../../coda/graph/README.md#run-a-module) on the model. Its answer
is that of the interpreter, but without fuel. The lowerer makes
[entries for C](../../../../coda/arch/aarch64/README.md#object-file) for the
whole module before the model runs one export. A `check` in any function
requires a budget that these entries do not provide. For example,
`checks_swap` in [longer](../graph/modules/longer.coda) branches to `trap`
when either word is wrong.

- All [pure runs of suite 51](../graph/runs.md) that end with a result or a
  trap have to end the same way. One of them computes 532 rows of numbers.
- [runs.txt](runs.txt) has runs that show other limits, such as the 256 KiB of
  stack that the machine code may use. It also has calls with more than 16
  inputs, which the engine of suite 51 does not take. [far.lyr](far.lyr) writes a
  module of more than 65,536 instructions, with calls from both ends of it to one
  function.
- Modules of [grow.lyr](../graph/README.md#generated-modules) run in the
  interpreter and on the model, 40 of each kind, also of the kind with floats. The crowded ones have more than
  100 values in slots at once.

## Object files

Each line of [objects.txt](objects.txt) lowers a module to an
[object file](../../../../coda/arch/aarch64/README.md#object-file) and starts an export
on the model.

```text
NAME | MODULE | EXPORT RESULTS HALF... | ANSWER
```

An answer that starts with `unsupported` is what the lowerer says in place of a file. The line
`ref_called` calls through a [reference](../../../../coda/graph/references.md), so its address has to
be right without a relocation.

The file knows no types, so the request has the number of results and both
halves of each input. ANSWER is what the entry returned, and after a 0 both
halves of each result. [file.lyr](file.lyr) reads the file as its format says
and refuses an unknown command and a wrong size. [start.lyr](start.lyr) calls
the entry. It refuses a file that needs a function of the system.

## Wrong lowerers

Each line of [wrong.txt](wrong.txt) puts a mistake into the lowerer and runs a
request.

```text
NAME | OLD => NEW | MODULE | REQUEST | ANSWER
```

ANSWER is a wrong result, a refusal of the
[witness](../../../../coda/machine/README.md#witness), or the reason why the model
stopped. It shows that a run notices the mistake.

In [switch_bounds](../graph/modules/switch_bounds.coda) the last block
defines values 3 and 4. The comparison meets both
[bounds](../../../../coda/machine/README.md#where-values-live) exactly,
so it can still move past the sum. On inputs 1 and 4
the edge should pass 5. If `sum_keeps_number` leaves the edge reading
value 4 after the move, that value is the comparison and the answer is 1.
Skipping the move would hide this mistake.

`words_refused` makes the [aarch64 lowerer](../../../../coda/arch/aarch64/lower.lyr)
refuse a function when it skips the search for
[words that hold floats](../../../../coda/machine/README.md#words-that-are-bits-of-floats).
The first function of [calls](../graph/modules/calls.coda) has only words.
With the usual lowerer, `pick -1` returns 11. The function `upper` in
[bits_words](../graph/modules/bits_words.coda) has a single float input.
`carried_upper` checks that the search runs even for that one float.

The aarch64 lowerer [loads no slot again](../../../../coda/arch/aarch64/steps.lyr) right
after it stored the same register there. In [reloads](../graph/modules/reloads.coda),
`chain` computes words in x16 and stores them, and reads some of them back into x16 later
in the same block. `rotate` moves twelve words through slots on each turn, and x17 takes
one after the other. `reload_after_other_code` also skips a load after other instructions,
and `reload_of_another_slot` one from another register or slot. Both answers are wrong.

On aarch64 a call right in front of a `trap` keeps
[no return address](../../../../coda/machine/wishes.lyr). In
[stops](../graph/modules/stops.coda), `guarded` calls `note` only before a trap and
has no frame. `mixed` has such a call and another one, which still needs x30 and
keeps its input across it. If `stops_beside_calls` counts the other call as one in
front of a trap too, the witness refuses the input. If `stops_before_return` takes
the call in `last` for one, x30 is lost and the run never ends. `sink` has 20
inputs and so a frame, but no call that comes back. It calls itself 20,000 times
and must find no room. `stops_without_room` skips that check, and the stack grows
too deep.

The lines of [modes.txt](modes.txt) have the same form. Each makes the instruction that reads
or sets `fpcr` one that the model does not know. A module that
[cannot tell its mode](../../../../coda/arch/aarch64/README.md#floats-and-vectors) still gives
its results then, so its code has none of them. One that computes with floats stops.

Those of [entries.txt](entries.txt) do the same to the instructions that keep a pair of x19 to
x28. An entry has one for each pair that a function of the module
[changes](../../../../coda/arch/aarch64/README.md#calls-and-frames) and for no other. The model
looks at these registers after every run, also after a trap and without room.

## Programs

The two sets of masked bytes in [crowded.lyr](../graph/crowded.lyr) must fit
both before and after the passes. In `x93` the model and interpreter must
agree even though [sharing all the masks](../../../../coda/graph/tails.md#values-kept-by-sharing)
would run the lowerer out of slots.

[loop_budget.lyr](loop_budget.lyr) inspects the mark on the first load after
verification and address analysis. With 61 back edges, the input, its initial
literal and the 62 incoming edges use all 64 visits. One more edge keeps the
check. A second loop needs the result of a switch on the way back. A single
case fits, while 1,024 cases keep the check.

[system.lyr](system.lyr) starts a [program](../../../../coda/arch/aarch64/README.md#programs)
from its object file. It does what macOS does for the functions that a
program calls: memory, guard page, input, output, the signals and the line for the
user. Each call changes all registers that the system may change, and has to find
room on the stack above the guard page. An access to the guard page stops the run.
The input arrives in pieces of 7 bytes and the output leaves in pieces of 5, so a
program that takes a part for the whole is noticed.

An access behind the memory, where the program has reserved addresses, is a fault.
[signals.lyr](signals.lyr) then does what the system does: it puts the registers on the
stack, changes the others and starts the handler that the program has named. After the
handler the program goes on with the registers that stand on the stack then. An access that
is neither in the memory nor in what is reserved stops the run, and so does a fault without
a handler.

When an i64 sum is smaller in unsigned order than either addend, it
carried. [scales.lyr](../../../../coda/arch/aarch64/scales.lyr) looks
for this comparison, a zero extension and an addition to the high word
immediately after the low sum. If only the high addition needs the bit,
`adds` sets C and `adc` adds C to the high word. Keeping the low sum
live ensures that the flags are set. Slot accesses preserve them.

[Register literals](../graph/modules/register_literals.coda) combine a
shift with addition or a bitwise operation when the literal already needs
a register. The examples put the literal on either side, use both word
widths and include a product and an unsigned quotient. Other readers
keep a shift separate. Small immediates, bit fields and a signed comparison
still use their own forms. A remainder by 4097 needs the shifted value
even though the divisor takes a register. A shift on the divisor side
can make it zero and must still trap in that case.

The `differences` case subtracts a shifted operand with a wrapped count,
an unsigned quotient and a product from a literal. Subtraction keeps
the operands in order, so a shift on the left stays separate. Another
reader of a product also keeps it separate.

The `wraps` case widens each wrapped word again. A logical right shift of
an i64 by 32 or more (after reducing the count modulo 64) and a mask in
the low 32 bits already leave the high bits clear. In a shared register
[operations.lyr](../../../../coda/arch/aarch64/operations.lyr) can omit
the move that would clear them. A count of 31 or 95, a variable count, a
high mask and a signed shift all need the move.
The `joined` case takes a block input from either the shift by 32 or
the unmodified value. Only the former has its high bits clear.

In the same module, `pieces` assembles three bytes. The first two shift
left by 16 and 8. With the third already available, the
[AArch64 lowerer](../../../../coda/arch/aarch64/scales.lyr) combines it
with the second and then the first, using a shift in each instruction.
The two operations must be neighbors in one block, have the same width
and operation, and share no intermediate result with another reader.
`chains` checks the other operand order, XOR, 64-bit AND, a shared OR
and an OR followed by AND. The mutation loses the first byte.

[Two-word sums](../graph/modules/carry_words.coda) check carry out of
bit 63, a carry only out of bit 31, high-word wrap, and the case where
the low word has no other reader. The model remembers only C from
`adds` and accepts only `adc` with a zero second operand for that flag.
The other cases keep a separate use of the bit or the extension, or
compare with a third operand or in the opposite order.

[Byte runs](../graph/modules/byte_runs.coda) exercise displacements from
a shared base in x15. The first access can fault too. A later load without
a reader at the end of memory must still fault. A counted program needs
a proof for each access before using this form. A remainder using x15 for
its quotient ends a run, even for a divisor of one. See the selection in
[scales.lyr](../../../../coda/arch/aarch64/scales.lyr) and the reserved
pages in [memory.lyr](memory.lyr).

[Word loads](../graph/modules/word_runs.coda) may share an unaligned
base, but the distance must be a multiple of four. The marker starts at
three to leave two for a fixed loop address. A sum of loaded words can
stand between loads. A remainder still ends the run. The model checks
all four bytes for an immediate load from x15, including when the bits
go directly to a float register. A displacement of 252 reaches the last
word or runs one byte past it in the two boundary cases. The next
distance of 256 would wrap the marker to the one for the base, so
that load keeps its addition.

[Fixed addresses](../graph/modules/paged_places.coda) from 65536 put
their pages into x16 and the rest into the displacement of the access.
The module reads data on either side of a page, writes each width at the
last place of a page and reads an unaligned word, which keeps the old
form. The wrong lowerers leave out the pages, take one page too few or
scale the uneven displacement.

A comparison with a literal may read the room register itself when it
stands right behind `room_left` and nothing else reads the value, see
[room.lyr](../../../../coda/machine/room.lyr).
[Room comparisons](../graph/modules/room_compared.coda) take the room
either way round and before a switch. The controls read the value again
in the block or in a later one, compare after an `enter`, or compare a
sum. Each mistake drops one of these guards, and the run traps.

The first line for the model names its way and the size of the file.

| Way | What happens |
| --- | --- |
| `usual` | Every call succeeds, with four simulated process arguments |
| `one_arg`, `no_args` | Every call succeeds, with one or zero simulated process arguments |
| `preserved` | Every call succeeds, and the model prints the checked bytes of memory after exit |
| `asking` | The model writes `<` when the program waits for input |
| `telling` | The model writes what the line for a spent budget says |
| `shallow` | The stack for functions of C ends 512 KiB below its start, and 8 MiB in any other way |
| `full`, `unguarded`, `deaf`, `unwatched`, `torn`, `closed` | The call for memory, access, the signal, the handler, the input or the output fails |

The answer has the output and the end, in the words of the interpreter:
`return`, `trap`, `exhausted` or `inconclusive room`. A status without the right
line for the user is no answer.

[Suite 64](programs.lyr) runs four kinds of programs:

- The [runs of suite 51](../graph/runs.md) that end with a result or a
  trap. [wrap.lyr](wrap.lyr) gives the module a `main` that calls the export of
  the request and writes the results as bytes. The interpreter runs the same
  module, before and after all passes.
- [programs.txt](programs.txt) has runs that need another way, all units or much
  of the stack. The interpreter's answer stands in place of a `-`.
- [refused_programs.txt](refused_programs.txt) changes a module so that the
  lowerer has to refuse it, and [unbounded.txt](../linux/unbounded.txt) and
  [unbounded_references.txt](../linux/unbounded_references.txt) have modules with a
  `room` whose stack has no bound.
- The [programs of the lifter](../lift/README.md) go from C0 over the lifter and
  the passes to the model.

`counting NAME` in the tables of programs is the module `NAME` with one more function, which
counts a unit. So the lowerer
[compares each address](../../../../coda/arch/aarch64/outside.md).

In [debts](../graph/modules/debts.coda), `last` leaves 69 units for `many`.
The 69th check can trap, but the 70th must report exhaustion. Both lie
beyond the 64 cached debts. In `reuse`, the first and last checks have
the same debt and stand over 512 bytes apart. With the shortened reach
in [reach.txt](reach.txt), a failing last check must still reach the
earlier code. A successful one reaches a call that runs out of units.
In `spin` nothing in the loop ever spends another unit.

[callee.lyr](callee.lyr) stands for the [functions of C](../linked/callee.c) that the module
[symbols](../graph/modules/symbols.coda) imports. It takes the inputs from the registers and
the packed bytes of the stack where a compiler for macOS puts them, and leaves garbage above
a narrow result. A call from the stack of the program instead of the first one stops the run.
[depth.lyr](depth.lyr) remembers how far a program has tried the first stack. A step of more
than a page stops the run, and so does a function that needs more than the program has tried.
[Suite 69](../linux/README.md#functions-of-c) and the check
[on a Mac](../../../../lyren/build/tests/README.md) run the same module with a C compiler.

The model has the code in its memory as well, since a program reads its
[start data](../../../../coda/system/README.md#start-data) there. It stops at a store to it.

[turns.lyr](../turns.lyr) lowers each module once more with one function in
[each run](../../../../coda/machine/README.md#several-runs). The last answer has to be
the object file that a single run writes. [rests.txt](rests.txt) states what the lowerer
says to a changed rest. It also has to refuse the rest of a module that differs in its start
data alone.

[sizes.txt](sizes.txt) asks for a [size of the stack](../../../../coda/machine/README.md#the-size-of-the-stack)
behind the module. [sized.lyr](../sized.lyr) makes each program in one run and in many, which
have to give the same one, and the program has to end as the line says. The lines of
[sizes_refused.txt](sizes_refused.txt) have the answer of the lowerer to a size that it cannot
give. The suites of the Linux targets have the same lines.

```text
NAME | MODULE | STACK | REQUEST | END
```

```text
NAME | MODULE | REQUEST | ANSWER
NAME | OLD => NEW | MODULE | REQUEST | ANSWER
```

The first form is that of programs.txt, where the request starts with the way.
[wrong_programs.txt](wrong_programs.txt) has the second form and puts a mistake
into the lowerer, as [above](#wrong-lowerers). Its answer can be `unsupported instruction`,
which the wrong lowerer then says in place of a program. [program_modes.txt](program_modes.txt) is for
programs what [modes.txt](#wrong-lowerers) is for exports. [reach.txt](reach.txt) has that form
too, but its change is no mistake: branches with a condition reach only 512 bytes,
so those to a trap take the long form that a module needs with 1 MiB of code.
