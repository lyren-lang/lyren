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
| [`jumps`](loop.lyr) | Each tail call of a function to itself. The function gets a new first block, since no edge may lead to that one. Or the one call to itself that only [has an operation behind it](#work-behind-a-call-to-itself) |
| [`loop`](loop.lyr) | The same, but only where the compiled WebAssembly takes fewer steps for it |

## The place of the only call

`move` counts each tail call, call, [`ref`](references.md), [`spawn`](threads.md)
and export that names a function. A function with one call or one tail call and nothing
else goes to the place of that. It may have loops and tail calls itself.

- In the place of a tail call it keeps its own endings, so a `return` stays one.
- Behind a call the caller goes on. What stands there gets a block of its own, whose inputs
  are the results, and a tail call of the function becomes a call.

No code stands twice once [`uncalled`](README.md#passes-on-calls) has dropped the old one,
so there is no limit on instructions alone. Four things stop it:

- The function around the call may have at most 96 blocks then, as for
  [`embed`](embed.md#how-large-the-code-gets). The passes on one function cost more for more
  blocks. If its calls bring more, only the functions with the fewest blocks go.
- A function without a `return` and without a tail call never comes back. No way would lead
  to what stands behind its call, so it stays.
- At an ordinary call the two frames would share their slots. The values that can
  live at once have to [fit together](#values-over-a-call).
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
Where only that makes a chain call itself, the loop has a single call from then on, and a
fourth round takes it to that place. The pairs of the n-body program were such a loop. A
step called it four times with 27 inputs, each `f64` as two words, and takes 33 % fewer
instructions on AArch64 without that. All of this comes behind the last `embed`, for a
function that has taken others with it is too heavy for that pass.

[Tools and programs](../../.x/bench/calls.md#functions-with-a-single-call--2026-12-28)
get 2.8 and 3.7 percent smaller by what goes to its only call, and most of them faster.

## Values over a call

A caller can keep 120 loads until after a call, and the callee can have 120 of
its own ([#4559](https://github.com/lyren-lang/lyren/issues/4559)). Each
function fits by itself. Together they can run a lowerer out of slots.

For an ordinary call, `move` asks whether the sum of the two peaks fits the
[smallest frame](../machine/README.md#where-values-live), with 200 slots.
It allows two slots per value if the module has vectors. A tail call needs no
such test. The caller has finished.

Usually even the total number of values fits. Otherwise the pass computes a
bound once per function. A value read outside its block counts throughout the
function. Within a block, a value counts from its definition through its last
use. One walk records those uses, including edge arguments. A walk in value
order counts how many lives start and end before each definition. The sum of
the peaks can leave a call in place even when few values actually cross it.
This estimates pressure before register allocation. The lowerer still checks
the allocation it makes.

In `v100` of [apart.lyr](../../tests/compiler/coda/graph/apart.lyr), `f0` keeps
100 reads over its call of `f1` until the next block. `f1` keeps 100 more. Both have a
final unused read, so there are 202 values but only 200 live at once after the
move. With 101 reads each the call stays. With 120 the call must also stay through `all`.
The [Darwin threads suite](../../tests/compiler/darwin/README.md#programs-with-threads)
lowers and runs a chain of such calls.

## Values kept by sharing

Even in a function without calls, sharing can keep a value alive across
a loop. In `x93` of [crowded.lyr](../../tests/compiler/coda/graph/crowded.lyr)
the loop needs 93 masks that the block before it also computes. Each mask
dies at its `xor`. Reusing all of them keeps them beside the 93 results
from each block. Then no [lowerer](../targets/README.md) has enough slots.

When the number of values alone cannot settle it, `share` asks for the
same [bound](pressure.lyr) as `move`. Two lives that meet in one block can
become one without raising the peak. A value that already counts throughout
the function can also stand for another at no cost, or give its place to
the value that stands for it. Otherwise the earlier value takes one more
place, once for all its new uses. A sum used in other sums and a quotient
used for a remainder need the same check.

In `x93` the bound is 188. The first six masks and their six literals
can be shared. The rest stay in the loop.

## Repeated literals

A [split pass](groups.md#a-pass-in-several-requests) can have the bodies of
both the caller and the callee in its answer. The next request has to read
them before `uncalled` can drop either one. Substituting a literal for an
input used twice also turns one literal into two when
[Wire v2](wire.md#the-graph-of-a-module) comes back into the graph.

When the graph itself limits the growth of a [call
rewrite](passes.lyr) (`inline`, `embed`, `spare`, `absorb`, `move` or `bring`),
[written.lyr](written.lyr) marks the byte width of each literal in the new
function. Its first use already fits. Each further use needs that width
again, including uses on edges. The count is conservative since a literal
without uses gives no room back. The check uses the whole space left after
the following functions, separate from the limit on writing one function.
Only an accepted rewrite reduces the space left for later ones.

An earlier pass in the same request can already have shared literals.
For instance, `inline` may replace a call in a function after the point
where `move` will stop. Count the extra uses in the incoming graph once
before rewriting any calls. Keep that space even if a rewrite later drops
some of the uses. A fresh request, including one that resumes a pass,
already has a separate literal per operand and skips this walk.

In December 2026 a request on `next_generate` wrote 2,399,994 bytes of graph.
Two more copies of 6 bytes put the next read past the 2,400,000 byte limit.
The [small case](../../tests/compiler/coda/wire/README.md#the-way-back) has
room for exactly one of two moves.

## What a move costs

The price of a pass is for the dearest module that it may get. `move` writes and checks a
function as a whole if it takes others, and that is not in its price. So the pass adds up
what the [request](README.md#size-of-a-request) really costs, and spends only what is left:

- Reading, checking and writing a function takes at most 52 units for each instruction, 20
  for each unit of its work and 600 for itself. If all instructions of a large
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

### A second try

Where the target is a processor, `jumps` usually makes a loop of a tail call of a
function to itself. A function that stores an item and returns may need a second
try. It makes room first and then tries again, as in

```lyren
let add : mut stack -> u32 -> () / alloc, state, diverge :=
  | s x -> (
    let n := s.size;
    match true with
      | _ when n < vec.len s.cells -> (s.cells[n] := x; s.size := n + 1;)
      | _                          -> (more s.cells; add s x)
  )
```

A loop would keep `x` across the long work, so even the short way would save
registers for it. Keeping the tail call lets the short way run without a frame.
Every way to a second try must cross a call or an inner loop. A way out without
either must store something in the block that returns or jump straight from the
store's block to that return. A bounds check may skip the store.

If any input changes, the stored item must be an input that every second try
passes in its original position. A new buffer and a new capacity can then travel
with the same item. When the buffer usually needs to grow, setting up the second
call can cost more than the short way saves.
See [store_retry.coda](../../tests/compiler/coda/graph/modules/store_retry.coda).

When all inputs stay the same, any store on that short way counts.
See [second_try.coda](../../tests/compiler/coda/graph/modules/second_try.coda) and its
[result](../../tests/compiler/coda/graph/modules/second_try_apart.coda).

## Work behind a call to itself

A recursion over a list often adds its own number to what the rest gives:

```lyren
let sum : ref (vec u32) -> u32 -> u32 -> u32 / state, diverge :=
  | xs i seed when i < vec.len xs -> xs[i] + sum xs (i + 1) seed
  | _ _ seed -> seed
```

The call is not in the last place, so each step kept a frame and came back to it. Where
`jumps` finds no tail call to the function itself, [pending.lyr](pending.lyr) looks for
one such call with an addition, a product, an `and`, an `or` or an `xor` of words behind
it. These are associative and commutative for all inputs, as they wrap. So a turn can do
its part before the next one starts, and [unwound.lyr](unwound.lyr) writes the loop:

```text
@sum(%0: i32, %1: i32) → i32 {          @sum(%0: i32, %1: i32) → i32 {
^0:                                     ^0:
  enter 16                                %2 := room
  ? %0 { 0 ↦ ^2, _ ↦ ^1 }                 → ^1(%0, %1, 0:i32, %2)
^1:                                     ^1(%3: i32, %4: i32, %5: i32, %6: i32):
  %2 := %0 × 4:i32                        %7 := 15:i32 <u %6
  %3 := ld32 [%2]                         chk %7
  %4 := %0 - 1:i32                        ? %3 { 0 ↦ ^3, _ ↦ ^2 }
  %5 := @sum(%4, %1)                    ^2:
  %6 := %3 + %5                           %8 := %3 × 4:i32
  leave 16                                %9 := ld32 [%8]
  ← %6                                    %10 := %3 - 1:i32
^2:                                       %11 := %9 + %5
  leave 16                                %12 := %6 + -16:i32
  ← %1                                    → ^1(%10, %4, %11, %12)
}                                       ^3:
                                          %13 := %5 + %4
                                          ← %13
                                        }
```

`%5` has what the turns so far have added. It starts with the number that changes nothing,
and each return takes it along.

**The room stays exact.** A run can tell how deep a recursion is, since each step takes
[room](frames.md). `%6` is the room that the same step had at its start. An `enter n`
becomes a check of `n - 1 <u %6`, which traps for the same rooms. A `room` becomes `%6`
less what the step has taken by then. All of them stay at their places among the loads,
the stores, the output, the `spend` and the traps of all steps. So a run ends at the same
step for each room and each budget, and the line `the call stack is full` of a
[program](../../lyren/coda/recursion.md#the-question) comes at the same depth. The function
takes no room itself any more, so its caller finds as much as before when it returns.

A function keeps its call if one of these holds:

| It stays | Why |
| --- | --- |
| Another call to itself, also in the last place, or a tail call | There is no single next turn. `jumps` makes a loop of a tail call first, and a later `jumps` can take the other call |
| Any instruction behind the call but literals, operations on words that cannot trap, and `leave` | A load could see what deeper steps store. Everything else would come before the output, the traps and the units of those steps |
| A subtraction or a comparison of the result, a float, two different operations, or the result twice | The steps cannot be done in the other order |
| A step that takes no room | Only the stack of the machine ends such a recursion. What that means is [an open question](../optimizations/order.md#questions) |
| A call of a function that [can tell](aware.lyr) how much room is left | It would find the room of the first step. An import tells nothing unless its reach is `!all` |
| A thread, an atomic form, a reference or owned memory | The pass does not know these |
| A jump behind the call to a block that only it leads to | `line` joins the two before |

The [examples](../../tests/compiler/coda/graph/modules/pending_turns.coda) have one function
for most of these rows, next to their [loops](../../tests/compiler/coda/graph/modules/pending_turns_loop.coda).
The program of [#10886](https://github.com/lyren-lang/lyren/issues/10886) has a sum, a
product and an `xor` like this over 1,024 words. On an M2 Max it took 5.88 billion
instructions and as many cycles before, and 2.84 and 0.71 billion with the loops.

## Values beside a rare call

The [lowerer](../machine/README.md#where-values-live) gives a value one spot for its
whole life, and a call leaves five registers for words alone on x86-64 and seven on
aarch64. A loop that calls in only one arm used to load and store the values past those on
every turn, also on turns without the call. [aside.lyr](aside.lyr) passes such values to
the arm as inputs, and the arm passes them on to the block behind it:

```text
? %t { 3 ↦ ^slow, _ ↦ ^next(%x) }     ? %t { 3 ↦ ^slow(%a), _ ↦ ^next(%x, %a) }
^slow:                                ^slow(%b: i32):
  %r := @f()                            %r := @f()
  → ^next(%r)                           → ^next(%r, %b)
^next(%y: i32):                       ^next(%y: i32, %c: i32):
  ... %a ...                            ... %c ...
```

Now only `%b` lasts over the call. The edges move the values, and the others keep their
registers. [splits.lyr](splits.lyr) holds the names and [joined.lyr](joined.lyr) writes the
inputs. Every name has the value of the old one wherever it holds, so the choice of the
values decides about speed only:

- The loop needs a way through a whole turn without a call. An arm is what one block
  behind that way dominates, and it may lead to one block behind it, out of the function or
  to the next turn.
- The value is made in the loop. One from in front of it lasts through each turn anyway.
- It is read behind the call in the arm or in what the block behind the arm dominates, and
  in no block that a run can reach around that one in the same turn.
- There are more words than registers for them. A float or a vector always goes, as a call
  leaves no register for one alone.

Each function is looked at as a whole too. Its quiet way leads from its start to a return
or a call in the last place, and no run comes to one of its blocks from behind another
call. There each word that an arm keeps over a call gets a name, however few they are.
Then the way without a call has no value in a saved register or a slot, and
[the frame](../machine/framing.lyr) opens behind it.

Each new row in a split also needs a value number in the function. Reserve
the names on entry and exit together. With only the first, the original
value would still live across the call. Arms that share an exit can use
one name there, so a single free number can still suffice for another arm.

Where an arm with a call leads back to the other way, the frame is open behind it on both
ways. So new names there would only move values, and `groups` of
[the library](../../.x/bench/std/README.md) took 1.9% more instructions with them. In
[cold_arms.coda](../../tests/compiler/coda/graph/modules/cold_arms.coda)
([result](../../tests/compiler/coda/graph/modules/cold_arms_less.coda)) the arms of `sides`,
`beside_loop` and `spoiled` get names. `through` leads back, a loop with a call stands in
front of the return of `turning`, and `always` calls on each way.

A function gets at most 16 such blocks and 1,023 new inputs, and the search may look at 32
times as many blocks as the function has. In
[rare_calls.coda](../../tests/compiler/coda/graph/modules/rare_calls.coda)
([result](../../tests/compiler/coda/graph/modules/rare_calls_less.coda)) `rare` and `two`
change, and so does `real` with its float in
[rare_reals.coda](../../tests/compiler/coda/graph/modules/rare_reals.coda). `always` calls on
each turn, `few` has registers for all, `leaves` reads only two words behind its call,
`shared` has another way around the block behind the arm, and the arm of `escape` leads out
of the loop.

## A comparison for two switches

x86-64 branches on the flags right behind a comparison. A second switch on the same answer
needs it as a number, which takes `setb` and `movzx` there, a register on the way and a
`test` later. [repeats.lyr](repeats.lyr) puts the comparison in front of that switch again,
where one `cmp` takes the place of the `test`.

Each reader of the answer has to be a switch, or the number is needed anyway. The second
operand is a literal. Usually another reader still needs the first operand at the later
switch, so the comparison does not extend its lifetime. In
[asked_twice.coda](../../tests/compiler/coda/graph/modules/asked_twice.coda)
([result](../../tests/compiler/coda/graph/modules/asked_twice_less.coda)) `ended`, `read` and
`between` each miss one of these conditions.

An i32 made just before the comparison can take the place of the answer if the first switch
immediately follows the comparison. Only the literal on the right may come between the word
and its comparison. In [fresh_words.coda](../../tests/compiler/coda/graph/modules/fresh_words.coda)
([result](../../tests/compiler/coda/graph/modules/fresh_words_less.coda)) `clamp` keeps the
sum and `loaded` keeps the original word across a store. Only the comparison runs again.
`carried` passes the answer on an edge, `apart` spends fuel before the first switch and
`wide` would keep an i64 in place of an i32. All three keep the answer.

In `across`, [aside](aside.lyr) gives the answer a new name in the arm that calls. This
counts as an edge use even before [splits](splits.lyr) writes the argument. Otherwise a
comparison in one predecessor could supply the name on a path that never ran it.

Each local copy gives the answer a new name. All later switches on that answer must have
their own copies, since one switch may be on a different path from the next. The pass
allows up to 64 copies per function. After accounting for new inputs around calls, it
reserves two values per copy, one for the result and one for the literal on reading
[Wire](wire.md) again. Each failed search costs one place in the resulting budget.
If a group cannot fit, the pass leaves its answer alone.

aarch64 makes the number in one instruction and tests it in another one, so it gains nothing
and keeps the answer.
