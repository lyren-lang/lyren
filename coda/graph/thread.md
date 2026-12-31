# Edges that pass a decision

One block often decides twice. A test gives 1 to the next block on one side and 0 on the
other, and that block looks at the number again. The same happens to the tag of a result
once `embed` has written the function that makes it next to the match that reads it.

[`thread`](README.md#optimize-a-module) follows each edge that gives a literal. With the
values of the edge it computes what the block behind it would compute, by the rules of
[fold.lyr](fold.lyr). If that decides the switch at the end, the edge leads to a new
block instead:

```text
block 0 (x)   { switch x { 0 -> block 1 (0); default -> block 1 (1) } }
block 1 (v)   { spend 5; switch v { 1 -> block 2; default -> block 3 } }
```

becomes

```text
block 0 (x)   { switch x { 0 -> block 4; default -> block 5 } }
block 4       { spend 5; jump block 3 }
block 5       { spend 5; jump block 2 }
```

The new block has the code of all blocks on the way, with their charges and actions in
the same order. So the program does what it did, with one switch less, and a division by
0 still traps where it did. An edge can pass up to eight blocks. If the last decision
that it knows is not the last block of its way, it passes the blocks up to that one.

| An edge does not pass | Why |
| --- | --- |
| A block with a call, an [atomic form](atomics.md) or a fence | Their copies would cost more than the switch |
| More than eight instructions on its way, without literals and charges, or more than 32 of any kind in a block | The same |
| The first block of a loop | The loop would get a second entry, and `hoist` needs a single one |
| A block with a value that somebody needs behind the place where the edge would lead | The new block has values of its own, and no block passes them on |

A literal is no such value. If somebody needs it there, it moves to the end of the first
block of the function, where all others have it.

To find out who needs a value takes a search through the code behind that place.
[thread.lyr](thread.lyr) looks at four times the code of a function at most, for all
edges together, and its new blocks take a quarter of the code and 256 bytes. When either
is spent, the other edges stay as they are. This bounds the
[price](README.md#size-of-a-request) of the pass. Each number on the way is computed
once, also one that many others need.

[detours.lyr](detours.lyr) keeps the way of each such edge until
[rewrite.lyr](rewrite.lyr) writes the function. If a mistake in the search let an edge
pass a value that is needed, the verifier would refuse the new code, and the function
would stay.

The pass is C5 of the [plan](../optimizations/values.md), but for a state machine in a
loop: its switch stands in the first block of the loop.

## A guard repeated after a join

Consider a lookup that supplies a sentinel outside a table. The paths
join to compare the selected value with a key. Both outcomes test the
original bound again before reading another field. Neither incoming
value need determine the comparison.

[`retest`](retest.lyr) looks for a guard with one edge to the join and
one through a private block that jumps there. The join
must have exactly those two incoming edges, one parameter and at most
one nonliteral scalar operation. Its two successors must each have no
other predecessor and repeat the guard on the same SSA value and case
label. An i32 literal for an edge may move to the entry. A store, check
or charge inside the private block stays on its original path.

Copy the join test onto each incoming edge. On the case path each
outcome takes the case edge of its repeated guard. On the default path
both outcomes take their default edges. Keep the original graph if a
later use needs either value of the join, including on an outgoing edge.
The ordinary search budget also bounds both use checks. A successful
split replaces three blocks with two and ends the search in the function.

[Numbering](numbering.lyr) and [rewriting](rewrite.lyr) read the same two
edges from each [switch row](detours.lyr). The same representation lets
[`once`](frames.md#a-question-asked-once) forward the original entry
arguments on the arm that stays in the loop.

The usual order tries this between two [leaf loop passes](embed.md#leaf-loops).
Look only at functions with 6 to 64 blocks, at least six reachable and
at most 192 values. Report the two incoming edges on a successful split.
Only that function gets two rounds of `share loads` in [way.lyr](way.lyr).
The first forwarded read can expose a common address for the next.

## A known result tag

If no guard split applies, look for jumps passing two to four values
to a join with at least two incoming edges. Allow 6 to 96 blocks, at
least six reachable and at most 512 values. After inlining a table
probe, a jump can carry a literal i32 tag followed by a slot and a
payload. A miss often needs neither.

Require an empty join outside the entry and loop headers. Its switch
must test the first parameter against one case. Use the same [case
selection](fold.lyr) as for a constant switch. The chosen edge must
have no arguments. Check with the [bounded use search](thread.lyr)
that no parameter is read on that arm before the next visit to the
join. This includes later edge arguments. On success redirect the
jump alone. Its block still runs every instruction in order. Multiple
redirects only shorten existing paths through empty joins.

Report each redirected jump. Run `inputs loads share ranges` on this
function to bind the remaining payload and reuse reads, addresses
and comparisons. Both kinds of change reserve the more expensive of
the two sequences, record the read requirements in the [log](memo.md)
and check the size and validity of each rewrite separately.
