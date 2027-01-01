# Suite of the lifter

[replay.lyr](replay.lyr) runs programs of C0 twice, as B0 images and as the
modules that the [lifter](../../../../coda/lift/README.md) makes of them.
[machine.lyr](machine.lyr) runs an image. It is an interpreter of B0 that shares
no code with Coda and counts the records. The module runs in the interpreter of
Coda, as it is and after all passes.

The two runs have to agree in the output and in the end. If the program halts
they also spend the same units, and with fewer units both run out. The head of
[replay.lyr](replay.lyr) says what holds for the other ends. [edits.lyr](edits.lyr)
changes the bytes of an image.

The suite also asks for modules without a budget, with
the pages of a request and with the imports of a process. Four programs of
[suite 71](../../files) show every import, and
[streams.lyr](../../darwin/streams.lyr), [opened.lyr](../../darwin/opened.lyr),
[looks.lyr](../../darwin/looks.lyr), [only.lyr](../../darwin/only.lyr) and the programs of
[alone](../../darwin/alone) those for macOS. [streams.lyr](../linux/bound/streams.lyr) has
those for Windows and for WASI, and one with other imports is refused for both.
[asks_socket.lyr](../linux/bound/asks_socket.lyr) is refused for Windows. With the
last letter of either [table for files of
WASI](../../../../coda/lift/wasi.md#files) that one is refused for
Linux. The [WASI checks](../../../../.x/command_tests.lyr) run both tables. A refusal has to
stand alone, with no part of a module before it.

## Boundary cases

Copies of the first function of
[turns.lyr](programs/turns.lyr) fill the table. The module with 8,190 functions
in its image must verify, and so must one with 4,095, where the lifter starts
to share. One more unused copy than the full table must give `unsupported size`.
Redirect the call at 243 to the first or last appended copy, at record
299 or 147,683. Both share the function at 246 and the module fits.
With input `three.` the image and module must write `5` and spend the
same units. With a budget of 100 they must both run out before writing.
A different operand in the called copy must again exceed the limit.

Two nine-record wrappers at 147,683 and 147,692 bring the full image
to 8,192 functions. They pass zero to 246 and 299 respectively. The
second wrapper is called. Both the earlier callee and its caller must
share for this image to fit. With input `three.` the image and module
write `5` and spend 1,838 units. Changing the second wrapper's argument
at 147,696 to one must give `unsupported size` again.

For another 8,192-function image the initial count at 253 comes from
two eight-record bodies. The leaf at 147,683 multiplies 65,537 by 65,536
modulo 2^32. Its caller at 147,691 subtracts 65,536. Both must expand.
With the same input the result is `5` and the cost is 1,827 units.
Replacing the subtraction at 147,695 with division must leave the caller
numbered and give `unsupported size`.

Append one more wrapper at 147,699. It multiplies the previous zero by
65,536. The 8,193-function image must still write `5` and spend 1,875
units. Replacing the multiplication at 147,703 with division leaves
one body too many.

In a separate 8,192-function image the leaf at 147,683 computes
`65537 * 65536 - 65515` modulo 2^32. Its caller at 147,693 subtracts
`3 * 7` to give zero. Fifteen more distinct bodies call that wrapper.
Expanding both at sixteen sites must preserve the output `5` and cost of
1,831 units. Changing the inner product in the wrapper to division
or adding a seventeenth call must give `unsupported size`.

With four frames at eight sites, the 8,194-function image starts at
147,683 with `65537 * 65536 - (65535 + 1)`, zero in the word ring.
The next three bodies subtract `3 * (7 - 2)`, add 12 and add 3.
Check output `5` and 1,931 units against the independent B0 interpreter.
A ninth site still fits. Adding a wrapper that adds zero costs 48 units.
Check five frames at one site (1,979 units) and eight frames at eight
sites (2,123 units). Replacing the last subtraction of the leaf with a
literal leaves two extra stack values. This, a ninth site at eight frames,
or a ninth frame at one site must each give `unsupported size` on the
full table.

For a [wrapper around a numbered call](../../../../coda/lift/README.md),
leave room for one more function. The body at 147,665 computes
`65537 * 65536 - 65515 + 21 - 21`, or 21 modulo 2^32. Five operands
keep it in the table. Its caller at 147,679 computes `x * 3 - (7 * 9)`,
giving zero. At one and eight sites the module must write `5` and
spend 1,837 units as the B0 machine does. A division in either
expression or a ninth site must leave the table too large. With two
unused copies of the inner body, the second must still have zero sites
when the lifter decides whether to share it.

Three further wrappers at 147,691, 147,699 and 147,707 add 17, multiply
by three and subtract 51. At one and eight sites the four wrappers
must still leave room for the numbered call, write `5` and spend 1,981
units. A fifth wrapper, division in the third wrapper or a ninth site
of the fourth must leave the table too large.

With two slots free, a leaf at 147,647 supplies −28. The unary function
at 147,653 computes `(-28 + 5) + 6 * x`. Its caller at 147,668 releases
its frame and jumps there with 4, returning one to a wrapper at 147,677
that subtracts one. Keep the unary function and its tail caller numbered.
At one and eight sites the image and module must write `5` and spend
2,018 units. Loading slot one, releasing the wrong frame size or adding
a ninth site must exceed the table limit. With −23 as the base and no
extra addition, the result costs 2,016 units. Redirecting that tail jump
to the nullary leaf must lose the proof.

For an [ordinary address call](../../../../coda/lift/README.md#wire-v2),
keep the table full. Add a constant at 147,683 and an address calculation
at 147,689. With one or eight sites, `(-29 + 5) + 6 * 4` returns the
initial zero, writes `5` on `three.` and spends 1,924 units. Without the
adjustment use −24 and spend 1,922. When the base takes 64,496 bytes,
the two outer frames must still force a trap. Replacing the last filler
with a five-operand base keeps that function numbered and spends 1,932.
Refuse a ninth site, a different slot, a subtraction, a recursive base
or one taking an argument.

In [readers.lyr](readers.lyr) the
[checked readers](../../../../coda/lift/README.md#wire-v2) at
147,689 get a base and a length. The filler at 299 now allocates four
bytes and stores 0x123456ab. The word at zero modulo 97 is 24, and the
byte at one equals 86. Adjust the digit to print `5` for each, spending
2,456 and 2,420 units respectively. The word read at one must trap.
Changing the length slot or the address call must lose the expansion
and leave the table too large.

The reader at 147,696 takes a third argument and calls the unary
leaf at 147,683. For index three, `-12 + 4 * 3` wraps to zero. Reading
the same word modulo 97 at one or eight sites costs 2,559 units.
Adding one before the byte read and comparing with 86 costs 2,525.
Both must print `5`. Adding four instead must trap. Changing the index
slot, subtracting the displacement or adding a ninth site must leave
the image too large.

Move the calculation into the reader at 147,683 and keep the same
word and remainder. One and eight calls in the image both print `5`
and spend 2,417 units. Refuse a load from slot one, a subtraction
in place of multiplication or a ninth call. For the byte case the
reader at 147,689 calls a nullary function returning -2 and adds the
index directly. It prints `5` and spends 2,425 units. A recursive
call must lose the expansion. Returning one makes index three trap.

In the affine cases use the call at 251 to supply the initial count.
The leaf at 147,683 saves its one argument to slot zero. First it returns
`0 + x` with input zero. Then it returns `(0 - 12) + x * 3` with input
four. Both write `5` on `three.`, spending 1,874 and 1,878 units
respectively. Compare with the B0 interpreter, also at a budget of 100.
Seven more distinct callers bring the second case to eight sites.
A load from the wrong slot, subtraction in place of multiplication or
a ninth site must each leave the table too large.
With the caller's sixteen bytes already in use, a leaf requesting all
64,512 bytes must trap without writing. The module can charge the rest
of its segment as described in [the lift contract](../../../../coda/lift/README.md#what-stays-the-same).

The stride case puts two literals before the slot load. Its thirteen
records compute `4294967284 + 3 * x` at x = 4. The sum wraps to zero.
At one and eight call sites the image and module both write `5` on
`three.` and spend 1,876 units. Loading slot one, subtracting instead
of multiplying or adding a ninth site must each keep the table too large.

The extra wrapper at 147,683 saves two arguments, takes them in reverse
order, multiplies the second by three and jumps to the counter at 264.
The main function supplies zero and the first input byte. With `three.`
both the image and the module print `5` and spend 1,970 units. Neither
can finish on 100 units. Replacing multiplication with division keeps
the wrapper numbered and the image too large. See
[tail forwarding](../../../../coda/lift/README.md#wire-v2).

The interval leaf computes `(x - (-3)) <u 5` in 32 bits. Both −4 and 2
are outside this interval, which crosses zero. Each case writes `5` and
costs 1,876 units. At zero the result is one. Decrease the digit bias by
one at record 294 and form the width as `(1 - (-3)) + 1` to check the
seventeen-record limit. With eight sites this writes `5` and costs 1,880
units. Replacing the comparison with equality, introducing division
into the width or adding a ninth site must each give `unsupported size`.

Replace the final filler with two ten-record functions at 147,665 and
147,675. Each has a conditional jump to offset six and an unconditional
jump to offset seven. The second function provides the starting zero
at 253. Sharing it with the first must preserve the output `5` and
the cost of 1,779 units. Moving its conditional target to offset four
would supply 123. That change must prevent sharing and exceed the limit.

In [reenter.lyr](programs/reenter.lyr), append 8,189 copies of the entry
body and redirect the recursive call at 295 to the first copy at 313.
The two buffers must remain distinct. For input `AB` the image, `F` and
`FE` must all write `BA`. An incorrect single allocation writes `BB`.

With 8,189 copies of the single function in [takes.lyr](programs/takes.lyr)
behind [pieces.lyr](programs/pieces.lyr), both `F` and `FE` must give valid
modules. They must differ. The last entry of the table holds the end of
the image, so writing it must leave the request for `E` intact. Keep the low
byte of that record count (57 for 155,961 records) different from 1. Otherwise
an overlap would leave the flag set and the test would miss it.

On macOS the table for [asks](programs/asks.lyr) adds the imports
`write`, `error` and `memcpy`. Its three functions and 4,088 copies of
`takes` fill the [same table](../../../../coda/lift/README.md#wire-v2)
with the entry, allocator and imports. With one more copy the image
still fits but the module has too many names. Run this in its own
child so the earlier images and modules no longer occupy the arena.

A called leaf at the same limit computes zero by a wrapping product.
Compare its output and charge with the independent B0 interpreter.

## Tables

```text
runs.txt       NAME | PROGRAM | REQUEST | END
reals.txt      NAME | PROGRAM | REQUEST | END
tools.txt      NAME | TOOL | FILE
counts.txt     PROGRAM MODULE COUNT INSTRUCTION
changed.txt    NAME | PROGRAM | EDITS | INPUT | OUTPUT | END
refused.txt    NAME | PROGRAM | EDITS | ANSWER
pages.txt      NAME | PROGRAM | REQUEST | ANSWER
pieces.txt     NAME | PROGRAM | EDITS | INPUT | OUTPUT | END | PLACE
processes.txt  NAME | PROGRAM | EDITS | REQUEST | END
```

In runs and reals, a request gives the budget followed by `< INPUT` and
`> OUTPUT`. Suite 83 omits reals because its engine has too little fuel.
In counts, `free` selects the module without a budget, and `watched` one
that leaves its stack to the engine too. Separate edits with `, `. The
forms are `record PLACE CODE OPERAND`, `byte PLACE VALUE`, `size BYTES`,
`table COUNT IMPORT RECORD IMPORT RECORD` and `front VALUE`.

A line of [runs.txt](runs.txt) names a program of [programs](programs), its
budget with the input and the output, and its end:

```text
numbers_zero | numbers | 1000000 < 5 0 > 5,5,0,0,0,1, | trap
```

No line states how many units a program spends, because that changes with C0.

In [incoming.lyr](programs/incoming.lyr) the three ways through the
match leave five words on the stack. Compared with the first way,
the second changes `d` and `e` and the last changes `b` and `e`. The
[join](../../../../coda/lift/joins.lyr) needs three inputs, in the order
`b`, `d`, `e`. Count `e` only once and keep the shared `c` between inputs.
The three calls print `12345`, `12367` and `18349`.

[groups.lyr](programs/groups.lyr) leaves `K` under the results of
two calls. The pair returns `LM` at depth one and the triple returns
`NOP` at depth three. Both calls permute their arguments. The final
function takes all six words and prints `KLMNOP`. The first literal
has no place in the module when the calls return.

[operands.lyr](programs/operands.lyr) keeps 100 on the stack while
the second argument takes one of two ways. The join needs only that
argument. Each way hands its literal to the join, and 100 stands in
the call itself.
The subtraction gives 100 − 29 = 71 (`G`) for `A` and 100 − 23 = 77
(`M`) for `B`. Reversing the arguments would trap at the write.

[byte_keys.lyr](programs/byte_keys.lyr) puts all 256 octets in alternating
order from the two ends, then four pairs that sum to zero modulo 2^32.
The total is 32640, which leaves 1 modulo 127, so it writes ASCII 65.
The larger words exercise all four bytes of the
[constant keys](../../../../coda/lift/wire_tables.lyr).
The verifier takes no table out of order, so it finds a mistake
even when the sum stays the same.

[collisions.lyr](programs/collisions.lyr) adds the same four words twice.
Their zigzag keys times 2654435761 modulo 2^32 are `0xfffe0002`,
`0xfffe4002`, `0xfffe8002` and `0xfffec002`. Each starts in slot 32767
with increment 5, so the [search](../../../../coda/lift/wire.lyr) wraps
to 0 and continues at 5 and 30. The reverse order finds the same rows.
The sum modulo 2^32 is 3234527880, which leaves 12 modulo 26 and gives
ASCII 77. The verifier refuses a constant that has two rows even if the sum agrees.

[joined.lyr](programs/joined.lyr) has two sums that become an `and`,
[multiplied.lyr](programs/multiplied.lyr) one product that becomes a `mul` of 64 bits, and
[powers.lyr](programs/powers.lyr) one power of two that becomes a `shl`. All have others
beside it in which one number, one name or the order differs. The suite counts the
instructions of [counts.txt](counts.txt), since a program does the same without. [copied.lyr](programs/copied.lyr) has
two loops that become a `copy` in a module without a budget, and others that do not. Its
lines copy apart, over each other in both directions, up to the end and past it.
[copied_back.lyr](programs/copied_back.lyr) does the same from the last byte to the first.
Its lines come from a model in Python.
[halves.lyr](programs/halves.lyr) has the twelve functions of 64 bits in halves that
become one instruction each in such a module, and twelve that do not. The suite counts
the instructions that split a number of 64 bits and those that join one. The lines of
`runs.txt` have a carry and none, counts from 0 to 72, and places up to the end of the
value and past it. [wholes.lyr](programs/wholes.lyr) has the product of 128 bits, which
becomes a `mul` and a `mul_high_u`, and one in which a name differs.
[turns.lyr](programs/turns.lyr) counts no frame behind an `S`, and
[calls.lyr](programs/calls.lyr) does, since it asks for `slack`.
[quotients.lyr](programs/quotients.lyr) has the division, for which the lifter has to know
a function through all that it calls. The last of seven functions differs in one number for
the second quotient, so that one stays as it is.

[reals.files](programs/reals.files) joins the runtime of generated programs with
[reals.lyr](programs/reals.lyr), which computes the fifteen operations on
[floating numbers](../../../../coda/lift/README.md#floating-numbers) for each two of 18
numbers. The sums in [reals.txt](reals.txt) come from a model with exact fractions in Python and not
from a run. Two more functions differ from the real ones in the order of two inputs and
in one number of a function that they call. The root of each number is compared with the
bits that Python gives for it. So the module has `from_bits` 29 times, once for the root
and twice for each other one, and `fsqrt` once. The suite also writes
[the texts of the lifter](../../../../coda/lift/reals.lyr) again and compares them. The
same numbers go through [a program of a user](../../program/operations.lyr), which runs
natively.

A line of [tools.txt](tools.txt) names a tool of this repository and the file
that it reads. It gets the module of a text, and any other file as it is. The tool runs
in the interpreter of Coda for that.

A line of [refused.txt](refused.txt) changes the image of a program. The last
part is what the lifter has to say about it:

```text
jump_behind | turns | record 289 12 268 | unsupported record 289
```

`record` has the place, the operation and the operand of a record, `byte` the
offset and the value of a byte, and `size` cuts the image. `table` writes a table of
imports in front, with a number and the first record for two of them. `front` writes a
byte in front, such as the 77 that asks for a module for macOS. The image of
[meets.lyr](programs/meets.lyr) is too much as it is, so its line changes nothing.

The image of [turns](programs/turns.lyr) ends at byte length 1,499.
At 1,494 the last whole record is missing, so the lifter reports the
missing return at record 297. Lengths 1,495 through 1,498 keep the
opcode and zero to three bytes of its operand. Each must give
`malformed image`, even when the missing bytes would all be zero.

Three lines distinguish entries in the [record table](../../../../coda/lift/room.lyr).
In `call_to_height` the sweep of `count` in [turns](programs/turns.lyr)
has marked record 291 with a stack height before the call at 254 looks for
a function there. In `call_to_loop` the call targets record 265, where
the jump back to 266 has left its mark. Only 264 starts `count`.
In `branch_to_head` the jump at 292 in [arms](programs/arms.lyr)
targets record 246. The first function and the first join both have number
zero. Reading one as the other would accept the jump.

Three more edits to [arms](programs/arms.lyr) try to read the second
slot of `pick`, at offset 36. In `slot_previous_frame` the read at 273
comes before a store in this function, though `main` used the slot.
In `slot_gap` the store at 286 goes to the last slot at offset 280,
leaving the second one empty at 288. In `slot_join_gap` only the arm
with `half` writes the second slot. The joined value goes to the third
one, so the read at 298 must fail even after the prefix grows again.

In `slot_store_join`, exchanging the two copies of `half` at 291 leaves
two words for the store at 296. The other way supplies 3 and 36. The
offset now comes from a block input. In `slot_load_join` the product
at 291 meets the offset 36 at the read at 298. Both calls must refuse
the input even though the preceding literal names a valid slot.
In `slot_store_odd` the offset is always 33. Blame the store at 296,
one record after the literal.

In `turns` the test at 280 leaves one word. In `empty_unless` the drop
at 281 takes it, so a second test at 282 has no condition. In `short_call`
the call at 281 needs two words even while the result of `count` is
unknown. In both cases a halt on the other path at 291 makes it clear
whether the sweep caught the missing inputs at the first opportunity.
In `short_known_call` the same call at 253 has only the character from
252, and the result count is already known. The error must come before
the halt at 254.

Two cuts of [byte_keys](programs/byte_keys.lyr) end the first function
at 309 and start a second one at 310. Its 204 literals at 312 through
515 are its results. Four calls in the first function leave 816 words.
In `full_literal`, three more words and a fifth call at 257 bring the
height to 1,023. The literal at 258 exceeds the limit. In `full_call`
four more words precede the fifth call, so the call itself at 258
would leave 1,024 words.

In [waiting](programs/waiting.lyr), `shared` waits for `step`, which waits
for `letter`. When `shared` can return, `middle` and `left` still have their
turn. The next sweep visits `right`. The edits in `earlier_path` put halts
after calls in both `middle` and `right`. The one at 340 must be found first.
In `later_path` only 366 is a halt. Without the edits, `letter` wraps at 26,
`step` and `shared` each add one to their input and the six writes give ABCDEF.

In [byte_keys](programs/byte_keys.lyr) the first number is at 250.
Ending the image with a return at 504, 505 or 506 leaves 254, 255 or
256 words. The first two counts would collide with the two reserved
[result bytes](../../../../coda/lift/functions.lyr). The third would
overflow the byte. Each cut keeps the header and the complete return.

A line of [pages.txt](pages.txt) puts a request and a line feed before the image. A
number of pages that the [lifter](../../../../coda/lift/README.md) takes gives the module
of the request without it, but for its `memory`, and the verifier accepts it. Any other
request is refused:

```text
pages_free | turns | FP4096 | 4096
```

The suite also lifts [octets.lyr](../../files/octets.lyr), which reads its input in several ways.
Its module asks for each byte, and with an `R` in the request it has the `read` that reads
ahead.

[processes.txt](processes.txt) checks a 16 MiB filter without a table and the
same image with one, and one of 1 GiB. All must lift and verify before and after
optimization. The evaluator stores the first 208 pages, and none touches more.
Without a table the first call of a process traps. Other rows give [asks.lyr](programs/asks.lyr)
a table of imports.
Two of its functions become [imports](../../../../coda/lift/README.md#processes) this way:
one writes bytes to a stream, the other ends the program. No interpreter of B0 can run that
image, since the bodies come from a linker. So the line states what the module does, and
it has to do the same after all passes. [times.lyr](programs/times.lyr) calls the clock
that way, which its module imports, so the interpreter says that it cannot run it. The
[programs of a user](../../program/README.md) run natively, and one of them asks for the
time.

A line of [changed.txt](changed.txt) has such changes, too, but the image still
runs. The parts behind them are the input, the output and the end. A branch enters
the sum of [entered.lyr](programs/entered.lyr) there, so it must not become an `and`.

A line of [pieces.txt](pieces.txt) ends with the place of the [first
allocation](../../../../coda/lift/piece.lyr) in the module behind an `E`, or with a `-` if that
module is the same as without it. The interpreter of B0 runs the image, and the module has to do
the same. In [pieces.lyr](programs/pieces.lyr) record 250 is the size of that allocation. The
program has 983,040 bytes for all of them, so behind 100 bytes a second one of 982,940 fits and
one of 982,941 traps, wherever the first one is:

```text
piece_last_byte | pieces | - | dc | ABC | return | 1048476
piece_odd | pieces | record 250 1 98 | fa | ABC | return | -
```

The replay extends the 370 records of [pieces.lyr](programs/pieces.lyr) to
225,146. It appends six copies of records 246 through 369, each with 18,659
extra copies of the push and drop at 257 and 258 just before record 250.
One last unaltered copy starts at record 225,022. The entries for
records 225,020, 225,022 and 225,024 used to overlap the three fields of
the first allocation. Input `ec` asks for one byte too many. The image and
both modules must trap without writing a byte.
With `E` the first allocation still starts at 1048476.

In `saved_word`, [turns](programs/turns.lyr) leaves two copies of 20 on
the stack. It stores the input `U` (85) at offset 36 and reads it back.
The exchange at 257 puts 20 on top of 85, so the subtraction gives
65 (`A`). The write takes it, leaving the first 20 for the return.
The jump at 260 carries that word to the end of the frame.

In `saved_call`, the call to `count` at 254 takes `U` and zero from
above two copies of 17. Since `U` is uppercase, the result is 48.
The addition at 259 takes it and one copy of 17 to give 65. The other
copy must still be there after the write.

If C0 gives [turns.lyr](programs/turns.lyr), [arms.lyr](programs/arms.lyr),
[entered.lyr](programs/entered.lyr), [asks.lyr](programs/asks.lyr) or
[pieces.lyr](programs/pieces.lyr) other records, the places in these tables have to
follow.
