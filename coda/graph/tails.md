# Tail calls as jumps

[Passes on calls](README.md#passes-on-calls)

A program of S0 turns with tail calls, and goes on to its next part with one. Each of them
costs moves into the places of the inputs, a branch, and what the next function does at
its start. The other passes also stop at a call: they know nothing about the inputs of a
function, and nothing moves in front of a loop that is none. Three passes make jumps of
tail calls.

| Pass | What it changes |
| --- | --- |
| [`move`](move.lyr) | The only tail call to another function, if nothing else needs that one. Its blocks take the place of the call |
| [`jumps`](loop.lyr) | Each tail call of a function to itself. The function gets a new first block, since no edge may lead to that one |
| [`loop`](loop.lyr) | The same, but only where the compiled WebAssembly takes fewer steps for it |

## The place of the only call

`move` counts what needs each function by its name: a tail call, a call, a
[`ref`](references.md) or an export. A function with one tail call and nothing else goes to
the place of that. It keeps its own endings, so a `return` stays one, and it may have loops
and tail calls itself. No code stands twice once [`uncalled`](README.md#passes-on-calls)
has dropped the old one, so no function is too large for it. Only two things stop it:

- The function around the call may have at most 96 blocks then, as for
  [`embed`](embed.md). The passes on one function cost more for more blocks.
- The pass takes the bodies as they were before it, so a chain of functions stands twice
  until `uncalled` runs. All copies together have at most three quarters of the work of the
  module.

A chain of three functions needs two rounds for that reason, and `all` has two. They come
behind the last `embed`, since a function that has taken others with it is too heavy for
that pass.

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
