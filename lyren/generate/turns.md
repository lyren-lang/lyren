# Turns of tasks in native code

A task that calls `give_turn`, `pass_time`, an operation of a
[connection](../elaborate/host.md#connections) that waits, or a `run_command`, `pour_file`
or `take_text` with `async` in its row, see
[operations of the host](../elaborate/host.md), pauses in the order that the
[evaluator](../interpret/ownership.md#turns-of-tasks) has too. A unit without them has none of what follows, and neither has a function that never pauses.

## Functions that pause

S0 cannot leave a function in its middle. So a function that calls one of them, itself
or through others, may give the status 3 and a frame instead of its value. The frame is
a block of the machine with the variables that the function has bound, the frame of its
callee and the number of the point.

For each point the generator lowers the function once more and keeps what follows the
point. That gives another S0 function, which loads the variables and goes on. The head
of [pauses.lyr](pauses.lyr) shows one, and [resumes.lyr](resumes.lyr) writes them.
`resume` finds the function by the number in the frame. A call that ends a body gives
the frame of its callee on, so a loop of tail calls pauses in constant space.

A long sequence can go on in [parts](parts.lyr) only in a function that never
pauses. A sequence in a function that pauses must fit the frame.

Which functions pause is known once all of them have their types: `settle_pauses`
spreads it from the callees to the callers.

## Loop parts

A [loop](parts.md#loop-states) has a part of its own. Its points and the
caller's share one sequence of numbers. The part binds different variables,
so [iterations.lyr](iterations.lyr) saves the caller's bindings, groups
and open matches and starts with the captures and state bound. On replay
[resumes.lyr](resumes.lyr) keeps only the function that starts at the
requested point. A `next` calls the same part in tail position.

When the part pauses, the caller saves its own frame with that of the
part as its child. The cells that track moves stay live until the part
returns or fails. Cancellation unwinds the child first. If the task
stops while building the next state, that cleanup covers both the
replacement so far and what remains of the current state. Inside a
`scope` the part takes the queue as a capture and runs the waiting
tasks itself. See the [turn cases](../.x/tests/ownership/places/iteration_turns.lyr).

When a loop ends the sequence protected by `let _ := with attempt;`,
the handler still has to form a result. [handlers.lyr](handlers.lyr)
clears the last step of the function while lowering the group. A returning
arm can then give the loop's own value and leave the handler to wrap it.
See [MEM.PLACE.298 and 299](../.x/tests/ownership/places/iteration_parts.lyr).

## Tasks that pause

Where a task or the body of a scope may pause, the order is known only
at run time. A match arm, an `attempt` or an allocation provider inside
the scope can also [spawn or await a task](../.x/tests/evaluation/units/task_paths.lyr).
Only a spawn on the path taken adds a frame to the queue. If a match
selects the future, the frame keeps the tag and captures for its
[dispatcher](dispatch.lyr) on the local worker. Lowering an
await in one arm leaves the task pending for the other arms. All scopes
of that function keep their queues in the machine.

The child starts with the provider and failure handlers around its scope.
An attempt inside the scope can catch a failure of its own body. A child
failure still ends the scope, even when the attempt awaits that child.
For a spawn under an arm, attempt or provider, [tasks.lyr](tasks.lyr)
keeps the callee in the task record through the await. At scope exit
`note_submissions` accounts for its requests and failures under the
scope's handlers. Local children of a join or race use the handlers at
their await. See the [provider trace](../../tests/compiler/placement/values/task_provider.out)
for a task that pauses and resumes before the caller allocates again.

A task may wait while it has a [local provider](runtime.md) open, so a server can give each
connection an arena of its own. The frame keeps its handle, and the provider closes once
the function goes on and leaves it, or once the task is given up.

If a task fails, each frame that is left goes on with a failure that no `attempt`
catches, in spawn order. So it drops what it holds as after any other
failure.

[queues.lyr](queues.lyr) marks functions called inside a scope body and
those reachable from a spawn or a local child of `join` or `race`.
A scope in such a function can suspend its own
queue. Its wait stops at the old tail so a task that just paused cannot take
another turn ahead of an outer peer. The frame holds the scope and a suspended body,
an awaited task or a request to finish the queue. The caller keeps the scope on
its unwind stack until the wait ends. See the
[nested scopes](../.x/tests/evaluation/units/task_turns.lyr).

Both kinds of queue take a ready result without polling a new sibling.
Once an actual wait starts, fresh siblings still get their first turn.
See the [scope calls](../.x/tests/evaluation/units/scope_calls.lyr).

## Selected handles

When a match selects a spawned task, the variable that `spawn` bound can
disappear at the end of its arm. [queues.lyr](queues.lyr) passes the
selected queue link out as one owned word. Its type names a task record
for the scope and result type shared by the arms. An await reads the link
from the value, so it always runs the selected task. A join or race builds
a reference to that link when unpacking its children.

An `attempt` can hold a link in `ok`. The success pattern takes it once.
Dropping an unopened result releases the handle on the success path only.
The task stays on the queue and its scope still waits for it. See the
[selection and cleanup cases](../.x/tests/evaluation/units/task_handles.lyr)
and the [scope exit checks](../../tests/compiler/placement/futures.md).

## Returned groups

A `join` or `race` normally refers to the child records where it was built.
A function or an `attempt` can return a group of local futures by packing
their captures into a product. The product type names the operation and
each child's code. The caller rebuilds the records at the await. A nested
group travels inside its parent, even when neither owns storage.

In a match, corresponding children can have different code. Each local
future then carries a [dispatcher tag](stored.md#arms-that-give-different-functions)
and its captures. A call in an arm has to bind its result before adding
those tags. A submitted child carries its [queue link](#selected-handles)
and stays in its original scope. The arms must agree on the operation,
field labels, child results and the scope of each submitted task.

When a child owns a handle, the match first tries the concrete group.
If the code differs, [the next pass](one_of.lyr) tags the children.
[MEM.SHARE.613–616](../.x/tests/ownership/sharing/joins.lyr) check both
paths. In 616 both arms call the same function, so ten empty children
still take zero words.

A [selected child](queues.lyr) moves once. Its first word selects the code.
The captures follow in their original order. The [dispatcher](dispatch.lyr)
groups these children by width and result type. A word can hold an
`arc` on one path and a box on another. The tag identifies the closure
and therefore the type of each capture on the chosen path.

If the tagged children still have different widths, the match tries again
with room for the widest child seen so far. Shorter captures get trailing
zeros. Each new width costs one [retry record](taken.lyr). The whole group
must fit in [40 words](products.lyr). See [625–626](../.x/tests/ownership/sharing/join_slots.lyr)
for different handle types and a third arm that widens the first two.

Both an unopened group and a [frame cancelled before its first poll](resumes.lyr)
use the [same tag to drop the actual captures](holders.lyr). After a pause the
running child owns its cleanup. See [617–618](../.x/tests/ownership/sharing/join_slots.lyr)
for drop order, [619–620 and 627–629](../.x/tests/ownership/sharing/race_captures.lyr)
for races and [630](../.x/tests/ownership/sharing/contents.lyr) for failure
before a sibling starts.

[RUN.UNIT.593–616](../.x/tests/evaluation/units/group_values.lyr) check
selection, suspension, failure, cleanup and scope exit. In RUN.UNIT.613
the first task logs before the second even though the selected join
reverses their results. See the
[standalone cases](../../tests/compiler/placement/futures.md).

## Children that pause

A local `join` or `race` can take futures that own [counted handles](counts.md).
As the arguments are evaluated, each newly built future goes on the unwind
stack in case the next argument fails. [keep_group](joins.lyr) packs their
captures into one product. Moving the group moves the product. Dropping it
before `.await` releases the children in reverse order without starting them.

If a child of a `join`, or the first one of a `race`, may pause, all children lie in the
machine, each like a task with a frame that starts it. [joins.lyr](joins.lyr) writes
`join_run`, which gives every child without a result a turn. If one of them paused, it
gives the status 3 with the block of the children as the frame. So the function that
awaits them has a point there as at any other call, and `resume` runs the next round.
Once the scope is decided, the results become variables, and the children that are left
go on with a failure, as above.

In a `join` a child can return an owner before another child fails. Each
slot then owns either a waiting future, a suspended frame or a completed
result. [Closing the join](../.x/spec/29-concurrency.md#closing-and-publication)
on failure or cancellation drops the slots in argument order. On success
the caller takes the results as one tuple, including any field labels.

Without pauses the unwind stack has one entry per child in reverse order.
The entry is empty while the child runs and takes its result on success.
With pauses, a child needs no queue link. Word 2 holds one plus the
result's [drop row](holders.lyr), or zero if no drop is due. `child_pair`
clears it on transfer. When `join_free` finds a successful child that
still owns its result, [drop_child_result](runtime_counts.lyr) rearranges
the retired block in place. Word 7 becomes the first field, followed by
the words from 9 on. The ordinary row drop handles tags and drops fields
in reverse order without using the machine's pending error as scratch.
See the [single handles](../.x/tests/ownership/sharing/joins.lyr) and
[owners inside results](../.x/tests/ownership/sharing/contents.lyr).

If the first child of a `race` never pauses, it wins before the others start.
The caller stacks the other children in reverse order and calls the first
directly. Both paths release the losers in argument order before returning
the winning value or raising its failure. A winning `rc` or `arc` moves to
the caller. The [race cases](../.x/tests/ownership/sharing/races.lyr) check
the order and the lifetime of the returned handle.

A child submitted with `spawn` already has a place in its own scope.
[The unwind stack](joins.lyr) keeps its task number until the group takes
its result. On failure or a lost race, `task_cancel` marks the task done
before unwinding its frame. A later turn skips it and closing the scope
only frees its block. A task which already reported has no frame to unwind.
A race polls its first task in place, so an earlier spawn cannot start a
loser. An ordinary await still runs the queue. Dropping a handle alone
still lets the task run.

A [spawned result](../.x/tests/evaluation/units/task_results.lyr) can own
storage that fits a product field. Such tasks use the queue even without
pauses. Their last word holds one plus the drop row, or zero once taken.
An await transfers that row's values to the caller. A completed loser
drops its result before publication. Its queue links must stay intact,
so [drop_task_result](runtime_counts.lyr) copies just the result to a
temporary row. If the handle goes away before completion, word 6 marks
it abandoned and the task drops its own result on success. Failure and
cancellation of a pending frame have no result to drop.

[RUN.UNIT.443–452](../.x/tests/evaluation/units/child_turns.lyr) compare
these exits with the evaluator. The
[worker test](../../tests/compiler/program/count_submitted.lyr) checks
that a task given one turn before a race or a failed join releases its
last strong handle and delivers its log before the caller continues,
including when that turn sent it to another worker.

A [race of tasks](../.x/tests/evaluation/units/task_races.lyr) keeps the
task numbers in input order in a frame. The tasks can belong to different
open scopes. Each poll uses the provider and handler of the task's own
scope, and a failure passes any attempt inside that scope. The race
checks for completed results before polling any task. Each poll stops at a pause or a terminal report
without adding a second queue entry. The first report closes the race.
An unfinished round of a race inside a task yields to the enclosing queue.

For a [delayed cleanup](../elaborate/results.md#delayed-cleanup) a cancellation
at a point in the protected rest crosses the first implicit `attempt`.
[locals.lyr](locals.lyr) emits the work of the next binding before testing
the cancellation input `w`. Only a normal resumption reads the result.
In the parent, an await or a turn can reveal a failing child. Its scope's
failure flag also passes the cleanup before leaving the parent. See
[RUN.UNIT.331–342](../.x/tests/evaluation/units/cancellation.lyr).

For a direct close on a fixed descriptor, [locals.lyr](locals.lyr)
puts the number and the resolved function on the unwind stack. The
ordinary [destructor call](runtime_counts.lyr) preserves the pending
failure and the remaining words of a result. It calls the declaration,
so a handler for the operation still runs. A pause keeps the entry live.
A return, an escaping request, a failure or cancellation runs it once,
as [EFF.HOST.075 and 076](../.x/tests/effects/host/cleanup.lyr) check.
No synthetic result needs an owner on the cancelled path.

### Mixed groups

[mixed.lyr](mixed.lyr) gives a submitted child a frame that refers to
the original task. The scope keeps its queue link and the task's handler
and provider. Local captures travel in the group's product. A task needs
no extra product word because its type identifies its record. Rebuild
the inner groups before looking up the parent's queue. Otherwise a
captured child can hide its task and let the parent poll it twice.

An extra word after the child slots records whether a
[join](../.x/tests/evaluation/units/turns.lyr) has already served
the queue this round. For a [race](../.x/tests/evaluation/units/task_races.lyr)
it records whether a task already reported before the first poll. Nested
groups that share a queue poll individual tasks in their own slots.
See the [evaluator order](../interpret/ownership.md#turns-of-children).
Cancelling the slot calls `task_cancel` once. A failure from a task still
ends its original scope, while an attempt around the group can catch a
local failure.

When a local child opens a scope, that scope keeps its own queue. Waiting
for a task, yielding in the body and draining the queue after the body
returns can each give the next slot a turn. If the group cancels the child,
its frame releases the suspended tasks and any held body result before
the group returns. See [RUN.UNIT.502–506](../.x/tests/evaluation/units/futures.lyr)
and the [worker case](../../tests/compiler/program/mixed_scopes.lyr).

### Nested groups

A local `join` or `race` can occupy a child slot. Its frame takes one
round of the inner group per turn of the parent. See the order of the
seven logs in [RUN.UNIT.220](../.x/tests/evaluation/units/child_turns.lyr).
A spawned task still takes its turns in its own scope.

In a child slot word 1 distinguishes an unstarted frame (0), a paused
frame (1) and a result (2). Bit 4 of word 3 marks a group. Cancelling
one before its first turn drops its captures in reverse order. After a
pause it closes its slots in argument order.

The low bits of word 3 say where the result starts. An option starts
at 6, an ordinary value at 7 and unit skips both. Word 8 counts further
words from 9 on. [take_join](joins.lyr) moves these results into
one product in the parent and clears each transferred drop row. A race
moves just its winner. Both close the group before the next sibling runs.
See [RUN.UNIT.431–442](../.x/tests/evaluation/units/nested_turns.lyr).

## Tasks that wait for the host

[`pass_time`](../elaborate/host.md) submits a request and pauses. The request is a block
of the machine and the frame of that pause, so scopes, joins and races treat it like any
other. [loops.lyr](loops.lyr) writes the loop:

- A task asks its request at each turn whether it is complete. All requests that are asked in
  one round see the same time and the same completions, so among those the order of the tasks and children
  decides, as chapter 29 says of a [batch](../.x/spec/29-concurrency.md#commitment).
- If nothing moved on in a whole round, every task waits. The loop blocks there and
  nowhere else.
- Before the body resumes a group, it ends the round after the queue has
  had its turn. A later child may have submitted its request first. Starting
  a round at that request could put it ahead of an earlier child due at the
  same time. See [the timer races](../../tests/compiler/wasm/poll/ties.lyr).
- A task that never goes on gives its request up.

What depends on the system is a driver. Another one takes its place without a change of
the generated code:

| Function | What it does |
| --- | --- |
| `driver_submit` | Reads the clock for a new deadline |
| `driver_command` | Starts the program of a request |
| `driver_file` | Starts to read the file of a request |
| `driver_net` | Starts what a connection is asked for |
| `driver_ready` | Whether a request has its answer, asked at the turn of its task |
| `driver_wait` | Finds the requests that are complete, and blocks first if every task waits |
| `driver_finish` | Gives the answer of a request that is complete |
| `driver_cancel` | Gives up a request, and does not wait for it |

A time has no answer, and nobody has to hear that a task gave it up. So the loop calls the
last two only in a program that waits for something else too, and the program of a `sleep`
has nothing of files, connections or other programs.

A request keeps in one word what the driver still waits for, and zero once it is
complete. The word is a descriptor or says that the
driver itself takes note of the answer. It knows nothing of programs or files. So a request of another
kind needs a function that submits it and its answer, and no other way to wait.

The drivers choose when to advance the clock.

| Driver | Where | How it waits |
| --- | --- | --- |
| [program_loop.lyr](program_loop.lyr) | A program of a user | It sleeps in the system until a descriptor is ready or the monotonic clock reaches the deadline: in `epoll_wait` on Linux, see [queue_process.lyr](../compiler/backends/native/queue_process.lyr), and elsewhere in `poll`, see [poll_process.lyr](../compiler/backends/native/poll_process.lyr) |
| [wasi_times.lyr](wasi_times.lyr) | A [command of WASI](../build/wasm.md#timers) | It sleeps in the host until the monotonic clock reaches the deadline. A file is always ready there, so no task waits for anything else |
| [wasi3_net.lyr](wasi3_net.lyr) | One of WASI 0.3 with [connections](#connections-in-a-command-of-wasi) | It sleeps in the host until something happens on a connection or the clock reaches the deadline |
| [runtime_trace.lyr](runtime_trace.lyr) | A test, as in the evaluator | Its clock is a number, which moves to the deadline at once. A program or a file has the answer of the recorded run when it is submitted |
| [runtime_rest.lyr](runtime_rest.lyr) | [Wasm poll](../build/web/poll.md) | The program [rests](#a-program-that-rests) until the host calls it again |
| [runtime_poll.lyr](runtime_poll.lyr) | Wasm poll with host imports, workers or a unit that Coda refuses | It returns a ticket and advances to the next deadline or by the [time spent waiting for a reply](../build/web/promises.md#timed-replies) |

The driver of a program makes its queue for epoll with the first descriptor. If the
system has none or refuses a descriptor, the driver closes the queue and uses `poll` from
then on. It can do so at any time, since the requests themselves name what they wait for.

While some task can go on, the driver asks the system in one round of four only, since a
call of the system costs more than many a turn. So the news of a deadline or a descriptor
can come three rounds late, and never while all tasks wait. A request without a delay takes
the time that the driver read last.

### A program that rests

A driver waits in the turn of a task, so the calls of the functions around it are still on the
stack. A page has only one stack, and nothing else runs until it is empty. Request `S` makes a
program that leaves nothing there. All scopes of `main` yield as [those of a
task](#tasks-that-pause) do, so each round of the turns ends in `tasks_alone`. If nothing
moved on in it, every task waits for a time. Then `loop_rest` gives the least of them to the
driver and keeps the frame of `main` in the loop, and `main` returns:

| Function | Meaning |
| --- | --- |
| `main` | Goes on from the frame, or calls `main_first` if there is none |
| `main_first` | Makes the machine and calls the `main` of the source |
| `loop_rest` | Returns 1 if the program has to rest |
| `main_last` | Tells how the program ended |

[rests.lyr](rests.lyr) writes these. A unit that waits for no time has none of them and is the
program of `V`, but its end is that of runtime_rest.lyr. This file goes with
[program_machine.lyr](program_machine.lyr), see [rest.files](rest.files), so the program has the
machine of [a user](program.md) without the checks of a test. The driver tells the host all it
has to know with `read` and `write`, as [the compiler expects](../../coda/graph/poll.md).

### Programs beside the tasks

A started program holds one end of a pipe, whose other end is ready when that closes. So
its request is complete once the program has ended, and all that it started and that kept
the descriptor. Its output goes to a file without a name, so it never waits for a reader.
If the request is given up, the program runs on, and nobody reads its output or its
status. A command can ask for its [end](../elaborate/host.md#how-a-program-starts)
instead. Then the driver kills the program and takes it from the system, but not what the
program itself has started. The kill is one more program, `kill` of `/bin/sh`, since the
runtime has no call for a signal to another process. If the system can start no shell, as
without a free descriptor, the program runs on.

A command can also hand its output to the next one. The driver makes a pipe between the
two, and the request keeps its reading end until the next command starts. So both have to
start one right after the other, as the first two children of a `join` do. If the next one
does not ask for the end, the driver closes it. It also closes with the request.

A program that does not start completes its request at once with the error.

### Files beside the tasks

A file is always ready for `epoll` and `poll`, even if its octets come from a slow disk.
So on Linux the driver gives the work to the system, which opens and reads the file
through the rings of io_uring, see [program_ring.lyr](program_ring.lyr) and
[ring_process.lyr](../compiler/backends/native/ring_process.lyr). The descriptor of the
rings stands beside those of the programs, so the driver still waits in one place.

The program makes the rings with the first such file. It reads up to eight files at the
same time, each in pieces of 4,096 octets. Without io_uring, and for a ninth file, the
driver reads the file at once, as an operation without `async` does, and the task goes
on at a later turn. So the answer is the same, but the other tasks wait meanwhile. macOS
always does so, and many containers do not allow io_uring, and a Linux before 6.5 has no
rings of this kind. So do not read a pipe with a name this way if another task starts
its writer later: where the driver reads at once, the program would wait forever.

The octets for `pour_file` go to the vec once the task goes on. So a task that is given
up before leaves the vec as it was.

If the request is given up, the driver asks the system to stop and does not wait for it.
The place for the pieces stays taken until the system has answered.

### Connections beside the tasks

A connection does not block the program, see
[socket_process.lyr](../compiler/backends/native/socket_process.lyr). The driver of
[program_net.lyr](program_net.lyr) tries what a request asks for, and waits for the
descriptor as for that of a program if there is nothing yet. Once it is ready, the driver
tries again at the turn of the task, and waits once more if another task was faster. So
two tasks can wait for callers of one port. A given-up request took no caller and no
bytes, and the next task that asks gets them.

Of the tasks of a worker that want a caller of one port, only one waits for the system.
The others stand in line, and the first hands the wait on once it has its caller or is
given up. So a caller wakes one task of each worker, not all of them, and a worker is less
likely to take several callers that come at once.

A connection that a task reads stays in `epoll` from its first wait until it closes. The
queue tells once for each arrival, and the driver then lets all tasks of the worker that
read this connection look again. So a wait for the next bytes costs one call of the
system. If a task closes a connection, those of its worker that read it get their answer.
One on another worker may not hear of that, so end its task first.

`epoll` takes a descriptor once, but one task may read a connection while another one
writes to it. So a wait for a caller or for room has a copy of the descriptor, which goes
with the request.

`tell_peer` writes when it is submitted, since a text can move until later. If there is
no room, its answer is 0 as soon as there is some, and the library writes again.

`pour_peer` has a vec on loan while the task waits. The driver makes room in it at the
turn of the task and lets the system write there, so what comes is not copied and none of it
stays. A vec that grows copies the bytes that it had.
A recorded run makes the room when the task asks, and puts the bytes there once it goes on.

[program_talks.lyr](program_talks.lyr) has what does not depend on the system: which answer a
request gets, and when it has to wait. This way waits alike with `epoll` and `poll`. A driver that hands accept, read and write
to io_uring can take its place, since the requests stay the same.

### Connections in a command of WASI

[wasi3_net.lyr](wasi3_net.lyr) stands in the place of program_net.lyr for a component of WASI
0.3, and program_talks.lyr is the same. A connection is a handle of the host there, and
[wasi3_net_calls.lyr](wasi3_net_calls.lyr) has the functions for it, which the component
[makes from the streams of WASI](../../coda/component/README.md#connections-of-wasi-03).

A request that has no answer yet asks for the number of an event and keeps it in the word for
what the driver waits for. Every task that waits for the same thing of one connection has the
same number. When the host names it, the driver clears the word of all of them, and each one
tries again at its turn. If a request is given up, the wait of the host ends with the last
one that has its number. A call that nobody waits for any more closes its connection.

[webassembly.lyr](../cli/webassembly.lyr) puts this text behind the runtime only if the
program names `driver_net` or `host_open_port`. A text in it can do that, too, and it costs
such a program a few bytes. Any other command gets [wasi_times.lyr](wasi_times.lyr). [wasi_loop.lyr](wasi_loop.lyr) has
what both share: files, and other programs, which WASI does not have.

## Tasks on other workers

The [Wasm worker build](../build/web/workers.md) uses the same scope
budget with a narrower set of captures and results. Its [poll driver](poll_workers.lyr)
joins by job ID. The system threads and pipes below apply to native programs.

`with (scope n) (e)` lets up to `n - 1` tasks of `e` run at the same time as the rest of
the program:

```lyren full
let env.core.(
  effect.(diverge),
  num.(u32),
  task.(future, scope, spawn),
)

let count : u32 -> u32 -> u32 / diverge :=
  | (n : u32) (s : u32) -> match n with
    | 0 -> s
    | _ -> count (n - 1) (s * 31 + n)

let main :=
  | () -> with scope 3
    let left  := spawn (future (count 40000000 1))
    let right := spawn (future (count 40000000 2))
    let own   := count 1000 3
    own + left.await + right.await
```

Each such task gets a [thread](../compiler/backends/native/workers.md) with a copy of the
whole memory, so it finds all that it captures where it was. Writes to the copy
stay there. The task returns its result and can update [shared counts](counts.md#workers)
and [mutexes](counts.md#shared-mutexes). [away.lyr](away.lyr) writes the code, and
[program_away.lyr](program_away.lyr) has what depends on the system.

A task starts on its own worker at its first turn, so once the body awaits something. It
does so if

- its scope states a number, and fewer than `n - 1` of its tasks run elsewhere,
- the source writes the future at the spawn, as in `spawn (future (e))`,
- its effects are at most `async`, `diverge`, `state`, `alloc` and `net`.
  A task sharing counts can log but cannot use `net`,
- it changes a borrowed place only through a shared mutex,
- its result is a number, a `fin`, a `bool`, `()`, an enumeration, a `string` or a product of
  these with at most 32 words,
- it never pauses, or it has [connections](#tasks-with-connections).

For a task that borrows a mutex or a unit that uses counted handles,
the [capture and payload restrictions](counts.md#workers) apply too.
Other workers can see a shared count change or a mutex update before
the parent joins the task. A task with such a capture can
fall back to local execution before it starts, but never runs a second time.

The checker marks `spawn` for a private task, both `spawn` and `future` for
connections, and only `future` for a task that logs. The last form needs
a direct `arc` capture and cannot pause. A worker has no standard output.
For tasks that cannot run again, its file starts with log chunks, each
with a four-byte length. A zero length separates them from the text of
the result or a failure report. The caller prints the chunks in order at
the join, even if a sibling failed and nobody wants the result.

The caller joins the task that ends first. So the lines of one task stay together and
in the order of its calls, but two such tasks may hand theirs over in either order, and
another run may show the other one.

Every other task runs on the worker of the scope, as all do without a number. The same
holds if the system has no thread to give, for 16 of them run already, and for a scope
inside a task that has a thread.

The scope waits for the thread like for a [program](#programs-beside-the-tasks): the
thread closes a pipe at its end, whatever ends it. If the scope fails, it waits for the
threads too, and nobody takes their results.

A task returning a `str`, even inside a product, stays local. The view can name bytes
that exist only in the worker’s private memory.

A `string` is a number that names its place in the memory. One that was there before the thread
began has the same number in both memories. The thread writes the octets of a new one to a
file without a name, which the caller made before, and the caller reads them behind its
own texts. What the task built on its way stays with the thread, so the caller has more
room left than with one worker. If the octets have no room there, a private task
runs again as below. For a task that shares counts the program reports the limit.

A private task that names a declared arena, directly or through a call,
stays on the worker of the scope. The arena counts what it grants. If a
thread came back for room, another thread could finish first or a later
task could already be running at home. Either could take the room of
the earlier task. An arena opened inside the task belongs to it alone.
See [the grant order test](../../tests/compiler/program/arena_grants.lyr).

A private task can still find a table full or ask for room in an enclosing
arena at run time. Then the worker ends and the task runs once more on
the worker of the scope, which kept the captures. It does so in a scope
that fails too. Such a scope asks for one worker less from then on.
A worker has fuel of its own. If that ends, the program ends with status 1.

### Tasks with connections

A task with `net` in its row waits in a loop of its own, with its own `epoll`, `join` and
`race`. So a server answers on as many workers as its scope states, and all of them take
their callers from one port:

```lyren full
let env.core.(
  effect.(diverge),
  mem.(ref),
  task.(async, future, scope, spawn),
)
let env.std.net.tcp

let serve : ref tcp.listener -> () / async, net, diverge :=
  | at -> with scope 4
    let first  := spawn (future (answer_all at))
    let second := spawn (future (answer_all at))
    let third  := spawn (future (answer_all at))
    answer_all at
    first.await
    second.await
    third.await
```

What such a task said to another program cannot be said again. So it never runs a second
time, and these rules hold for it alone:

- It stays if it names a [declared arena](../.x/spec/25-placement.md), itself or through
  another function, if it captures a vec or if the scope lies in a `with (alloc r)`. An
  arena around it could count what it asks for only at home.
- If a table of its worker is full, or its texts have no room in the caller, the program
  ends with status 3 and says what is full, as with one worker.
- A scope that gives it up closes a pipe, on which the loop of the worker waits too. The
  task ends at its next turn and drops what it holds. One that computes without a pause
  goes on until then. If the program ends early with a reason of its own, it closes these
  pipes as well. After a trap or without fuel it cannot, and then waits for the tasks.
- One that waits for a time alone, without `net`, stays, since it needs no thread.

### Lines between workers

`pair_peers` gives two ends that tasks on different workers can use, and
[`env.std.channel`](../std/next/channel.md) stands on it. Each way is a ring of 32,768
octets in the memory that all threads [share](../compiler/backends/native/workers.md#shared-memory),
see [program_lines.lyr](program_lines.lyr). No thread takes a lock:

- Only the sender writes how many octets went in, and only the receiver how many came out.
- A task that finds the ring empty, or full, says so in the ring and then looks once more.
  So the other side either sees that somebody waits or has put its octets in time.
- Each worker says whether it is awake or sleeps. To tell an awake one takes a word in
  memory. Only one that sleeps gets a byte on a socket, which its `epoll` watches.
- Before a worker sleeps it looks for news up to about 2,000 times. The number doubles
  each time that a line wakes the worker and halves each time that something else does. So
  a worker that uses no line does not look at all.

On a machine with 4 cores a text of 60 bytes and its answer took 24 microseconds this way,
and 74 without the last rule.

### What a thread costs

The copy has its price for each task: about 0.3 milliseconds on a server of 2025, and up to
0.5 more for each MiB that the program has used. With
[`--memory`](program.md) of 256 MiB it takes about 3 milliseconds. That suits a server, whose
tasks start once, and gives each of its workers as much room. So state a number where the tasks compute
for longer than that. If the tasks of a function cannot lie in the machine, for example
since it has too many variables, they all stay, as if the scope had no number.

A program of a test has one worker, and so has the evaluator. So a test sees the order of
the events that the evaluator has.

## What is unsupported

Local children and spawned tasks can return owners that fit a product
field, including nested tuples. Returning a list or a counted handle
keeps a spawned task on the worker of its scope. The [worker result
format](#tasks-on-other-workers) transfers only plain words and texts.

When [a later argument fails](../.x/tests/ownership/sharing/attempts.lyr)
while assembling the group, earlier futures drop their captures. An outer
handle that the next future would have taken stays with the caller. See
[failure handlers](lowering.md).

A pause is an unsupported `expression` in the code of a handler or while the
function has a handler of its own open, since its record nests in the machine.
