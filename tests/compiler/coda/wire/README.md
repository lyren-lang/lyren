# Frames and tables of Wire v2

[Suites of Coda](../README.md) · [Reader and writer](../../../../coda/graph/wire.md)

Suite 85 runs [replay.lyr](replay.lyr). [builder.lyr](builder.lyr) writes a module from a
text with the content of each section, and makes the frames and the directory on its own. It
shares no code with the reader, and it has to write the bytes of the
[vector CW01](../../../../coda/.x/tests/wire-v2.md#cw01-return-a-constant), which are in
[cw01.hex](cw01.hex). [frames.lyr](frames.lyr) reads the module. The tables from
graphs.txt on give modules to the tools themselves.

| Table | A line | What it states |
| --- | --- | --- |
| [cases.txt](cases.txt) | `NAME \| MODULE \| EDITS \| BYTES \| ANSWER` | `framed`, which is silence, or the whole refusal |
| [dumps.txt](dumps.txt) | The same | What the tables have, with `; ` between the lines |
| [owned.txt](owned.txt) | `NAME \| MODULE \| EDITS \| BYTES \| VERDICT \| ANSWER` | For a module with [owned memory](../../../../coda/graph/wire.md#owned-memory) what `verify` says, and the cells of the imports, of the functions and of each type with a record. MODULE can be a `.json` file of [text](text/) |
| [numbers.txt](numbers.txt) | `KIND \| BYTES \| ANSWER` | Integers of up to 32 bits (`u`, or `t` with a copy of the bytes), signed (`s`) and of up to 64 bits (`w`) as two halves |
| [graphs.txt](graphs.txt) | `NAME \| MODULE \| EDITS \| BYTES \| ANSWER` | What `verify` says: `valid`, which is silence, or the whole refusal |
| [runs.txt](runs.txt) | `NAME \| MODULE \| EDITS \| REQUEST \| ANSWER` | What `evaluate` says, with a request as in [runs.txt](../graph/runs.md) of suite 51 |
| [unchecked.txt](unchecked.txt) | `NAME \| REQUEST \| ANSWER` | What `evaluate` without the rules of ownership says about the module of that line in graphs.txt. It has to notice by itself what would [reach memory that is gone](../../../../coda/graph/roots.md#in-the-interpreter) |
| [prints.txt](prints.txt) | `NAME \| MODULE \| EDITS \| BYTES \| TEXT \| TOOLS` | The module in Wire v1 as `convert` prints it, with `; ` between the lines. Each of the tools has to make the same from both formats |
| [waits_runs.txt](waits_runs.txt) | `NAME \| REQUEST \| ANSWER` | What `evaluate` says about [waits.txt](waits.txt), whose text is [waits.coda](text/waits.coda), as it is and behind all passes. Its threads [sleep and wake](../../../../coda/graph/threads.md#sleep) each other |
| [text.txt](text.txt) | `NAME \| MODULE \| EDITS \| BYTES \| REQUEST \| ANSWER` | What [coda_dis](../../../../coda/graph/dis.md) prints. REQUEST is `-` or `ascii`. ANSWER is a refusal, or `text` for the file `text/NAME.coda` |

- MODULE is a text here without its extension. The head of builder.lyr has its words. In
  text.txt and owned.txt a name with `.` is a file of [text](text/), a module of Wire v1.
- EDITS is `-` or `OLD => NEW; OLD => NEW`, which replaces the first OLD each time before
  the module is built. So the lengths and the directory fit the change.
- BYTES is `-`, `OFFSET BYTE` for one byte that changes afterwards, or `cut OFFSET`. The
  offset is decimal and the byte has two digits.

In [cw01.hex](cw01.hex) the string count takes bytes 20 through 23.
[Four cuts](cases.txt) give D1 at the first missing byte. A three-byte
frame must also give D1 at 23 even with the next section right there.
In [numbers.txt](numbers.txt) the bytes `02 02` give 128. Behind them
`fe 01` would give 127 in two bytes, so D3 points back to byte 2.
With `t`, [frames.lyr](frames.lyr) prints the retained bytes as decimal
numbers. The final four bytes of `10 00 00 00 02` form a word that has
to be in the copy too.

[places.lyr](places.lyr) has no table. It says how each
[place of a table](../../../../coda/graph/wire.md#places-in-a-boot) in coda/graph follows
from the ones in front of it, and prints the name of a literal that is wrong with the number
that it should have and the one that it has. It also looks whether the messages of
[several processes](../../../../coda/graph/crew.md) have room for all functions.

In a dump a constant is its type and its two halves. A function has the eight fields of its
row in the directory. The tables of constants do not outlive the names of values.

[wrapped.txt](wrapped.txt) spends 65,539 units. The two 16-bit cells
for that amount hold 3 then 1. The low word of the 64-bit constant
is 7. The graph defines that constant at 0, its wrapped value at 1
and 42 at 2. The subtraction at 3 takes 2 then 1, so it returns 35.
In the module the subtraction is instruction 2. Its last operand is
at byte 115. The edits in [graphs.txt](graphs.txt) distinguish a
missing value at the instruction from a malformed number at that byte.
The three-result version returns the difference, another literal 42
and the wrapped value. That literal leaves the last operand counting
back one in the module, even though it adds a value to the graph.

The cases `cw01` to `cw25` are those of the vectors, and `02 00` in numbers.txt is CW05. The
lines behind `cw14` hold each rule for [trees](../../../../coda/graph/roots.md). The other
cases about one rule differ from a valid module only in what breaks it.

Last, two modules of [limits.lyr](../graph/limits.lyr) are at the
[limit of coda_dis](../../../../coda/graph/dis.md#the-limit): the text of one has to be
whole, and the other gets `unsupported size` alone. So does an example behind
16 MiB of spaces.

## The way back

Suite 86 runs [written.lyr](written.lyr). It finds each text of the
[graph suites](../graph/README.md) and of the [examples](../../../../coda/examples/README.md)
by itself. `coda_dis` has to print the same bytes for what `coda_asm` makes of the text.
This module goes to Wire v1 and back with `convert`. The files that are still in Wire v1
start there, and a line says what comes back.

| Table | A line | What it states |
| --- | --- | --- |
| [written.txt](written.txt) | `NAME \| RESULT` | What comes back for an example in Wire v1: its bytes, or `moved` |
| [kept.txt](kept.txt) | `NAME \| MODULE \| EDITS \| WITHOUT` | A module of builder.lyr that comes back from Wire v1 with the same bytes. WITHOUT is `-` or more edits, which take out what the graph does not keep |
| [most.txt](most.txt) | `NAME \| WRITER \| REQUEST \| RESULT` | A module at a limit: `back`, `twice` for one that `optimize` does not take yet, or the refusal of `convert`. WRITER is [limits.lyr](../graph/limits.lyr) or [literals.lyr](literals.lyr) |

[sink.lyr](sink.lyr) starts each write of [sink.txt](sink.txt) just before
the end of the [store](../../../../coda/graph/wire_sink.lyr). A line gives
the space left in bytes, zero and a number or an opcode and two operand
numbers, then a bar and the expected hex bytes or `unsupported size`.
Each width has a case that fits and one short by a byte. A byte in front
of the write has to keep its value.

A new example in Wire v1 without a line in written.txt fails the suite, and so does a line
with a weaker result than the one that holds. In `crew` a literal has several uses.
[moved.lyr](moved.lyr) puts the literals in front of their uses in the text alone, without
the graph, and the result has to be the same bytes.

In [moved_room](../graph/modules/moved_room.coda) the graph has 59 cells.
The suite gives the optimizer room for 64 and resumes `move` after `prior`.
Each tail call can turn into an addition and a return, costing two more
cells. On the way back each sum needs a [second copy of its
literal](../../../../coda/graph/tails.md#repeated-literals), three more cells.
The same optimizer must read the answer and see exactly 64 cells. Moving
both calls takes 69 and moving neither leaves 59.

The graph does not ask for a block to stand behind those that dominate it, but the format
does. A text has them in order, so only the passes leave work for the
[writer](../../../../coda/graph/wire_layout.lyr), which moves such blocks and numbers the
values again. [passes.txt](../graph/passes.txt) compares each result with a file: `hoist` for
[byte_sum](../graph/modules/byte_sum.coda), `abreast`, `across` and `ahead` for the modules
of these names, `assured` for [fitting](../graph/modules/fitting.coda) and `seek` for
[sought](../graph/modules/sought.coda). In the last two a block takes two others with it.

In [cycle_flags](../graph/modules/cycle_flags.coda) `wide` keeps its
processor requirement and has a loop and a call, so its flags are
32 + 64 + 128. In `main` a call and a loop give 64 + 128. In `keep`
nothing reaches the loop, so its flags are zero. The assembler and the
writer both have to find these. The runs start the sum at 1 and
add the numbers down to zero. [most.txt](most.txt) checks a block
of 65,535 charges and the refusal of the next charge.

In [function_places](../graph/modules/function_places.coda) an import
takes number 0. The [index](../../../../coda/graph/starts.lyr) starts
at `main`, which calls function 3 before 2. The two cases of the switch
each pass one value, the default passes two. The next block starts
right after that pair and has only a return. [most.txt](most.txt) fills all 4,096 rows of the index
and checks the refusal of one more function.

For each of these modules the bytes of Wire v2 also have to be valid, the same after
one more round and after `write`, and all passes and `narrow` have to make the same module
from both formats. `convert` writes the bytes of cw01.hex from the text of that module.

[mixed_order.txt](mixed_order.txt) returns nine different words. Their rows
in the constant table are 0 through 8 for 0, −1, 1, −2, 2, −3, 3, −4 and 4.
The operands name rows 7, 5, 3 then 6, 8 then 2, 4 then 1, 0. The
[writer](../../../../coda/graph/wire_order.lyr) has four runs to merge.
Three edits in [kept.txt](kept.txt) leave a single row at the end.
It stays there, goes between rows 6 and 8 after four decreasing pairs,
or goes to the front. Missing the fifth run would leave 8 before 7
in the middle case. The request `r65536` in
[most.txt](most.txt) puts zero last in a full table. The other 65,535
row numbers all have to fit in the space for a merge.

Then two writers with a mistake have to be noticed after `write hoist`: one that keeps the
blocks in the order of the graph, and one that does not sort the constants. At last
`optimize` folds a module that then has too many constants while passes are left. The
refusal stands alone, without the request for these passes.

## The text

Suite 2 runs [assembled.lyr](assembled.lyr). It gives [`coda_asm`](../../../../coda/graph/asm.md)
each file of [text](text/) that a line of text.txt names. The result has to be the bytes of
the module of that line, from builder.lyr or `convert`, and `coda_dis` has to print the file
from them again. The text of CW01 has to give the bytes of cw01.hex. The lines of
assembled.txt from `shape_spaces` on are about [trees](../../../../coda/graph/roots.md#in-the-text).

The valid modules of [suite 82](../ownership/README.md) are texts too. `coda_dis` has to print each one again,
from the bytes of `coda_asm` and from the Wire v1 that `convert` makes of them, and that
has to give the same bytes on its way back. Print a new one with `coda_dis`.

A line of [assembled.txt](assembled.txt) is `NAME | TEXT | EDITS | ANSWER`:

- TEXT is a file of text/ without its extension, and EDITS is as above. `~` and two digits
  stand for a byte that a table cannot hold or a reader cannot see, as in `~0a` for the end
  of a line or `~7c` for the bar.
- `back` means that `coda_dis` prints the edited text again, and `as NAME` that the bytes are
  those of another file.
- Anything else is the whole refusal, and nothing may stand beside it.

At the end stand names of 1,024 and 1,025 bytes, a text of 10 MiB and one with a byte more,
4,097 names of functions, names that all want the same slot of a table, 2,500 imports with
10,000 grants, and a function with a state, 2,500 blocks and 2,800 sums. That one fills the
tables of the rules of ownership, and `coda_dis` has to print each name in ASCII behind them.
