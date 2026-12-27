# Passes in a group

[optimize_main.lyr](optimize_main.lyr) takes consecutive local passes together. It reads,
checks and copies each function once for all of them. `pure` and passes on calls run
separately. `frames` always starts a group. `dead` takes what
[summary.lyr](summary.lyr) says of the other functions from before the group, so a call to
one that a pass of the same group made pure stays until the next `dead`. If one function
cannot keep the code that `frames` needs, all functions get back what they had before the
group. A [report](README.md#optimize-a-module) has every pass alone.

## A pass in several requests

In a large module a single pass can be too much for one
[request](README.md#size-of-a-request). One that asks nothing about the other functions
gives each function the same code whichever others it goes over. So it can stop behind any
of them, and a number says how many it has behind it:

```text
some 512 thread line loads embed move uncalled inline move uncalled jumps move ...
{"version":1,"exports":["main"],"functions":[
...
```

The next request goes on there, and at last the module is the one that a single request
would give. `is_lasting` in [passes.lyr](passes.lyr) names these passes, and `may_stop` adds
four that do look at other functions. A number in front of any other pass is a
`malformed request`.

| Pass | What it asks about other functions | What a stop changes |
| --- | --- | --- |
| `inline` | Whether they have calls. It leaves those without any as they are | A function whose last calls went in the first request has none in the second. So it can go into others, too |
| `move` | Which one has the only call or tail call to them | A function that already holds another one moves with it. The one inside has no caller then. What a moved function calls has two calls until `uncalled` runs, and stays |
| `dead` | Whether they [act, trap or may not end](summary.lyr) | The next request asks again. By then a function can only do less |
| `once` | Whether each gives back [the room that it takes](level.lyr) | Nothing, since no pass changes that |

So `inline` and `move` in parts can write a few more functions in place of calls. [portion.lyr](portion.lyr) decides where to stop:

| What the rest of the budget is good for | Then |
| --- | --- |
| More than a quarter of the module | The pass stops there. So it takes four requests at most |
| A quarter or less | The answer is `unsupported size`, as for a pass that cannot stop |
| Everything but the next function, which is too much for any request | This one keeps its code, and the pass goes on behind it |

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
