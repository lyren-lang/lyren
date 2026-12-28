# How long the optimizer takes

Measurements of `optimize` itself, the tool with the
[passes of Coda](../../coda/graph/README.md#optimize-a-module). What the passes bring for
programs stands in [optimizer.md](optimizer.md).

## Coda makes itself in three rounds · 2026-12-28

A boot from nothing spent much of its time on `optimize` for the tools of Coda. The linker
of the boot had made that `optimize`, so it had the code of a stack machine, and it ran all
passes on `optimize`, the lowerer, `lift` and `c0_wide`. Now the slow tools only lift and
lower, and an `optimize` [without the passes](../../coda/arch/x64/README.md#the-tools-of-a-boot)
does the rest. Nobody makes a slow `optimize` any more.

An Apple M5 Max with macOS 27.2, retired instructions in millions with the tools of
`f7453e661`. The first request for the module of `optimize` itself, the largest of the four:

| `optimize` | Instructions |
| --- | ---: |
| Made by the linker of the boot | 4,695 |
| Lifted and lowered without a pass | 1,394 |
| With all passes, as it ships | 577 |

All three give the same answer. With the last one all requests for the four modules take
29,400 million. The slow lifter and the slow lowerer take 17,200 million to make the plain
tools.

`LYREN_BOOT_REBUILD=1 ./x boot` at `5130b48bd`, both ways in turn on a machine with a load of
90 to 190, so only the time on a processor says something:

| | Before | After |
| --- | ---: | ---: |
| User time, first pair | 47.5 s | 32.1 s |
| User time, second pair | 48.0 s | 37.5 s |

The programs of Coda, all tools of the package, `bind` and `link` are the same bytes in both
installs.

## What a pass before has found · 2026-12-27

The machine is the one of [the other measurements](optimizer.md), and the compiler before is
the one of `756502b7`. The usual
order runs 61 passes over each function, and most of them find nothing. `optimize` had found
the blocks of a function again for each group of passes, and what each value is for every
pass. Now it [keeps both](../../coda/graph/README.md#files) until the function
has other code:

- A pass that found nothing leaves the tables for the next one. If it looks at nothing but
  the function, it does not run again before the code is another.
- The blocks and which of them dominate others go on a [shelf](../../coda/graph/shelf.lyr)
  between two groups.
- The rest is in the walks. A function whose blocks and instructions all stay where they are
  is [copied with new numbers](../../coda/graph/plain.lyr) in one loop. The verifier asks for
  the block and the type of an operand at once, and the reader takes a comma and the number
  behind it as one.

| | Before | After |
| --- | ---: | ---: |
| Instructions of `optimize`, map | 206.8 million | 161.8 million |
| Instructions of `optimize`, splits text | 79.1 million | 62.1 million |
| Shortest of 60 runs, map | 27.1 ms | 21.3 ms |
| Shortest of 60 runs, splits text | 12.4 ms | 9.9 ms |
| Shortest of 21 runs for the three requests of `next_generate` | 155.4 ms | 132.2 ms |
| All tools of a build, median of 41, map | 64.9 ms | 58.3 ms |
| All tools of a build, median of 41, splits text | 30.2 ms | 26.8 ms |

A large module gains less. Only a few passes fit into one request there, so to read and to
print it takes about half of the instructions. `optimize` has 387,059 bytes in place of
375,517.

The answers are the same, also the passes that a request leaves for the next one: 3,430
requests from programs and the modules of the tests, 16,000 modules with random mistakes in
their text, and 36,000 requests with limits so low that functions got their old code back or
few passes fitted. [Suite 52](../../tests/compiler/coda/graph/README.md#passes) has two of
those now. No test had passes behind a group that was undone.

One idea did not pay. The front of a function up to its first change could be copied as it
is, but only a fifth of the code stands there.

## Fewer passes, and several at once · 2026-12-27

The machine is the same, and the compiler before is the one of `2baa67884`. The usual order
ran 61 passes. Each one that found something wrote the function again, and the verifier
looked at all of it. Three changes:

- **The walks.** `share`, `fold`, `dead`, the [copy](../../coda/graph/plain.lyr) with new
  numbers and the [verifier](../../coda/graph/usual.lyr) go past the instructions that most
  code consists of in one loop without a call. Tables say how long an instruction is and how
  many values it gives.
- **What nobody has written yet.** `ranges`, `share` and `dead` go on
  [with what the pass before found](../../coda/graph/groups.md), and one new function has
  the changes of all.
- **The order.** 51 passes are left. A search left out one pass at a time, or let two
  neighbours change places, and kept what cost no program more than 0.3 percent.

| | Before | After |
| --- | ---: | ---: |
| Instructions of `optimize`, map | 161.7 million | 131.9 million |
| Instructions of `optimize`, splits text | 65.0 million | 51.1 million |
| Instructions of `optimize`, queue | 58.0 million | 44.6 million |
| Shortest of 61 runs, map | 20.7 ms | 16.9 ms |
| Shortest of 61 runs, splits text | 9.5 ms | 6.7 ms |
| Shortest of 61 runs, queue | 8.3 ms | 7.1 ms |
| Median of 61 runs, map | 25.8 ms | 21.9 ms |
| Median of 61 runs, splits text | 12.9 ms | 10.6 ms |
| Median of 61 runs, queue | 11.2 ms | 9.3 ms |
| All requests for the module of `next_generate`, shortest of 11 | 2,154 ms | 1,881 ms |
| All requests for the module of `lsp_check`, shortest of 11 | 1,909 ms | 1,599 ms |
| All tools of a build, median of 31, map | 69.8 ms | 64.2 ms |
| All tools of a build, median of 31, splits text | 30.8 ms | 28.5 ms |
| All tools of a build, median of 31, queue | 31.0 ms | 29.5 ms |

About a third of the instructions that went are those of the walks. The tool has 531,670
bytes in place of 519,806. A request takes more passes at once, so the module of
`next_generate` needs 36 requests in place of 40.

The other order gives other code. 27 programs of [std](std/README.md) and
[awfy](awfy/README.md) take 0.3 percent less work, from 2.7 percent less for `search` to 0.3
percent more for `documents`, and are 0.2 percent larger. The work of an instruction is an
estimate of its cycles. Eight tools of the compiler take as many instructions as before, from
0.1 percent fewer to 0.2 percent more.

How this was checked:

- With the old order and no pass that goes on, the new walks gave the same bytes for 3,430
  requests, and the same refusals for 9,000 modules with random mistakes in the graph.
- 30,000 runs of random modules behind random orders of passes ended as before them.
- 4,860 generated programs ran the same with the modules of both tools. 3,559 of them have
  the same machine code.
- 12,000 requests had two to six passes each. In 32 functions more instructions stay than
  from passes that each write their code, at most five, and in 5 functions fewer. At first
  half as many requests gave 145 such functions. Five mistakes of this kind are cases of
  [suite 52](../../tests/compiler/coda/graph/README.md#passes) now.

What went wrong on the way:

- **A long way to a number.** The region of the tool has a size that is a sum of constants,
  and each constant is a function that adds to another one. With two more of them in a row,
  `inline` left one call between the start of `main` and `alloc`. Then `given` did not see
  that every function gets the same region, all of them kept an input for it, and the tool
  took 30 percent more instructions. Now such a sum has [few steps](../../coda/graph/graft.lyr).
- **Two results.** `cas` gives two values, and the new walk of `share` counted one. The
  comparison of the bytes found it.
