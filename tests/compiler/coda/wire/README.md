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
| [numbers.txt](numbers.txt) | `KIND \| BYTES \| ANSWER` | Integers of up to 32 bits (`u`), signed (`s`) and of up to 64 bits (`w`) as two halves |
| [graphs.txt](graphs.txt) | `NAME \| MODULE \| EDITS \| BYTES \| ANSWER` | What `verify` says: `valid`, which is silence, or the whole refusal |
| [runs.txt](runs.txt) | `NAME \| MODULE \| EDITS \| REQUEST \| ANSWER` | What `evaluate` says, with a request as in [runs.txt](../graph/README.md#runs) of suite 51 |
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

[places.lyr](places.lyr) has no table. It says how each
[place of a table](../../../../coda/graph/wire.md#places-in-a-boot) in coda/graph follows
from the ones in front of it, and prints the name of a literal that is wrong with the number
that it should have and the one that it has.

In a dump a constant is its type and its two halves. A function has the eight fields of its
row in the directory. The tables of constants do not outlive the names of values.

The cases `cw01` to `cw25` are those of the vectors, and `02 00` in numbers.txt is CW05. Only
`verify` and `evaluate` have the [trees](../../../../coda/graph/roots.md) of CW02 so
far. The lines behind `cw14` hold each rule for them. The other cases about one rule differ
from a valid module only in what breaks it.

Last, two modules of [limits.lyr](../graph/limits.lyr) are at the
[limit of coda_dis](../../../../coda/graph/dis.md#the-limit): the text of one has to be
whole, and the other gets `unsupported size` alone. So does an example behind
16 MiB of spaces.

## The way back

Suite 86 runs [written.lyr](written.lyr), which takes modules from Wire v1 to Wire v2 and
back with `convert`. The way ends in the same bytes unless the text has something that Wire
v2 [cannot say](../../../../coda/graph/wire.md#the-way-back), and then a line says what.

| Table | A line | What it states |
| --- | --- | --- |
| [written.txt](written.txt) | `NAME \| RESULT` | What comes back for a module of the graph suites or an example. The head of written.lyr has the results |
| [kept.txt](kept.txt) | `NAME \| MODULE \| EDITS \| WITHOUT` | A module of builder.lyr that comes back from Wire v1 with the same bytes. WITHOUT is `-` or more edits, which take out what the graph does not keep |
| [most.txt](most.txt) | `NAME \| WRITER \| REQUEST \| RESULT` | A module at a limit: `back`, `twice` for one that `optimize` does not take yet, or the refusal of `convert`. WRITER is [limits.lyr](../graph/limits.lyr) or [literals.lyr](literals.lyr) |

A new module without a line in written.txt fails the suite, and so does a line with a weaker
result than the one that holds. Most lines are `moved`: a literal of the text has several
uses, none, or stands further up. [moved.lyr](moved.lyr) puts the literals in front of their
uses in the text alone, without the graph, and the result has to be the same bytes. Two
lines have an order of blocks for each function too, since a pass puts new blocks behind
the others there, also those that dominate them.

For each module of written.txt the bytes of Wire v2 also have to be valid, the same after
one more round and after `write`, and all passes and `narrow` have to make the same module
from both formats. `convert` writes the bytes of cw01.hex from the text of that module.

The result `coda` stands for a module that is a text of Wire v2, NAME.coda. Suite 86 assembles
it and holds the Wire v1 of it to the same.

The runs of the graph suites give the same answers from Wire v2, but for two kinds that the
suite leaves out. A `const` is a step in Wire v1 only, so answers about the budget differ.
`thread_send_store` is a race, and its threads take other turns with fewer steps.

Then two writers with a mistake have to be noticed: one that keeps the blocks in the order
of the graph, and one that does not sort the constants. At last `optimize` folds a module
that then has too many constants while passes are left. The refusal stands alone, without
the request for these passes.

## The text

Suite 2 runs [assembled.lyr](assembled.lyr). It gives [`coda_asm`](../../../../coda/graph/asm.md)
each file of [text](text/) that a line of text.txt names. The result has to be the bytes of
the module of that line, from builder.lyr or `convert`, and `coda_dis` has to print the file
from them again. The text of CW01 has to give the bytes of cw01.hex.

The valid modules of [suite 82](../ownership/README.md) are texts too, and so are those of the
graph suites with the result `coda` in written.txt. `coda_dis` has to print each one again, from the bytes of `coda_asm` and from the Wire v1 that `convert` makes of
them, and that has to give the same bytes on its way back. Print a new one with `coda_dis`.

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
