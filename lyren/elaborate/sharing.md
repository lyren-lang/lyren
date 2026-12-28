# Shared owners at a task boundary

The [checker](sharing.lyr) recognizes `rc t`, `arc t`, `mutex t`, `rw_lock t`,
`guard t` and `read_guard t` as types of one argument. Each handle moves, even
when `t` copies. A declaration or import that gives the name another meaning
still wins. See [chapter 21](../.x/spec/21-resources.md#sharing-and-asynchronous-work).

## Strong and weak handles

`rc.new x` and `arc.new x` take ownership of `x` and request one slot from the
current provider. Their row includes `alloc, fail oom`. A failed request
drops the input. The [three count operations](counted_words.lyr) borrow
one handle, change its count state and may fail with `out_of_range`.

| Operation | Input | Result |
| --- | --- | --- |
| `clone` | Strong or weak | A new handle of the same family and strength |
| `downgrade` | Strong | Weak |
| `upgrade` | Weak | `some` with a fresh strong handle, or `none` |

The checker infers the weak type. Both kinds move and carry the storage
region of the same control block. Both obey the family's transfer rule.
The checker refuses an escape from a temporary arena even for a weak
handle. Construction requires a payload free of loans and linear duties.

A function may count a value of its type parameter, as in
`let counted : t -> rc t / alloc, fail oom := | x -> rc.new x`. Then each use of it may
let `t` stand for no type with [a loan](../../tests/soundness/ownership/counted_letter_lends.lyr)
or [a lock](../../tests/soundness/ownership/counted_letter_locks.lyr) in it.

The [evaluator](../interpret/counts.lyr) clears the payload and drops it
when the strong count reaches zero. It releases the slot when both counts
are zero. In [MEM.SHARE.054](../.x/tests/ownership/sharing/counts.lyr),
`close` drops the last strong handle and destroys `token`. The weak handle
outlives that call. Its release in `main` destroys the `rc` block. The trace
reads `drops close,main destroys token,rc`.

The evaluator schedules one worker. An upgrade cannot suspend between the
zero test and the increment. The [fork and cancellation
cases](../.x/tests/ownership/sharing/counts.lyr) exercise ownership at task
boundaries. They do not test simultaneous access on different processors.

The [native generator](../generate/counts.md#workers) can share counts for
direct `arc` captures, including a box or another `arc` holding plain data.
MEM.SHARE.104 checks
that the parent sees the child's release. The [worker
program](../../tests/compiler/program/shared_counts.lyr) also puts an
upgrade and the last release in separate tasks.

## Payload destruction

For `arc.new (token 7)` and `rc.new (token 7)` the
[cleanup planner](owned_locals.lyr) marks the direct construction. The
[checker](destructors.lyr) verifies the prelude operation and the registered
receiver in its defining module. The block takes that receiver even when
its request for storage fails. Otherwise the last strong release runs
`drop` once, before the remaining fields end. A weak handle keeps only
the control block alive.

The checker accepts a pure destructor or one that logs. It charges `log`
at construction because the provider can refuse the block. After that,
any strong owner can be the last. A function that takes such an owner
needs the effect even for a wildcard input, an owned record field or an
owner it forwards. The checker follows call results, including clones
and upgrades, and charges a consuming capture to the future or closure.
Borrowing the handle or keeping a weak handle adds no release effect.

The [cleanup cases](../.x/tests/ownership/sharing/cleanup.lyr) cover the
last clone, provider refusal, unwinding, owned fields, a fork, cancellation
and missing effects. See [native workers](../generate/counts.md#workers)
for which of these tasks can leave the caller.

## Borrowing the payload

`rc.view` has type `ref {r} (rc a) -> ref {r} a`. For `arc.view` the
input is `ref {r} (arc a)`. The result borrows the payload through that
strong handle. A view leaves both counts unchanged. Upgrade a weak
handle first and take the view in the `some` arm.

The [view cases](../.x/tests/ownership/sharing/views.lyr) follow the
loan through a second handle, a mutex guard and a child task. In
MEM.SHARE.086 the parent lends an atomic cell to its child. It can
drop the owner after `p.await`. Moving that drop before the await
is an ownership error in MEM.SHARE.099.

The view preserves the payload type, including refinements. In
MEM.SHARE.087 a child writes 8 through an `arc` holding an atomic
cell of numbers below 9. Its parent reads 8 through another handle.
The same store of 9 is a type error in MEM.SHARE.102. MEM.SHARE.088
checks an update through a mutex whose two numbers must sum to eight.

## Transfer

`fork` may move the work to another worker. A local future may retain an `rc`.
Forking that same future is an ownership error, including when the future has
a name. A task's result has to cross back too. The [walk](crossing.lyr) looks
through records, products, payloads, loans and captures. It asks separately
whether a worker can take a value (send) or share it (sync).

A body that reads only a field or an element which copies captures that part alone.
So a task may take `r.n` where `r.c` is a `ref (cell u32)`, and `r.c` itself is
refused like the cell. Every other use of `r` in the body keeps its own answer. See
[task_part_hides_use](../../tests/soundness/ownership/task_part_hides_use.lyr).

| Type | Take | Share |
| --- | --- | --- |
| `rc t`, `guard t`, `read_guard t` | Never | Never |
| `ptr t`, `ptr_mut t` | Never | Never |
| `slice t` | sync of `t` | sync of `t` |
| `mut (slice t)` | send of `t` | sync of `t` |
| `arc t` | send and sync of `t` | send and sync of `t` |
| `mutex t` | send of `t` | send of `t` |
| `rw_lock t` | send of `t` | send and sync of `t` |
| A record, also one with a [layout](layouts.md#explicit-layouts) of its own | send of each field | sync of each field |

For example, a mutex grants exclusive access, so an `arc (mutex (cell u32))`
can cross. An `arc (rw_lock (cell u32))` could let two readers change the
same cell and stays local. In a function that sends an `arc (mutex a)` the
caller must establish send of `a`. Substituting `cell u32` works and `rc u32`
fails.

A `slice t` is a shared loan like `ref t`, so a task that takes one still shares the
elements. Two tasks with one `slice (cell u32)` could write one cell at once, as in
EFF.TASK.043, also when an option holds the slice (EFF.TASK.044). Numbers can cross in
one (EFF.TASK.045). A `mut (slice t)` lends its elements to one task alone, like a
`mut` of the array (EFF.TASK.046).

Each kind of type has a row in `passage_of` or in `sent_parts_of`. One without a row
crosses nowhere and is reported as `unsupported sync`. The walk used to let such a type
pass, and so did a slice of cells, a raw pointer and a packed record that lends a cell
(EFF.TASK.047).

A raw pointer says nothing about who else reaches its place, and it copies. Two tasks
with one pointer could write at once, as in MEM.SHARE.257. So it stays with its worker,
also inside of an option or an `arc`. `with unsafe` permits the access and does not
change that. A task can take a pointer to a place of its own, as in MEM.SHARE.258, and
a future that stays on that worker may hold one. When a second future captures the
first, it takes the same pointer with it. Forking the second is rejected (MEM.SHARE.260),
while awaiting both locally is allowed (MEM.SHARE.261).

`join` and `race` make one future of several, and the arms of a match give one of
several. The result holds the captures of each, so one pointer or `rc` among them keeps
it on its worker, whatever the order (MEM.SHARE.263-267). It still runs locally
(MEM.SHARE.268-269), and without such a capture it can cross (MEM.SHARE.270).

The same holds where futures meet inside of a type: in the options, tuples or results
that arms give, in the arguments of a generic function, and in a cell and what is set
there (MEM.SHARE.271-276). Unification then writes the stricter answer into both types.
Each use of a function has futures of its own in its result, so what one call meets says
nothing about the next one (MEM.SHARE.278). A function that also takes a future may give
that one, as `second (future ())` or a local name of a generic function does. Its result
stays with its inputs, and what one call meets counts for all (MEM.SHARE.280-282).

## Suspension

An effect that may suspend checks the live bindings of the current body.
Dropping a guard in only one arm leaves it live on the other path.
Moving it to another name keeps it live too. A loan of the guard also
requires the guard to survive until the last use of that loan.
In `both g later.await` the first argument has moved out of `g`, but the
callee has yet to take it. The [pending counts](duties.lyr) keep that guard
until the call, as they do for earlier components of a product. Only the
linear count matters on failure. Capturing an owned guard in a function
or future remains unsupported.

## Checking the boundary

Run `lyr check --dialect full` on the source of a [worker
case](../.x/tests/ownership/sharing/workers.lyr) or a [transfer
case](../.x/tests/ownership/sharing/transfers.lyr). MEM.SHARE.040 fails
at the await in the second argument. MEM.SHARE.045 moves a reader guard,
drops it and can wait. These cases start with typed parameters. They make
no execution claim.

## Not yet

Handles inside captured containers and deeper payload ownership still keep
native tasks local.
[Local joins and races](../generate/turns.md#children-that-pause)
can take futures that own handles, including [some nested results](../.x/tests/ownership/sharing/contents.lyr).
A view needs a local place, including an input or a projection, or an
[owner without a name](loans.md#owners-without-a-name), as in `size (rc.view (rc.clone
x))`. Any other temporary is unsupported there, such as one that holds a loan.
Transferring a deferred destructor from a local into a block,
effects beyond `log` and inferring
a release effect from an abstract type parameter remain open.
[Mutexes](mutexes.md) support `try_lock`, `lock`, whole-value writes and
[recovery](mutexes.md#recovery) with a declared check on a copy.
[Native workers](../generate/counts.md#shared-mutexes) can share plain
payloads. [Reader-writer locks](mutexes.md#reader-writer-locks) allow
several workers to read together and one worker at a time to write.
