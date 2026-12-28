# Suite of the lifter

[replay.lyr](replay.lyr) runs programs of C0 twice, as B0 images and as the
modules that the [lifter](../../../../coda/lift/README.md) makes of them.
[machine.lyr](machine.lyr) runs an image. It is an interpreter of B0 that shares
no code with Coda and counts the records. The module runs in the interpreter of
Coda, as it is and after all passes.

The two runs have to agree in the output and in the end. If the program halts
they also spend the same units, and with fewer units both run out. The head of
[replay.lyr](replay.lyr) says what holds for the other ends.

The suite also asks for each of these modules in Wire v2, with and without a budget, with
the pages of a request and with the imports of a process. Four programs of
[suite 71](../../files) show every import, and
[streams.lyr](../../darwin/streams.lyr), [opened.lyr](../../darwin/opened.lyr),
[looks.lyr](../../darwin/looks.lyr), [only.lyr](../../darwin/only.lyr) and the programs of
[alone](../../darwin/alone) those for macOS. The bytes have to be those that
[`convert`](../../../../coda/graph/wire.md#the-way-back) makes of the JSON. A refusal has
to be the same in both formats, with no part of a module before it in Wire v2.

## Tables

A line of [runs.txt](runs.txt) names a program of [programs](programs), its
budget with the input and the output, and its end:

```text
numbers_zero | numbers | 1000000 < 5 0 > 5,5,0,0,0,1, | trap
```

No line states how many units a program spends, because that changes with C0.

[byte_keys.lyr](programs/byte_keys.lyr) puts all 256 octets in alternating
order from the two ends, then four pairs that sum to zero modulo 2^32.
The total is 32640, which leaves 1 modulo 127, so it writes ASCII 65.
The larger words exercise all four bytes of the
[constant keys](../../../../coda/lift/wire_tables.lyr).
Compare the binary module with conversion from JSON to catch an ordering
error even when the sum stays the same.

[collisions.lyr](programs/collisions.lyr) adds the same four words twice.
Their zigzag keys times 2654435761 modulo 2^32 are `0xfffe0002`,
`0xfffe4002`, `0xfffe8002` and `0xfffec002`. Each starts in slot 32767
with increment 5, so the [search](../../../../coda/lift/wire.lyr) wraps
to 0 and continues at 5 and 30. The reverse order finds the same rows.
The sum modulo 2^32 is 3234527880, which leaves 12 modulo 26 and gives
ASCII 77. Conversion from JSON checks the rows even if the sum agrees.

[joined.lyr](programs/joined.lyr) has two sums that become an `and`,
[multiplied.lyr](programs/multiplied.lyr) one product that becomes a `mul` of 64 bits, and
[powers.lyr](programs/powers.lyr) one power of two that becomes a `shl`. All have others
beside it in which one number, one name or the order differs. The suite counts the
instructions, since a program does the same without. [copied.lyr](programs/copied.lyr) has
two loops that become a `copy` in a module without a budget, and others that do not. Its
lines copy apart, over each other in both directions, up to the end and past it.
[copied_back.lyr](programs/copied_back.lyr) does the same from the last byte to the first.
Its lines come from a model in Python.
[halves.lyr](programs/halves.lyr) has the twelve functions of 64 bits in halves that
become one instruction each in such a module, and twelve that do not. The suite counts
the instructions that split a number of 64 bits and those that join one. The lines of
`runs.txt` have a carry and none, counts from 0 to 72, and places up to the end of the
value and past it. [quotients.lyr](programs/quotients.lyr) has the division, for which the
lifter has to know a function through all that it calls. The last of seven functions
differs in one number for the second quotient, so that one stays as it is.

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
that it reads. The tool runs in the interpreter of Coda for that.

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

A line of [pages.txt](pages.txt) puts a request in front of the image of a program. A
number of pages that the [lifter](../../../../coda/lift/README.md) takes gives the module
of the request without it, but for its `memory`, and the verifier accepts it. Any other
request is refused:

```text
pages_free | turns | FP4096 | 4096
```

A line of [processes.txt](processes.txt) gives [asks.lyr](programs/asks.lyr) such a table.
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

If C0 gives [turns.lyr](programs/turns.lyr), [arms.lyr](programs/arms.lyr),
[entered.lyr](programs/entered.lyr) or [asks.lyr](programs/asks.lyr) other records, the
places in these three tables have to follow.
