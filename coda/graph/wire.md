# Wire v2 in the graph

[Wire v1](README.md) · [Binary format](../.x/spec/wire-v2-binary.md) ·
[Records](../.x/spec/wire-v2-records.md) · [Suites 85 and 86](../../tests/compiler/coda/wire/README.md)

Every tool that takes a module of [Wire v1](README.md) also takes a `.cw` module in the
same place of its input. [reader.lyr](reader.lyr) looks at the first byte: 0x43 begins a
module of Wire v2. These files then write the cells that a text of Wire v1 would give, and
[check.lyr](check.lyr) decides about both. `optimize` and `narrow` answer in the format of
their input, and `convert` [translates](#the-way-back) from one to the other.
[`coda_dis`](dis.md) prints a module of either format as the text of Wire v2, and
[`coda_asm`](asm.md) makes a `.cw` module of that.

Reader and writer take F0, F1, P2, M2, the flat atomic forms, `spawn` with `join`, and F5.
The reader also takes [F2](#owned-memory), but only `verify` goes on with it.

| File | Contents |
| --- | --- |
| [wire_reader.lyr](wire_reader.lyr) | The header, the order of reading, the directory and the profiles |
| [wire.lyr](wire.lyr) | Bytes, integers and refusals |
| [wire_frames.lyr](wire_frames.lyr) | Sections and the frames inside of them |
| [wire_strings.lyr](wire_strings.lyr) | Strings, the names of functions, and which strings are in use |
| [wire_types.lyr](wire_types.lyr) | Signatures and the other entries of the types, and their numbers in the graph |
| [wire_owned.lyr](wire_owned.lyr) | Alignments, owners and grants in the types and in the inputs of blocks |
| [wire_objects.lyr](wire_objects.lyr) | Instructions and endings for owned memory |
| [wire_constants.lyr](wire_constants.lyr) | Constants by their number |
| [wire_imports.lyr](wire_imports.lyr) | Imports, with the rules of [boundary.lyr](boundary.lyr) |
| [wire_functions.lyr](wire_functions.lyr) | Signatures and exports of functions |
| [wire_data.lyr](wire_data.lyr) | Start data |
| [wire_blocks.lyr](wire_blocks.lyr) | The numbers in front of a body, its blocks and their endings |
| [wire_code.lyr](wire_code.lyr) | Instructions |
| [wire_calls.lyr](wire_calls.lyr) | Calls, references and threads |
| [wire_lanes.lyr](wire_lanes.lyr) | Operations on [vectors](vectors.md), and `feature` |
| [wire_cells.lyr](wire_cells.lyr) | Operands and results, and the literals for constants |
| [wire_numbers.lyr](wire_numbers.lyr) | The byte of each operation on vectors and the names of [features](features.md), which the writer and the tools for the text use too |
| [wire_flags.lyr](wire_flags.lyr) | What the flags of a function have to say |
| [wire_names.lyr](wire_names.lyr) | The optional names of values and blocks |
| [wire_places.lyr](wire_places.lyr) | Where the tables of the reader stand |

These files write a module, and use the numbers and orders of the reader:

| File | Contents |
| --- | --- |
| [format.lyr](format.lyr) | The format that a graph came in |
| [wire_writer.lyr](wire_writer.lyr) | The order of writing, the header and the directory |
| [wire_gather.lyr](wire_gather.lyr) | What a module uses: its strings, types, constants, profiles and flags |
| [wire_layout.lyr](wire_layout.lyr) | The order of the blocks and the numbers of the values |
| [wire_bodies.lyr](wire_bodies.lyr) | Blocks, instructions and endings |
| [wire_foreign.lyr](wire_foreign.lyr) | Imports |
| [wire_pool.lyr](wire_pool.lyr), [wire_entries.lyr](wire_entries.lyr), [wire_literals.lyr](wire_literals.lyr) | The strings, types and constants without a second one of each |
| [wire_order.lyr](wire_order.lyr) | A sort in place, and which entry comes first |
| [wire_sink.lyr](wire_sink.lyr) | Bytes, integers and frames of sections |
| [wire_space.lyr](wire_space.lyr) | Where the tables of the writer stand |

`wire_reader.module` reads a module that has the input for itself. `wire_reader.program`
takes the first byte, which a tool has read to tell the format, and leaves the byte behind
the module as the next one of the input.

The tables take the second space for code and what each tool needs alone. Tools count on
zeros there, so reader.lyr wipes them once the module is read. It wipes each table as far
as the reader has written, since wiping all of their 2.7 MB took most of the time of a
small module. Whoever calls wire_reader.lyr without reader.lyr still finds them.

The [suites of Coda](../../tests/compiler/coda/README.md#both-formats) give each tool their
modules in both formats and list every case where the answers differ.

### Places in a boot

The places of the tables are literals. C0 copies a literal to each use, and makes a
function of every other value at the top level: `tape := limit + 4` calls `limit`, and the
last of forty tables goes through all of them each time that something reads it. A pass of
Coda turns that into a constant. But the first `optimize` of a
[boot](../arch/x64/README.md#the-tools-of-a-boot) comes from a lowerer without passes, and
there this was half of the work on a `.cw` module.

[places.lyr](../../tests/compiler/coda/wire/places.lyr) of suite 85 has the derivations. If
you change or add a table, change its line there, and the suite prints the literal behind it
that has to move, too. A name that shares its place with another one on purpose stays a
reference, as `limit := places.other_code`, since
[suite 72](../../tests/compiler/places/README.md#tables) asks for that.

For the same reason a small function names its inputs first, in their order and once each,
as in `n * 16 + places.blocks`. C0 copies that one, too.

## The graph of a module

`places.is_second` marks a graph from Wire v2. A pass keeps the mark.

- An operand can be a constant there, while the graph has the operation `const`. Each such
  operand gets a literal of its own in front of the instruction or ending that takes it.
- The literals take room in the graph like other instructions, so they count for the limits
  of a tool. They cost no fuel and no turn of a thread, and no refusal counts them: the
  index in `G2@main.0.1` is that of the module.
- Name n of the graph is function n of the module, with the imports first. A text numbers a
  name where it stands first. So a lowerer that goes by these numbers can order code in
  another way, such as the far jumps of an island of riscv64.
- A type stands once in the module, so `verify` takes signatures whose text in Wire v1 would
  be far too long. `signatures.find_weights` finds how long. A tool that prints Wire v1 asks
  for it before it counts its work, and then says `unsupported size`.
- Wire v2 calls a feature by the name of the processor in Lyren, `x64.avx2`. In the graph and
  in Wire v1 the same one is `x86_64.avx2`.
- The names of values and blocks have no place in the graph. The reader checks them and
  leaves them out, so [a printer](dis.md) has to keep them itself.
- A block has to stand behind those that dominate it. The first check of a function refuses
  another order with `G1` at the first instruction of the block. A pass can still leave its
  blocks in any order.

### Constants in WebAssembly

The compilers for WebAssembly write a literal where an operand takes it. If that needs more
bytes than a local, all literals of a function with the same type and bits share one, which
gets its value at the start of the function. [locals.lyr](locals.lyr) counts the uses of a
constant and not its literals. So a module takes the same number of bytes from both formats.
Most have the same bytes, too. Only the numbers of locals differ if the writer has put the
blocks in [another order](#the-way-back).

## The way back

```sh
lyr build //coda/graph:convert --profile release
P=.work/release/coda+graph
"$P/convert" < coda/examples/sum.json > sum.cw
"$P/convert" < sum.cw
```

`convert` verifies the module, so a refusal is the same line as that of `verify`. A module
has one form in Wire v2. What comes from there comes back from Wire v1 with the same bytes,
but for the optional names, which the graph [does not keep](#the-graph-of-a-module). The
text of Wire v1 comes back with the same bytes too if it has the layout of the printer and
these two hold:

- Each literal has one use and stands right in front of it, in the order of the operands.
  Wire v2 has no instruction for a literal, only operands. So one that nothing uses is not
  in the module, one with three uses comes back three times, and one that stands further up
  comes back at its use. Results, effects and traps are the same, but a run in Wire v2 has
  fewer steps, since `const` is one in Wire v1.
- No block stands in front of one that dominates it. Wire v1 allows it if no operand asks
  for the other order. The writer takes the blocks in their order and puts those that
  dominate one, and have no place yet, right in front of it.

[written.txt](../../tests/compiler/coda/wire/written.txt) says for each module of the
repository which of these holds.

The writer uses the graph up: it leaves the number of each literal in its cells. It has read
the whole graph before the first byte goes out, so an answer from below stands alone. It
does not verify. A tool calls it with a graph that check.lyr has accepted.

A module can be too large for its own reader. Each constant that an operand names becomes
an instruction of the graph there, and 16,384 values are the most for a function. A pass
shares literals and joins functions, so its new code can fit the graph and not the reader.
`optimize` asks [written.lyr](written.lyr) about it, and such a function keeps the code that
it had. Else the request for the passes that are left would be refused.

## Answers

A refusal is one line such as `D3@19`, with status 1. The number is the offset of the field
that is wrong, or of the byte that is missing. What a module means is refused as in Wire v1,
with a line such as `G1@main.0.0`. The format has the
[codes](../.x/spec/wire-v2-binary.md#10-limits-refusals-fuel-and-pass-obligations). It does
not give a code to each fault, so the reader takes these:

| Fault | Code |
| --- | --- |
| A type that breaks a rule for [owned memory](#owned-memory) | D8 at the field |
| A count of 0 for pages, room or blocks, as well as one above its limit | D7 |
| `cfg_flags` of 0 or with a reserved bit | D4 |
| A string, a type or a flag of `FUNC_SIGS` that is not there or has the wrong kind | D8 |
| Two functions with one name | D8 |
| No export, an export of an import or of no function, or a second one of a function | D10 |
| A body that is longer than what is left of its section | D1 at its length |
| A directory whose section has another length than its counts need | D9 at that length |
| A body with another number of values or instructions than it says | D9 at that number |
| A function or a constant in a body that is not there | D8 |
| A parameter, a type, a width, an order or an operation with an unknown byte | D6 |
| A shape that an operation on vectors does not have, a lane or a byte of a shuffle that no vector has | D6 |
| Needs without a feature, or not in ascending order, and a feature whose name has not the form `x64.avx2` | D8 |
| A switch without a key or with a flag | D5 |
| No segment of start data, or names without a string | D4 |
| Segments that are empty, overlap, have the wrong order or leave the memory | D8 |
| More start data than the limit | D7 |
| Start data without a memory | `G7@data` |
| An import whose origin, lengths, types or choice break its rules | D10 |
| A name that is twice in a list, has no place in the function or is no identifier | D8 |
| A string, a type or a constant that nothing uses | D8 at the entry |
| Flags of a function that are wrong | `G15@functions.NAME` |

The last two only show with the whole module, so they come behind every fault of the frames.
They also wait if an operand names no value, as in vector CW10. The fault is then `G1`,
while the constant that the operand should have named has no use.

These lines are no verdict about a module:

| Answer | Reason |
| --- | --- |
| `unsupported profile` | The header claims F3 with owned memory or F4, or the module has a part of these, or `wait` or `wake`. Also a module with F2 in which the reader has found no fault, for each tool but [`verify`](owned.md) |
| `unsupported feature` | A feature with a right name that the graph does not have |
| `unsupported export` | An export for C. The graph has no such form |
| `unsupported import` | A service for the environment, or a name for WebAssembly with other characters than those of Wire v1 |
| `unsupported names` | A letter outside of ASCII in a name of a value or block. The tools have no tables of Unicode |
| `unsupported size` | More than 65,536 strings, constants of more than 512 KiB, 4,096 functions with the imports, signatures nested deeper than 16, or 128 KiB for their lists. Outcomes of more than about 3.8 KB. A function that is too large for Wire v1, a number of 2^31 or more in `spend`, `enter`, `leave` or a system call, and more than 4 MiB of names |

The writer has one of them. `unsupported size` stands for more than 65,536 constants, 2,048
signatures or 1 MiB of strings, for signatures nested deeper than 16 with that of the
function itself, and for bodies that take more room than [wire_space.lyr](wire_space.lyr)
has.

The bits of the header have to be exact: each profile that the module needs and no other.

## Owned memory

The reader takes [F2](../.x/spec/types.md#31-grants-in-a-type), also in
[imports](imports.md#owned-memory). It checks the tables, the bodies, the profiles and the
flags, and writes the same cells as for the [text of Wire v1](owned.md). `verify` then checks the rules of the graph and those of
ownership. Every other tool ends with `unsupported profile` once the reader has found no
fault. [owned_types.lyr](owned_types.lyr) has the form of the types and
[owned_code.lyr](owned_code.lyr) that of the instructions and endings. The types stand at
the end of the room for code, and `unsupported size` says that the code has reached them.

The [records](../.x/spec/wire-v2-records.md#types-and-grants) say what an entry is. For
what they leave open the reader takes the rules of the
[standalone verifier](../ownership/README.md) where that has one:

| Rule | Reason |
| --- | --- |
| An input of the function has a place in results alone, and a value of a function in no entry | The same there |
| An amount is at most 2147483647, and a scale is at least 1 | The same there |
| `own` and `state` without their parts stand in no entry | Only the inputs of a block [can leave them out](../.x/spec/types.md#31-grants-in-a-type) |
| An input of a block that spells out an owner or a state names a value in front of the block, else D8 | Any other one [stands in the table](../.x/spec/wire-v2-records.md#blocks-and-operands) |
| A size or an alignment of 2^31 or more is `unsupported size` | As for `spend` |
| Outcomes stand behind the byte 01 of a signature and nowhere else, and there are two or more | The [binary format](../.x/spec/wire-v2-binary.md#6-section-catalog) |

The grants of a state stand in the order of their numbers, as the
[records](../.x/spec/wire-v2-records.md#types-and-grants) say. A list in another order, such as
the one of the encoded bytes, or with a grant twice is refused with D8 at the grant.

An `own` whose import is not there is refused with D8. In the table that is at its entry, and
in the end like one that nothing uses. That a place in the inputs of a block is there and
has the right type is a rule of the graph, `G1` or `G2`.
