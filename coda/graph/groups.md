# Passes in a group

[optimize_main.lyr](optimize_main.lyr) takes consecutive local passes together. It reads,
checks and copies each function once for all of them. `pure` and passes on calls run
separately. `frames` always starts a group. `dead` takes what
[summary.lyr](summary.lyr) says of the other functions from before the group, so a call to
one that a pass of the same group made pure stays until the next `dead`. If one function
cannot keep the code that `frames` needs, all functions get back what they had before the
group. A [report](README.md#optimize-a-module) has every pass alone.

[Function analyses](analyses.lyr) keep a tag and up to 32 bytes of results
for each of eight queries. A new block survey in [stand](stand.lyr)
invalidates the tags, including after a rewrite at the same address.
Restarting a pass with unchanged blocks keeps both matches and misses.
Scratch rows belong to one query only. The
[countdown query](recurrence.lyr) supplies coefficients to `jumps`,
`hoist` and their writer. [Offload](../spirv/offload.lyr) starts a new
survey on its own input. No facts travel in Wire or across processes.

## A pass in several requests

In a large module a single pass can be too much for one
[request](README.md#size-of-a-request). One that asks nothing about the other functions
gives each function the same code whichever others it goes over. So it can stop behind any
of them, and a number says how many it has behind it:

The answer starts with a line such as this one, and the bytes of the `.cw` module follow:

```text
some 512 thread line loads checks gather dead line embed move uncalled inline move uncalled jumps move ...
```

The next request goes on there, and at last the module is the one that a single request
would give. `is_lasting` in [passes.lyr](passes.lyr) names these passes, and `may_stop` adds
others that can resume even when they look at other functions. A number in front of
any other pass is a `malformed request`.

| Pass | What it asks about other functions | What a stop changes |
| --- | --- | --- |
| `inline` | Whether they have calls. It leaves those without any as they are | A function whose last calls went in the first request has none in the second. So it can go into others, too |
| `move` | Which one has the only call or tail call to them | A function that already holds another one moves with it. The one inside has no caller then. What a moved function calls has two calls until `uncalled` runs, and stays |
| `dead`, `hoist` | Whether they [act, trap or may not end](summary.lyr) | The next request asks again. By then a function can only do less |
| `once` | Whether each gives back [the room that it takes](level.lyr) | Nothing, since no pass changes that |
| `loads`, [`retest`](thread.md#a-guard-repeated-after-a-join) | Which bytes calls may write and [how much room they can leave](checks.md#addresses-relative-to-room) | Recheck writes and rebuild entry bounds. Reserve two units per work cell for the whole level survey even on a suffix |
| [`callers`](bounds.md#bounds-from-callers) | Bounds on arguments at every direct call | Pay for the first walk of the entire module again. Only the second walk resumes at the next function |

So `inline` and `move` in parts can write a few more functions in place of calls. [portion.lyr](portion.lyr) decides where to stop:

| What the rest of the budget is good for | Then |
| --- | --- |
| More than a quarter of the module | The pass stops there. So it takes four requests at most |
| A quarter or less | The answer is `unsupported size`, as for a pass that cannot stop |
| Everything but the next function, which is too much for any request | This one keeps its code, and the pass goes on behind it |

`move` and `bring` count 10 more than their price for each unit of work, as a reserve for
the code that they write. For these two the quarter in the table includes the reserve.

## A wide request

Each request reads, checks and prints the whole module, and the literals that `share` has
put together come apart again. So a module of 36 requests spent more time on that than on
its passes. The word `wide` in front of the line allows 32 times the price:

```text
wide all
```

An answer that is a request again comes without the word, and who asks puts it in front once
more. `some`, `write` and `report` can stand behind it as well.

In the worst case such a request takes 2,304 billion units, and a program with the 15 MiB
that C0 can give it has 75 billion. So the boot lifts `optimize` as a module of
[8,192 pages](../lift/README.md), for which it has 2,560 billion. Few of these pages are ever
touched, and the others take no memory. With half of that the largest tools of a boot needed a
second request.

| Who | Asks with `wide` | Budget of the tool |
| --- | --- | --- |
| `./x boot`, for its own filters | Yes | 2,560 billion |
| `lyr build`, [named.lyr](../../.x/profile/named.lyr) | Yes | The same tool |
| `lyr build` after a [boot without Coda](../arch/x64/README.md#the-tools-of-a-boot) | Yes. Once the tool ends with `Out of fuel`, the rest goes without the word | 75 billion |
| The [comparison of both ways](../../lyren/build/tests/README.md), whose tools Coda has not made | No | 75 billion |
| [The site](../../site/tools/build.lyr), a program from the package `coda/graph` | No | 75 billion |

In front of `all`, `bare` or `some` the word [`memo`](memo.md) can stand as well. The passes
then take the results of earlier runs from a log. With [`crew`](crew.md) and a number several
processes share the work.

A price is far more than most modules need. But with 75 billion units the module of `optimize`
itself does not get through `wide all`.

## What nobody has written yet

`ranges`, `share` and `dead` can start with what the pass in front of them
[found](stand.lyr), before anybody writes that. So `fold share ranges dead` often writes a
function once in place of four times. `can_join` in [passes.lyr](passes.lyr) says when the
new code has to come first:

| What was found | Why the next pass waits |
| --- | --- |
| A [shorter form](shorter.md) that has a literal of its own | An equal literal can stand above it, and only the new code shows both |
| A remainder that uses a quotient | The note stands where `ranges` has its own, and `dead` does not read it |
| A switch that only goes one way | `dead` takes each block for one that can run |
| A change before `share` in a function with more values than [places in the frame](tails.md#values-kept-by-sharing) | The change can move the last use of a value and with it the peak |

A pass that works on this has to know what [rewrite.lyr](rewrite.lyr) will do:

- A value that another one stands for gets no instruction. It needs no operands, and a
  division that goes this way does not stay for its trap.
- A literal for an input gets a place at the start of the block. It can be equal to one
  above, and no edge gives the input a value any more.
- A switch on a comparison can look at one of the operands, and an operation with a shorter
  form needs other values than the ones it has.

The modules `fused` and `chained` of [suite 52](../../tests/compiler/coda/graph/README.md#passes)
have a function for each of these. A mistake here rarely gives wrong code, as the verifier
looks at the result. It leaves instructions that nobody needs. So compare the modules with
those of a tool in which `can_join` always says no, also for
[drawn modules](../../tests/compiler/coda/graph/grow.lyr).

A few differences stay. The blocks can come in another order, as each time that a function
is written can turn them. A literal can stand twice if `ranges` finds the number that makes
a shorter form possible.
