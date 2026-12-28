# Verifying, running, compiling and optimizing Wire v1

[Suite 3](verify.lyr) gives the [verifier of Wire v1](../../../../coda/graph/README.md)
one module for each line of [cases.txt](cases.txt) and compares the exact answer: silence
and status 0, or one line and status 1.

```text
NAME | MODULE | EDIT | ANSWER
```

MODULE is a file of [modules](modules/) without its extension, or `sum` for
the [example](../../../../coda/examples/sum.json) of the format. EDIT is `-`,
or `OLD => NEW` to replace the first OLD in its text. An OLD that the text
does not have fails the suite. ANSWER is `valid` or the whole refusal.

The [reader](../../../../coda/graph/text.lyr) matches required field names
as it reads. A different valid name gives P4 at the next token. An invalid
letter gives P2 at that byte even after a mismatch.

For [scalar types](../../../../coda/graph/types.lyr) the first two bytes
select a candidate. A short name such as `i3`, a wrong digit as in `i34`
and a longer name such as `f64x` all give P8 at the next token. An invalid
byte still gives P2 at that byte, even if the reader has already ruled
out every type, as in `j32A` and `f9_!`.

Three unknown operations start in the same [table slots](../../../../coda/graph/words.lyr)
as known ones. `consacd` shares the first four bytes of `const`, and
`ayyurn` shares the last four of `return` including the terminator.
The [atomic case](atomic_cases.txt) checks the middle too, since
`atomaacroad` shares both ends of `atomic_load`.

For the module `limit`, EDIT is a request to [limits.lyr](limits.lyr), which writes a
module of that size. Each limit has a line for the largest module that fits and one for
the next larger one. A tool also refuses a module that could spend its budget, so rows of
a few thousand blocks have such lines too. The same program writes a byte behind a module
that a line of a table cannot hold. For the module `apart`, EDIT is the number of
functions that [apart.lyr](apart.lyr) writes. Their loads take turns at many addresses,
and a pass that looks for each one among the last accesses spends its budget before it has
an answer. For the module `stretched`, [stretched.lyr](stretched.lyr) writes sums and
bytes far behind the start of a function, at both sides of the most that a pass takes. It
also writes a function with so many values that a pass with tables behind its room would
change what `dead` knows about other functions, and `~ TEXT` asks for a module that still
has TEXT.
With a `q` before the number, each function has 4,095 divisions on one
branch and 4,096 remainders on the other. All divisions, including one in
the entry block, have the same hash. The first lookup must discard the
whole sibling branch once and keep the entry quotient for the last lookup.
With an `i` the number counts block inputs after the entry. Each receives
the preceding value or the original one, and a loop may give it back to
itself. A scan of the whole function per change runs out of steps at 3,200.
With a `j` the number counts functions. All 3,000 inputs in each chain
also feed a final block. Its list starts with 1,024 copies of the original
value. Checking those copies on every visit runs out of steps at `j8`.
Keeping one copy lets [the pass](../../../../coda/graph/inputs.lyr) drop
all 3,001 inputs in each function.
With an `r` the last input changes first. Each preceding input then
gets itself back on one edge and its predecessor on the other. At
`r4094` the entry and exit bring the function to the limit of 4,096
blocks. Moving the uses of inputs that already have replacements or
following the chain again on every edge spends the budget. Only the
first block after the entry should gain a literal.
With an `s` the number counts functions of 63 blocks, the most that
take the [quick dominator search](../../../../coda/graph/flow.lyr).
The first 62 blocks form a path to a switch. Its 1,024 cases alternate
between blocks 2 and 3 and the default also goes to 3. The two targets
need just two climbs of the path per search. In `s240` the verifier
keeps the blocks for `report fold`. Nothing folds, so all 4,354 cells
of each function stay.
With an `n` that many functions hand on 128 inputs, each to the next one in three
calls. All of them are 7 in the end, which [given](../../../../coda/graph/given.lyr) finds
as long as its table has room for each input of a call: with `n171` and not with `n172`.
The second table has a row for each input and ends between `n256` and `n257`.
With a `c`, `f0` calls a function with one literal and that many charges. Up to 128
instructions of this kind go where the call was.
With an `l`, `f1` has that many literals and gets one more from its only call. A pass has
places for 7,900 numbers, and `given` needs one for each input that it drops. Without places
of its own the sum in `l7900` came out as 7,901.
With a `b`, `f0` calls three functions once each, of that many blocks, of 32 and of 3. With
`b60` the function around the calls gets 96 blocks. With one more the largest stays.
With an `o`, so many functions have 10,000 charges each and call a small one of their own.
[move](../../../../coda/graph/tails.md#what-a-move-costs) writes 30 of them. Behind `share`
less of the request is left, and it writes 10. Behind ten other passes it stops after 12 of
16 functions.
With an `h` the number counts calls of `f1`, each with 128 of 3,000 literals. All literals
have one hash in the [table of constants](../../../../coda/graph/locals.lyr). In `h100` a
search without a bound spends the steps of `compile`.

| Module | Shows |
| --- | --- |
| [joins](modules/joins.json) | Two branches that meet, and a block that nothing reaches |
| [late_parents](modules/late_parents.json) | Two dominators that [move together](../wire/README.md#the-way-back) behind an unreachable block |
| [cycle_flags](modules/cycle_flags.json) | A loop that [moves ahead](../wire/README.md#the-way-back) of its exit and a loop that nothing reaches |
| [function_places](modules/function_places.json) | After an import the first function [calls the third then the second](../wire/README.md#the-way-back) |
| [literal_slots](modules/literal_slots.json) | A function that [reuses eight places](../wire/README.md#the-way-back) left by literals of another |
| [crossing](modules/crossing.json) | A branch that joins the other one halfway |
| [entries](modules/entries.json) | A loop with two entries |
| [calls](modules/calls.json) | Calls with several results, tail calls, both types and a switch |
| [moves](modules/moves.json) | An edge that swaps two values, recursion, and division |
| [basics](modules/basics.json) | One operation in each function, and a call |
| [late](modules/late.json) | A function with 17 inputs behind the one that calls it |
| [passing](modules/passing.json) | More inputs and results than aarch64 has registers for, in calls, tail calls and an export |
| [spread](modules/spread.json) | One input and 17 results |
| [costly](modules/costly.json) | Endless loops of transitions that take long |
| [names](modules/names.json) | Two names with the same place in the table of names |
| [literals](modules/literals.json) | The numbers on both sides of each length that WebAssembly has for a literal |
| [longer](modules/longer.json) | Words of 32 bits in operations on 64, where `extend_u` stands between: literals on both sides of 0, results of operations, a sign beside it, a loop, two arms and more words than registers |
| [products](modules/products.json) | The upper half of a product of 64 bits: beside the lower one, with a literal on either side, of a number with itself, with more values than registers and of what a call gives |
| [scaled](modules/scaled.json) | Sums with a multiple of 2, 4 or 8, as a product or a shift, on either side and of both widths, up to the bits that go over the end. Beside them stand sums with other factors, a count of the whole width, a multiple that something else reads or that another block has, and a shift of 32 bits in a sum of 64 |
| [cleared](modules/cleared.json) | The lower half of a word of 64 bits after a shift to the right by 31, 32 and more bits, by a count that only the run knows and with the sign, also where the shifted word is needed again |
| [constants](modules/constants.json) | Constants with many uses: from one literal and from several, two that differ only in their upper halves, an `f32` with the bits of an `i32`, a NaN, some in a loop and one that nothing takes |
| [memory](modules/memory.json) | Loads and stores on both sides of the end of the memory |
| [effects](modules/effects.json) | Input, output, units and nested calls |
| [room](modules/room.json) | What is left of the room for frames |
| [sends](modules/sends.json) | Bytes for a stream from each end of the memory, behind waiting output and in the middle of units, and a run that ends with a status |
| [flat](modules/flat.json) | Accesses of two and eight bytes, `copy` and `fill` at each end of the memory, over each other and between other actions |
| [data](modules/data.json) | Start data at both ends of the memory, two segments that touch, and the zeros around them |
| [scattered](modules/scattered.json) | Segments a few bytes apart, on both sides of the distance at which [programs](../../../../coda/system/README.md#start-data) copy them apart, over the end of a page and at the end of the memory |
| [unread](modules/unread.json) | Start data in a module without a load |
| [ranges](modules/ranges.json) | `copy` and `fill` of words and single bytes, up, down and at both ends of the memory, with all registers in use, and the wide accesses with values in registers, in slots and as literals |
| [imports](modules/imports.json) | An import of each origin, with each type at the boundary |
| [floats](modules/floats.json) | Each [operation on floats](../../../../coda/graph/floats.md) with each type. The bits of a NaN through memory, an edge and a call, a sum over a loop, and endless loops of the operations that take long |
| [numerals](modules/numerals.json) | Literals of floats and large words on either side of an operation and a comparison, around a loop and as an answer, numbers that agree in one half, and more of them than [x86-64](../../../../coda/arch/x64/README.md#large-literals) keeps for a function |
| [scalars](modules/scalars.json) | Floats at the boundary of an export for C, beside words, without an action |
| [restored](modules/restored.json) | One to seven values that live across a call which can trap, and a recursion that keeps one |
| [bits_carried](modules/bits_carried.json), [bits_words](modules/bits_words.json) | Words that are [only the bits of a float](../../../../coda/machine/README.md#words-that-are-bits-of-floats): at the ends of the memory, more of them than there are registers, on edges that swap them, with a NaN that is put right after its loop, and some that have to stay words |
| [untouched](modules/untouched.json) | Floats that are only moved: over a call, around a loop and from a literal |
| [made](modules/made.json) | Floats that no list of types and no literal names |
| [packed_lanes](modules/packed_lanes.json) | More vectors than there are registers, in slots, over a call and around a loop where each changes its place, and the one NaN in a lane. A digit for each lane says what it is, or 1 where it has the bits that it should |
| [vectors_carried](modules/vectors_carried.json) | A vector that is only loaded and stored, so nothing else says that the module has [fewer pages](../../../../coda/graph/vectors.md#in-the-interpreter) |
| [twos](modules/twos.json) | Operations on vectors in twos, which [AVX2](../../../../coda/arch/x64/README.md#avx2) can do at once: with the operands in one register, in halves of two, turned or shared, more pairs than there are registers, over a call and around a loop, loads and stores side by side and with a gap, and sums with factors |
| [features](modules/features.json) | Functions that [need a feature](../../../../coda/graph/features.md) behind each kind of guard |
| [rounded](modules/rounded.json) | Rounding, subnormal numbers and each source of a NaN, checked by the module itself, conversions to words at their ends, and a conversion right where the units end |
| [system](modules/system.json) | System calls of Linux with each type at the boundary, ranges at the end of the memory, and calls between other actions |
| [process](modules/process.json) | The [services of the process](../../../../coda/graph/imports.md#services-of-the-process), and a function that calls one in a second process with the same memory |
| [workers](modules/workers.json) | [Workers](../../../../coda/arch/x64/README.md#workers) with each kind of end, their copy of the memory and the memory that they share, as [programs for Linux](../linux/README.md) |
| [worker_pages](modules/worker_pages.json) | Workers with a copy of a larger memory, most of which nobody has touched |
| [callbacks](modules/callbacks.json) | A system call with the reach `"all"`, without a `room` |
| [system_far](modules/system_far.json), [system_half](modules/system_half.json) | Ranges of system calls in memories that end at 2^32 and at 2^31, with lengths and factors on both sides of 2^31 |
| [references](modules/references.json) | [References](../../../../coda/graph/references.md) over an edge, as an input and as a result, to a function that takes one, in tail calls that need one frame, and to functions that write, store and trap |
| [referred](modules/referred.json) | References in front of each pass, see [below](#passes) |
| [atomics](modules/atomics.json) | Each [atomic form](../../../../coda/graph/atomics.md) with each width, a lock and a fence |
| [atomic_each](modules/atomic_each.json) | Each operation of a read-modify-write and a compare-and-swap with each width, one value as every input, and more values around them than registers |
| [fullest](modules/fullest.json) | The last bytes of the largest memory that the interpreter keeps |
| [ordered](modules/ordered.json) | Atomic forms and fences in front of each pass, see [below](#passes) |
| [threads](modules/threads.json), [crews](modules/crews.json) | [Threads](../../../../coda/graph/threads.md) with each way to use a handle, the orders that hand on a word, each kind of race, the room, the streams and the ends of a run. The second one has inputs of each type with and without a register, recursion in a thread, more threads than a tool can have at a time, streams that several threads use, and ends while others wait or run |
| [pointed](modules/pointed.json) | A reference that no list of types names |
| [through](modules/through.json) | A reference that is used twice, over a call and in blocks below its own |
| [indirect](modules/indirect.json) | Calls through references right where the units or the room end, with inputs in other places and on the stack, and cycles of them whose charges show no bound |
| [contended](modules/contended.json) | Two processes that change the same words with [atomic forms](../../../../coda/graph/atomics.md), as [programs for Linux](../linux/README.md) |
| [together](modules/together.json) | The same with functions of C, as a [program on a Mac](../../../../lyren/build/tests/README.md) |
| [called](modules/called.json) | The same kinds of calls as a [program of this machine](../../../../lyren/build/tests/README.md) |
| [most](modules/most.json) | A memory of 1 GiB and its last bytes |
| [top](modules/top.json) | The largest memory, which ends at 2^32: accesses, `copy` and `fill` at its end, at literals around 2^31, with more values than registers and at sums with literals behind 2^31 |
| [distant](modules/distant.json) | Accesses at sums with literals behind comparisons that say enough for a [distance](../../../../coda/arch/x64/README.md#distances) and behind some that do not, over both ends of an i32, with sums that something else needs, and with more distances than one place of the table |
| [made_once](modules/made_once.json) | Literals that a processor may make once for several uses: in one block, for a word of 64 bits, and in two arms where neither dominates the other |
| [loop_literals](modules/loop_literals.json) | Literals that a processor may make in front of the loops that use them: one and several in a loop, more than it shares in two loops, one inside of the other, equal ones in front of and behind a loop, a switch on a comparison in block 0, a word of 64 bits beside one of 32 and a function with a call |
| [loop_literals_checked](modules/loop_literals_checked.json) | The same in a loop with accesses that need no check, which stand behind where the literals were |
| [inside](modules/inside.json) | Accesses right at the end of the memory behind a comparison, behind an access of another width, below one, and in a block that both answers of a comparison lead to, for a target that [leaves out checks](../../../../coda/machine/README.md#accesses-that-are-inside) |
| [compared](modules/compared.json), [compared_floats](modules/compared_floats.json), [compared_vectors](modules/compared_vectors.json) | Switches on a comparison with literals behind it, for a lowerer that [moves the comparison](../../../../coda/machine/README.md#where-values-live) up to the switch: literals of both widths, the comparison read on an edge and behind the switch, literals read in a later block, two such blocks and a loop, a comparison of floats, which stays, and literals of vectors |
| [bounded](modules/bounded.json) | Accesses at sums of a literal and a value that no comparison limits, but its own operation: a byte, half a word, a remainder, a mask, a shift or a product. Beside them are the same operations with too large a result or with a second operand that nobody knows, where the sum begins again at 0 |
| [stacked](modules/stacked.json), [stacked_floats](modules/stacked_floats.json) | Values that can wait on the [stack of WebAssembly](../../../../coda/graph/webassembly.md): a load in front of a store and of a `write`, an address that is read again behind the value for it, an edge whose last value writes to a local, an i64 whose halves cancel, and floats that never were words |
| [lengths](modules/lengths.json) | A `copy` of each length up to 136 bytes by a distance, up or down, and a number for the words at both ends and in the middle of each |
| [distances](modules/distances.json) | One `copy` of up to 3,001 bytes, up or down by 1 to 3,001 bytes, and a number for all words of the memory after it. A target may do long copies in another way than short ones, and those by a few bytes in a third one |
| [top_long](modules/top_long.json) | A word of 64 bits in the largest memory |
| [top_data](modules/top_data.json), [top_send](modules/top_send.json) | Start data on both sides of 2^31 and up to the last byte of the largest memory, and that byte for a stream |
| [shown](modules/shown.json) | Exports, imports, start data, references and functions that only a part of the exports needs, for [components](../component/README.md#what-stays) |
| [shown_sums](modules/shown_sums.coda), [shown_peek](modules/shown_peek.coda), [shown_chosen](modules/shown_chosen.coda), [shown_step](modules/shown_step.json) | What some of these exports need of it, reduced by hand |
| [texts](modules/texts.coda) | Exports with strings and what a host calls around them, for [components](../component/README.md#what-stays) |
| [texts_echo](modules/texts_echo.coda), [texts_title](modules/texts_title.coda), [texts_count](modules/texts_count.coda) | What some of these exports need of it, reduced by hand |
| [frames](modules/frames.json) | Functions that give back all room that they take, over branches, loops and calls |
| [unlike](modules/unlike.json) | A function that takes 65,535 bytes of room on one way and fewer on the other |
| [nested](modules/nested.json) | Two calls that fill the room, tail calls in a circle, and cycles of calls whose charges show no bound |
| [wide](modules/wide.json) | More calls than a stack of 8 MiB holds, and all of them have room |
| [charges](modules/charges.json) | Units and room in each size that an instruction of aarch64 can hold, and those that it cannot |
| [places](modules/places.json) | Addresses that are literals, checks behind a comparison, and a routine for a byte with all registers in use |
| [spent](modules/spent.json), [pages](modules/pages.json) | All units of a program, with no memory and with 17 pages |
| [streaks](modules/streaks.json) | Several bytes of the input or the output in a row, as words, as halves, in the wrong order, where the word is gone and others with one value take its register, and where units, room or bytes end in between |
| [deep](modules/deep.json), [long](modules/long.json) | Many open calls, and more output than a buffer holds |
| [unknown](modules/unknown.json) | An instruction that does not exist |

A refusal tells little unless the same module without the fault is valid,
so each module has a line of its own with `-`. To see whether the suite
notices a wrong rule, change one in [check.lyr](../../../../coda/graph/check.lyr)
or [flow.lyr](../../../../coda/graph/flow.lyr) and run it again. A line has to
fail.

[paths.lyr](paths.lyr) holds the dominators to their definition. It makes 300
random graphs of up to 31 blocks, many of them with loops that have several
entries. For each pair of blocks it looks for a way from the entry to the one
without the other. It shares no code with
[dominators.lyr](../../../../coda/graph/dominators.lyr) and the quick search in
[flow.lyr](../../../../coda/graph/flow.lyr), and holds both to it.
It also checks the exact order of a fork with a shared successor and an
unreachable block. Reversing two edges puts the shared successor inside
or outside another subtree in postorder. Both searches must put the
subtree back together and give the same order in either case.
In `two_entries` the walk sees the back edge from 3 to 2 before the
edge from 0 to 3. The quick search has to use the latter first to
see that 1 does not dominate 2. In `crowded` the only way out of the
entry leads to block 1. Every other block has a switch with 496 cases
and a default. All 61 children of 1 must have weight one. The word
behind the 32 KiB of visits must survive all 30,814 switch edges.
The general search can use the depth-first tree if every edge it
follows starts in the subtree of its target's parent. One graph sends
control to a finished sibling while that parent is still open.
Two more reach the limit of 4,096 blocks. The entry leads to block 1
of a cycle through 4,095 blocks. An extra edge from the entry straight
to block 4,095 changes its immediate dominator from 4,094 to 0 and
reduces the subtree of block 1 by one. The walk sees this edge last.
Repeated edges contribute the same predecessor. The verifier still
checks each argument. In [same_target_unseen](cases.txt) the second
case supplies a value from a sibling block and must give G1.

[compile.txt](compile.txt) has the same form for the
[compiler](../../../../coda/graph/README.md#compile-a-module). It also refuses
what the verifier refuses, and says so before it says that a module is
unsupported.

## Operand places

[operand_places.lyr](operand_places.lyr) checks both [walks](../../../../coda/graph/code.lyr)
for every low byte and both parities of the type. It takes both ends of each
operand range from the layout, independently of the instruction length table.
Lists at offsets 2, 4 and 6 have one, three and four values, so their ends at
6, 12 and 16 cannot agree by chance. A `call_ref` also reads its reference at
offset 2. A shuffle skips sixteen bytes. Only the walk for endings should read
their last lists.

## Runs

[Suite 51](runs.lyr) reads [runs.txt](runs.txt). Each line is
`NAME | MODULE | REQUEST | ANSWER`, a
[request](../../../../coda/graph/README.md#run-a-module) to the interpreter and
the whole answer. The answers were worked out from the rules by hand,
including the fuel: `sum 5` takes two transitions before its loop, five in
each round and two after it.

The lines of [actions.txt](actions.txt) have the same form. Their modules have
[actions](../../../../coda/graph/README.md#actions) and run in both the
interpreter and the WebAssembly engine, except requests with a budget of their
own (whose compiled modules use the default budget).
[Suite 64](../machine/README.md#programs) starts them as programs. A
request there can end with `< TEXT` for what the module reads, and then
with `> TEXT` for what it writes. An answer has a second line behind `; ` if
the module spent units:

```text
pay_exact | effects | 100/40 pay 3 > ABC | return 3; spent 40
```

The lines of [sends.txt](sends.txt) have this form as well. Their module
[sends](modules/sends.json) uses `send` and `stop`, which the engine and the model of
aarch64 do not have. So suite 51 asks only the interpreter, also after the passes and
with halves, and [suite 69](../linux/README.md) starts them as programs.

Those of [flat.txt](flat.txt) have it too, for the module [flat](modules/flat.json) with
`load16`, `load64`, `store16`, `store64`, `copy` and `fill`. The interpreter and the engine
run them. Each run is also wrapped as a program for WASI, whose scratch page lies right behind
the memory, so a range that leaves the memory has to trap there without the help of the
engine. The suite builds that compiler with a limit one byte too far, and the engine has to
notice it. [flat.lyr](flat.lyr) holds each write to
a rule for the single byte: it is the new one where the action writes, and else the old one.
After a trap all 65,536 are the old ones. Its addresses and counts are drawn, and most lie at
an end of the memory. The suite also builds it with a copy that overwrites bytes before it
reads them, and it has to notice that.

Those of [data.txt](data.txt) read the [start
data](../../../../coda/graph/data.md) of [data](modules/data.json),
[scattered](modules/scattered.json) and [byte_sum](modules/byte_sum.json) and go
all of these ways, too. The suite also gives the interpreter the longest segment that it can
keep and one with a byte more. The programs for [Linux](../linux/README.md) and
[macOS](../machine/README.md) have start data as well, and the one for a
[board](../board/README.md) is refused.

Those of [floats.txt](floats.txt) compute with [floats](../../../../coda/graph/floats.md). They
go the ways of flat.txt, also after the passes. The engine sets the sign of each NaN that it
makes, as the standard permits, and the suite builds a compiler that keeps that NaN and has
to notice it. The results come from the same exact arithmetic
as those of floats.json below. Requests and answers give a float as its bits. `not_fused`
rounds a product to the number that the sum behind it takes away, so a fused operation would
leave a rest there. In `ruled` another order of the sums rounds elsewhere. The tables of
refusals for the compilers, for `narrow`, for a [board](../board/README.md) and for the
processors of [Linux](../linux/README.md) that know no floats have a line for a type and
one for an operation.

Those of [references.txt](references.txt) call through
[references](../../../../coda/graph/references.md) and go the ways of floats.txt. The answers
were worked out by hand, and `ref_identity_fuel` and `ref_identity_less_fuel` show what such a
call costs. `ref_tail_in_table` makes more tail calls than the engine has frames. The suite
also builds a compiler that makes ordinary calls of them, and the engine has to run out of
frames. The tables of refusals for `narrow` and the lowerers have a line for a type and one for
an operation here, too.

Those of [atomics.txt](atomics.txt) run the
[atomic forms](../../../../coda/graph/atomics.md) and go the ways of flat.txt. The numbers
come from a program in Python that keeps the memory as bytes. A run has one thread, so no
line shows a weak outcome. [atomics.lyr](atomics.lyr) holds each write to the rule for the
single byte as flat.lyr does, also behind a trap at an address that is no multiple of the
width.

The lines of [threads.txt](threads.txt) start [threads](../../../../coda/graph/threads.md). They go
the way of sends.txt, also after the passes, and run [on a
Mac](../../darwin/README.md#programs-with-threads) as programs. The answers were worked out by hand
from the rules of the page. The module gets 16 pages once and then one more than the interpreter has
for it. [races.lyr](races.lyr) draws 6,000 rounds of up to 60 accesses, fences, starts and joins. It
keeps all of them and builds the table of what happens before what from the definition. The
interpreter's code has to find the first race of each round at the same byte, and no other. The
suite builds it with three mistakes, a relaxed load that acquires, a relaxed store that releases and
a store that hands on what the one before it released, and has to notice each.

[Suite 51](runs.lyr) also gives the engine all five narrow `cmpxchg` instructions
directly. Each starts with four bytes of `ff` and tries to write zero. An expected
word of -1 matches at the access width and -2 misses. The answers check both the
zero-extended old word and all four bytes after the exchange. A separate compiler
mutation removes the mask only from the success test for a byte. The exchange still
writes the byte, but the flag changes from 1 to 0.

[atomic_cases.txt](atomic_cases.txt) has the form of cases.txt and goes through every
order and every pair of them. The tables of refusals have lines for these forms as well.

Those of [vectors.txt](vectors.txt) compute with
[vectors](../../../../coda/graph/vectors.md), each operation in each shape that it has. The
module [vectors](modules/vectors.json) and the results come from a program in Python that
computes lane by lane with integers and with `struct` for the floats. They run in the
interpreter, before and after the passes. The engine does not know the instructions, so the
module has an export `every_row` that compares all of these results itself, and
[lane_tests.lyr](../../../../.x/lane_tests.lyr) runs it in Wasmtime.

Those of [features.txt](features.txt) call functions that
[need a feature](../../../../coda/graph/features.md). A request with `+x86_64.avx2` takes the
way for a processor that has it. The other ones go the ways of floats.txt too, since no engine
has a feature.

The lines `repair_*` of floats.txt show where a [NaN](../../../../coda/graph/vectors.md#one-nan)
is put right. The module [repairs](modules/repairs.json) sends the NaN of an operation and one
with other bits to each kind of use, through blocks, a loop and a swap. The engine sets the
sign of each NaN that it makes, so a missing repair changes the answer.

The interpreter cannot call an [import](../../../../coda/graph/imports.md). The lines
`import_unresolved`, `import_uncalled` and `import_service` of runs.txt show that it says so before the module
writes anything. All lowerers have a line in their tables of refusals.

[host.txt](host.txt) has the runs with imports, in the form of [wasi.txt](wasi.txt). The
engine gives them the [module `host`](../../wasm/README.md#execution-in-the-reference-engine),
whose functions give an input back or call the export `back`. A `*` in front of an export
runs it twice in one instance, and the answer is that of the second run. The module
[library](modules/library.json) holds the rules of an instance, [host](modules/host.json) the
types of words, [host_floats](modules/host_floats.json) those of floats and
[spans](modules/spans.json) both sides of the end of a range. The engine has no
host that goes on after a trap of an export, so no line shows that the call around it ends.

[numbers.json](numbers.json) has 532 results of the operations. They come
from Python, whose integers have no width, and cover the smallest and the
largest numbers, shifts by the width and halves with a carry.
[numbers.lyr](numbers.lyr) computes each row with the code that the
interpreter uses. Suite 3 starts it, and once more with one changed result, a
row that the program has to name.

[floats.json](floats.json) has 464 results of the arithmetic on
[binary32 and binary64](../../../../coda/graph/floats.lyr), and
[conversions.json](conversions.json) has 336 between those and words. The
results come from a program in Python that computes with integers and
fractions only, so no float of a processor has a part in them. They cover ties, the
subnormal numbers, both ends of each exponent, signed zeros, NaNs with other bits, and the
last number on each side that a word can hold. [floats.lyr](floats.lyr) computes each row,
and suite 3 starts it as it does for the numbers.

An answer that is a result or a trap also has to come from WebAssembly. The
suite compiles the module and runs it in the
[engine of the Wasm suite](../../wasm/README.md#execution-in-the-reference-engine),
which shares no code with Coda. A line may have a fifth part for what this
way answers instead:

| Fifth part | Meaning |
| --- | --- |
| `limit` | The run is too long, too deep or asks for more memory than the engine allows |
| `trap` | Exhaustion of the default budget stops with `unreachable` in WebAssembly |
| `unsupported ...` | The compiler prints this line |

[rows.lyr](rows.lyr) turns the table of numbers into a module, with
[rows.txt](rows.txt) as its form. Its function `main` computes every row and
compares the results itself. So the interpreter and the compiled code are
held to the results of Python too. The module `numbers` has the table, and
`wrong` has the table with one wrong result, which `main` has to name.

The suite also builds a compiler that writes an addition for each subtraction,
to show that the engine notices it.

[wasi.txt](wasi.txt) tests [wasi_main.lyr](../../../../coda/graph/wasi_main.lyr)
(`//coda/graph:compile_wasi`) in the same engine: standalone WASI Preview 1 modules
with `read`, `write`, `memory` (including out-of-bounds traps at the extra
scratch page `M * 65536`), `room`, `spend`, loops and preserved exports, as
well as refusals for missing or ill-typed `main`, for `"memory"` export
collisions and for a memory that leaves no page for the scratch bytes. The lines `wasi_host` call `fd_write` and `proc_exit` as imports of the module.

## Passes

[scaled.txt](scaled.txt) is shared with [suite 66](../../requests/README.md).
Each row gives a name, divisor, threshold, proposed product modulo 2^32 and
decision for the unsigned comparison `x / n < k`. Suite 52 requires the
exact output of `fold dead`. Only `apply` may replace the division with
`x < k * n`. Each module runs before and after at 0, 2, 13, 14 and the last
three words. At 2 the unguarded proposal for every refused row returns 0.
The original traps for `zero` and returns 1 for `overflow`.
See [#3987](https://github.com/ubugeeei-prod/lyren/issues/3987).

Each line of [passes.txt](passes.txt) in [suite 52](passes.lyr) gives the
[optimizer](../../../../coda/graph/README.md#optimize-a-module) a module and a
request. The module and its edit have the form of cases.txt:

```text
NAME | MODULE | EDIT | REQUEST | ANSWER
```

| ANSWER | The optimizer has to |
| --- | --- |
| `= MODULE` | Print the text of this module |
| `! LINE` | Print the line and end with status 1 |
| `~ TEXT` | Print a module that has this text |
| `LINE; LINE` | Print these lines, a report |
| `> LINE` | Print a report that ends with this line |
| `< LINE` | Start the next request with this line and the opening brace of the module |

For the module `window`, [windows.lyr](windows.lyr) gives the edit to a generator, and
[windows.md](windows.md) says what the edits show.

| Module | Shows |
| --- | --- |
| [divmod](modules/divmod.json) | A quotient used in the same block and below it, a zero divisor, the least signed word, separate branches, mixed signs and a power of two |
| [triangle](modules/triangle.json), [triangle_closed](modules/triangle_closed.json) | Triangular numbers with an initial sum and unsigned wraparound. These functions need no memory, so the machine model and board can run them too |
| [byte_sum](modules/byte_sum.json), [byte_sum_grouped](modules/byte_sum_grouped.json) | A byte sum with a short suffix, unaligned loads and both sides of the memory limit. Only the cases in data.txt need the start data |
| [sought](modules/sought.json), [sought_words](modules/sought_words.json) | Loops that look for a byte: with one test and two limits, with three tests, with a byte that nobody knows and two ways into the loop, and with a switch over the byte. Beside them stand a loop with steps of two, one that goes on as long as it finds the byte, and one that asks for a byte from outside of the loop. The lines `sought_*` each break one condition, up to both sides of a number. The runs in data.txt have the byte at each end of a word, bytes behind it that a borrow makes look the same, limits less than a word away and the last word of the memory |
| [sought_arms](modules/sought_arms.json) | Loops over bytes whose turns go one of two ways, by `lt_u` in both orders, by `eq` and by a switch, with writes, calls and a trap on the ways. Only the last one leads from the test to the next block itself, so `seek` may change no other |
| [sought_beside](modules/sought_beside.json) | A loop that looks for a byte while another [thread](../../../../coda/graph/threads.md) writes the second one behind it. Nothing races, and `seek` would read both in one word |
| [rules](modules/rules.json), [rules_folded](modules/rules_folded.json) | Each rule of `fold`, and beside them operations that have to stay |
| [offsets](modules/offsets.json), [offsets_less](modules/offsets_less.json) | A sum still in use, offsets that cancel, two that differ only in the high half and two distinct reads. A division between writes can still trap after its result goes unused |
| [turned](modules/turned.json), [turned_less](modules/turned_less.json) | A switch on `x = 0` looks at x, a literal stands in front of a comparison, and the last byte of a word needs no 64 bits. Beside them stand tests that look the same and have to stay |
| [fused](modules/fused.json), [fused_less](modules/fused_less.json) | `fold`, `share`, `ranges` and `dead` each work on what the one before has found, also before anybody writes it: a sum that is a literal is shared with an equal one, a switch that `fold` or `ranges` decides leaves blocks out of reach, a remainder uses a quotient, a test on 64 bits becomes one on 32, a test of a sum looks at its number, a test for 0 turns a switch, and a check goes. The answer is the one of passes that each write the function |
| [swaps](modules/swaps.json), [swaps_less](modules/swaps_less.json) | `share` finds equal sums before and behind an atomic operation with two results |
| [chained](modules/chained.json), [chained_less](modules/chained_less.json), [chained_once](modules/chained_once.json) | The same for what the writer adds or leaves out: a literal in the place of an input is shared with an equal one, nothing is made for such an input, a division that becomes a shift does not keep its divisor, one that has a literal for its result does not stay for its trap, and a value that `share` has replaced gets no literal of its own |
| [no_feq](modules/no_feq.json), [no_feq_ranges](modules/no_feq_ranges.json) | An input that is a literal is no `feq`. The module has 563 bytes, which is also the cell of that operation, and the number is one that puts both into one list of `share`. A look at the start of the memory for the instruction of an input would find the length and take them for equal |
| [ones](modules/ones.json), [ones_less](modules/ones_less.json) | A switch on `t = 1` or `t <> 1` looks at t if that is a comparison. One with 2 stays, and so do those of a sum |
| [patterns](modules/patterns.json) | Literals of `and`, `or` and `xor` that [aarch64](../../../../coda/arch/aarch64/README.md) can hold in an instruction: fields of 2 to 32 bits, a run that goes on at the other end, and words of 64 bits with equal halves. Beside them stand two that miss it by one bit, one with two runs and words with different halves |
| [quotients](modules/quotients.json), [quotients_less](modules/quotients_less.json) | Quotients and rests of divisors whose factor has 32 bits or one more, up to the largest word, and a quotient below a number. Beside that one stand tests that have to stay |
| [known](modules/known.json), [known_used](modules/known_used.json) | What `ranges` finds after a comparison, a mask, a test of a test, a case and a default. Beside each decision stands a test that looks like it and has to stay |
| [windows](modules/windows.json), [windows_less](modules/windows_less.json) | Tests of items behind `x < n - 3`. Those stay that are past the window, that have another limit or that no test keeps from wrapping |
| [checked](modules/checked.json), [checked_less](modules/checked_less.json) | A check goes behind an equal or a stronger one, and decides a switch. One that only some ways to it have passed stays, and so does one that always fails |
| [actions](modules/actions.json), [actions_kept](modules/actions_kept.json) | A load that nobody reads stays, and so do two equal loads with a store between. A function with actions is written in the place of its call. A byte is below 256 |
| [gathered](modules/gathered.json), [gathered_less](modules/gathered_less.json) | [Bytes that make a word](../../../../coda/graph/checks.md#bytes-that-make-a-word): words of 32 and 64 bits from bytes and halves, joined in any order, with and without checks, at the end of the memory, in a loop, behind a switch, around a `write` and charges. Beside them stand a store in between, a byte that is missing, double or in another place, a wrong shift, a signed byte or half, a byte that is read again and two bases. The rows also give it the largest memory and, from [stretched.lyr](stretched.lyr), more checks than it remembers |
| [worded](modules/worded.json), [worded_less](modules/worded_less.json) | [Words written byte by byte](../../../../coda/graph/checks.md#words-that-a-program-writes-byte-by-byte): with quotients, shifts and masks, at a literal address, with charges and checks between the bytes, two words side by side and one behind a lone byte. Beside them stand stores without a check or with one that leaves out the last byte, a load, a store or a call in between, two values, the highest byte first, a gap, three bytes, a mask of seven bits, a shift with a sign, a wrong shift and two blocks. The rows also give it the largest memory and more words than it remembers |
| [regrouped](modules/regrouped.json), [regrouped_shared](modules/regrouped_shared.json), [regrouped_again](modules/regrouped_again.json) | [Sums of an inner sum](../../../../coda/graph/shorter.md#sums-of-an-inner-sum): bytes and items side by side with and without one at the start, a root that a block above has, three and four terms, products and shifts, differences, 64 bits, large and small numbers, sums that wrap, shift counts of the width and more and equal shapes in both widths. Beside them an inner sum with a second reader and one from another block stay. A second `share` only merges literals |
| [repeated](modules/repeated.json), [repeated_shared](modules/repeated_shared.json) | Equal values below each other are shared. Those of two sides, of another type and of calls are not |
| [viewed](modules/viewed.json), [viewed_less](modules/viewed_less.json) | Words that a loop carries for [floats](../../../../coda/graph/shorter.md#floats-that-a-block-gets), one that is also read as a word, and two that stay words. `bits` and `from_bits` behind each other and of literals keep the bits of each NaN |
| [carried](modules/carried.json), [carried_dropped](modules/carried_dropped.json) | Inputs of a loop that never change go. Two that swap stay |
| [forwarded_inputs](modules/forwarded_inputs.json) | Input 2 waits for 7, then for its replacement 3. An unreachable edge has no say. Changing the last argument to block 2 keeps both inputs of the loop |
| [join_inputs](modules/join_inputs.json) | Each list starts with two copies of value 0. The first three results need the first value, the first disagreement and the rest of the list respectively. Only the fourth input of the join can go |
| [queued_inputs](modules/queued_inputs.json) | When 3 becomes 0, input 4 goes on the stack. When 2 then becomes 1, input 4 still needs to hear when 1 becomes 0 in the next round |
| [paired_prefix](modules/paired_prefix.json) | Case 1 alone gives both halves of the same word. Its lower half also comes from the default edge. Giving value 2 for the upper half in case 1 leaves no pair |
| [later_literal](modules/later_literal.json) | Block 3 uses the value of block 2. When that value becomes a literal in the next round, only block 2 gains a literal |
| [chain](modules/chain.json), [chain_straight](modules/chain_straight.json) | Blocks join, two empty ones go, and an endless empty loop stays |
| [arms](modules/arms.json), [arms_alike](modules/arms_alike.json) | Ways that do the same become one, also in each other. A 0 and a 1 that a comparison decides are the comparison. Ways stay that differ in a charge, its number or its place, write, divide, end in other blocks, give 1 for 0, 2 for 1 or words of 64 bits, belong to another switch too, or that a number decides that is no comparison |
| [joined](modules/joined.json), [joined_less](modules/joined_less.json) | `spend`, `enter` and `leave` charges join across allowed instructions and stop at each forbidden barrier and at the 2147483647 sum boundary |
| [waiting](modules/waiting.json), [waiting_less](modules/waiting_less.json) | Charges for room wait for a call, a `room` that somebody reads, an `enter` that may not find enough and the end. A question for room gets another number, up to both ends of a word. Where two ways meet with other sums each pays. A way back to a loop tells nothing about the room that the loop starts with. The function `named` calls all of these in a cycle that takes something, so that nobody knows how much they start with. The lines `waiting_uneven`, `waiting_below` and `waiting_unequal` each make one function take more than it gives, give more than it took, or meet with other sums, and then nothing waits |
| [shallow](modules/shallow.json), [shallow_less](modules/shallow_less.json) | Charges go where the room of the module is enough on every way from an export, up to the last byte. They stay with one byte less, in a cycle of calls and below it, in a function that a `ref` names, in one that nobody calls, and in the callers of all these. A question gets a sure answer or keeps its number, and so do all questions of a function that asks too often. Where all calls leave as much, a `room` is a number |
| [uneven](modules/uneven.json), [uneven_less](modules/uneven_less.json) | A function that is called twice at one depth knows its room. One that is called at two depths, that calls itself or that a `spawn` starts does not, and those that call it keep their charges. A thread has all of the room again, so what it calls keeps its `enter`, which traps |
| [shrinking](modules/shrinking.json), [shrinking_less](modules/shrinking_less.json) | `line` makes a function so small that it asks too often. `frames` behind it finds that, and the caller gives back its room before the call |
| [callable](modules/callable.json) | A function that calls an import keeps its charges, and what it calls loses them. If the import can call back, all stay |
| [asking](modules/asking.json), [asked](modules/asked.json) | A question for room, for an older value and without any code goes in front of its loop, also with two ways into it and in a loop inside another one. It stays if its answer changes, if both edges lead on in the loop, if the way out leads to a block that others reach or needs a value of the first block, and if that block pays, can trap or has nine instructions. If one function keeps room, no question for it moves |
| [loads](modules/loads.json), [loads_after](modules/loads_after.json) | `store32`/`store8` forwarding and redundant `load32`/`load8` elimination across pure ops and writes; truncating `store8`, aliasing stores, calls, unused out-of-bounds loads and narrow-to-wide accesses stay |
| [followed](modules/followed.json), [followed_less](modules/followed_less.json) | A block with one way to it knows what its only predecessor read and wrote, through several blocks. One where two ways meet, one that a loop leads back to, and one behind a call know nothing |
| [behind](modules/behind.json), [behind_less](modules/behind_less.json) | A load finds an access at its address also behind seven or eight others |
| [reread](modules/reread.json), [reread_less](modules/reread_less.json) | A load takes what a block above it knows if no way between them has a store or a call. In a loop with a store the first block reads again, and the next one does not. Two ways that do the same store still bring two states, and what one side read helps neither the other side nor the block behind both |
| [rechecked](modules/rechecked.json), [rechecked_less](modules/rechecked_less.json) | One check asks for words side by side, also with stores, a `leave` and a division by 2 between, and for items of a list, whose addresses are products, and a check goes behind an equal one that dominates it. Beside them stand checks with something between that a run can tell or that may trap, with another base, with a lower address behind, with a comparison that somebody else reads, or with limits that a sum could pass. All of those stay |
| [unread_loads](modules/unread_loads.json), [unread_loads_less](modules/unread_loads_less.json) | A load that nobody reads goes if the check in front of it, or its literal address, keeps all of its bytes inside of the memory, also if somebody else reads the comparison. It stays if its last byte can be behind the end, if its address can wrap, if the check is for another value or if a call stands between |
| [flat_loads](modules/flat_loads.json), [flat_loads_less](modules/flat_loads_less.json) | A `load16` or `load64` keeps what `loads` knows and goes itself never, also if nobody reads it. A `store16`, `store64`, `copy` or `fill` between two equal loads keeps both. A `load16` is below 65536 |
| [hoisted](modules/hoisted.json), [hoisted_after](modules/hoisted_after.json), [hoist_actions](modules/hoist_actions.json), [hoist_actions_after](modules/hoist_actions_after.json) | Loop-invariant arithmetic chains, conversions, nested loops, sibling loops and diamond bodies hoist into ready preheaders; divisions, remainders, calls, actions, charges, two-entry loops and switch predecessors stay |
| [series_loop](modules/series_loop.json), [series_dropped](modules/series_dropped.json) | A loop made from a tail call loses the three inputs that no turn changes |
| [unused](modules/unused.json), [unused_gone](modules/unused_gone.json) | An input that only feeds itself goes. A division that may trap stays, and so does an unused call to endless recursion, the scenario `semantics_dead` |
| [pure_calls](modules/pure_calls.json), [pure_calls_dead](modules/pure_calls_dead.json), [pure_calls_shared](modules/pure_calls_shared.json) | Unused calls to proven pure and total functions (0, 1 and 2 results, transitive purity, nonzero literal division, diamond CFG) go in `dead`, and dominated repeated calls are shared in `pure`. Unknown-divisor or zero division, `trap`, loops and mutual recursion stay |
| [pure_effects](modules/pure_effects.json), [pure_effects_dead](modules/pure_effects_dead.json), [pure_effects_shared](modules/pure_effects_shared.json) | Unused calls to functions with any action, charge, transitive action or irreducible two-entry loop stay in `dead`, while pure calls are shared across `write` in `pure` |
| [hash](modules/hash.json), [hash_joined](modules/hash_joined.json) | A loop over helper functions. After two rounds of `inline` nothing calls the helpers |
| [series](modules/series.json), [series_loop](modules/series_loop.json) | The tail call of `series` becomes a jump, since two of its five inputs change. That of `ramp` stays with `loop`, with two of four |
| [moved](modules/moved.json), [moved_less](modules/moved_less.json) | A function goes to the only tail call of it, with its loops and its own tail call. One stays if two functions go on with it, if it is also called, exported or in a `ref`, or if it goes on with itself. One that only returns what it gets goes to each tail call |
| [moved_call](modules/moved_call.json), [moved_call_less](modules/moved_call_less.json) | A function goes to the only call to it: with a loop, into a loop, with one block, with two results from two places, and with a tail call at its end, which becomes a call. One stays that never comes back, that two calls name, that calls itself, and that is exported or in a `ref` |
| [moved_chain](modules/moved_chain.json), [moved_chain_less](modules/moved_chain_less.json) | A loop that turns through eight functions, each with a tail call to the next one. `all` makes one of them, and a loop with no call |
| [parted](modules/parted.json) | Four loops that `once` changes and three functions with a tail call to the next one, on both sides of a function with many blocks. A pass that stops there finds the rest in the next request |
| [joined_bits](modules/joined_bits.json), [joined_bits_less](modules/joined_bits_less.json) | A sum less the common bits of its two words becomes an `or`, and less twice these an `xor`, in both types and orders. It stays if one word, one number or the order of the difference is another |
| [powers](modules/powers.json), [powers_less](modules/powers_less.json) | A product and a quotient with `1 shl n` become shifts, and the numbers before and behind a product become one, also around 2^32. Another base, a division of the power and one with a sign stay |
| [products](modules/products.json), [products_less](modules/products_less.json) | The upper half of two known numbers is a literal, and that of y and x is the one of x and y. It is no lower half |
| [packed](modules/packed.json), [packed_less](modules/packed_less.json) | Two halves of one word that meet again are the word, a half of a word that two halves made is that half, and a shift computed on both halves is one shift, also with a quotient and a product by a power of two. A word whose upper half is 0 for sure needs no `wrap` in front of `extend_u`. Beside them stand halves of two words, a shift by 31 or 33, counts that do not add up to 32, unlike counts, a divisor of 9, a mask with one bit more, a shift with a sign and a shift of both halves by a count that nobody knows. These stay |
| [paired](modules/paired.json), [paired_less](modules/paired_less.json) | Two inputs of a block that are the halves of a word become one: in a loop, in either order, for two words that change places, with a way into the loop that has two numbers of its own, for two edges of one switch, and for a half with two partners, of which the first one takes it. Crossed halves, halves of two words, one input for both, a shift by 31, inputs of two blocks, a half that is no input and the inputs of a function stay |
| [embedded](modules/embedded.json), [embedded_calls](modules/embedded_calls.json) | Functions of several blocks in the place of calls: twice in one block, with several results, a tail call, a call and a trap. One that turns, calls itself, never returns or weighs one too much stays |
| [measured](modules/measured.json), [measured_calls](modules/measured_calls.json) | A light function goes into all ten calls. One of weight 16 goes into six calls and one of 11 into eight, but not into one call more, and not if an export, a tail call or a `ref` needs the function too. One with 20 blocks and one with 120 instructions go, and those with one more stay |
| [growth](modules/growth.json) | Six calls to a heavier function just fit into the half that a module may grow by. With one charge less they do not, and the light calls still go |
| [detours](modules/detours.json), [detours_taken](modules/detours_taken.json) | Edges with literals pass one block, two and eight, with their charges, output and a division by 0, to a case, to a default and to a place that others reach too. They stay in front of the first block of a loop, a call, a ninth operation, a 33rd instruction, a number that nobody knows and a value that is needed later |
| [threaded](modules/threaded.json), [threaded_after](modules/threaded_after.json), [thread_actions](modules/thread_actions.json) | The numbers 1 and 0 of a test decide the next switch, and the one behind it. A literal of the passed block that is needed later moves to the first block |
| [doubled](modules/doubled.json) | Three blocks add a number to itself six times each. To follow both operands each time would take 262,144 steps for one edge |
| [foreign](modules/foreign.json), [foreign_local](modules/foreign_local.json) | Calls of an import that nobody reads, that repeat and that get one number stay as they are, and so does an import that nothing calls. In the second module `peek` is an ordinary function, and the same passes change each of these calls |
| [inexact](modules/inexact.json), [inexact_less](modules/inexact_less.json) | With floats, only two equal operations with the same order of operands become one, and an unused one goes unless it can trap. x + 0, x * 1, x - x, x / x, sums in another order, and sums of literals stay. In `round` the root moves but the product takes the previous result and stays |
| [coefficients](modules/coefficients.json), [coefficients_once](modules/coefficients_once.json) | In `scale` the loop adds twice a square root divided by an input. All six instructions that make this number move together. In `checked` the root moves but the two conversions to words stay behind their charges |
| [referred](modules/referred.json), [referred_less](modules/referred_less.json) | A call through a reference stays where nobody reads it and where it repeats, and nothing is known about the memory or joined over it. A function with a `ref` to it stays with all its inputs, although each call by name gives one number. In the line `references_direct` that call is by name as well, and `given` takes the inputs |
| [ordered](modules/ordered.json), [ordered_less](modules/ordered_less.json) | Two equal atomic forms stay two, also if nobody reads them, and so does each fence. No plain load takes a word from in front of one, and no charge joins over one. The lines `handed_*_store`, `handed_fence` and `handed_*_behind` put one between a store and the call that reads it |
| [started](modules/started.json), [started_less](modules/started_less.json) | Two equal starts stay two, also in functions whose calls repeat. No load takes a word from in front of a `spawn` or a `join`, no `enter` joins over one, and a function that is only started stays |
| [started_given](modules/started_given.json) | A start with the same numbers as every call takes no input from its function, and it stands between a store and the call that reads it |
| [halted](modules/halted.json), [halted_less](modules/halted_less.json) | Nothing stands behind a check that always fails and behind a call to a function that never comes back, also through other calls and a tail call. A function that returns on one path does, and so may one that calls itself for ever |
| [summed](modules/summed.json), [summed_less](modules/summed_less.json) | A number that every call gives, but that `all` only knows after its last `embed` |
| [handed](modules/handed.json), [handed_less](modules/handed_less.json) | Numbers that every call gives, through chains, two recursions and the memory. Inputs that swap, that change on the way or that get the other half of an `i64` stay. The lines `handed_*` each break one condition for the load |
| [brought](modules/brought.json), [brought_less](modules/brought_less.json) | A load whose ways in [know different words](../../../../coda/graph/checks.md#what-a-load-knows), a block with a word for two others, stores that the next one covers, and beside them what has to stay |

In [floats.txt](floats.txt), `scale_four` adds 2 × √9 / 2 four times. Dividing
by negative zero gives negative infinity, while 0 / 0 makes a canonical NaN.
In `checked`, −1 makes the root a NaN and the first conversion traps after two
units. With 2³² the root fits a signed word but the input does not fit an unsigned
one, so five units are spent. Zero turns must skip both conversions. In
[passes.txt](passes.txt), `coefficients_fit` counts a literal used twice by one
product just once. With only one place left, `coefficients_full` moves neither.

These answers were checked by hand. Three comparisons of runs look for wrong
numbers. The first and the last use the longest order of all passes:

- Each run of runs.txt, actions.txt, sends.txt, flat.txt, data.txt, floats.txt,
  references.txt, atomics.txt, threads.txt, vectors.txt and features.txt that ends has to
  give the same output again, and to spend the same units.
  So `fold` has to agree with all 532 results of numbers.json.
- [sweep.lyr](sweep.lyr) writes a function for each operation. It compares the
  operation on a literal, which a rule can change, with the operation on an
  input of the same value. It goes through all 8-bit numbers x, with eight
  numbers on either side, for both types. For addition and subtraction it
  also undoes each offset and compares with a second copy of x that travels
  around the loop. [sweep.txt](sweep.txt) has the runs.
  In its last line an input differs from its literal, so that run has to
  find a difference.
- Each generated module runs before and after.

[bounds.lyr](bounds.lyr) holds the
[bounds](../../../../coda/graph/bounds.lyr) of results and inputs to what the
operations compute. For each operation it takes all pairs of bounds with ends
from a list of ten numbers, and all numbers of the list between them. It
finds bounds that leave out a number, not those that are wider than they
have to be. What takes the place of an operation has to be its result.

[kept.lyr](kept.lyr) reads [calls](modules/calls.json) with a 66-byte
limit on functions whose blocks the verifier can save. It restores `even`
at a different address. At exactly 66 bytes, `odd` must stay off the
[shelf](../../../../coda/graph/files.md). A second run makes `odd`
return a missing value and checks the refusal. The first run also puts
the blocks of 48 functions on the shelf, which has no room for all of them,
and compares what comes back with what it put there.

[priced.lyr](priced.lyr) compares the reader's counts with the
[work](../../../../coda/graph/work.lyr) of walking the code. Check each
function's end and work, the total including imports and the number of
bytes of complete records. The verifier then needs its tables back.
[pointed](modules/pointed.json) reaches a call by reference in the
second function. [references](modules/references.json) has signatures
in lists of types, so the whole module needs a walk. In `r2` two
functions each make 128 calls to a function with 128 results.

In the `p` cases of [apart.lyr](apart.lyr), `f0` calls `f1` twice with
another call in between. That takes two words for the two callees.
Then 163 functions call 162 different functions each. Including the
end of each function, `p46` takes exactly 26,622 words of four bytes.
In `p47` the last function no longer fits. In `p48` even the preceding
one needs a walk, including its last call to `f1`. The work for `pN`
is 82,912 plus three cells for each of the N extra calls.

In the `k` cases `f0` calls a function of three blocks many times, one of two blocks twice
and one of a single block once. With 30 calls all fit into the 96 blocks that `embed` allows
for `f0`. With 31 the calls of three blocks stay, and the other three still go. In the `m`
cases one function has a single call and too much weight for the room that light ones leave.
It goes in any case, and with one charge more in the module the light ones do, too.

In the `w` cases `f0` has many stores of one literal and goes on with `f1`, which has as
many. In Wire v2 each store names two constants, and 8,192 stores have as many as a
[function can have values](../../../../coda/graph/wire.md#the-way-back). So with 4,096 in
each function `move` makes one of both, and with 4,097 it does so only for Wire v1.

The suite also builds the optimizer with twelve mistakes. One makes `x - 0` give 0, and
the sweep has to notice it. The second counts new values wrongly. The verifier has to
refuse that code, and the old code has to stay. The third takes inputs from functions but
not from their calls, and then no function may change. Two are in `thread`. One takes the
wrong way at a switch, which a run notices. The other lets an edge pass a value that is
needed behind it, and the verifier refuses that. Three are in `frames`. One forgets what
an `enter` in front of a question takes and one what the callers have taken, and runs
notice both. One changes no function above 60 bytes, and then no other one may change. The
passes behind it have to do then what they do without it. One is in `once`, which moves a
question although its first block has a value that is needed behind the loop, and the
verifier refuses that. Runs notice the last three. In `loads` a loop starts with the
memory in front of it, or a call leaves what was known about the memory as it was. In
`checks` one check stands for two and asks only for its own.

Two more have no mistake, but less work for a request. With one a small module shows that
the [price](../../../../coda/graph/README.md#size-of-a-request) of new code counts the words
of its signatures. The other one reads [parts.txt](parts.txt), where a pass goes over the
functions of a module [in several requests](../../../../coda/graph/groups.md#a-pass-in-several-requests):

```text
NAME | MODULE | PASS | REQUESTS | ANSWER
```

After so many requests the module has to be the one that a single request gives, and
`ANSWER` is `-`. In three lines `ANSWER` is the report of what is left. In `waiting_inline`
the second request finds a function that has lost its calls, so the module gets larger than
the 663 cells of a single request. In `parted_move` the function `middle` already holds
`last` when `first` gets it, which makes 562 cells and not 557. In `large_function` one
function is too much for any.

### Imports behind the passes

No pass knows what an [import](../../../../coda/graph/imports.md#what-a-module-promises) does.
[roam.lyr](roam.lyr) writes modules at random whose loads and stores meet an import again and
again at a few places. passes.lyr puts a function in the place of the import, once in front of
the passes and once behind them, and the interpreter has to give the same answer. The
function does all that the reach allows:

| Reach | The function |
| --- | --- |
| `args` | Reads and changes the range that it gets |
| `memory` | And a word somewhere else |
| `all` | And calls an export, which changes one more |

The suite takes 20 modules for each reach. 1,000 for each have shown no difference, while the
optimizer whose `loads` ignores calls fails for 51 of the first 60.

### Steps

A pass can also make a program slower. Each line of [steps.txt](steps.txt)
pins how many instructions the engine runs for the compiled module, before
and after all passes:

```text
NAME | MODULE | REQUEST | STEPS BEFORE | STEPS AFTER
```

The counts do not depend on the machine. A better compiler or pass changes
them, and then the new numbers belong in the table. [moves](modules/moves.json)
has to stay as it is, because a loop would cost steps there. The line `moved_once` pays two
steps more, for the engine counts a call as one. Its way back is now a jump with a value.
The line `loop_unused` shows what the [guess of
`loop`](../../../../coda/graph/README.md#passes-on-calls) can cost: five steps for
a function that never turns.

## Modules without words of 64 bits

[Suite 80](halves.lyr) holds the [program that writes such
modules](../../../../coda/graph/halves.md) to the module that it reads. A line of
[halves.txt](halves.txt) has the form `NAME | MODULE | EDIT | ANSWER`, where the answer is
`= MODULE` for its text, `! LINE` for a refusal or `valid`.

- [split](modules/split.json) has an `i64` in every place where one can stand, and
  [split_halves](modules/split_halves.json) is what has to become of it, checked by hand.
- Each run of runs.txt, actions.txt, sends.txt, flat.txt and data.txt that ends has to give the
  same output and to spend the same units with the new module. So all 532 results of numbers.json count here too.
- 40 modules of [each kind](generated.md) run in the interpreter, and once more after
  the passes. The tame and the wild ones also run in the engine. A crowded one is more than
  the engine takes, with or without an `i64`.
- [halves.wrong.txt](halves.wrong.txt) puts mistakes into the program, such as a carry that
  is lost or low halves with a sign. A stated run has to give another answer for each. Its
  form is `NAME | OLD => NEW | MODULE | REQUEST`.

[taken](modules/taken.json) has two names already that the program wants for itself.

## Generated modules

[generated.md](generated.md) describes the modules that [grow.lyr](grow.lyr) draws from a kind
and a seed, and how to look for faults with more of them.
