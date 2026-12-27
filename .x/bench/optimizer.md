# What newer passes bring

Measurements of generated programs before and after a change to the
[passes of Coda](../../coda/graph/README.md#optimize-a-module). Older ones stand in
[performance.md](performance.md#generated-programs-through-coda--2026-12-25), and those
beside C++ and Rust in [native.md](native.md). [Fewer calls](calls.md) and how long the
passes themselves take have [their own pages](optimize.md).

## Calls and jumps in generated programs · 2026-12-26

A virtual machine with Linux x86-64 and four processors. 27 programs work on lists,
maps, queues, numbers and text with the [library](../../lyren/std/next/README.md) of the
full dialect. `valgrind` counted their instructions. The compiler before is the one of
`ee6f57c1`, and the mean is a geometric one.

| Programs | Times fewer instructions | Bytes of the program |
| --- | ---: | ---: |
| 14 with collections, numbers and searches in text | 1.43 | 0.96 of before |
| 13 that take text apart or build it | 1.68 | 0.89 of before |

The least that one of them gained is 1.05, for a map, and the most 2.33, for a program
that splits text. All print the same as before. Two changes make the difference:

1. [`embed`](../../coda/graph/embed.md) counts the calls of a function and goes twice
   through the module. A generated program consists of small functions with one or two
   calls each, and most of them stayed calls.
2. [`thread`](../../coda/graph/thread.md) also takes the edges of a switch, blocks with
   operations that can trap, and blocks whose values only some of the places behind them
   need. Without that the two factors are 1.35 and 1.56. Alone it gives 1.02 and 1.00.

The message of `71324eaf` states a factor of 1.74 and 0.87 of the bytes for all 27. That
is against `7292008e`. Since `813b96d5` the `main` of a program asks for its memory, which
gave the 14 programs a part of the same gain before. Against `ee6f57c1` the factor is
1.55, with 0.92 of the bytes.

The [programs of the library probe](std/README.md), the shortest of 15 runs in turn and
in brackets the median, with the start of the process:

| Program | Before (ms) | After (ms) | Bytes before | After |
| --- | ---: | ---: | ---: | ---: |
| `sort` | 294.4 (311.7) | 262.5 (274.3) | 16,054 | 15,100 |
| `stable` | 368.5 (421.2) | 353.3 (483.1) | 14,702 | 13,205 |
| `search` | 465.2 (528.0) | 427.5 (446.5) | 10,828 | 11,851 |
| `sweep` | 127.0 (141.3) | 114.1 (118.8) | 13,102 | 12,414 |
| `tally` | 856.0 (940.2) | 816.1 (888.2) | 24,404 | 23,126 |
| `names` | 2,196.2 (2,376.6) | 2,079.8 (2,307.1) | 20,932 | 19,904 |

So these gain 4 to 11 percent of their time. The median of `stable` got worse in these
runs. In 11 later ones it was 345.7 after 362.7.

The tools of the compiler go the same way. On fixed inputs they take these many times
fewer instructions: `lsp_parse` 1.10 and 1.13, `optimize` 1.10, `lsp_settle` 1.06,
`x64_linux` 1.06, `lift` 1.05, `c0_wide` 1.04, `lsp_check` 1.03, `next_generate` 1.02,
`filter` and `lower` 1.02. Together they have 10,594,333 bytes instead of 10,452,707. That
was measured against `7292008e`. To optimize one of the 27 programs takes 8.4 ms on
average, where it took 7.1, with the start of the process.

## Charges for frames in loops · 2026-12-26

A virtual machine with Linux x86-64 and four processors. The programs are those of the
section on [calls and jumps](#calls-and-jumps-in-generated-programs--2026-12-26), and the
compiler before is the one of `86266283`. [`frames` and `once`](../../coda/graph/frames.md)
are new, and nothing else differs. The means are geometric ones.

Instructions, counted by `valgrind`:

| Programs | Times fewer instructions | Bytes of the program |
| --- | ---: | ---: |
| 27 with collections, numbers and text | 1.13 | 0.98 of before |
| 6 of the [library probe](std/README.md) | 1.10 | 0.99 of before |

The least is 1.01, for a map, and the most 1.37, for a program that cuts text. All print
the same as before.

Time on x86-64 depends on where the code lies. One program that searches in text took
between 2.8 and 5.2 ms both before and after, only because a function in front of its code
had another length. So each number here is a mean of 12 places, or of 4 for the library
probe, and each place counts with its fastest run:

| Program | Before (ms) | After (ms) | Times |
| --- | ---: | ---: | ---: |
| compares texts, `==` | 3.51 | 2.38 | 1.47 |
| cuts text | 2.17 | 1.71 | 1.27 |
| counts characters | 5.00 | 4.16 | 1.20 |
| searches in text | 4.23 | 3.78 | 1.12 |
| lists | 8.50 | 7.97 | 1.07 |
| splits text into words | 3.80 | 3.57 | 1.07 |
| checks UTF-8 | 25.81 | 24.87 | 1.04 |
| changes to capitals | 21.82 | 21.16 | 1.03 |
| hashes text | 20.30 | 20.48 | 0.99 |
| `names` | 1,503.6 | 1,315.5 | 1.14 |
| `sweep` | 94.4 | 88.8 | 1.06 |
| `sort` | 278.0 | 262.8 | 1.06 |
| `stable` | 355.0 | 341.4 | 1.04 |
| `tally` | 802.1 | 775.4 | 1.03 |
| `search` | 426.7 | 414.6 | 1.03 |

That is 1.13 for the first nine and 1.06 for the library probe. The lowerer for x86-64
[put charges off](../../coda/arch/x64/README.md#room) already, so it gains little. The tools
of the compiler, whose charges are those of C0, take as many instructions as before.

WebAssembly has the room in a global that each charge reads and writes. The same modules
through `compile_wasi`, without the actions `send` and `stop` that it does not know, in
Node.js 22:

| Program | Before (ms) | After (ms) | Times |
| --- | ---: | ---: | ---: |
| hashes text | 34.47 | 18.31 | 1.88 |
| cuts text | 2.43 | 1.30 | 1.86 |
| counts characters | 5.25 | 3.03 | 1.73 |
| splits text into words | 4.65 | 2.69 | 1.73 |
| checks UTF-8 | 42.12 | 27.16 | 1.55 |
| changes to capitals | 37.57 | 24.53 | 1.53 |
| compares texts, `==` | 3.64 | 2.42 | 1.51 |
| searches in text | 4.63 | 3.22 | 1.44 |
| lists | 11.62 | 10.94 | 1.06 |

These are medians of 9 runs, with a mean of 1.57. The library probe gains 1.15, between 1.01
for `stable` and 1.35 for `tally`, by the faster of two runs.

To optimize one of the 27 programs takes 9.4 ms on average, where it took 8.6, with the
start of the process. `optimize` has 417,590 bytes instead of 371,707.

## The first of many · 2026-12-26

The machine and the programs are those of the sections above. The compiler before is the one
of `15902e17`. `timers` takes the first of 100,000 numbers out of an
[`env.std.heap`](../../lyren/std/next/heap.lyr) and puts a later one in, 2,000,000 times.
Both compilers get the same source of it. The shortest of 9 runs in turn and in brackets the
median, with the start of the process, and the instructions that `valgrind` counted:

| Program | Before (ms) | After (ms) | Instructions | Bytes before | After |
| --- | ---: | ---: | ---: | ---: | ---: |
| `timers` | 396.8 (415.0) | 235.5 (249.7) | 0.71 of before | 16,430 | 16,640 |
| `search` | 336.3 (343.6) | 250.3 (254.6) | 0.62 | 14,425 | 14,259 |
| `sort` | 206.2 (210.9) | 185.2 (191.7) | 0.93 | 17,784 | 17,592 |
| `stable` | 270.1 (278.8) | 264.4 (270.1) | 0.98 | 15,879 | 16,118 |
| `sweep` | 74.1 (76.6) | 71.2 (73.2) | 0.91 | 14,793 | 14,919 |
| `tally` | 494.7 (511.8) | 455.8 (485.1) | 0.92 | 25,524 | 24,714 |
| `names` | 970.6 (1,148.5) | 1,041.3 (1,097.0) | 0.98 | 22,508 | 23,521 |
| `lines` | 150.8 (156.7) | 153.1 (158.2) | 0.90 | 20,964 | 20,557 |

The runs of `names` differ among themselves by more than its two columns do.

A heap compares two children on its way down and takes the one that comes first. No
processor can foresee which one that is, so a branch there goes wrong half of the time. Two
changes make a number of it, and they need each other:

1. [`line`](../../coda/graph/arms.lyr) looks at all the ways behind a switch. If they do the
   same, one is enough. If one hands on a 0 and the other a 1 where a comparison decides,
   the comparison is that number. Without this change `timers` takes 319 ms.
2. [The order for `all`](../../coda/graph/README.md#optimize-a-module) has a third round of
   `embed`, `inline` and `uncalled`. A comparison that gives an `ordering` and the `match`
   on it only come together there. Without that round `timers` takes 378 ms and `search` 333.

[`loads`](../../coda/graph/loads.lyr) knows more too: a block to which only one other leads
starts with what that one has read and written. That takes 0 to 2 percent of the
instructions of these programs and no time that the runs could show. It makes the tools of
the compiler 63 KB smaller. Its price was 12,000 units of the
[budget](../../coda/graph/README.md#refusals) for each unit of work, and a module with many
accesses to one object took up to 144,000. A load asks the last eight accesses now, which
takes at most 22,000, and the price is 23,000.

The tools of the compiler take 0.1 to 3.9 percent fewer instructions on fixed inputs. The
third round makes them larger, 11.07 MB in place of 10.87, and
[three limits](../tool_sizes.lyr) rose for it.

## Checks that ask twice · 2026-12-26

The machine and the programs are those of the sections above. The compiler before is the one
of `dad07148`. [`checks`](../../coda/graph/checks.md) is new, and `all` runs it behind one
more `ranges`. The means are geometric ones.

| Programs | Times fewer instructions | Bytes of the program |
| --- | ---: | ---: |
| 27 with collections, numbers and text | 1.017 | 0.988 of before |
| 6 of the [library probe](std/README.md) | 1.009 | 0.991 of before |

A list gains 1.08, a queue 1.07, sorting 1.06, a map 1.05 and a change to capitals 1.04.
Fifteen of the 27 gain less than 1.006, among them all searches in a text.

The time gets hardly shorter, since a processor foresees each check that goes. As above, each
number is a mean over places of the code, here 8 to 32, or 3 and 4 for `tally` and `sweep`:

| Program | Before (ms) | After (ms) | Times |
| --- | ---: | ---: | ---: |
| `tally` | 821.2 | 789.1 | 1.04 |
| map | 42.88 | 41.74 | 1.03 |
| queue | 42.11 | 41.18 | 1.02 |
| changes to capitals | 18.59 | 18.28 | 1.02 |
| sorting | 55.20 | 54.37 | 1.02 |
| `sweep` | 87.27 | 86.11 | 1.01 |
| checks UTF-8 | 21.15 | 20.99 | 1.01 |
| hashes text | 21.39 | 21.36 | 1.00 |
| `search` | 310.5 | 317.3 | 0.98 |
| searches in text | 5.02 | 5.13 | 0.98 |

Two measurements of lists gave 1.00 and 1.09, and two of the searches in text 0.98 and 0.95,
whose instructions are the same but for 0.2 percent. So none of these numbers is sure to more
than 5 percent. In WebAssembly 11 programs gain 1.02 in Node.js 22, from 0.94 to 1.10.

The tools of the compiler take up to 0.7 percent fewer instructions, and all together
have 0.2 percent fewer bytes. `optimize` has 443,607 bytes instead of 430,960 and takes as long.

[`loads`](../../coda/graph/checks.md#what-a-load-knows) looks for an access in a list for each
address now, not among the last eight. All 27 programs keep their code. For a module whose
loads take turns at 64 addresses it had taken up to 40,000 units of the budget for each unit
of work, and its price was 23,000. So the tool took requests that it could not finish, such as
one `loads` for 1,143,000 units of work, and ended without an answer. The list takes at most
26,000, and 14,000 for that module. The price is 28,000.

## Distances in addresses · 2026-12-26

The machine and the programs are those of the sections above. The lowerer before is the one
of `b347db2d`, and both took the same modules. An access of x86-64 now holds
[the literal of its address](../../coda/arch/x64/README.md#distances), so most sums of an
address and a literal need no instruction and no register.

| Programs | Times fewer instructions | Bytes of the program |
| --- | ---: | ---: |
| 27 with collections, numbers and text | 1.057 | 0.969 of before |
| 6 of the [library probe](std/README.md) | 1.086 | 0.948 of before |

A list gains 1.17, a queue 1.15, sorting 1.13 and a map 1.11. The programs with text gain
1.02 to 1.06, and random numbers nothing, since that program hardly asks the memory.

Each time is a mean over 4 to 12 places of the code, and at each place the shortest of 3 to
5 runs. The start of the process is part of it:

| Program | Before (ms) | After (ms) | Times |
| --- | ---: | ---: | ---: |
| lists | 8.30 | 7.18 | 1.16 |
| checks UTF-8 | 20.21 | 18.18 | 1.11 |
| `sort` | 241.3 | 217.6 | 1.11 |
| `tally` | 809.5 | 737.0 | 1.10 |
| `names` | 1,787 | 1,640 | 1.09 |
| searches in text | 4.22 | 3.93 | 1.07 |
| `search` | 309.3 | 292.9 | 1.06 |
| `stable` | 314.1 | 299.0 | 1.05 |
| `sweep` | 86.70 | 82.80 | 1.05 |
| sorting | 49.95 | 47.62 | 1.05 |
| map | 42.11 | 40.37 | 1.04 |
| words of a text | 3.05 | 2.98 | 1.03 |
| changes to capitals | 16.97 | 16.61 | 1.02 |
| queue | 39.45 | 39.08 | 1.01 |
| hashes text | 20.62 | 20.73 | 0.99 |

A second measurement of six of them differed by up to 7 percent, and of `tally` by 17. So a
single row is not sure to more than that, but all together they gain about 5 percent.

The tools of the compiler that a lifted program became gain on fixed inputs: `c0_wide` 1.08,
`lsp_parse` and `lift` 1.04, `filter` and `lower` 1.03. `x64_linux` takes 1.3 percent fewer
instructions, although it has more to do. `optimize`, `lsp_check` and `next_generate` keep
their code. Their addresses are a sum of two values, and nothing says how large one of them
is. For `optimize` the [next section](#numbers-that-every-call-gives--2026-12-26) changes that.

## Numbers that every call gives · 2026-12-26

The machine is the one above, and the compiler before is the one of `4f05e63b`. `all` runs
[`given`](../../coda/graph/README.md#passes-on-calls) once more behind its last `embed`, and
`fold` with the passes for loads.

The tools hand a region on as its address and its size. The size is often a sum of numbers
that small functions return, so it is only a literal once `embed` has written all of them out.
`optimize` had 618 functions that got the same 7,816,700 from every call. Now each of them has
it as a literal, `ranges` decides more checks, and an access holds
[its distance](../../coda/arch/x64/README.md#distances).

| Tool | Times fewer instructions | Bytes before | After |
| --- | ---: | ---: | ---: |
| `optimize` | 1.17 to 1.21 | 443,607 | 381,106 |
| `lsp_settle` | 1.03 to 1.05 | 563,740 | 535,686 |
| `next_collect` | 1.01 | 172,881 | 165,680 |
| `next_coda` | 1.00 to 1.01 | 424,548 | 354,019 |
| `next_run` | not measured | 606,003 | 556,698 |
| All tools together | | 10,760,742 | 10,507,967 |

The numbers for `optimize` count the two more passes that it does. All tools that build a
program with a map take 1.09 times fewer instructions together, and 1.10 for one that splits
text. The time gets shorter by less, since a processor foresees each check that goes. The
shortest of 120 runs of `optimize` takes 28.1 ms in place of 29.1 for the map, and of 150 runs
13.2 in place of 13.4 for the other program.

The 27 programs of the sections above take as many instructions as before and have 0.6 percent
fewer bytes. `lsp_check` and `next_generate` keep their code, since `given` has no
[room for so many inputs](../../coda/graph/README.md#passes-on-calls). With twice the room they
would take less than 0.1 percent fewer.

## A row with two ends · 2026-12-26

The machine and the programs are those of the sections above. The compiler before is the one
of `e9b4787a`. `window` takes the greatest of each 1,000 neighbors among 4,000,000 numbers
through an [`env.std.deque`](../../lyren/std/next/deque.lyr) of records, and then the first
of 100,000 numbers to the end 4,000,000 times. Both compilers get the same source of it. The
shortest of 7 runs in turn and in brackets the median, with the start of the process, and
the instructions that `valgrind` counted:

| Program | Before (ms) | After (ms) | Instructions | Bytes before | After |
| --- | ---: | ---: | ---: | ---: | ---: |
| `window` | 196.1 (197.2) | 140.6 (141.5) | 0.65 | 25,205 | 24,451 |
| `tally` | 404.6 (422.0) | 341.4 (349.3) | 0.75 | 23,386 | 22,472 |
| `lines` | 159.1 (161.6) | 134.7 (137.2) | 0.85 | 20,262 | 20,139 |
| `stable` | 235.4 (237.8) | 216.3 (218.0) | 0.87 | 15,972 | 16,172 |
| `names` | 718.2 (778.7) | 644.2 (690.6) | 0.93 | 22,230 | 22,841 |
| `timers` | 228.2 (229.1) | 232.4 (235.2) | 0.97 | 16,406 | 16,309 |
| `sweep` | 63.1 (63.7) | 61.9 (63.1) | 0.97 | 14,839 | 15,164 |
| `sort` | 179.1 (179.3) | 172.8 (173.6) | 1.00 | 16,909 | 17,270 |
| `search` | 253.2 (254.2) | 231.6 (232.2) | 1.00 | 13,652 | 14,013 |

`sort` and `search` take the same instructions as before. Their times differ since the code
stands at other addresses, and those of `timers` do too. So a row says no more than its
instructions do where they differ by a few percent.

A deque keeps its first slot and its size beside its slots, and each push and pop reads and
writes them. That is little work around many accesses, so it shows what an access costs. The
two halves of `window` with 300,000 numbers each took these instructions, in millions:

| Compiler | First half | Second half |
| --- | ---: | ---: |
| before | 187.5 | 75.5 |
| with the changes to the [generator](../../lyren/generate/README.md) | 169.2 | 56.3 |
| and to the order for `all` | 137.4 | 51.2 |

- **Neighbors.** The words of an element are
  [numbers behind its first one](../../lyren/generate/arrays.md#loads-and-stores), so Coda
  sees that one check does for all of them.
- **Places.** A field of a `mut` record is read
  [without the others](../../lyren/generate/owners.md#loans), and a write is one store. It
  was a call that also asked what the record owned.
- **Short texts.** Since `be2e8d1b` a text was copied as words and then the bytes behind
  them, which are two instructions for a [whole copy](../../coda/lift/README.md) in place of
  one. Up to 15 bytes are one again. Most parts of `lines` are that short. The program took
  1,765 million instructions on `474902b4`, 2,062 before this change and 1,749 now.
- **A fourth round.** Functions such as `first` of a deque call three smaller ones that look
  at a slot. They were still calls after three rounds of `embed`. The
  [order for `all`](../../coda/graph/README.md#optimize-a-module) has one more behind one
  more `loads`. Without that `loads` the first half took 144.0 million, and a second `given`
  or `fold` in the round changed nothing.

The optimizer takes 13 percent more instructions for `window`, about 10 ms for each build,
and a module can have 57,000 units of [work](../../coda/graph/README.md#size-of-a-request) in
one run of `all` in place of 65,000. The tools of the compiler have 10.61 MB in place of
10.56, and take as many instructions as before on fixed inputs, to within 0.3 percent.

Of what is left, 14 to 17 percent of the instructions of `sort`, `tally` and `window` compare
an address with the end of the memory.

## What each operation takes and gives · 2026-12-26

The machine is the one above, and the compiler before is the one of `0add0b96`. A profile of
`optimize` had 21 percent of its instructions in four small functions that found out how long
an instruction is, how many values it defines and of which type. They went through branches
for the kind of the operation each time.

[words.lyr](../../coda/graph/words.lyr) now writes three tables when a tool starts, with a byte
for each operation, and such a question takes two loads. The parts of `optimize` that go over
all instructions ask for a literal or an operation on two words first, since most are that.

A byte, a remainder, a mask, a shift and a product by a literal now have a
[greatest number](../../coda/arch/x64/README.md#distances) for the lowerer of x86-64. That lets
an access to one of these tables hold its distance.

| Tool | Times fewer instructions | Of that by the distances |
| --- | ---: | ---: |
| `optimize` | 1.15 to 1.16 | 1.01 |
| `x64_linux` | 1.07 to 1.08 | 1.01 |
| `bind` | 1.01 | 1.01 |
| `c0_wide` | 1.01 | 1.01 |

All tools that build a program with a map take 1.07 times fewer instructions together, and 1.09
for one that splits text. The shortest of 60 runs of `optimize` takes 24.1 ms in place of 28.2
for the map and 11.4 in place of 13.1 for the other program. That of `x64_linux` takes 4.7 in
place of 5.0. `optimize` writes the same as before. 16 tools together have 317 bytes more, and
the 27 programs of the sections above take as many instructions as before.

Two more changes did not pay. A part of its own for the rare kinds of operations made
`x64_linux` slower by 0.5 percent. To join `(x + a) + b` into one sum made the tools faster by
up to 1.3 percent, but `optimize` had 1.0 percent more to do, so a build took 0.3 percent more.

## Room that no call can use up · 2026-12-26

The machine is the one above, and the compiler before is the one of `5610eec5b`. In a
profile of `optimize` 16 percent of the instructions asked whether the stack has room for one
more frame. [`frames`](../../coda/graph/frames.md#room-that-surely-is-there) now adds up what
all calls on the way to a function take at most. If that and its own frame fit into the room
of the module, nothing has to count or ask.

Instructions, counted by `valgrind`:

| What runs | Times fewer instructions | Bytes |
| --- | ---: | ---: |
| 27 programs with collections, numbers and text | 1.06 | 0.93 of before |
| `lift`, `optimize`, `x64_linux` | 1.10, 1.09, 1.08 | 0.87 to 0.94 |
| `bind`, `lsp_parse`, `next_collect` | 1.03 | |
| `lsp_check`, `next_generate` | 1.00 | |
| All tools that build a program with a map | 1.05 | |
| All tools that build a program that splits text | 1.08 | |

The least that one of the 27 gained is 1.00 and the most 1.16. All print the same as before.
The 65 tools of the workspace have 10.52 MB in place of 10.81, and none has become larger.

A processor foresees nearly all of these questions, so the time gains less. The shortest of 24
runs of `optimize` takes 26.6 ms in place of 26.9 for the map, and 12.6 in place of 12.8 for
the other program. The programs again count with the mean of several places of their code:

| Program | x86-64, before (ms) | After (ms) | Times | WebAssembly, times |
| --- | ---: | ---: | ---: | ---: |
| searches in text | 3.54 | 2.66 | 1.33 | 1.19 |
| counts characters | 2.91 | 2.37 | 1.23 | 0.87 |
| cuts text | 1.26 | 1.16 | 1.08 | 1.11 |
| compares texts, `==` | 2.31 | 2.17 | 1.07 | 1.07 |
| checks UTF-8 | 18.77 | 17.63 | 1.07 | 1.00 |
| splits text into words | 2.83 | 2.70 | 1.05 | 1.05 |
| lists | 6.69 | 6.46 | 1.04 | 1.12 |
| changes to capitals | 16.01 | 15.76 | 1.02 | 1.04 |
| hashes text | 20.49 | 20.50 | 1.00 | 1.01 |
| `tally` | 675.3 | 634.4 | 1.06 | 1.11 |
| `search` | 287.2 | 272.7 | 1.05 | 1.04 |
| `sweep` | 78.5 | 76.3 | 1.03 | 1.07 |
| `sort` | 211.9 | 211.0 | 1.00 | 1.00 |
| `stable` | 293.2 | 295.7 | 0.99 | 1.00 |

That is 1.09 for the first nine, 1.03 for the library probe and 1.05 for all of them in
Node.js 22. In front of the change two of the programs depended a lot on the place of their
code, with 2.8 to 4.9 ms for the search. Now it is 2.5 to 2.8. The numbers for WebAssembly
have one place each, and it is not known why the count of characters got slower there.

The [bound for the stack](../../coda/machine/README.md#the-bound-of-the-stack) reckons with
the charges that are left. Calls that charge less can lie deeper by that reckoning, so 11
tools reserve more memory: `filter` and `lower` 708 KB in place of 388, `link` 836 in place
of 580, `x64_linux` 644 in place of 452, and the others at most 128 more. Two reserve 64 less.

A function that more than one caller needs still counts for the deepest of them. A copy for
those that surely have the room would take away more questions. An estimate gave 1.025 times
fewer instructions for copies of small functions, which the numbers above turn into less than
one percent of the time. So there is none.

## Ways that a processor cannot guess · 2026-12-27

The machine is the one above, and the compiler before is the one of `7c0fe5f0`. After the
last two sections `optimize` took fewer instructions, but nearly as long as before. A
virtual machine has no counters for wrong guesses, so a model of the predictor of a current
processor, TAGE, read all branches of a run. It had 390,000 wrong guesses in 21.5 million
branches for the program that splits text. That is about a sixth of the time. A fifth of
them were in the function that steps to the next instruction, since a literal has two
lengths and the others have one, and an eighth in the one that finds the form of an operation.

- The [table of lengths](../../coda/graph/places.lyr) now takes the type with the operation, so
  a literal is like any other. The one of types does the same.
- A walk that counts values gets the next place and the next value with
  [one question](../../coda/graph/code.lyr), `step`. One that only looks for calls goes to the
  next instruction without a fixed length, `next_open`.
- Where a walk treats most forms alike, it asks [whether it has one of
  them](../../coda/graph/words.lyr), such as `is_pair`, in place of which form it has.
- A driver finds the number of each pass once. It had compared the letters of its name at
  every function.

| | Before | After |
| --- | ---: | ---: |
| Wrong guesses of the model | 390,000 | 322,000 |
| Branches | 21.5 million | 17.1 million |
| Instructions of `optimize`, map | 232.0 million | 205.2 million |
| Instructions of `optimize`, splits text | 91.0 million | 78.6 million |
| Shortest of 60 runs, map | 32.5 ms | 29.5 ms |
| Shortest of 60 runs, splits text | 15.0 ms | 13.3 ms |

The host was slower on that day than in the sections above, so only the two columns compare.
`x64_linux` takes 1.04 times fewer instructions and 4.86 ms in place of 5.01. All tools that
build a program with a map take 1.06 times fewer together, and 1.09 for the one that splits
text. No tool writes anything else than before: 505 modules of the tests went through each
pass alone and through whole orders, and random ones ran before and after. The tools of the
workspace have 11 KB more.

One change did not pay. The question for what stands for a value has two common answers, the
value itself and a literal. Both in one comparison made `optimize` two percent slower, since
the caller has to tell them apart then.

The step to the next instruction gained what the model had said, 0.38 ms for 0.43. The
predictor of `valgrind --branch-sim=yes` is much simpler and reports three to four times as
many wrong guesses as TAGE. What is left is spread out: no function has more than a tenth.

## Data for others · 2026-12-26

The machine is the one above, and the compiler before is the one of `947ad9af`.
[Checksums](../../lyren/std/next/checksum.md) and [encodings](../../lyren/std/next/json.md)
read each byte of a long text, and four new [programs](std/README.md) showed what that costs.
Each change was timed with the program that led to it, right after it was made. The shortest
of 7 runs or more, in milliseconds:

| Change | Program | Before | After |
| --- | --- | ---: | ---: |
| `crc32` divides four bytes in a step | `sums` | 214 | 140 |
| [`vector.truncate`](../../lyren/elaborate/vectors.md) is one step and no loop of `pop` | `letters` | 360 | 243 |
| The [check of UTF-8](../../lyren/generate/runtime_utf8.lyr) takes 16 octets of ASCII at once | `letters` | 211 | 182 |
| A shift by a number that is no literal is [one instruction](../../coda/lift/README.md) | `documents` | 361 | 343 |
| [`f64.parse`](../../lyren/std/next/parse.md#the-numbers-of-a-type) reads a short number with one product or quotient | `documents` | 339 | 306 |

The programs that were there before take the same number of instructions or fewer. The times
are the shortest of 9 runs in turn, the instructions those that `valgrind` counted:

| Program | Before (ms) | After (ms) | Instructions | Bytes before | After |
| --- | ---: | ---: | ---: | ---: | ---: |
| `lines` | 138.3 | 123.6 | 0.88 | 19,006 | 19,481 |
| `names` | 902.1 | 845.0 | 0.94 | 21,369 | 22,547 |
| `stable` | 230.9 | 224.1 | 0.98 | 15,359 | 16,214 |
| `timers` | 227.7 | 201.1 | 0.98 | 15,248 | 15,254 |
| `sweep` | 64.8 | 61.8 | 0.99 | 14,168 | 14,414 |
| `sort` | 188.1 | 183.8 | 1.00 | 16,359 | 16,878 |
| `tally` | 372.8 | 354.2 | 1.00 | 20,819 | 20,893 |
| `search` | 224.9 | 230.5 | 1.00 | 12,667 | 13,350 |
| `window` | 131.5 | 129.0 | 1.00 | 22,488 | 22,671 |

The last four take the same instructions as before, so their times say how much the machine
varied that day.

- **Short copies.** A copy of up to 128 bytes goes [in words](../../coda/arch/x64/README.md)
  and no longer starts the string instructions of the processor. `lines` and `names` gain
  by that, and the code for it adds 200 to 300 bytes to a program.
- **Letters beyond ASCII.** The check of UTF-8 has a path for each width of a character now.
  200 checks of 400,000 bytes of `é` took 223 ms and take 58, of 600,000 bytes of `日` 255
  and 99, and of ASCII 23 and 8. 22 million rows of random octets stop at the same places
  as before.
- **Calls at an end.** [`move`](../../coda/graph/tails.md) writes a function in the place of
  its only tail call, and `jumps` turns a call of a function to itself into a jump. The
  registers of a reader, such as the place in the text, stay where they are then.
- **A mistake that `rows` found.** At a cell in quotes `csv.add` looked at the end of the
  text through `builder.view`, which reads all of it. Twice the rows took four times as
  long. `builder.ends` reads the end alone.

`next_generate` looks for the uses of a name from the end of a unit and no longer from its
start. For a program that has 921 lines with its library it takes 40 million instructions in
place of 111, or 4 ms in place of 10. `optimize` goes through that module six times more and
takes 5 percent more, and the other tools as many as before or fewer. All tools together
have 10.49 MB in place of 10.58.

## Words of 64 bits · 2026-12-27

The machine is the one above, and the compiler before is the one of `9a7ace5f`.
[Long numbers](../../lyren/std/next/big.md) are rows of `u64`, and a program that owns
memory computed with these in halves of 32 bits, as S0 has no wider word. Each operation
was a call with four words and up to three results. Now the
[lifter](../../coda/lift/README.md#words-of-64-bits) writes the one instruction for it,
`fold` [takes the halves away](../../coda/graph/shorter.md#halves-of-a-word) between two
of them, and `inputs` lets a loop
[carry one word](../../coda/graph/shorter.md#halves-that-a-block-gets) in place of two.

Six small programs do one thing 100,000,000 times, the last one 200,000,000 times. The
shortest of 7 runs in turn, in milliseconds:

| Loop | Before | After |
| --- | ---: | ---: |
| `x * a + b` on a `u64` that the loop carries | 158 | 105 |
| `x ^ (x << 13)`, `x ^ (x >> 7)`, `x ^ (x << 17)` | 267 | 173 |
| A turn of all bits by a number that changes | 389 | 114 |
| The least of a row of `u64` that the loop makes | 75 | 58 |
| `xs[i] := xs[i] + c` on a vector of 1,000 `u64` | 120 | 80 |
| `ys[i] := ys[i] + k * xs[i] + c` with a carry | 1,086 | 490 |

The two new [programs](std/README.md) need ranges such as `xs[a..b]` of a vector, which
no compiler before could build. They are compared with the first version of the library
that ran:

| Program | First version | Now | Bytes before | After |
| --- | ---: | ---: | ---: | ---: |
| `digits` | 1,236 | 516 | 43,210 | 40,517 |
| `powers` | 752 | 329 | 51,565 | 48,007 |

Of the thirteen programs that were there before, `documents` takes 283 ms in place of
297 and `tally` 350 in place of 359. The others stay within 1 percent but for `names`
and `lines`, whose times vary by more than that between two runs of the same program. A
few steps of the way:

- **Half a repair is slower than none.** With the instructions alone, the first loop
  took 210 ms and the fourth 132. Each turn put two halves together in front of the
  instruction and took the word apart behind it, which cost more than the sum of two
  halves before. A loop is only faster since its word stays whole from one turn to the
  next.
- **Zeros in a row.** A vector of zeros is filled from an array of 32 zeros on the stack
  with [`vector.append`](../../lyren/elaborate/vectors.md), and no longer with a push
  for each digit.
- **Shifts of a row.** What goes from a digit into the next one is `x >> 1 >> (63 - n)`,
  so nothing has to ask whether the count is 64.
- **Calls at an end.** A loop that owns a vector or a box is a
  [jump](../../lyren/generate/lowering.md) now, where it kept a frame for each turn and
  stopped with a full stack after some 100,000 of them.

Go takes 151 ms for `digits` and 28 for `powers`, MoonBit 126 and 56. More than half of
the instructions of `digits` multiply two digits and add the product up. Coda has no
instruction for the upper 64 bits of a product, so each one is four instructions on
halves and eighteen that add them up. The decimal text of a long number takes a division
of the whole number for each 19 digits of the text, where Go halves the number again and
again.

## Where functions begin · 2026-12-27

The machine is the one above. After [`checks`](../../coda/graph/checks.md#one-check-for-two)
had learned products, three programs that lost instructions took 3 to 6 percent longer.
`search` had the same instructions one by one, only 72 bytes further in front, since a
function before its loop got shorter. The processor takes code in pieces of 32 bytes, so a
loop is faster or slower by where it stands. Now each function [begins at a multiple of
32](../../coda/arch/x64/README.md#places-of-code), and what happens to its loops depends on
nothing in front of it. The shortest of 5 runs in turn, in milliseconds, with the compiler
of `6e5eaa10`, with the changes of [the library](performance.md#tests-that-draw-values--2026-12-27)
and with those and the new places:

| Program | Before | Changed code | New places |
| --- | ---: | ---: | ---: |
| `search` | 224 | 237 | 222 |
| `stable` | 219 | 231 | 226 |
| `documents` | 286 | 298 | 285 |
| `rows` | 315 | 324 | 309 |
| `timers` | 200 | 209 | 197 |
| `letters` | 188 | 187 | 178 |
| `lines` | 137 | 139 | 140 |

`stable` and `lines` still take 2 to 3 percent longer than before, with as many
instructions and with 3 percent fewer. A loop deep in a long function can stand badly as before. The tools of
the workspace have 10.9 MB and get 2.1 percent larger, and `optimize` takes as long.

## Values on the stack of WebAssembly · 2026-12-27

The machine is the one above, and the compiler before is the one of `290ad498c`. Each value
but a literal had a local of its own in WebAssembly. Now most of them
[wait on the stack](../../coda/graph/webassembly.md), and the others share their locals. The
18 programs of the [library](std/README.md) and 11 of [Are We Fast Yet](awfy/README.md) that
`compile_wasi` takes ran as commands in Node.js 22.24. A loop with `write` stood in
for `send`, which WebAssembly does not have. All print the same as before.

| Programs | Bytes | Both compilers of the engine, times faster | Only the quick one |
| --- | ---: | ---: | ---: |
| 18 of the library | 0.72 of before | 1.03 | 1.45 |
| 11 of Are We Fast Yet | 0.72 of before | 1.06 | 1.46 |

The quick compiler of V8 is what a program starts with. It keeps each local in memory, and a
value that only waited for the next instruction cost a store and a load. The other compiler
finds registers for locals, so it gains where the code itself is shorter:

| Program | Bytes before | After | Before (ms) | After (ms) |
| --- | ---: | ---: | ---: | ---: |
| `letters` | 46,388 | 33,825 | 315.4 | 240.3 |
| `towers` | 34,776 | 25,232 | 212.2 | 172.0 |
| `havlak` | 92,803 | 66,666 | 284.2 | 252.7 |
| `sort` | 28,639 | 20,951 | 214.2 | 214.7 |
| `roads` | 27,551 | 20,067 | 1,366.5 | 1,391.7 |

The last one is the slowest beside its old time. The two
[physics engines](../../lyren/examples/realworld/physics/README.md#speed-and-size-as-wasm) have
52 to 59 percent of their bytes. A tenth went with the
[room that is a number](../../coda/graph/frames.md#room-that-surely-is-there). That and
[functions that only return](../../coda/graph/tails.md#the-place-of-the-only-call) also made
their native programs up to 27 percent faster. The 29 programs here have as many bytes of
native code as before but for `havlak`, which lost 32, and `spans` and `window`, which got 224
more. `optimize` takes 1 percent longer for that.
