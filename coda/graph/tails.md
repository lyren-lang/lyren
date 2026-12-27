# Tail calls as jumps

[Passes on calls](README.md#passes-on-calls)

A program of S0 turns with tail calls, and goes on to its next part with one. Each of them
costs moves into the places of the inputs, a branch, and what the next function does at
its start. The other passes also stop at a call: they know nothing about the inputs of a
function, and nothing moves in front of a loop that is none. Three passes make jumps of
tail calls.

| Pass | What it changes |
| --- | --- |
| [`move`](move.lyr) | The only call or tail call to another function, if nothing else needs that one. Its blocks take the place of the call |
| [`jumps`](loop.lyr) | Each tail call of a function to itself. The function gets a new first block, since no edge may lead to that one |
| [`loop`](loop.lyr) | The same, but only where the compiled WebAssembly takes fewer steps for it |

## The place of the only call

`move` counts each tail call, call, [`ref`](references.md), [`spawn`](threads.md)
and export that names a function. A function with one call or one tail call and nothing
else goes to the place of that. It may have loops and tail calls itself.

- In the place of a tail call it keeps its own endings, so a `return` stays one.
- Behind a call the caller goes on. What stands there gets a block of its own, whose inputs
  are the results, and a tail call of the function becomes a call.

No code stands twice once [`uncalled`](README.md#passes-on-calls) has dropped the old one,
so no function is too large for it. Three things stop it:

- The function around the call may have at most 96 blocks then, as for
  [`embed`](embed.md#how-large-the-code-gets). The passes on one function cost more for more
  blocks. If its calls bring more, only the functions with the fewest blocks go.
- A function without a `return` and without a tail call never comes back. No way would lead
  to what stands behind its call, so it stays.
- What it costs has to [fit in the request](#what-a-move-costs).

A function that only returns what it gets goes to each tail call, whoever else needs it.
The constructor of a vector is one: it takes three numbers and gives them back. Its call at
the end of a small function kept [`inline`](README.md#passes-on-calls) from that function,
so the usual order has a `move` in front of the last `inline`. A step of the
[physics engines](../../lyren/examples/realworld/physics/README.md) had up to 182 calls of
one such function. Without them it takes 4 % less time in space, 20 % less in the plane with
AVX2, and 36 % less in space with one contact at a time. No tool of the workspace changed
its size by more than 200 bytes.

The pass takes the bodies as they were before it. So a chain of functions needs some
rounds until all of it is one function. Each has an `uncalled` behind it, since the next
round would count the calls of the old bodies too, and so each makes a chain half as long.
The generator [cuts a long function](../../lyren/generate/parts.md) into such a chain, and
the loop of an n-body program has four of them. `all` makes them one in two rounds, and only
then does `jumps` find the loop. A third round takes the functions whose only other call was
the one that `jumps` made a jump, and joins chains of up to eight. So it has a `jumps` too.
All of this comes behind the last `embed`, for a function that has taken others with it is
too heavy for that pass.

[Tools and programs](../../.x/bench/calls.md#functions-with-a-single-call--2026-12-28)
get 2.8 and 3.7 percent smaller by what goes to its only call, and most of them faster.

## What a move costs

The price of a pass is for the dearest module that it may get. `move` writes and checks a
function as a whole if it takes others, and that is not in its price. So the pass adds up
what the [request](README.md#size-of-a-request) really costs, and spends only what is left:

- Reading, checking and writing a function takes at most 52 units for each instruction, 20
  for each unit of its work and 600 for itself. A module in JSON takes less than one in
  [Wire v2](wire.md), but both have to get the same answer. If all instructions of a large
  module are `read`, the request pays less for it than it costs.
- A function that takes others costs three quarters of that once more, both for its own code
  and for what comes to it. In a chain each function takes the next one, so all of the code
  counts twice.
- If a function would cost more than is left, its calls stay. If no function takes another,
  the pass costs its price.
- If less than 10 units for each one of work are left beside the price, the pass
  [stops](groups.md#a-pass-in-several-requests) where that is enough, and the next request
  goes over the other functions.

Until 2026-12-28 nothing counted this. A module of 1,000,000 units, all of them reads in
a chain of tail calls, ended with `Out of fuel after 75 billion steps`, in Wire v2 already
one of 700,000. Now the pass leaves some of these calls, and no such chain takes more than
73 billion steps.

## Loops

A processor needs the same moves for a tail call and for a jump. The jump also keeps the
frame of the function, and the passes behind it see a loop. So `all` uses `jumps`.

`loop` counts steps of the compiled WebAssembly before it changes a function. A tail
call takes one step for each input and one for the call. A jump takes two for each
input, since it also stores the value, and one for the branch. An input that no turn
changes costs the jump nothing, once `inputs` has dropped it. For n inputs, of which m
change, and t turns in each call of the function, a loop pays if

```text
(t + 1) * (2 * m + 1) < t * (n + 1)
```

The new first block makes the one jump more. A module does not say how often
a function turns, so the pass takes t as 8. If a call makes fewer turns, it
loses at most 2 * m + 1 steps. The engine confirms these counts in
[steps.txt](../../tests/compiler/coda/graph/steps.txt).
