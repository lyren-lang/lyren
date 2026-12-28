# Several processes for one module

The passes of a large program take half of a boot that has to make only that one. Then the
other processors have little to do. The `optimize` of a
[boot](../arch/x64/README.md#the-tools-of-a-boot) can use them:

```text
wide crew 3 all
```

The word `crew` stands on either side of [`wide`](groups.md#a-wide-request), with a number from
1 to 99 behind it. So many processes may share the work, but at most eight do. The answer is
the one of a single process, byte for byte. If it is a request for the rest of the passes, it
comes without `crew`, as without `wide`.

| Tool | With `crew` |
| --- | --- |
| `optimize` of a boot, made from [optimize.files](optimize.files) | Starts other processes, with [crew.forked.lyr](crew.forked.lyr) |
| `//coda/graph:optimize`, the site and the suites | Reads the word and does all of the work itself, with [crew.lyr](crew.lyr). Such a tool only reads and writes its streams |

On four processors in milliseconds, the best of nine runs:

| Module | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- |
| `lsp_check` | 704 | 494 | 457 | 440 |
| `next_generate` | 807 | 607 | 533 | 488 |
| `lsp_settle` | 575 | 401 | 340 | 314 |
| `compile_component` | 475 | 342 | 316 | 297 |
| `next_groups` | 159 | 107 | 97 | 93 |

About 150 of the 704 go to what every process does by itself: read the module, check it and
run the passes that look at all functions.

## Who does what

The first process reads and checks the module. When a [group](groups.md) comes that goes over
at least 128 KiB of code, it opens a pipe from each process to each other one and forks. From
then on each of them has the module and goes through all passes:

| Work | Done by |
| --- | --- |
| A pass that looks at several functions, such as `inline` or `uncalled` | Each process, for the whole module |
| A group of passes that look at one function at a time | Each process for its own part. Then each tells all others what became of that part |
| Write the answer, or a refusal | The first process. The others have closed the output |

The parts have about the same [work](work.lyr) and keep the order of the functions.
[division.lyr](division.lyr) makes them, writes the messages and puts the module together.
A message has a row for each function of the part and the new code of those that changed.

With a [log](memo.md) or a report one process does everything.

## Why the answer is the same

A pass of a group looks at the code of one function and at what
[summary.lyr](summary.lyr) and [depth.lyr](depth.lyr) said of the others before the group.
Beside that a function can only see what those in front of it have used up:

| What | How the parts agree |
| --- | --- |
| The room behind the code. A single process writes a function behind those before it | Each part says how little room any of its functions had. If that is enough for the largest function also at the place where a single process would write it, no function saw the difference |
| What `move` or `embed` may still copy | Each part says what it took. If all of them together took no more than there was, none was turned away. A first part that took something has seen what a single process sees |
| The [savings](reduction.md#request-size) and the room for the literals of [Wire v2](wire.md#the-way-back) | Sums. No function asks for them in a group |
| Whether all functions fit the frame, for `frames` | One no is enough |

If one of the first two does not hold, none of the parts counts. Each process puts the module
back and goes over all functions itself. All processes see the same messages, so they come to
the same decision. This happens once for `next_generate`.

A pass that begins to use something else that lasts from one function to the next has to add
it here, to the message and to `undo`.

## When something fails

If there is no pipe or no process to be had, or one of them ends early, the others read the
end of its pipe or write to nobody. Then they end too, the tool prints `no crew` or nothing,
and its status is not 0. The [packer](../../.x/early_tools.lyr) then leaves the program to a
single process. No process stays behind, and there is never a part of a module.

## In a boot

An [early tool](../../.x/early_tools.lyr) gets all processors but one, divided by the number of
such tools, and four at most. The one that stays is for the queue, which looks meanwhile at
all other tools. The queue itself asks for no crew: there each processor has a tool of its own.

[coda_tools](../../lyren/build/tests/README.md) compares the answers of one, two and four
processes, for a module whose parts agree and for one where they do not.
