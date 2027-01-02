# Construction in place

[24 · Validity, layout and optimization 1](24-layout.md) · [Contents](README.md) · [26 · Partial moves and destruction](26-destruction.md)

**Accepted Lyren design.** Use [first-class handlers](28-computation.md#handler-values)
to select the allocation provider. A scope can protect one expression or
the remaining block. Both forms forward the final destination.

```lyren
let env.core.mem.(alloc)

let tree :=
  | a -> (
    | leaf a
    | node (tree a, tree a)
  )

let sample :=
  | -> node (leaf 1, leaf 2)

let a := with alloc r
  leaf 42

let b :=
  let _ := with alloc r
  sample ()
```

## Scope and evaluation

Evaluate `alloc r` once to make a handler. Install it before evaluating
the body once. No heap thunk or intermediate payload is required.
Restore the previous provider on every exit. For example, given two
slots and a provider that permits repeated use, the following constructs
two leaves in `r` with the previous provider restored between calls.

```lyren
let env.core.mem.(alloc)

let local := alloc r

let first := with local
  leaf 1

let second := with local
  leaf 2
```

Nested calls inherit the nearest provider unless
they explicitly select another. Creating a future does not run its body
or extend a borrowed provider's lifetime.

The handler supplies storage for requests issued during evaluation.
It neither allocates a wrapper for the result nor relocates earlier
allocations. In particular these expressions differ.

```lyren
let env.core.mem.(alloc)

let x := leaf 42

let y := with alloc r
  x
```

The first binding constructs once under the previous provider. The second
moves the handle if permitted. Its origin and lifetime remain unchanged.
An ordinary strict call such as store r (leaf 42) evaluates the leaf
before store takes control. Moving a whole tree into a new region requires
an explicit traversal or another checked transfer contract.

## Finite representation and costs

Compute size dependencies after substitution and alias expansion. Follow
inline fields through products, options, sums and nonempty arrays. Stop at
a reference, a function signature or an existing indirection such as a
`box` or the buffer of a growable `vec`. Follow a fixed owner's inline slots.
The size of a callable does not depend on the size of its answer.
Compute its captured environment separately, checking actual stored
fields, escape, loans and effects.
An unsized capture cannot be hidden behind a signature.

Only a cycle of remaining inline edges requires implicit handles. In each
such strongly connected component, represent every participating recursive
sum by a unique owning handle to a tagged payload. Internal child fields
then store handles. Apply the [record rule](#recursive-records) to
remaining cycles and reject residual infinite layout. If all paths back
cross an existing indirection, the sum stays inline. Thus for
`let step := (| more (u32 -> step) | done u32)`, constructing `done 4`
requests no slot. Storing an already constructed function adds no request
either. Constructing its environment or invoking it has its own costs.
Check strict positivity on the original type, including arrow inputs,
before this analysis. See [function edges](../tests/types/layout/functions.lyr).
No implicit reference counting, tracing, deep copying or user-written box
is required. This layout does not imply positivity or termination.

For `let list := (| nil | cons (u32, box list))`, the box breaks the only
cycle. Given `xs : box list`, `cons (1, xs)` moves the box and requests no
slot. In `cons (1, box nil)` only the box requests storage. The list stays
inline and [moves](21-resources.md#copying). See the
[boxed lists](../tests/evaluation/units/boxed_sums.lyr) and
[mixed paths](../tests/types/recursion/storage.lyr).

For the tree above with u32 payloads, each materialized leaf or node
requests one payload slot. Evaluate child handles once left to right
before requesting the parent. Move the handles into its final fields.
An arena backed by an existing buffer makes three suballocations for
sample and zero system heap allocations. A node given two existing
children requests only its own slot. Do not count a move as allocation.
A nullary constructor with no stored payload can use an immediate tag.
An explicit box around a handle is a distinct storage request.

An arena can discharge the heap requirement but still consumes capacity.
For [refusal](#backing-storage) use the operation's contract. Under no_alloc
reject a reachable dynamic slot request even in a fixed arena. Track node
storage, call frames and destruction depth separately. Recursive destruction
is not a constant-stack guarantee. A [hard stack bound](31-cost.md#stack-capacity) requires evidence.

### Recursive records

After placing recursive sums, recompute the cycles of inline fields.
For records in a remaining cycle, first check that every cycle crosses
a choice with a finite way out. In particular, reject a cycle of required
fields such as `let bad := | a -> (value : a, next : bad a)`. Adding a
pointer cannot supply a missing base case. A field such as
`option (rose a)` can end at `none`. Apply the same test through aliases
and mutually recursive declarations. Check [strict positivity](08-recursion.md#inductive-declarations)
independently.

Give each participating recursive record one unique owning handle.
An inline wrapper such as `option` retains its usual representation and
constructor effects in every context. A path already cut by a `box`,
a `vec` buffer or a recursive sum handle needs no additional record
handle. A transparent alias introduces no new allocation site.

```lyren
let env.core.(
  effect.(fail),
  failure.(oom),
  mem.(alloc),
  num.(u32),
  option.(none, option, some),
)

let rose :=
  | a -> (value : a, below : option (rose a))

let leaf : u32 -> rose u32 / alloc, fail oom :=
  | x -> rose (value := x, below := none)

let wrap : rose u32 -> option (rose u32) :=
  | r -> some r
```

For each such record, evaluate the fields once in order and request
one slot at record construction, including a leaf. Charge `alloc, fail oom`
to the construction. This also applies when the expected type supplies
the record name. Wrapping or unwrapping a handle, moving it and matching
it request no further storage. Thus a two-node chain requests two slots.
If the parent request fails, clean up the initialized fields, including
the child, once. See [storage obligations](26-destruction.md#storage-obligations)
and the [record cases](../tests/types/layout/functions.lyr).

## Storage in contracts

When a sum or record needs an [implicit handle](#finite-representation-and-costs),
each constructor with a payload requests `alloc, fail oom`, as `box x` does. An
inferred contract shows both. A written one must name them, or the constructor
is an error there, since nothing at `cons (x, xs)` looks like a request.

```lyren
let env.core.(
  effect.(fail),
  failure.(oom),
  mem.(alloc),
  num.(u32),
)

let list := (
  | nil
  | cons (u32, list)
)

let one : u32 -> list / alloc, fail oom :=
  | x -> cons (x, nil)
```

`with attempt` takes the failure and `with alloc r` chooses who serves the request.
Neither takes `alloc` out of the row, since an arena is storage too. A guard has no
row, so it constructs no such value.

## Backing storage

An arena quota limits what the arena may grant. A remaining count alone
does not promise that the bytes exist. A grant commits the quota, usable
storage and the means to honor the [release duty](26-destruction.md#storage-obligations)
together. A provider that promises a fit in a preallocated region must secure
all three for the promised range.

1. Validate the layout and capacity arithmetic first. Preserve an operation's
   distinct overflow result. An operation that requests no storage, such as
   a reserve within existing capacity, cannot fail for lack of backing.
2. If the provider runs out of quota, bytes or records needed to serve the
   request, refuse with `oom` even with quota left
   ([#3567](https://github.com/lyren-lang/lyren/issues/3567)).
   Restore any tentative debit before reporting refusal. No new origin or
   release duty escapes. Keep earlier grants and observable effects, including
   the attempted request. Never abort, switch providers or retry implicitly.
3. Use the existing channel. A box or implicit handle requests `fail oom`.
   A [vec](43-operations.md#reserve-and-relocation) returns `err oom` for
   reserve and `err (x, oom)` for push, with the original x. A failed
   reservation skips a direct initializer. Apply [ordinary cleanup](#destination-passing)
   to evaluated inputs still owned here. The caller now owns any input
   returned in the error. Failure *after* a grant can require destruction
   and release. It need not refund a bump allocation.

For example, after growing a vec from zero to one in a three-slot bump
arena, two slots remain. If the next two-slot request lacks backing, the
old element stays live and both slots remain available. An explicit retry
can use them once backing is available. Count two attempts and one grant
before the retry.

### What the provider observes

The provider sees exactly the operation's layout and request sequence.
For a vec of stride eight and alignment four, growth from two full slots
to four asks once for 32 bytes aligned to four. A private header
([#3598](https://github.com/lyren-lang/lyren/issues/3598)) cannot enlarge
that request, raise its alignment, add a second request or change
[type layout](24-layout.md#a-checked-domain-per-type). The provider
can round up internally. No caller gains access to the extra bytes.

Before a grant, account for the original provider instance, release layout
and any state needed to finish destruction, including the path back from
a child in a recursive container. Keep that information through moves and
until the last use of each duty. A known provider may need no stored identity.
Dead fields, an owner or the provider's own records can supply space where
their contracts permit. No header or side table is required.

Charge private storage to the [physical budget](31-cost.md#composition).
Secure any compiler bookkeeping outside a user provider before invoking it.
It cannot suppress an observable call, turn a grant into refusal or require
a new fallible reservation during cleanup. A lowering that cannot meet
these obligations must refuse the target before execution. This rule adds
no effect or hidden heap permission to the source.

[Backing cases](../tests/evaluation/units/backing.lyr) distinguish quota,
physical refusal, publication and the layout observed across a move.

### Providers in a program

Keep `provider` as the type of `arena n`. A program supplies an ordinary
[implicit dictionary](18-interfaces.md#one-operation-one-name) for its
own type. The target protocol in `env.core.mem` is `serves`. A schematic
declaration follows. The region `r` is fresh for each loan.

```lyren
let {pub} serves :=
  | p -> (
    reserve : ref {r} p -> layout -> result (reservation {r}) oom / state r,
    release : ref {r} p -> reservation {r} -> () / state r,
  )
```

Use the same dictionary for `alloc`, [`mem.reserve`](43-operations.md#blocks-of-a-provider)
and explicit collection providers. Select it once. A grant retains that
binding and the provider instance through release. An ambient change or
a different dictionary in the receiving module cannot redirect it.
A statically known instance can use direct calls with no tag or lookup.

* `with alloc p` borrows its evaluated provider shared. A temporary provider
  lasts through the body and cleanup. Returning `arena n` by value before
  borrowing it is valid. Move its state into the destination. Returning a
  loan or a block backed by a local provider is a lifetime error.
* The two methods may use state confined to this provider and its
  backing. They must be total, with neither suspension, unhandled
  failure, implicit allocation nor reentry into the same provider.
  A refusal is `err oom`. The allocation operation keeps its ordinary
  row. The provider's internal state does not add another public effect.
  Parallel requests require the [same atomicity](29-concurrency.md#what-tasks-share-with-their-surroundings)
  as for the built-in arena.
* A `reservation {r}` is a sealed, single-use claim on uninitialized,
  exclusive storage of the requested layout. It cannot be made from an
  address or a count. The library alone binds a successful reservation
  to the requesting provider as an [owned block](43-operations.md#blocks-of-a-provider).
  Check that the layout of each successful return equals the request.
  Refuse the dictionary if the equality or lifetime cannot be established.
* To delegate, `mem.backing shape outer` requests a block from an explicit
  outer provider and packages that duty in a reservation. The outer loan
  must last at least as long as the reservation. Its failure is `err oom`.
  `mem.release_backing ticket` consumes the reservation and returns the
  block to that outer provider. Both use the state of the named backing.
  A method that decides against a grant after obtaining a ticket must
  release it. At final release the original dictionary receives the ticket
  once, after payload cleanup. No implicit retry or fallback is permitted.

For example, a provider that owns its backing can pass the request on
unchanged. A limit or counter can be checked before the call.

```lyren
let pool := new provider

let {pooled : serves pool} := (
  reserve := (| (pool outer) shape -> mem.backing shape outer),
  release := (| _ ticket -> mem.release_backing ticket),
)
```

The checker currently knows only the built-in provider. See the
[protocol cases](../tests/ownership/resources/blocks.lyr) and
[#10015](https://github.com/lyren-lang/lyren/issues/10015).

## Destination passing

An initialization destination is exclusive, aligned, sufficiently large,
live and initially uninitialized. A direct initializer acquires it before
running the initializer body. Thread it through returns, selected match
arms, aggregate fields and array elements. Produce the value there once.
The destination for a recursive handle is distinct from the slot for its
payload. Forwarding a handle slot does not reserve a second node.

At every optimization level, a promised direct initializer such as
box.init must not materialize a second whole aggregate, heap thunk or
implicit staging allocation. Small scalar and handle temporaries are
permitted. Reject incompatible aliasing, escaping destinations and
unsupported placement contracts instead of silently using a temporary.
Ordinary assignment of an existing value remains a move or copy.

Publish only after all required fields are live. On failure, cancellation
or early exit, destroy initialized fields and owned temporaries exactly
once in reverse acquisition order. Never run the whole destructor on a
partial value. Return storage according to the provider contract. A bump
arena need not rewind. If the parent request fails after both children
were built, clean up the right child then the left. A reservation failure
before a direct initializer starts must skip its body.

## Regions and checking

Infer outlives constraints for all reachable storage, including children
from other providers. A longer-lived parent does not prolong a child.
The end of an allocator binding is not necessarily the end of its backing
region. Forbid access after region reset, escape from a local region,
and moving pinned payloads. Keep provider requirements in exported
interfaces. Runtime allocation never becomes kernel reduction.

[Cases](../tests/placement.jsonl) use disjoint preallocated arenas r and s,
one slot per node and sufficient capacity unless specified. For event
rows use observable counting providers. A plus denotes a successful slot
request, a bang a failed one and a minus logical payload cleanup before
exit. Label leaves by value and parents by N. Exclude final teardown on
success. Compare traces and inspect generated code at zero and release
optimization, including through separate compilation. Scenario rows state
the required semantic observation. [Suite 41](../../../tests/compiler/placement/)
replays the earlier stage spelling. Its `alloc.in r e` corresponds to
`with alloc r` around `e`. The target has no special lazy call to `alloc.in`.
The suite also replays the [handler cases](../tests/placement/handlers.jsonl),
which use the new syntax.
