# Machine code

Coda lowers its [graphs](../graph/README.md) to the instructions of a processor, one
function at a time. This directory has the part that is the same for all of them.
It chooses where each value lives, and a witness checks the choice. It also puts
the moves that happen at once into an order, and closes the branches.

The [second part](../arch/README.md) writes the instructions of one processor, and the
[third](../system/README.md) knows the system. Together they make programs for macOS on
[aarch64](../arch/aarch64/README.md) and for Linux on
[x86-64](../arch/x64/README.md). The boot of a Mac makes the
[filters of the workspace](../../lyren/build/native_darwin.md#filters-through-coda)
this way.

## Where values live

A value has one *spot* for its whole life. That is a register or a slot of
eight bytes in the frame of its function. The processor says which registers there
are, and which of them a call may change.

A processor can also have wide registers, where [floats](../graph/floats.md) and
[vectors](../graph/vectors.md) live. A call may change all of them. A vector takes a slot of
16 bytes, and these are counted from the last one down. A slot keeps its width for a whole
function. [x86-64](../arch/x64/README.md#floats-and-vectors) and
[aarch64](../arch/aarch64/README.md#floats-and-vectors) name such registers. The others get
[wideless.lyr](wideless.lyr) for them: a float is a word like any other there, and they
refuse a vector.
[seats.lyr](seats.lyr) says what a spot stands for, and [passing.lyr](passing.lyr) where a
call puts what it passes: words and wide values each take the first registers of their kind.

[operands.lyr](operands.lyr) reads the offset of the first operand from the
[tables of the graph](../graph/measures.lyr). The operands in consecutive cells come
last, so a walk resumes at the end of the range. A literal has an empty range
just behind it. At a block ending the walk stays put and `at_end` reads what
the ending uses. Both `call_ref` and `tail_ref` also read one reference before
the list. In both calls the operation, reference, signature and list length
take four cells. Even an empty argument list therefore starts eight bytes
after the operation. The allocator looks up the operation only at this
offset to find the reference. The same offset can occur after an eight-byte
instruction such as [free](../graph/owned_code.lyr). The witness checks
the operation directly with `called`.

### Words that are bits of floats

[aarch64](../arch/aarch64/README.md#words-that-are-the-bits-of-a-float) and
[x86-64](../arch/x64/README.md#words-that-are-the-bits-of-a-float) ask
[carried.lyr](carried.lyr) for the words that are only the bits of a float. Such a word
comes from `bits`, `load32`, `load64` or an edge and goes only to `from_bits`,
`store32`, `store64` or an edge. It gets the kind of the float, so it lives where floats
do. An operation, an address, a call, a return or any other use keeps it a word, and so
does a word of 32 bits that an edge brings to one of these, since an f32 can have
anything above it. [wishes.lyr](wishes.lyr) then asks for one spot for both sides of
`bits` and `from_bits`.

Only `bits` and `from_bits` give a word a reason to live in a float
register. An edge can pass that reason on. With no float values, even
a cycle of edges has nowhere to get it from. [marks.begin](../graph/marks.lyr)
already counts floats and vectors together. Both lowerers skip the search
when this count is zero. Both first find the values needed from earlier
blocks. These lists tell the search which values outlive a call even if
their next use is in another block.

A call leaves no register for floats alone. So a word that an instruction makes and that
lives across a call stays a word, which can have a register that calls leave alone. An
input of a block can still be carried, and so can what an edge brings to a carried input,
as a sum that goes round a loop with a call in it.

Two kinds of values may have no spot. One is a literal that every instruction
can hold in itself, or that only goes to a place where a move writes it. The
other is a comparison whose only use is the switch or the `check` right behind
it, since the processor keeps the result in its flags.

[Wire v2](../graph/wire.md) puts each literal right in front of what uses it. So the
literals that a switch hands to its edges stand between it and its comparison. Before
allocation, [tests.lyr](tests.lyr) moves the comparison past them if the
processor can test it directly. All can test words, aarch64 can also test
floats and x86-64 can test `flt` and `fle`. [upward.lyr](upward.lyr) puts loop
literals before the same comparisons. A comparison can also pass a word operation
that gives one value without trapping or reading it. All operands follow the
new numbers of the moved values.

The comparison must be defined in the body of this block and at least
one more value must follow it. If the inputs end just before value `first`
and the block ends just before `stop`, only a switch on a value `v` with
`first ≤ v` and `v + 2 ≤ stop` needs a scan. These are value numbers.
One instruction can define several values or none. [flow.lyr](../graph/flow.lyr)
gets `stop` from the next block in module order, even if unreachable, or
from the function's value count for the final block. [Register weights](weights.lyr)
use the same boundary.

## How a spot is chosen

The allocator is quick. It gives each value one spot, and no code moves it to another
([row G9](../optimizations/machine.md)).

1. [needs.lyr](needs.lyr) lists for each block the values that it needs from
   above. The checker numbers values in block order. Only values below the
   first number of the last block can come from above anywhere. A block
   starting at zero still contributes its outgoing edges. Each value used
   from above climbs from block to block up to its definition.
   This pass clears the table of [last uses](lasts.lyr) once per function.
   In each block a value from the list has a local use or appears on a
   successor's list. The same holds for each local definition with a
   reachable use. The walk records the last use here or marks the value
   as living beyond the ending. Unused definitions keep their zero.
2. [wishes.lyr](wishes.lyr) finds the values that live across a call, and for
   each value a spot that would save a move. A value wishes the register that
   it arrives in or is passed in. An input of a block and the operand on the
   edge wish each other's spot. On processors whose operations change their
   first operand, a value passes its wish back to an operand whose spot it can
   inherit without a copy. The first walk records where to resume after
   the first `call`, `call_ref`, `spawn` or `join` in each block and the range
   of results it makes. During this walk a value only asks for a spot or
   has no mark, so asking twice writes the same mark. Only the second walk
   can mark a value as crossing. It starts behind the first call. A read of a value
   defined before the latest call crosses that call. The results of the
   call itself can cross only a later one. The records fit in the 32 KiB
   that held the ways into blocks, before the weights take that space.
3. [spots.lyr](spots.lyr) visits the blocks so that a definition comes before
   its uses. Two values that live at the same time meet where the later one is
   defined, so a value only has to avoid what lives at its definition.
4. A value gets the register that it wishes if that is free and a call does not
   change it too early. Else it gets the last free one of those that a call may
   change, or the first free one of the others if it lives across a call. Where an operation
   [changes its first operand](../arch/x64/bank.lyr) into the result, the register of that
   operand comes before these if the operand ends there, and so does that of the second one if
   the two can change sides. If they cannot, any other free register is better than the second
   one, since that has to wait until the first operand is in its place.
5. The first search for a register to take from another value asks
   [weights.lyr](weights.lyr) to count definitions and uses for the function. Until then
   the loop counts of block zero hold the function's address. In visit order each block
   can give all its values their initial weight before any use adds to it. Each loop
   multiplies the weight by three up to 81. Blocks between a loop header and its back
   edge that cannot reach any edge back to or before themselves count as outside the
   loop. The inputs of a loop header start with nine times their weight, since they live
   through every turn and a slot would store and load them on each way back. Divide the
   weight by the estimated lifetime in instructions. The new value can take the register
   of the one with the lowest weight per instruction if that is less than its own. The
   displaced value needs a slot for its whole life, so the allocator picks one that has
   never been used. If there is no such value or slot, the new one gets a slot.

A long loop reads many values from outside once or twice, and they keep their registers all
the time. What it makes itself often has fewer uses, but only needs a register for a moment.
With the uses alone, each such value took the register of the one before it, and the hottest
block of nbody had 17 accesses to slots on x86-64 for that. The same holds for a solver, which
loads dozens of vectors and uses each of them twice right away.

Two vectors can share a wide register of 256 bits, if the [lowerer](../arch/x64/README.md#avx2)
finds two operations that it can join. They are one value then for all of these steps: they get
one register or two slots side by side, see [pairs.lyr](pairs.lyr).

The lowerer has found all pairs before the allocator visits a block. Without
pairs each spot has at most one holder at a time. The allocator can release
all operands that end at an instruction in one walk. It skips the choice
of a spot for no results, makes it directly for one and walks the list for
several. A call through a reference releases the reference at its last use
even if the call has no results. With pairs
an upper half can keep a register busy after the lower half has ended. The
lower half must take both lifetimes into account. The marks for no spot, any
spot and a spot preserved by calls are 0, 1 and 2. The larger of the two marks
gives the requirement for the pair. Both walks also release the reference of
an indirect call when its last use is there.

## Witness

[witness.lyr](witness.lyr) does not trust the choice. It reads the code and
keeps for each spot which value it holds. An operand has to be where the
instruction will look for it. A call empties the registers that it may change.

For a literal or a unary or binary word operation, the first cell gives
the length. A literal has no operands. The others read every cell after
the first. Each defines one value.
[Suite 3](../../tests/compiler/coda/graph/README.md#operand-places) checks
these forms against the vocabulary and the vector operations.

When several values are defined together, the witness first records them
all, then checks them in order. This includes the inputs of a block and
the results of two instructions joined in a vector pair. Only earlier
values can have lost a spot. For the last one, the witness just wrote
or checked its name, so a group of n values needs n − 1 comparisons.
An upper half still has to find its lower half in the shared register.
Every occupied spot still has to fit the frame.

The lists of the first step tell the witness what a block may expect when it
starts. Every edge has to keep that promise, so one walk is enough for loops
as well. A wrong list cannot hide a mistake. If it lacks a value, the witness
misses that value where it is used.

A wrong choice is refused as `W<rule>@<function>.<block>.<instruction>`.

| Code | What is wrong |
| --- | --- |
| W1 | An operand is not in its spot, or it has none and is no literal |
| W2 | Two values that are defined at once share a spot |
| W3 | The register is not for values, the frame does not know that it is used, or a slot stands behind one that nothing uses, so outside of the frame |
| W4 | An edge leads to a block without a value that the block expects |
| W5 | The steps for [moves that happen at once](#moves) bring a wrong value somewhere |

A refusal is a mistake in the lowerer, never one in the module. The
[machine suite](../../tests/compiler/coda/machine/) puts such mistakes into
it and compares what the witness says.

## Print the spots

[spots_main.lyr](../targets/spots_main.lyr) prints one line for each function. The
[first page](../README.md#try-it) shows how to build the tools of Coda.

```sh
lyr build //coda/targets:spots --profile release
P=.work/release/coda+targets
.work/release/coda+graph/coda_asm < coda/examples/sum.coda | "$P/spots"
```

```text
sum 0:x0 2:x0 3:x14 4:x14 6:x0
```

These are the spots for aarch64. Value 0 lives in x0, and `s0` would be a slot. Literals are
values here: 1 and 5 have no spot, and `%1` of [the text](../examples/sum.coda) is value 2.

| Answer | Exit | Meaning |
| --- | --- | --- |
| Lines as above | 0 | The witness accepted every function |
| `P...`, `G...` | 1 | The [refusal](../graph/README.md#refusals) of the module |
| `W...` | 1 | The witness refused the spots of a function |
| `unsupported size` | 1 | The module [costs](#several-runs) more than 33,000,000, or a function has more than 12,288 entries in its lists |
| `unsupported number of slots` | 1 | More than 200 values of a function need a slot at once, where a vector counts twice. The other processors have 222 slots |

Lines of earlier functions can stand before a refusal.

## Branches

The blocks are written in the order of [flow.lyr](../graph/flow.lyr), so most of
them follow a block that leads to them and need no jump. A
[branch forward](jumps.lyr) waits until its target has an address. Until then it
carries the number of another branch that waits for the same target.

Some processors have a short branch that does not get far. Forward it has to be chosen
before its target has a place. For them the lowerer writes each function twice, see
[nearby.lyr](nearby.lyr). The first time every branch forward is long, and the places of
the blocks are kept. The second time a branch is short if its target was near enough.
Nothing is longer then, so it still is. A processor without short branches writes each
function once.

## Moves

The operands of an edge, a call or a return move at once, but the processor
does one step after the other. A move goes first if no other one still reads
its target. What is left are circles, and a register of the lowerer keeps one value
of each, or a wide one of its own for a circle of floats and vectors.

[order.lyr](order.lyr) makes a list of these steps. It does them on names
before it writes them, and refuses a list that does not bring the right name to
each target (W5).

## Several runs

A native tool ends without an answer once it has
[spent its units](../graph/README.md#refusals). So a lowerer pays for its work before it
does it, with the prices of [prices.lyr](prices.lyr) in thousands of units. It pays for the
module that it reads, and then for one function after the other. If the next one costs more
than is left, it [stops in front of it](turns.lyr).

Every run checks the whole module first. Its tables fit one function at a
time. On the first run, [revisit.lyr](revisit.lyr) records block boundaries
while pricing the function. [restore.lyr](../graph/restore.lyr) finds the
dominators before numbering values, since the two walks share a field of each
block. The checked cells give most result types directly. A later run reads
the rows of names from the previous answer after checking the module, so it
checks each function again as well.

The answer of a lowerer for programs is then not the program but a *rest*, which starts with
`[`. Run it again with the same module and this answer right behind it, until the answer is
the program. That has the same bytes however many runs it took.

```text
[TURN,STACK,PLACE,CODE,TABLE,MODULE]BYTES
```

| Part | Meaning |
| --- | --- |
| `TURN` | The most that one run may spend on functions, or 0 for as much as it has |
| `STACK` | How large the [stack](#the-size-of-the-stack) of the program is, or 0 for the usual size |
| `PLACE` | How many cells the lowered functions have. If that is all of them, only the end is left |
| `CODE` | How many bytes of code there are |
| `TABLE` | How many bytes the [debts](../arch/x64/README.md#units) of x86-64 take |
| `MODULE` | A number for the module and its [start data](../graph/data.md) |
| `BYTES` | The code and what the lowerer knows, see [rest.lyr](rest.lyr) |

The first run can have `[TURN]` behind its module. A run always lowers one function, so
`[1]` asks for one function in each run. Without a request a run goes as far as it can. The
first run can also have `[TURN,STACK]`, and the rests keep both numbers.

### A wide turn

A run has 72,000,000 for everything, since that is what a program with 15 MiB of memory can
do. With more memory it can do more, but it does not know how much. So a `TURN` above that
number also raises what the run has, up to 16 times as much:

```text
[1152000000]
```

The largest tools of this repository took three runs, and each of them read, checked and
looked through the whole module again. With a wide turn one run is enough for every tool.

A lowerer has to be able to spend that. The boot lifts it as a module of
[4,096 pages](../lift/README.md), and so it has 1,280 billion units. It does the same with
[`optimize`](../graph/groups.md#a-wide-request), which gets twice as many.

| Who | Asks for a wide turn | Budget of the lowerer |
| --- | --- | --- |
| `./x boot`, for its own filters | Yes, but not for the first programs of Coda | 1,280 billion |
| `lyr build` | Yes | The same tool |
| `lyr build` after a [boot without Coda](../arch/x64/README.md#the-tools-of-a-boot) | Yes. Once the lowerer ends with `Out of fuel`, it runs again without the request | 75 billion |
| [named.lyr](../../.x/profile/named.lyr) and the tests, which make their own lowerers | No | 75 billion |

A rest for another module, or one with a wrong length or place, is an `unsupported rest`.
The bytes are taken as they are. Whoever changes them can change the program, so keep a rest
as you would keep the program.

A tool with a single run, such as the one for the spots, answers `unsupported size` instead.
So does every lowerer if one function alone costs more than a run has.

### Prices

What a module costs for each part of the work is added up once, with a table of what each
operation costs. The walks of the lowerers became shorter after the measurement below, and
the prices stayed, so there is more room above the work than it says.

A price is what one instruction, one block, one edge or one value on its way costs at most.
The prices come from a measurement in December 2026. Lowerers that print what they have
spent took 47 kinds of modules with much of one thing, 12 kinds of graphs with up to 4,000
blocks, 300 drawn modules and the tools of this repository, for all seven targets. The
prices are the smallest ones that no module exceeds, and about 3 % more. For the tools they
are 1.3 times what reading and lowering take, and 1.8 times what x86-64 takes to choose.

A `send` with its three operands in slots costs more than any other action. It took 99 % of
its price at most, with 15 to 450 values at once. In the same place a `copy` took as long as
a `send` within 1 %, and a `fill` and the wide accesses took no longer.

An import costs by its [work](../graph/imports.md#what-each-tool-does). The same kind of
measurement took modules with much of one type at the boundary on x86-64 and aarch64, and
they spent 92 % of the price at most.

An instruction for [floats](../graph/floats.md) takes more steps of the machine than one for
words, and so it has a price of its own. Modules with 800 of each kind and up to 200 values
at once took up to 111 % of what they would pay for words. A conversion to a word can trap,
and its test takes up to three times as many instructions as another operation. So it has a
price of its own, too. The same modules on all processors with floats spend up to 98 % of
theirs, and riscv64 is the closest with an `f64` that becomes an `i32`.

A `spawn` and a `join` pay as a call does, since the code beside them is that of a call.

x86-64 looks for [distances](../arch/x64/README.md#distances) since then, and an operation on
words costs 205 in place of 172 for that. Modules with much of one thing spend up to 97 % of
what they pay. The exceptions are divisions and shifts whose 200 values are in slots: they
take up to 1.36 and 1.02 times their price. Their code is long, though. It fills the space
for the code of a program after 38,000 and 57,000 million units, so no run ends with
`Out of fuel` for them.

A module of [Wire v2](../graph/wire.md) has few bytes for what its graph takes: the results
of a call have no byte there at all. So a module pays for its bytes, and for what its graph
has with the prices for `unpacking`. Modules of [limits.lyr and
literals.lyr](../../tests/compiler/coda/wire/README.md) with much of one thing spend up to
100 % of that, and the tools up to 84 %. Many different signatures with a hundred types each
spend more, up to 380 million units, which the rest of a run covers.

With a price for the bytes alone, `next_generate` ended with `Out of fuel` on loongarch64,
ppc64le and riscv64. So the [test of the tools](../../lyren/build/tests/coda_tools.lyr)
gives every tool to each lowerer for Linux.

A run has 75,000 million units and pays with 72,000 million, or 16 times that with a [wide
turn](#a-wide-turn). If a change makes a lowerer
slower than its prices, it can end with `Out of fuel` again. The row `tests_many` of the
[programs for Linux](../../tests/compiler/coda/linux/programs.txt) is close to that: a run
of it spends up to 89 % of the units on x86-64.

## The bound of the stack

A module can state its [room](../graph/README.md#actions) for frames. `enter` and `leave`
count what its language takes for a frame, and the machine code takes something else. Once
every function has its code, [bound.lyr](bound.lyr) finds how many bytes of the stack the
calls can take that the module admits. The charges stay as they are, so a call finds no room
at the same place as before.

The *stretch* of a function is its frame and the deepest way through calls without a charge
behind it. A tail call takes the place of a frame and adds nothing. The bound is the stretch
of `main` and, for all charges that are held at once, the room times the largest stretch for
each byte of a charge. If the calls of a module form no cycle, the deepest way through all of
them is the bound, and the charges do not matter.

A [reference](../graph/references.md) can stand for any function that has its signature and a
`ref` in a function that `main` reaches. So each signature is searched like a function without
a frame, and it ends with a tail call to every one of these. A call through a reference is a
call of its signature. That can show a cycle that no run goes through. The module gets no
program then, since nothing here knows which reference comes to which call.

[calls_out.lyr](calls_out.lyr) follows the charges of each function that `main` reaches. A
module gets no program if nothing shows a bound:

| Line | Reason |
| --- | --- |
| `unsupported recursion without a charge` | A cycle of calls that are no tail calls holds nothing from the room, for example with `enter 0` |
| `unsupported recursion with an uneven charge` | The calls form a cycle, and a function does not give back what it took before each return and tail call, gives back more, or takes different amounts on two ways to a block |
| `unsupported import that can call back` | A function that `main` reaches calls an import with the reach `!all`. Foreign code could call an export again and again, and nothing counts that |
| `unsupported size of the stack` | There is a bound, and the system has no place for so many bytes |

This needs the frames of all functions, so it is the last work of a lowerer and can take
[a run of its own](#several-runs). It pays the price for `choosing`. In modules with much of
one thing it took 52 % of that at most.

A [thread](../graph/threads.md) starts with its whole room and an empty stack. So a `spawn` is no
call here, and its function counts like `main`. All threads get the largest of these bounds.

An [import](../system/README.md#imports) with the reach `!args` or `!memory` calls no
function of the module. It takes a few words for its inputs, and the system has a stack of
its own. A [function of C](../system/README.md#functions-of-c) runs on another stack than the
module, so the bound does not count it. Its import has to state
[how much it takes](../graph/imports.md#the-stack-of-a-function-of-c), and the program
[makes sure](../system/README.md#the-stack-of-c) that this is there. Linux and macOS refuse a
module that has a `room` and an import of C without that.

[Linux](../system/README.md#linux) and [macOS](../system/README.md#macos) ask for the bound.
A module without a `room` has none, and its functions look for the end of the stack themselves.

## The size of the stack

A function that calls another one compares its frame with the end of the stack before it
writes to it, unless a bound shows that the frame fits. On x86-64 no code compares anything:
the addresses below the stack do not exist, so a frame that does not fit
[faults there](../arch/x64/faults.lyr). In both cases the program ends as the interpreter does
with `inconclusive room`. So a full stack never becomes a trap or a wrong result. The format
counts such a [checked stack](../.x/spec/memory.md#10-stack-capacity) like a bound, also for a
recursion that nothing limits.

| Program | Size of its stack | Who makes sure |
| --- | --- | --- |
| For Linux or macOS, the module has a `room` | What the bound says | The lowerer |
| For Linux or macOS, any other module | 8 MiB | The program, while it runs |
| For a [board](../system/README.md#a-board) | What the board gives, 64 KiB here | The program, while it runs |

A board has little memory, and the bound of most modules is more than the program ever uses.
So the lowerer does not ask for one there, also if the module has a `room`.

`[0,STACK]` behind a module asks for another size in bytes. It is no part of the module, since
it changes no result: a program with a larger stack only gets further before it has to end.

```sh
{ .work/release/coda+graph/coda_asm < coda/examples/reverse.coda; printf '[0,67108864]'; } | "$P/x64_linux" > reverse
```

The system rounds the size up, to 64 KiB on Linux, to 16 KiB on macOS and to 8 bytes on a
board. Where the code compares, some of it is for the way out and not for functions: 32 KiB,
or 1,280 bytes on a board. A lowerer refuses a size below twice that, one that the system or
the board does not have, and one below the bound of a module with a `room`. The line is
`unsupported size of the stack`, or `unsupported memory for this board`.

## Registers only

Most processors compute in registers and use the memory only to load and store. They
share one lowerer: [lower.lyr](lower.lyr) for functions, blocks, calls and edges, and
[compute.lyr](compute.lyr) and [actions.lyr](actions.lyr) for the instructions between
them. It brings the operands into registers, and then the processor
[writes its instruction](../arch/README.md#with-the-shared-lowerer). Each choice is made
when the lowerer is built.

Such a processor can also take three files that others share: [links.lyr](links.lyr) for
branches with a short reach, [frame.lyr](frame.lyr) and [streams.lyr](streams.lyr). They do
not know whether it has flags. They ask its module `decide` which branch goes for an answer
and what has to stand in front of it. For Linux [steps.lyr](../system/linux/steps.lyr) goes
with them.

x86-64 can compute with a value in memory and has only two registers in most
instructions. So it has a lowerer of its own.

When a backward edge jumps to a block that only runs a two-way `switch` (at most a fused
comparison and eight unspotted literals, with no fuel charges), and one edge goes back
into the loop without edge moves, [heads.lyr](heads.lyr) repeats that test after the
incoming edge's moves. Each turn of the loop then ends with the conditional branch back
to the body and avoids the unconditional jump to the header. The moves of the way out
stand behind each copy, so a header whose way out needs more than eight keeps its place.
On [x86-64](../arch/x64/README.md) each NaN repair also counts against those eight.
The code stays linear in the size of the module. If the edge gives a literal to the
input that the header tests, the jump follows the way that the literal picks, untested.

## Without flags

Some of these processors have no register for flags: a comparison writes 0 or 1 into a
register, and a branch compares two registers itself. riscv64 and loongarch64 are such
processors. What they have in common is in the directory [flagless](flagless/). The files of
the same names in the directory of the processor pass their names on.

- An i32 in a register or a slot has copies of its sign above it, since every instruction
  for 32 bits leaves its result like that. So `extend_s` is a move, and one comparison
  serves both widths, with and without a sign.
- A comparison right in front of a switch or a `check` becomes a part of the branch. Any
  other one takes one or two instructions for its result.
- A division by zero gives some number and is a trap in Coda, so there is a test in front
  of it.
- An address is compared without a sign, so one of 2 GiB or more is always outside of a
  memory up to that size. For a larger one the address first gets zeros above it. Nothing is
  added to it before the comparison, since the sum could start again at zero.
- The units are taken away first, and then the rest is compared with zero. The room for
  frames is compared first.
- Beyond the reach of a branch with a condition the opposite branch goes around a jump.

Calls and frames work [as on aarch64](../arch/aarch64/README.md#calls-and-frames).

A processor adds its `encoder`, its `access`, its `distances`, which say how a branch holds
its distance, and `linux` with the facts for the file. Its `bank` also names the registers
that a call of the system uses and those that it changes.

## Accesses that are inside

[within.lyr](within.lyr) goes through a function before anything has a spot and finds
accesses that need no comparison with the end of the memory. A `check` or a switch says that
a value is below a literal, and an access that did not trap says that its address is below
the end for its width. An access at this value and a literal more is inside if the largest
sum still is, and if it does not start again at zero. The fact also has to hold there: its
block dominates that of the access. At most eight facts about one value are looked at.

[uppers.lyr](uppers.lyr) collects the edges into loops and the facts from comparisons.
Both this pass and [distances on x86-64](../arch/x64/README.md#distances) use it.
They first count incoming edges and note definitions, then collect all the ways into
each loop before using a bound on its inputs. Each pass keeps its own use of a bound.
Only this one learns a new fact from an access that did not trap.

For a table at a fixed address, the index itself can suffice. A `load8` gives
at most 255 and a `load16` at most 65535. A literal mask, unsigned remainder,
unsigned quotient or logical right shift can bound an index too. The lowerer
looks through sums, products and shifts to the left by a literal. A product
that could wrap can be any number, since it can give a small address even where
a smaller index goes past the end. The [inside cases](../../tests/compiler/coda/graph/flat.txt)
include a stride where index 3 gives address 2 but index 1 traps.

In [CRC-32](../../lyren/std/checksum/crc32.lyr), each four bytes need
eight lookups in tables of 16 words. Seven indices are remainders by 16 and
the eighth is a quotient by 2^28. All eight comparisons with the end of
memory go away. To check [#3829](https://github.com/ubugeeei-prod/lyren/issues/3829)
on Apple silicon, run `./x boot`, then
`"$(cat .work/boot-path)" build --dialect full .x/bench/std/sums.lyr --out .work/sums`.
Compare `otool -tv .work/sums` and `/usr/bin/time -l .work/sums` on both builds.
On an M2 Max, ten warm pairs gave median counts of 3,153 and 2,641 million
instructions. A table with a variable base needs one of the facts below.

If no fact tells enough about the address itself, `upper` adds up the greatest numbers of its
parts:

- A literal, a value that a comparison bounds, also by another value whose greatest number is
  known, one that its operation bounds as above, and a sum or a product of such values. If
  one could wrap, nothing is known.
- An input of the first block of a loop, by what each edge into it brings. For a way back the
  switches of the loop say how great the value can be at its end.
- `x + base` with `base < end - m`, where a comparison says that x is not greater than m. The
  two may be the same multiple of others. Then the sum is less than `end`, if m itself is not
  greater. Behind x or base there can also be a literal, which comes to that number, unless
  the two together could wrap.

The least number that one of these gives counts.

[spans.lyr](spans.lyr) can also [reuse the bound on the last
address](../graph/checks.md#reusing-a-loop-bound) if the way out of
the loop reaches neither the access nor the way back.

This can save a comparison in the [copy of a loop](../graph/assured.md) whose tests hold.
Each access has 64 visits for values and incoming edges together, with at most eight
levels of operations. Before looking up both answers of a switch the search reserves
two visits per arm, including the default. If the proof runs out of visits, the check
stays.

A program that the [lifter](../lift/README.md) makes compares each address with its own
memory first and then adds the place of that memory. So most of its accesses need only that
one comparison. Only aarch64 asks so far, and only for a module that counts units. In any
other one it [compares no address](../arch/aarch64/outside.md),
as x86-64 never does. The other processors with this lowerer get the place of the access in
`reach` and do not look at it.

A load whose result nobody reads makes a trap too if its address is outside. So a processor
says in `access.unread` what it still has to do: aarch64 loads into the register that keeps
nothing, and the others compared the address before.

## Ranges of the memory

`load16`, `load64`, `store16` and `store64` are loads and stores of another
[width](widths.lyr), and the module `access` of a processor writes them all. The memory can end
at 2^32, which no `u32` holds, so [widths.lyr](widths.lyr) gives each end in two halves.

`copy` and `fill` call a routine that stands once behind the code of a program with a
memory. Its operands go to the registers that the module `ranges` names. If the processor
has only two for them, `keep_count` puts the count into a word of the program first. The
routine changes only the registers that are free for the lowerer anyway, so no value moves.

It compares the ends of all ranges before it writes the first byte, so a trap changes none.
Then it goes on in words, and at the end in single bytes. `copy` starts with the last bytes
if the target starts inside of the source, so the result is that of a snapshot.

riscv64, loongarch64 and ppc64le have three such registers and share
[ranges.lyr](ranges.lyr). aarch64, s390x and the Cortex-M3 have files of their own, and
[x86-64](../arch/x64/README.md#wide-accesses-and-ranges) has instructions for both.

## Files

Each file is a [module](../../lyren/build/packages.md#modules) of the package
and imports others by name. They know no processor. Some of them import `bank`,
`branches` or `forms` from [the processor](../arch/README.md#what-the-shared-code-needs)
of the program. The last two also import its
[system](../system/README.md#what-a-system-provides).

| File | Contents |
| --- | --- |
| [registers/registers.lyr](registers/registers.lyr) | Registers and slots as sums, in the full dialect |
| [seats.lyr](seats.lyr) | What a spot stands for on this processor |
| [passing.lyr](passing.lyr) | Where a call, a return or a tail call puts each value |
| [wideless.lyr](wideless.lyr) | What the others import as `wides` for a processor without wide registers |
| [operands.lyr](operands.lyr) | The values that an instruction or an ending uses |
| [tables.lyr](tables.lyr) | Where the lowerer keeps what it knows |
| [constants.lyr](constants.lyr) | Where a value is defined, and its number if it is a literal |
| [needs.lyr](needs.lyr) | The values that each block needs from above |
| [lasts.lyr](lasts.lyr) | The last use of each value in a block |
| [carried.lyr](carried.lyr) | [Words that are the bits of a float](#words-that-are-bits-of-floats) |
| [wishes.lyr](wishes.lyr) | Which values need a spot, live across a call or save a move |
| [weights.lyr](weights.lyr) | How much a register saves for each value |
| [pairs.lyr](pairs.lyr) | Which two vectors share a wide register or two slots |
| [spots.lyr](spots.lyr) | The choice |
| [witness.lyr](witness.lyr) | The check |
| [sizes.lyr](sizes.lyr) | How much of the stack a function needs |
| [calls_out.lyr](calls_out.lyr) | Which functions a function calls, which ones a signature stands for, and what it holds from the room then |
| [bound.lyr](bound.lyr) | How much of the stack a program needs |
| [jumps.lyr](jumps.lyr) | Branches to blocks and functions that may have no address yet |
| [nearby.lyr](nearby.lyr) | Which branches forward can be short |
| [links.lyr](links.lyr), [kinds.lyr](kinds.lyr) | Branches with a condition that do not get as far as a jump |
| [order.lyr](order.lyr) | The order of moves that happen at once |
| [moves.lyr](moves.lyr) | These moves as steps between registers and slots |
| [bring.lyr](bring.lyr) | Where an instruction finds its operands and leaves its result |
| [compute.lyr](compute.lyr), [room.lyr](room.lyr) | Operations, conversions and comparisons, and those that read the room that is left themselves |
| [widths.lyr](widths.lyr) | How many bytes an access takes |
| [uppers.lyr](uppers.lyr) | Bounds on values from their parts, comparisons and incoming edges |
| [spans.lyr](spans.lyr) | How the guard of a loop bounds an address at each turn |
| [within.lyr](within.lyr) | Which [accesses are inside](#accesses-that-are-inside) by what stands before them |
| [tests.lyr](tests.lyr) | Moves a comparison up to the switch that reads it, past the literals in between |
| [upward.lyr](upward.lyr) | Moves literals of loops to blocks above them |
| [actions.lyr](actions.lyr) | Memory, streams, checks and charges of a program |
| [ranges.lyr](ranges.lyr) | The [routines](#ranges-of-the-memory) for `copy` and `fill` of riscv64, loongarch64 and ppc64le |
| [lower.lyr](lower.lyr), [heads.lyr](heads.lyr) | One function: its blocks, calls and edges, and the tests of loop heads that a backward jump repeats |
| [turns.lyr](turns.lyr) | The functions of a module, as many as a run can pay for |
| [prices.lyr](prices.lyr), [allowance.lyr](allowance.lyr) | What the work costs, and what a run still has |
| [rest.lyr](rest.lyr) | What one run hands to the next one |
| [workerless.lyr](workerless.lyr) | The answers of a processor whose programs start no [worker](../arch/x64/README.md#workers) |
| [foreign.lyr](foreign.lyr) | What foreign code gets for each input of an import, and what has to hold for a range |
| [bridgeless.lyr](bridgeless.lyr) | The answers of a processor that cannot call an import yet |
| [floatless.lyr](floatless.lyr) | Those of one that cannot compute with floats |
| [referenceless.lyr](referenceless.lyr) | Those of one that cannot call through a reference yet |
| [atomicless.lyr](atomicless.lyr) | That of one that has no atomic forms yet |
| [threadless.lyr](threadless.lyr) | Those of a system that starts no [threads](../system/README.md#threads) yet |
| [linkless.lyr](linkless.lyr) | Those of one whose programs go to no linker |
| [floats.lyr](floats.lyr) | Operations on floats, for all processors with them but aarch64 and x86-64 |
| [limits.lyr](limits.lyr) | The floats right outside of the numbers that a word has |
| [frame.lyr](frame.lyr) | The part of the stack that a function uses |
| [streams.lyr](streams.lyr) | The buffers for input and output |
| [main.lyr](main.lyr) | The function that a program starts |
| [run.lyr](run.lyr) | One run of a lowerer, for each of the tools that write a program |
| [budget.lyr](budget.lyr) | The units of a program, and the line for one that has spent them |
| [texts.lyr](texts.lyr) | Bytes between the code |
| [whole.lyr](whole.lyr) | All code of a program |
