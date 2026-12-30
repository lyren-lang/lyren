# Captures

How the [reference evaluator](README.md) runs a clause value or a future
that names bindings of the frame that made it.

A clause value or a future captures, where it is made, each named
binding of the frame that makes it, ahead of what that frame captured
itself. Its body sees its own inputs and locals first, then its
captures, then the unit's declarations, even once the frame that made it
is gone. A call's arguments still run in the caller's scope, so a
caller's local never leaks into the body.

```text
$ printf L | cat - capture_escape.image | interpret | observe
entries 0 body - drops - value 5
```

Here `make` returned `(| () -> n)` and main called it after `make`'s
frame ended.

A capture shares its value, so it may own no resource and hold no
future, which `.await` consumes. The checker moves into a clause value,
where it is made, each owner that its body consumes, and lends the
owners that it only lends. The [resolution stream](../elaborate/requests.md)
marks uses that move a whole outer local. An unmarked use still needs
the walk below, as does a run without resolutions. Returning a captured owner by
name moves it out, as in `(| () -> x)` and `future x`. For each clause
the walk checks the guard too, but looks for the result in the body alone.
It follows the last expression of a sequence, as in `future (give_turn (); x)`
or the [clause that returns a pair](../.x/tests/ownership/owners/repeats.lyr).
Each component of a [returned product](../.x/tests/ownership/sharing/contents.lyr)
does the same, even inside another product or a consuming argument such as
`box (x, y)`. The label in `x := y` names a field. A call in a component
still follows its input, so `(arc.downgrade x, y)` lends `x` and moves `y`.

A match takes its subject even if its result is only an operand.
In `future ((match b with | box n -> n) + 1)`, the child owns `b`
from construction. The [one-page replay](../../tests/compiler/coda/next/owned_cleanup_programs.txt)
checks a child that never starts, one cancelled at a turn and one that
resumes to take the box apart. A call with a `ref` input keeps its loan.

In `(| () -> f 7)`, if `f` is a [partial application](calls.md) that owns
an argument, the call takes that argument. The clause therefore takes `f`
when it is made. In [INF.USE.032 and 035](../.x/tests/inference/usage/calls.lyr)
the ticket leaves `later` with the clause. Calling the clause gives the ticket
to `consume`. Dropping the clause uncalled drops the ticket with it.

For a clause value called as `f n`, look only at the live owners that the
clause took when it was made. A consuming use in its body put them there.
A delayed call takes that clause with its owners. A shared capture or a
capture inherited from the maker says nothing about consumption.
In [INF.NAME.085 and 206–208](../.x/tests/inference/names/functions.lyr),
the token goes to `end` when the delayed call runs and drops in `main` if
the call is abandoned. A callback that only lends its token can run twice.

Each [match arm and nested clause](../.x/tests/ownership/owners/repeats.lyr)
has its own result. In `match take with | b when b -> h | _ -> handle 2`
the first arm moves `h` to the caller. If the guard fails, the clause
keeps `h` and drops it when the clause value goes out of scope.
In a [nested future](../.x/tests/ownership/sharing/joins.lyr)
the inner body determines which expression returns the owner. The outer
body still determines which local names are in scope.
A bare statement `x;` consumes and drops it
instead. For a call of a declared function, a `ref` or `mut` input lends
the argument and any other input consumes it. If there are several
clauses, all must lend or all must take that input, at its own position. Where some lend
it and others take it, only a capture of an owner is refused. A number is copied then,
and the call is unsupported when it runs if the first clause says `mut`, which asks
the copy for a loan, or if the clause that runs writes the number. Where all lend it
and one writes `mut` there and another does not, a number is unsupported 5, since
whether the call writes cannot be told. A pattern below a signature writes no type and
says nothing of either. `cell.set` lends
the cell and consumes the contents. `.await` consumes its future. `ref e` lends
`e` as a `ref` input does, so an owner stays with its place, and a number that
it shows of a record with an owner is copied out, see
[RUN.UNIT.380–386](../.x/tests/evaluation/units/futures.lyr). A written type spells
its words too, so after `let (k : ref (arc t)) := e;` in a body a later `ref c` or
`arc.view c` there is untold.

A `ref` input copies such a number, as does an input that its clause never uses, and a
`mut` input keeps the loan, whether the function is declared, held by the maker, partly
applied too, or bound by a `let` of the body, under a second name too. A type letter
takes the kind from such a function, also from one that a partial application was
given, and from a loan that the maker holds in an input whose type a signature writes,
see [RUN.UNIT.387–400](../.x/tests/evaluation/units/lent_numbers.lyr). Where the walk
finds that the number is lent but not which of the two it is, as for a letter that
takes it from an input whose pattern is written, as `(r : ref t)` or `(r : mut t)`,
also below a signature, the use is unsupported 5. Where it finds no input at all, as
for a name that an arm binds, it copies the number. A call in the same body that would
write a field of it is then unsupported 3, as `h s.n` in `f s.n + h s.n` where an arm
binds `h`.

A write `p := e` or `p.x := e` lends the
owner `p`, and so does a use of its part `p.x` that such an input lends. A part that is a
number, a truth value or a text is copied, unless it goes to an input that may write it.
So is an option, sum, tuple or record whose value holds only such things. In
[EFF.TASK.850](../.x/tests/effects/tasks/sharing.lyr) a task takes both dimensions
of a shelf by value. The cell beside them stays with the shelf. The checker moves
no part out of an owner in a clause, so the walk need not tell a copy from a move there.
A `match` or a `let` pattern on an element leaves it where it is, so it lends the owner,
or copies an element that owns nothing.
An element `p.x[i].y` is such a part, and the walk reads its indices too. The first
element where the clause is made tells for all, so nothing is told of an empty array or
vec. `vec.push` consumes what it adds and lends the vec, and the other operations
on a vec lend it.
Any other use of a part leaves the use untold. That callee
must be the one the body calls at run time: no local or capture of the
maker, no input of the clause value and no pattern of the body before that use
may spell it. When a single arm names the whole subject, the walk can
follow a named function through that binding. In
[the consuming case](../../tests/compiler/execution/cases/lend_match.lyr)
the call uses the subject's mode even though the arm hides a reader.
The binding is visible in the arm body. A closer local can hide it,
and a pattern on a component gives no such alias.
A direct call through a single typed callback input is
also known when its first argument has a named nominal type. In
[`(| (probe : handle -> u32) -> probe h)`](../../tests/compiler/execution/cases/lend_shadow.lyr)
the callback consumes the handle, even if a declaration named `probe` would
borrow it. [Without the annotation](../../tests/compiler/execution/cases/lend_untyped.lyr)
the walk alone leaves the use untold. The checker marks the move in both
cases, including when the function comes from a component of a pair.
An input that a type letter types lends when the letter stands for a loan, as in
[calls](README.md#ownership-at-run-time). The body did not run yet, so the
walk reads the arguments before that one as they are written, as `size` in
`(| () -> apply size h)`: a function or a loan that the maker holds, a
declared function, alone or with some of its arguments, or a constructor.
For a function argument the walk also follows up to 32 plain local aliases
in the body. In [letter_local](../../tests/compiler/execution/cases/letter_local.lyr)
the callback passed to `apply` is the local `f := close`. It consumes the
handle even though the function that the maker holds in `f` would lend it.
Each step looks up the name at the initializer. A computed callback, as in
[letter_computed](../../tests/compiler/execution/cases/letter_computed.lyr),
leaves the walk without an alias. Here too the checker supplies the move,
as it does beyond the alias limit in
[letter_past](../../tests/compiler/execution/cases/letter_past.lyr).
Any other argument that may show the loan, as `view r` in
`(| () -> left (view r) h)`, a loan that the call writes in braces and a
name that another pattern of the body binds leave the use untold. A name that the checker
[marks as lent](ownership.md), for reading or for writing, needs none of that, as `xs` in
`(| () -> vec.push 6 (id xs))`. The walk goes past
a local of the body, as `n` in `(| () -> (let n := size h; n + 1))`,
unless its name is a declaration's or `cell`. A local with the owner's name hides it from
the next statement of its scope on. It goes past any
other pattern that does not spell the owner, so clauses by pattern, a handler
and the arms of a `match` may lend an owner or consume it. When one arm consumes
it, the clause value owns it, whichever arm runs. The walk stops at a
twelfth nested expression that has parts to keep the walk within B0's
native frames at the depth limit. A sequence or parenthesized expression
with no following sibling reuses the current frame. Its children still
contribute their uses alongside those already seen in the enclosing scope.
Where the walk stops, an owner whose name the body never spells still
stays with its place.
A use of a name finds the newest binding of that name, so a binding that a newer one hides, as the arm's
binder `h` in `match n with | h -> ...` hides an input `h`, is never
named by the body and stays with its place, whatever the body does with
its namesake. An input that every clause of the clause value binds
hides a place the same way: beside a handle `f`, `(| (f : u32) -> count
f)` counts its input, and the handle stays with its place. An input that
spells the name otherwise, in one clause of several or in a type, leaves
uses that the walk, which reads names by their spelling, cannot tell
from uses of the place, so such a clause value is unsupported 5.

- An owner that every use lends stays with its place, and the capture
  keeps a view of it.
- When the uses only copy parts of an owner out, the capture keeps a copy of the
  record or the array without what owns something, so the clause may outlive the owner. A
  name for a loan of an element counts like the owner, since both end together. An element of
  an array counts if every index is a numeral, and the element that it names tells whether
  it owns something, since `none` may stand beside a `some` with a box. With any other
  index, and for an element of a vec, the capture keeps the view, as the checker has it. That copy is the
  copy that chapter 28 asks for where a borrowed capture would escape.
  A slice and a loan of a whole array keep their view in any case. Neither owns what it
  shows, and the records of the elements stay after the array has gone, so a run gives
  the number of `s[0].n` without showing that the clause holds a copy. Only the native
  runs of [TYP.ARRAY.318 and 328](../.x/tests/types/arrays/captured.lyr) and of
  [hidden_captures.lyr](../.x/tests/types/arrays/hidden_captures.lyr) tell.
- A range of an owner, as `xs[0..2][1].n` where the clause names the array `xs` itself, is
  an unsupported capture. A name for the slice in front of the clause runs.
- An owner that a use consumes moves into an owned capture where the
  value is made: the clause value or the future then owns the handle,
  moves like a resource, and drops it when it is dropped, even if it
  never runs, as 28-computation asks of abandonment before invocation.
  Taking the newest capture can leave an earlier one in place. A
  [last call](calls.md#calls-in-last-position) must keep the frame that
  will drop it, as in [MEM.OWN.374](../.x/tests/ownership/owners/repeats.lyr).
  The body's consuming use takes the handle out, once: a second call
  finds it moved, invalid 1. Several owners may move in, and
  28-computation builds them in the order of the body's first uses and
  releases them in reverse, whatever the order of their bindings:
  dropped unrun, `(| () -> shut file buffer)` destroys the buffer, then
  the file, and `(| () -> shut buffer file)` the file, then the buffer.
  Like any move, it conflicts with a loan of the owner that is pending
  for a call around it, as in `reserve h (apply (| () -> close h))`:
  invalid 6 where the value is made.
- What a running clause value or future owns moves on in the same way into a
  value that its body makes and that consumes it. In
  `(future (future (shut h))).await` the outer future owns the handle until it
  runs, and then the inner one does.
- An owner of a future is an owner like any other: a clause that awaits
  a captured future owns it, so calling it twice ends invalid 1 rather
  than awaiting the future twice.
- Any other owner of a resource or a future that the body names makes
  the clause value or the future unsupported 5, and so does a view of a
  future, by its spelling, even in a text or as a shadowing input.

```text
$ printf L | cat - capture_lend.image | interpret | observe
entries 0 body - drops check value 5
```

Here the clause value lent `check`'s own handle to `probe`, and
`check`'s frame dropped it after the call.

A view, such as a `ref` or `mut` input, only lends what its owner holds,
and nothing can consume a loan, so a capture keeps a view as it is, and
so the input of a lent temporary, whose callee's frame still drops it.
The body uses it as the view itself would be used: a consuming use
gives a loan, and a use after the owner dropped the resource, as when
the clause value outlived that owner, is invalid 5.

```text
$ printf L | cat - capture_view.image | interpret | observe
entries 0 body - drops own value 5
```

Here `peek`'s clause value lent its view of `own`'s handle to `probe`,
and `own`'s frame dropped the handle after the call.
