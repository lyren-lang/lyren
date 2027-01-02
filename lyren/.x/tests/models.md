# Reference models

The [conformance index](README.md) lists the families whose expected
results come from these models, and its
[reproduction steps](README.md#reproduce) run them. The
[scheduler model](#scheduler-model) and the [cache model](#cache-model) read
scenario files instead and have a
[replay](../../../tests/compiler/models/README.md) of their own.

## Grapheme model

The [reference scanner](../runner/graphemes.lyr) implements the
[default extended boundary rules](../spec/14-data.md#traversal-and-chunking)
for sequences drawn from the representatives below. Each target has
`model := grapheme` and an ordered product `items` of up to 64 names.
Report the scalar offsets of all breaks including both endpoints, once
each. The empty sequence reports just 0. These internal test offsets
are independent of the byte offsets in the text API.

| Class | Representative | Class | Representative |
| --- | --- | --- | --- |
| cr | U+000D | lf | U+000A |
| ctrl | U+0000 | other | U+0061 |
| l | U+1100 | v | U+1161 |
| t | U+11A8 | lv | U+AC00 |
| lvt | U+AC01 | prepend | U+0600 |
| cons | U+0915 | link | U+094D |
| mark | U+0301 | space_mark | U+093E |
| zwj | U+200D | zwnj | U+200C |
| pic | U+1F469 | ri | U+1F1EF |

The pinned Unicode 17 properties of these representatives determine
the cases. For example mark extends an Indic context, link additionally
records a linker, and zwnj extends the cluster but resets that context.
An independent check can segment the substituted scalars with Unicode 17
and sum scalar counts per segment. Never count UTF-16 units here.

This model does not decode bytes, load a Unicode database or exercise
the library. INF.TEXT tracks those source obligations separately.
[Range cases](operations/unicode/ranges.lyr) use `ok ""` for an empty view and
`err n` for the first failing byte offset. [Positions](../spec/49-unicode.md#positions-belong-to-a-view)
distinguish this offset from the scalar offsets of the model.

## Operator models

[Chapter 02](../spec/02-language.md#laws-and-optimization) separates the
selected operation, a checked equation and permission to change execution.
The [interpreter](../runner/operators.lyr) takes a table, subject, action
and schedule in that order. A number from 0 through 15 identifies a pure
binary operation on bits. Read its bits from low to high for inputs
(0,0), (0,1), (1,0), (1,1). For example 6 denotes XOR and 8 denotes AND.

1. A different evidence subject yields `keep subject`, even if both tables
   happen to satisfy the requested law.
2. Check rotate for associativity, swap for commutativity, empty for a
   two-sided zero identity and merge for idempotence. One counterexample
   yields `keep law`.
3. An independently blocked schedule yields `keep schedule`. A safe one
   yields `eligible`. Eligibility never obliges the optimizer to rewrite.

Each action covers all sixteen tables. Schedule safety is an input to
this bounded model. It does not analyze effects or validate production
proofs. INF.OP tracks source checking and execution separately.

## Storage models

The [storage interpreter](../runner/storage.lyr) replays bounded observations
of [collection storage](../spec/43-operations.md#collection-storage). Each
source gives one target product. Decimal fields have at most four digits.
Invalid initial states and trailing events fail the harness.

- `growth` takes length, capacity, additional, stride, limit and provider.
  Limit bounds both the index and block bytes in this small target.
  Providers move, same and deny model replacement, same-address renewal
  and refusal. A request reports its byte count followed by first, renew,
  transfer or refused. Overflow, keep and logical omit the byte count
  because no request occurred. The final pair is length/capacity.
- `tail` takes length, capacity and up to 32 events. Each successful
  write extends the private prefix. Finish reports the published length
  and zero private slots. Fail and cancel report the unchanged length
  and number of values requiring cleanup. A write past room ends the
  observation with the input returned and the private prefix still live.
  Read observes attempted exposure of the tail. Grow observes a conflicting
  loan. End each trace at its first observable outcome.

These counts cannot establish destructor order, pointer validity or real
allocator behavior. [INF.VEC](operations/storage/room.lyr) checks source
judgments separately with the Lyren checker.
Keep the earlier fixed-capacity word operation as its own execution test.

## Traversal models

The [traversal contract](../spec/43-operations.md#one-traversal-protocol)
owns the rules. The [finite evaluator](../runner/resources.lyr) reads
ordered products, independently of the compiler's iterator lowering.

* `pull` starts ready with an exact remaining count. Each event names a
  poll observation or a consumer action. An emission lends one item,
  release ends its loan and cancel stops the consumer. The final event
  may report a violation or terminal outcome. Otherwise the result is
  the next cursor state. The fixture uses a stable, single-slot lender
  with synchronous close and no independent tasks. Pending cancellation
  requires acknowledgement before close. The evaluator permits up to
  32 events. It does not exercise a real scheduler or a borrow checker.
* `tiles` takes an extent, a cut and a lane width of up to four decimal
  digits each. The result is two ordered `blocks+tail` pairs, one per
  partition. A positive width is required even for an empty input.
  These arithmetic checks cannot certify hardware support or actual loads.

The [type cases](operations/traversal/contracts.lyr) and
[policy cases](operations/traversal/policies.lyr) use target signatures
with only the stated capabilities. Pending checker observations never
earn model credit. Existing word traversal tests stay in
[operation programs](operations/README.md).

## Scope model

[EFF.BATCH](effects/batch/) checks [scope arbitration](../spec/29-concurrency.md#scope-arbitration).
The [batch evaluator](../runner/resources.lyr) receives two reports already
available at one boundary. Each is pending, ready, caught (an error as
data) or failed (an escaping request). Signal is quiet, deadline, cancel
or both. The eight mode and signal pairs each cover all 16 report pairs.
A waiting scope has only idle cleanup. Each terminal decision is checked
with successful and failing mandatory cleanup. One race and five join
snapshots wait, giving 6 + 2 times 122 = 250 observations.

The expected string names the final outcome and both slot dispositions
in input order. Poll means eligible for later polling. Hold retains a
completed value. Deliver and deliver_err distinguish ordinary and captured
values. Release consumes a withheld value. Cancel_join requires a stop
and acknowledgement. Primary and secondary identify escaping causes.
The model assumes each unused payload has a valid discharge and all
required cleanup completes. It does not execute tasks or establish
progress, synchronization or compiler support.

[Shape](effects/batch/shapes.lyr) and [composition](effects/batch/composition.lyr)
cases track typing and ownership, and [results](effects/batch/results.lyr) the
values. The [scheduler model](#scheduler-model) covers events arriving in
different batches, including late cancellation. Keep the batch shards split by
cleanup outcome so observation replay fits the bootstrap arena.

## Line model

[RUN.LINE](effects/tasks/line_model.lyr) tests one direction of a
[message channel](../spec/51-channels.md). The
[reference evaluator](../runner/resources.lyr) starts with two free
credits, an open sender and no active calls. A trace gives up to 48 events
in order. It must end without a queued text, pending call or private copy.

| Event | Transition and observation |
| --- | --- |
| `empty`, `a`, `b`, `ab`, `abc` | Begin an offer. The empty text costs one credit. Each other text costs its length in bytes. |
| `send` | Attempt to publish. Report `sent` on admission, `full` without room or `closed` after sealing. An oversized offer follows the joint rule below. |
| `receive` | Begin a receive. The committed head keeps its place and charge. |
| `copy` | Privately copy the header or another body octet. Report `header` or `byte` without exposing a text. |
| `take` | Complete a queued head, copying any remainder, and report the text. With no head report `none` if sealed, otherwise `wait`. |
| `cancel_send`, `cancel_receive` | Drop an offer (`abort`) or release a receive (`release`). A cancellation after commitment gives `late` and leaves delivery unchanged. |
| `finish`, `close` | Seal the direction and report the event. Peer close also abandons any private offer. Neither consumes queue space. |

The three-byte text cannot enter this queue. Its private copy starts
only with a waiting receiver and no older message. A `send` attempt gives
`wait` until the header and all three bytes have crossed. The next
`send` commits both calls together and reports `sent abc`. Cancelling
either side first discards that copy. The other call may try again.

The expected text lists the observations in order. Traces compare
cancellation before and after commitment, including the gap after the
last private byte. A cancellation takes one model step even without a
peer event. These are prescribed schedules. The model measures neither
scheduler fairness nor progress of any native transport.

## Scheduler model

The [scheduler model](../runner/concurrency/) replays the
[timeline cases](concurrency.jsonl) by the rules of
[structured concurrency](../spec/29-concurrency.md). Its
[scope](../runner/concurrency/scope.lyr) is a race, a join or a retry. It has
a clock, children in input order, a [lock](../runner/concurrency/lock.lyr)
whose data changes in transactions, and a
[history](../runner/concurrency/history.lyr) with room for some events.

A timeline is a list of batches. Each one has an instant and the
[events](../runner/concurrency/event.lyr) that came until then. The scope
learns all of them before it decides, and answers with
[acts](../runner/concurrency/act.lyr) such as `stop 1`, `release 0` and
`publish success 0`. [Claims](../runner/concurrency/claims.lyr) turn the
expectation of a case into questions about these acts. They do not see the
state of the scope.

[rows.lyr](../runner/concurrency/rows.lyr) has the timeline of each case. It
fills in what the case leaves out, such as the child that gets the poisoned
lock next. [near.lyr](../runner/concurrency/near.lyr) has more timelines. Each
changes a fact of a case, so that another rule decides. The replay pins what
every timeline does. It also breaks one rule at a time and wants a claim to
fail.

The timelines beside `concurrency_clone` follow a single linear capture
through [suspension](../spec/28-computation.md#suspension). The inputs give
its initial owner (`owns`) and a move to an empty frame (`hands`). The scope
derives which child drops the capture. Before the first poll there is only
that drop. When a suspended child closes, it releases the resource acquired
in its body first. A stopped continuation cannot resume during cleanup.
A copy is refused for both plain data and a linear owner. After a move only
the receiving frame drops the capture. The claims require one drop at close
before publication. The model assumes each reported move is legal.

The chapter leaves some points open, and the model has to choose.

* The parent of an event in the history is the last one of the same child,
  or 0 for the outcome.
* The failure policy selects a timeout inside an attempt, so the next attempt
  follows.
* A failed cleanup that is no rollback does not stop a retry either.
* A retry comes into the history when its attempt has failed and is cleaned
  up. A request during the pause leaves it there.
* A cleanup that fails before the decision comes into the history at once. It
  stays there when it takes the place of a success later.

The batches are given, so the model says nothing about which ones a real
scheduler makes. It has no wakes, no fairness, no nested scopes and no
admission of children, and the count of omitted events does not saturate. A
child is only what it reports. This is no evidence for a compiler or for the
ordering of memory.

## Cache model

The [cache model](../runner/artifacts/) replays the first six
[artifact cases](artifacts.jsonl) by the rules for
[storage pressure](../spec/34-artifacts.md#storage-pressure). It also checks
dictionary lookup, inline bodies and erased proofs against the reuse rules
in that chapter. Edition compatibility stays pending.

The [observation timelines](../runner/artifacts/observations.lyr) start
empty. Build 1 computes and publishes, build 2 reads the same entry and
build 3 asks after an edit. Each finish must match an uncached computation.
The model supplies the observations and expected object at each revision.
It does not measure which inputs the build driver discovers.

- `artifacts_negative` models the instance set of B016 in
  [the build edits](../../../tests/edits.jsonl). A search that missed
  `ord` must observe its scope. Adding or removing `ord` there changes the
  query. A dictionary added outside that scope leaves it alone.
- `artifacts_inline` models the client of B032. It reads the signature and
  the inlined body. An ordinary call to the same function only reads the
  signature, so changing the body alone keeps that object reusable.

The [proof timeline](../runner/artifacts/evidence.lyr) gives the evidence
key three revision numbers, for the signature, the opaque proof and the
observation model. The client only reads the signature. A miss calls for
rechecking and a lease permits reuse. Adjacent cases keep every input fixed,
change the signature or change the observation model.

The [withdrawal check](../runner/artifacts/withdrawals.lyr) changes the
evidence keys for a hypothetical load. A cold build publishes one proof.
The next build flushes a replacement under a new key but ends without
committing. One reader asks after the flush while the writer is still open.
Another asks after the writer ends. Both must lease the old proof and miss
the replacement, even though both keys point to the same object. The first
reader catches a cache that leases flushed entries until the writer aborts.

Separately, start with two proofs in the manifest. For each subset of five
inputs compare incremental invalidation with the lease or miss on **each**
rebuilt key. Mask bits 1 and 16 change the shared translation and operand
check. Bits 2 and 4 change the arithmetic checks and bit 8 changes the
kernel. The arithmetic key survives masks 0 and 8. The kernel key survives
0, 2, 4 and 6. An unavailable dependency record leaves the answer unknown.

For each of these 32 pairs of answers, vary the guarantees and the target
as in [experiment 4077](../../../tests/experiments/README.md#4077--reuse-under-changes-of-contract).
The dependency lists stay fixed across the 216 choices, so each pair of
queries runs once. A lease permits using only the guarantee of that proof.
The [shared checks](../../../tests/experiments/contracts.lyr) compare inclusion
of allowed observations with a fresh search for a refuting function.
Both checks run on every decision. Of 6,912 target checks, 652 could be
skipped and 6,260 would remain. These counts give no timing or hit rate
for the production cache.

Its [store](../runner/artifacts/store.lyr) has a disk with one manifest and
objects, and a memory with the builds that are open. A timeline gives the
budget, the manifest at the start and a list of
[events](../runner/artifacts/event.lyr). A build opens, asks for products,
writes and flushes what it had to compute, and commits or ends. A crash can
come between any two events. The store answers with
[acts](../runner/artifacts/act.lyr) such as `lease small`, `evict large for 5`
and `publish 3`. An entry takes one byte of the index besides its objects.

[Claims](../runner/artifacts/claims.lyr) ask about these acts and about both
manifests. A build is unchanged when it finishes with the products that it
computes without a cache, and that comes from the events alone.
[rows.lyr](../runner/artifacts/rows.lyr) and
[near.lyr](../runner/artifacts/near.lyr) hold the timelines as in the scheduler
model.

The chapter leaves some points open, and the model has to choose.

* An eviction takes the entry out of the manifest but keeps the generation.
  Only a commit makes a new one.
* The last use of an entry is the generation of the commit. All entries that
  one build used are equal then, so the order of its queries does not show.
* A build that started from an older generation keeps its results and gives up
  its insertions and uses. It does not try again on the newer manifest.
* Entries that went to make room do not come back, even when the insertion is
  skipped in the end.
* The digest of the first object decides between equal entries.

Events come one at a time, so the model shows nothing about locks between
processes. It has no file contents, no wrong digests, no failures of the disk
and no flush of directories. This is no evidence for a cache that exists.

## Build work model

[RUN.BUILD](effects/staging/work.lyr) exercises the [chapter 52](../spec/52-comptime.md)
meter with ordered traces. The [reference model](../runner/resources.lyr)
reads `model := work`, a `budget` and `events`. The language allows 1,000,000
reductions per independent root. Smaller budgets down to zero let a fixture
place the boundary inside a short trace.

* `reduce n` groups n consecutive contractions. `scan n` groups n charged
  units of a primitive scan. Each unit must fit before it runs. Compare
  against the remaining budget before subtracting, even for a large n.
* `call (events)` nests work in the same root. A trace includes `reduce 1`
  for the application itself. Neither `call` nor `next` charges anything.
* `next` begins an independent root with the full budget. No balance
  transfers. `hit` replays the most recent completed outer call, including
  its nested charges, in the same order against the current balance.
* `failure` marks an unhandled failure after its explicit charges.
  Exhaustion and failure both stop observation at the first such event.

`publish R/N` gives the number of roots and the unused units in the last.
`limit R/C/U discard` identifies the root, charge group within it and
first unpaid unit within that group, all from one. `failed R/C discard`
counts the completed groups in root R before failure. Neither outcome
publishes a partial result, even from earlier roots.

Only the outer sequence admits `next` and `hit`. The harness accepts up to
16 events per sequence, four nested calls and decimal u32 charges. The
fixtures supply the charges and assume an eligible hit. They do not test
how a compiler derives charges or validates a cache entry.

## Resource models

For `model := (status, value)`, the [reference evaluator](../runner/resources.lyr)
reads a closed input product from the parsed tokens. It checks the result
on every replay. No compiler check is claimed. The input is data for
the [boundary rules](../spec/31-cost.md#resource-boundaries). A model pass
does not demonstrate compiler acceptance, actual reclamation or a machine
stack measurement.

* `owners` enumerates all 32 combinations of two directed strong or weak
  links, four external roots and a possible duty due on A at exit. Both
  nodes are already constructed. Remove all other external owners and
  finish synchronous drops. Observe A. A due destructor on a live payload
  yields `overdue` first. Otherwise distinguish reachable `retained`,
  unreachable `stranded`, dead payload with live `control`, and `released`.
  A weak external root cannot rescue a stranded cycle.
* `stack` reports the exact decimal peak with `+` for a fitting budget or
  `-` for excess. Use the recurrence in chapter 31, with `interrupt`
  additional bytes allowed at any point on this stack. Zero excludes
  same-stack interference. The model admits depth 0 through 32 and one
  to four decimal digits per input. These are test harness limits.

The fixtures exclude concurrent resurrection, arbitrary graph sizes,
backend frame validation and dynamic capacity protocols. Those require
additional adapters.
