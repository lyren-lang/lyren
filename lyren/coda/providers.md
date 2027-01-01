# Choosing a provider in Coda modules

`with (alloc p) (e)` runs `p` once under the surrounding provider. Then `p` serves the
requests of `e`, as in [`lyr run --interpret`](../interpret/storage.md), also those of the
functions that `e` calls. [providers.lyr](providers.lyr) lowers it.

## Bodies that ask nothing

With `alloc r`, `(cons (5, rest))` needs no slot when `rest` is an existing `box list`,
since the [placement rule](../.x/spec/25-placement.md#finite-representation-and-costs)
puts `cons` in line. Even an empty arena suffices, and the list can outlive it. See
[RUN.UNIT.277 and .278](../.x/tests/evaluation/units/boxed_sums.lyr) and [`boxed_scope`
in suite 75](../../tests/compiler/coda/next/memory_programs.txt).

[properties.lyr](properties.lyr) checks the whole body, including each payload. It
accepts numbers, truth values, `none`, locals it can pass on directly, tuples, nullary
constructors and inline sum constructors built from those forms. Such a scope evaluates
`r` and then the body, in every mode.

## The word of the provider in place

Any other body is for Program mode. A word of the request header, behind the free lists,
holds the address of the counter of the provider in place. It is 0 for the heap, as the
memory is at the start.

- A scope saves the word, writes the address that `p` gives and lowers the body without
  tail calls. Behind the body it writes the saved word back. So a function that calls
  itself from there is a recursion that is no tail call, which the program may refuse as
  `unsupported memory`.
- A failure that leaves the body writes it back too. The saved word is an entry among
  the [owners](drops.lyr), so each exit that drops what the body holds restores it, in
  the reverse order of the scopes, and an `attempt` inside of the body leaves it alone.
- A `box`, a `string.copy` or a text with holes asks the provider that the word names when
  it runs. So a function or a closure asks where it runs, regardless of where it was made.

## A request

| Step | Rule |
| --- | --- |
| No provider | Take a block from the heap |
| A counter at 0 | No block, and the request is `fail oom` |
| Otherwise | Take a block and count it. A heap without one keeps the slot |

`box e` runs `e` first, so a refused request drops the value. `box.init e` asks first
and skips `e`. The slot stays spent when `e` then fails, and a drop gives no slot back,
as [chapter 25](../.x/spec/25-placement.md) lets an arena do.

[`string.copy`](joined_texts.lyr) reads the source span first. It asks for one
slot and a block for the four-byte length and the bytes. A full provider or heap
raises `oom`. The copy can outlive the source, and the [drop](joined_texts.lyr)
returns the block as for a text with holes. See
[prov_copy](../../tests/compiler/coda/next/provider_programs.txt).

A text with holes evaluates them once from left to right and then makes the same request
for its whole length. A refusal writes no byte, and nothing evaluates a hole again. An
empty copy or text takes a block but no slot, as
[chapter 14](../.x/spec/14-data.md#literal-ownership) asks. See
[prov_joined and prov_grown](../../tests/compiler/coda/next/provider_programs.txt).

`vec.empty ()` saves the word in the vec header. `vec.empty_in p ()` saves
the address of the counter of `p`. On growth, [both](vecs.lyr) read the
saved address. Zero skips the slot check and debit. A nonzero counter
pays only after a successful extension or replacement of the buffer.
See [captured_provider](../../tests/compiler/coda/next/vec_programs.txt).

A request may be lowered before the scope that serves it. So
[`fr_find_scopes`](providers.lyr) goes through the node records first, and only in a
program with such a scope does a request read the word. In a program whose modules are
[built apart](split/README.md) the scope can be in another object, so each object reads it.
Other modules are as before.

## What the end of an arena costs

An arena counts requests and has no blocks of its own. They come from the heap of the
program and go back to it one by one, when the drop of their owner walks over it. The end of
the scope of an arena does nothing. So [`storage`](../../.x/bench/awfy/storage.lyr), which
makes a tree of 5,461 nodes in an arena, walks over all of them again at the end of a round.

Could the whole arena go at once? On 1 January 2027 a copy of the finished module got the
blocks of each round from one run of addresses, and its drop only set that back to the start.
It took 239 instead of 338 million cycles on an Apple M2 Max. That is the most that is to
gain, 29 %. Three things are missing for it:

- **Blocks of its own.** The free lists are those of the whole program. An arena needs its
  own run of pages, and a block needs a way to tell where it came from.
- **The fact that all of it is dead.** The checker stops a function whose result may still
  need its own arena, `N31`, so nothing from there is alive behind it. But it does not
  say which drops are of values from that arena alone. A tree can also have nodes that
  came from the heap, and those have to go back.
- **No observable drop.** A node that owns a value with a destructor has to be visited, in
  the same order as now. The rows `owner_` of
  [owner_programs.txt](../../tests/compiler/coda/next/owner_programs.txt) compare that.

Until then the cost of a leaf is the search for the size of its block. The leaves of
`storage` have one to ten words in any order, so a chain of comparisons went another way
each time. Up to 64 bytes `rt_req_class` adds three comparisons now, without a branch. That
takes 330 instead of 349 million cycles, with 1.4 % more instructions.

## What is refused

Such a body in a library or a world, whose recursive sums lie in the bump heap and would
charge nobody. A library or world also refuses `string.copy` at the call.

## Where a counter lies

A provider is the address of its counter. The counter of `arena n` is a slot in the
frame of the function that makes it, and only the first `arena` of a constant of type
`provider` has a slot of its own. So a function that makes a counter in its frame, and
whose result or failure can hold a provider or a function, is refused as
`unsupported memory` at the `arena`, in every mode and with or without a scope. That
takes in a constant with a second `arena` and one that holds providers in an array.

Such a constant has its counter in the request header of the program. In a
[separate build](../build/next.md#modules-and-files) the object of its module holds the
counter instead, in front of its texts, for at most 16 of them. No text is looked up
there, since the program writes the counter. An object whose code reaches the arena of
another module is refused as `unsupported memory`, and a 17th arena stops at
`limit bindings`.

What a function gives from an input or a constant is still there. Only the types are
asked, though, so a function that makes a counter for itself and passes on a `cell`, a
`ref`, a `mut`, a slice or a vec of providers is refused as well. A sum that names
itself holds what its constructors hold, so a list of numbers holds no provider. The
walk goes 12 types deep, counting the fields of a record or the components of a product
as one, and takes what lies deeper to hold a provider. Small groups of sums that name
one another meet that limit too, since each `option`, `box` or product on the way is a
level. A chain of five through `option (box …)` is one case of many. A result and
failures with more than 256 declared types between them are refused too.

The checker refuses the other ways out: a vec that leaves its arena, a returned
closure that names a local one, and a write of `arena n` into a place of the caller, as
in `slot := arena n`, `mem.replace slot (some (arena n))`, `cell.set c (some (arena n))`
and `vec.push (arena n) xs`. Only the checker stops these writes, since no result or
failure shows them, and it calls three of the four `unsupported` rather than rejected.
Once it takes one of them, the lowering has to refuse it too. The `arena_*_caller`
attacks on [ownership](../../tests/soundness/ownership) fail on that day.

## Functions that give a provider

In a program a call of such a function runs in its own place ([given_providers.lyr](given_providers.lyr)): `make 2` with `| n -> arena n` becomes `(let n := 2; arena n)`. The counter then lies in the frame of the caller, and no function gives it. This also holds for a provider in a tuple, a record or a sum, for a handler as `alloc p`, and for a function that a `let` names, which goes once all of its uses are calls. The call stays as it is, and the rules above refuse it, for:

- a function at all types and a function value;
- a future that is not awaited where the call is, or whose maker takes an owner;
- an input that is a loan, since a `let` has no place for it;
- more than 64 such calls in a program, copies included.

A maker whose body is a future gives the provider where the call is awaited: with `| n -> future (arena n)`, `(make 2).await` becomes `(let n := 2; arena n)` too. The work of such a future runs in the turn of the caller, so a `give_turn` in it works as before.
