# Where instructions come from

A pass moves, copies and removes instructions, so what a list says of the places of one
module does not fit the next one. An optimizer made from [origins.files](origins.files)
writes for each place of its answer the places of its input that led there. The list and an
empty line stand in front of the answer, which is the one of the usual optimizer, byte for
byte. A refusal comes without a list.

```text
some inline dead
```

For the [module](../../tests/compiler/coda/graph/modules/summed.coda) that calls `deep0` in
`deep1`, the list has

```text
@deep1
0.0 @deep1 0.0
0.1 @deep0 0.0 @deep1 0.1
0.2 @deep0 0.1 @deep1 0.1
0.3 @deep1 0.2
0.4 @deep1 0.3
0.end @deep1 0.end
```

A line has the block and the number of an instruction in the new module, as in the
[lists of ranges](../../lyren/coda/origins.md), or `end` for what ends the block. Behind it
stands the function and the place in the old module that the instruction comes from. If a
call led there, the place of that call follows, and so on up to the function that has the
code now. The blocks have the numbers of the written module, whose
[order](wire.md#the-way-back) can differ from that of the graph.

| Case | What the list has |
| --- | --- |
| The instruction was only copied or moved, or has other inputs now | Its old place |
| Another one took its place, as an addition that of a multiplication | The place of the old one |
| Several old ones gave a new one, as a load and a mask | The place of the one that was written |
| A loop that a pass writes in another way, such as [a sum in closed form](reduction.md) or one for several lanes | `none` for what no old instruction stands behind |
| An old instruction is gone | No line names its place |

Without a pass in between, each line names its own place. An answer that asks for the rest
of the passes also has a list. That of the next request then starts from the module in the
answer, so a reader applies one list after the other.

## How it is kept

Each writer tells [origins.lyr](origins.lyr) what it reads and where it writes. That module
does nothing, so the usual optimizer has no work and no functions for it.
[origins.kept.lyr](origins.kept.lyr) has the same names. It keeps four bytes for each cell
of the code, which are the number of an old instruction or of a pair of one with the
call that it was written for. The tables take the space of the [log](memo.md), so `memo` gives
`malformed request`. A single process does all of the work, also with
[`crew`](crew.md). A report has no list. A module that needs more pairs or cells than there
is room for gives `unsupported size`.

A new writer has to say `comes` in front of what it writes for an instruction. If it does
not, its code has the place of the instruction before it in that function.

[Suite 89](../../tests/compiler/coda/graph/remembered.md) compares the answers of both
optimizers for every module of the graph suites and of the examples, and the lists of
[origins.txt](../../tests/compiler/coda/graph/origins.txt) line by line.
