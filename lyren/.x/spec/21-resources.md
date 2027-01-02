# Effects, resources and concurrency

[20 · Standard library operation index](20-std-crosswalk.md) · [Contents](README.md) · [22 · Memory model 1](22-memory.md)

[Specification](README.md) · Book chapters 5–9, 15.2–15.5 · R001–R025, R043–R061, R069–R095

See the [memory model](22-memory.md) for atomics and the [layout contract](24-layout.md) for validity and compact sums.

## Effects and handlers

A slash on a function result lists operations invocation may request, e.g., `path -> result str io_error / fs.read, alloc, fail oom` separates returned I/O failures from reading, allocation and allocator failure. Higher-order calls preserve latent effects. A pure function fits a wider allowance; an ambient allowance never forces performing the operation.

Sequencing and matches union effects of all reachable paths. Unhandled operations resolve at invocation, including in closures. The nearest handler handles a request or delegates outward; default resumption re-enters that handler. A handler receives the remaining computation, may decline to resume where permitted, or consumes it once without duplicating captured frames (retry builds a new computation).

Ordinary arguments are strict. A `lazy (a / e)` parameter delays evaluation with its latent effect and is consumed by `force`; share results by binding, repeat via an ordinary function, and reuse keyed results only via explicit memoization. Unused lazy arguments must be safe to abandon. Short-circuiting for Boolean conjunction (`false`) and disjunction (`true`) follows from parameter types and clauses, not a special overload mode.

Updating region `r` has effect `state r`, hideable at a boundary only if unobservable and non-escaping (caller-borrowed storage is observable). A total local-state calculation enters conversion only via a justified pure interpretation; local state hides neither allocation cost nor divergence.

### Typed failure composition

```lyren
let env.core.(
  effect.(attempt),
  num.(u8, u16, u32),
  result.(result),
  unit.(unit),
)

let combine :=
  | (read : unit -> result u8 u16 / io) (parse : u8 -> result u8 u32) -> (
    let bytes := read ()?;
    parse bytes?
  )

let check :=
  | (x : result u8 u16) (y : result u8 u32) -> with attempt
    let _ := x?
    y?
```

`combine` returns a byte and can request `io, fail u16, fail u32`. `check` returns `result u8 (u16 | u32)`; if both inputs fail, the first request wins (the caller already evaluated the second argument).

`result a e` is ordinary data with constructors `ok a` and `err e` (bare `ok` or `err` in a pattern binds a variable). A computation returning `result` may carry independent effects, and binding/passing/returning keeps it intact. `fail e` is a non-resuming row instance indexed by `e`; `fail value` requests it with any required result type, and cannot inhabit a pure proof or install an unchecked assumption.

**Propagation.** Postfix `?` checks as the expansion below with fresh binders and standard resolved operations (unredirectable by local names):

```lyren
let env.core.(effect.(fail), result.(err, ok))

let propagate :=
  | input -> match input with
    | ok value  -> value
    | err cause -> fail cause
```

1. Evaluate the operand once, preserving effects, and move the chosen payload by usage. On failure, abandon the continuation to the nearest matching handler, skipping subsequent work and running cleanup. A failure handler cannot resume; retry starts fresh work.
2. `?` applies to the preceding application: `read path?` propagates the call result, `read (path?)` propagates the argument, `job.await?` propagates after awaiting, `x??` peels two layers, and a surrounding pipe sees the success. Reject non-results (including options) and never insert conversions, handlers or `?`.
3. Keep the request unless unreachable. `never` has no constructors, so propagating `result a never` adds no `fail` instance. A private type without visible constructors is not empty; never inspect an opaque producer's implementation to narrow its contract.
4. Respect [panic-free execution](30-execution.md#panic-free-safe-code): closed boundaries must allow or handle all remaining instances, and statically refuted operations remain invalid under a handler.

**Identity.** Compose requests by [row union](28-computation.md#effects) under checked type conversion (including transparent aliases). Distinct nominal types stay distinct regardless of layout, path, coercion, spelling or diagnostic code. `fail (a | b)` is one instance and discharges neither `fail a` nor `fail b`; preserve duplicates and order inside payload sums. Repeated requests of the same type add one effect while keeping every occurrence, ownership transfer and cost.

**Capture.** Use [handler scope](28-computation.md#handler-values) resolved by binding identity (`attempt`, `ok`, `err`, `never` are not keywords). A handler receives only requests executed while installed:

| Protected expression of type `t` | Result | Removed instances |
| --- | --- | --- |
| `with attempt` | `result t e` | All statically determined failures, combined as `e` |
| `with attempt a` | `result t a` | Exactly `fail a` |

For selective capture, a missing instance is legal. Normal completion returns `ok` of the whole body value (including a returned `result`); the first selected request returns `err` of its injected payload. Unmatched requests propagate outward. `let _ := with attempt;` protects the remaining sequence only. Functions and futures keep their latent rows. Never implicitly convert outer failures, cancellation, scoped escapes or unrelated effects into error values. See [handler scope during cancellation](29-concurrency.md#closing-and-publication) for a failure raised by protected cleanup.

**Making a sum.** Compute the body's least failure set before weakening to an ambient allowance and fix the mapping at the handling site:

- Zero distinct domains yield `never`; one yields that domain; two or more yield a right-associated binary sum in canonical row order (for `a`, `b`, `c`: `inl x`, `inr (inl y)`, `inr (inr z)`). Each domain is an indivisible leaf; never reassociate or deduplicate inside a leaf.
- Order normalized interface keys structurally: head identity first, then parameters left to right (natural indices numerically, so `u8`, `u16`, `u32`). Order heads as: prelude (canonical family name before parameters), then declared (module path by component, empty first, then declaration name, then package identity), then structural (`arrow`, `product`, `sum`, remaining core by canonical name). Compare names by NFC UTF-8 bytes, indices by binder position, sequences lexicographically (shorter prefix first); preserve component order and labels; exclude local names, addresses, import aliases, hashes and discovery order. Transparent aliases keep their original key; bars associate right. Publish the ordered injection map with the checked instance for cross-opacity clients.
- Reapplying `?` to a captured result requests one failure with that sum payload. Propagate directly or capture selectively to keep domains separate, or match explicitly to translate (any fallible conversion adds its effects outside the original handler).

**Polymorphism.** Keep constraints while evidence is incomplete: one abstract `e` (even repeated) is one domain; never unify independent variables to shrink the set. Equality, ordering and injection choices for a materialized sum must be stable under all admitted substitutions (specialized impossible branches may be erased without renumbering a checked interface). Reject unresolved capture when two abstract domains `e` and `f` could coincide; keep the row polymorphic, map explicitly to a public sum, or use selective capture with a provable residual row. All-failure capture passes an open tail only if it excludes all extra failures; selective capture requires a determined partition into the selected instance (if present) and a residual row excluding it. Preserve unrelated open effects and exclusions; never infer exclusion from an unknown callback or alter overload selection / close a tail to satisfy capture.

**Boundaries and costs.** Check the failure edge at the request site; transfer the cause once through injections, handlers and results; check every skipped owner and linear duty; reject escaping loans; apply [commit and cleanup rules](29-concurrency.md#commitment). Capture never reorders sibling failures, makes parent cancellation retryable or allocates unbounded diagnostic history. Exported domains and residual constraints must be visible (translate private failures at the defining boundary); a returned sum's branch map is observable and needs compatibility review when changed (export a named domain for stability). Record handler identity, domain keys, row exclusions and injection maps as compiler dependencies. Statically resolved local requests branch directly to cleanup and handler with no hidden heap, unwinding runtime, reflection or dynamic lookup; apply [layout](24-layout.md) and [cost](31-cost.md) rules otherwise. Elide capture-then-propagate only when destination, payload, cleanup, effects and order are provably identical. See [EFF.FAIL cases](../tests/README.md#finding-work).

## Usage and lifetime

[Inferred usage contracts](10-elaboration.md#usage-inference-and-polymorphism) distinguish consuming moves, retained borrows and mandatory cleanup, checking higher-order forwarding and callbacks separately.

| Operation | Obligation |
| --- | --- |
| Consume an owned value | Invalidate old place unless copyable; borrowed reads are non-consuming. |
| Use twice on one path | Require [copying](#copying) or explicit duplication; exclusive branches may each consume once. |
| Leave scope | Automatically destroy live owners; explicitly discharge linear duties on every exit. |
| `drop x` | Consume `x` and run its synchronous destructor immediately; forbid later uses. |
| `linear x` | Require one consuming action per path (including forwarding to a new owner). |
| `no_drop x` | Suppress automatic destruction without extending lifetimes, granting copy or hiding linear duties. |
| `no_drop.into_inner slot` | Consume wrapper and recover owner once (use an optional slot replaced with `none` for retries). |
| Fallible/async close | Expose the result or run in an explicit resource scope; ordinary drop cannot ignore close results. |

The pattern `(linear x)` consumes `linear t`, binds `x : t`, and transfers the linear duty even if `t` copies, counting uses like [`(x @ 1 : t)`](10-elaboration.md#usage-inference-and-polymorphism). Opening the wrapper alone leaves the duty active; `_` cannot discharge it. A product pattern gives each linear part to its own name: after `let (t, linear n) := e`, `t` keeps the duty in its type and `n` takes it over. A cancelled task runs nothing more, so no wait may happen while a duty is open, in a name, in an argument that waits for a later one, in the input of a pipeline or in a future that owns it. A request made then asks for an [immediate answer](28-computation.md#rows), and the handler with a clause that may wait is an effect error ([EFF.HANDLE.954–965](../tests/effects/handlers/duties.lyr)). See [RUN.PROG.144](../tests/evaluation/programs/endings.lyr) and [RUN.PROG.398–403 and 430–439](../tests/evaluation/programs/duties.lyr).

`let _ := with defer ...;` runs nested cleanups in reverse acquisition order on success, failure and early exit (register the full `await` expression for suspending cleanup). Never destroy uninitialized slots or moved payloads twice, nor move fields required by a custom destructor; see [partial moves and destruction](26-destruction.md).

`ref a` borrows shared; `mut a` parameters request exclusive access (see [explicit mut](#exclusive-arguments-and-explicit-mut)). Argument positions auto-borrow to the required type. The name of a local array also only lends it where an annotation or a result asks for `ref (array t n)` ([arrays](../tests/ownership/borrows/lent_arrays.lyr)). Short exclusive reborrows suspend conflicting parent access without consuming it; reserved exclusive borrows allow temporary reads ending before activation (at any argument position). An exclusive loan requires a mutable place (`mut e`, a part of it, or reachable through another exclusive loan); plain `let`, declarations, owned inputs and pattern names are immutable and must be lent shared or rebound via `mut e`. Apply [non-lexical borrow checking](26-destruction.md#borrow-checking) and [storage obligations](26-destruction.md#storage-obligations) together: write permission never waives exclusivity, and `state` never grants permission.

Regions are inferred from use and outlives constraints, released at last use, and erased after checking. Write `ref {r} a` when a public signature leaves multiple input-to-result relationships. Returning one of two references requires a common region; never return a reference to a dead local. Disjoint published access sets (e.g., `nodes` vs `errors`) permit concurrent updates; unknown overlap is conservative.

Closures capture only used places (shared for reads, exclusive/sequential for writes, one-shot when moving out; see [chapter 28](28-computation.md#functions)). Check invocation bounds (a singleton accepts one-shot; repeated traversals reject it; empty traversals still require legal disposal). Closures, futures and suspended continuations cannot retain borrows past their regions.

### Exclusive arguments and explicit mut

Determine place capability before loan conflict checking. `mut p` reborrows a writable place (name, field, element or range); conflicts are errors and never fall back to copying. On a value or immutable binding, `mut e` initializes fresh storage by copy or move (no write access through a shared loan; to force an independent copy, bind `let n := p.x` then `let q := mut n`). Shared projections cannot supply exclusive loans; fresh places live only in their storage scope; parentheses do not copy.

Expected exclusive loans propagate identically into calls, typed bindings and returns: with `id : a -> a`, `bump (id x)` instantiates `a = mut u32` and lends writable `x`. Fixed `u32` results, numerals or `x + 0` cannot supply an exclusive loan (never invent a writable temporary; [shared temporaries](26-destruction.md) are separate). Blocks forward the expectation to their final expression; each reachable match arm must supply a compatible live place, evaluating only the chosen arm and excluding conflicts with all possible origins until last use unless path evidence rules them out. Reject escaping arm-local places.

### Copying

*A value copies if everything that it holds copies.* Structure decides; no declaration requests it.

| Value | On a second use |
| --- | --- |
| Fixed-width number, `bool`, `()`, raw pointer, `ref str`, `bytes`, shared loan | Copies |
| Exact number | Copies only with a fixed inline representation for all [digits](15-numeric.md#ownership-of-digits) |
| Product, inline record, inline sum, `option`, `result`, fixed array | Copies if every component, payload or element does |
| Function | Copies if every [capture](28-computation.md#functions) does |
| `new` type | Moves, whatever it holds |
| Sum or record with an implicit owning handle | Moves (owns payload storage) |
| Exclusive loan, `box`, `vec`, `str`, `cell`, future, linear value | Moves |
| Type parameter | Checked at each instantiation with required bounds |

Target [text](14-data.md#text-representations) spellings are used above (`string` owner / `str` view in earlier stages).

```lyren
let env.core.num.(u32, u64)

let color := (
  | red
  | blue
)

let point := (
  x : u32,
  y : u32,
)

let user_id := new u64
```

`color`, `point` and `result point color` copy; `user_id` moves (`new` hides structure to create an owner from a copyable payload; reuse by lending or destructuring where visible).

- A sum is recursive iff a path of [inline fields](25-placement.md#finite-representation-and-costs) cycles back to it (stopping at handles, references or function signatures); an inline sum containing a `box` still moves.
- In `let step := (| more (u32 -> step) | done u32)`, the arrow result stores no `step`, so `step` stays inline and copies whenever the function's captures copy (the signature alone cannot copy a captured owner; see [copy cases](../tests/types/layout/functions.lyr)).
- Generic functions consuming an input twice on one path infer a copy requirement across bodies and recursive groups, checked at each call and higher-order use (e.g., `twice (box 3)` or `map twice boxes` fails) and for [handler clauses](28-computation.md#handlers-by-clauses).
- Interfaces record copyability of exported types and required copy/exact-number bounds on type parameters (adding an owning payload to a copyable type is a breaking interface change). Exact-number inline bounds propagate through every stored component and owned capture, but not through shared loans.
- Implicit copies allocate no storage and duplicate no release duty, charging only byte-write [cost](31-cost.md).

## Placement and costs

Lyren requires no tracing GC or implicit reference counting. Arrays, inline values, stack buffers, arenas, owning pointers and explicitly shared pointers express distinct storage contracts; recursive declarations need no manual `box` per edge while preserving finite layout, exposing allocation and forbidding implicit whole-structure copies (see [construction in place](25-placement.md)).

- `stack.array u8 4096` uses bounded local storage initialized to the type's pure [canonical default](07-defaults.md#generic-default) (`0` here; unobserved stores may be elided). Uninitialized storage uses `slots` ([services](19-services.md)), not `array`; pointers into stack/arena storage cannot escape their region.
- `box x` owns one allocation; `box.init` constructs directly in place. Allocators come from [`with alloc r`](25-placement.md) or explicit arguments, propagating into nested allocations with `fail oom` and no silent fallback when a fixed arena fills.
- Pinning fixes the referent's address while moving permitted handles; local pins cannot escape, unpinned self-referential machines cannot advance, and `unpin` types carry no pin obligation.
- `no_std` excludes standard services; `no_heap` permits fixed-arena suballocation; `no_alloc` forbids dynamic suballocation while keeping fixed stack storage. All are transitive build/capability conditions, not declaration attributes.

Resource bounds quantify effects: operation counts sum sequentially, take max across exclusive branches and sum across parallel branches. Net/peak change `(d, p)` composes sequentially as `(d1 + d2, max(p1, d1 + p2))` (allocating and freeing 8 bytes twice yields 16 cumulative and 8 peak live bytes). Track stack, live storage, cumulative bytes and allocation count distinctly; reject hard limits unjustified after lowering. Compile-time search budgets count steps, not wall time.

## Places, bits and raw memory

[Addresses and access authority](23-provenance.md) defines derivation rules for raw pointers, foreign loans and device mappings.

Places support read, write, move and borrow independently; bit fields need not be addressable. Indexing a noncopyable element never moves it out of a live collection: use `mem.replace` (returns old owner) or `mem.swap` (requires nonoverlap). Proven distinct indices permit two mutable element references when both bounds hold.

`array a n` records shape; capacity and initialized length are distinct. Slices borrow contiguous initialized ranges; subranges stay in bounds/lifetime; checked splits yield disjoint parts; reallocation invalidates views. Use [checked indexing](30-execution.md#indexing) (`fin n` or typed bounds failure). Byte views never justify typed views without size, alignment and validity evidence.

Raw pointers carry address-space requirements, scale typed offsets by element size, and require live provenance, bounds, alignment, initialization, valid representation and permission (address reuse never revives dead allocations; device and host pointers do not interchange). Delimit unchecked boundaries with `/ unsafe` and `let _ := with unsafe;`, which neither validate invalid values nor manufacture proofs.

`mem.uninit` gives storage, not a readable value; normal reads require initialization on all incoming paths, and cleanup drops only initialized fields/prefixes. Zeroing and bit casts need explicit validity evidence. `size_of` and `align_of` observe target layout (respecting padding, byte order, packed alignment and explicit layout). Preserve unused volatile accesses; reject assembly contracts declaring a wider result than the instruction defines (see [#70](https://github.com/lyren-lang/lyren/issues/70), [#75](https://github.com/lyren-lang/lyren/issues/75)).

## Sharing and asynchronous work

| Form | Constraint |
| --- | --- |
| `cell a` | Single-owner interior mutability via shared loan (`cell e`, `cell.get c` requires copyable `a`, `cell.set c v` drops old, `cell.replace c v` returns old). All three carry `state r` for cell region `r`. Never `sync`. |
| `rc a` | Explicit local strong count; neither `send` nor `sync`. Weak handles do not keep payload alive; upgrade can fail. |
| `ref_cell a` | Dynamic borrow checking; transfer requires `send a`; never `sync` from interior mutability. |
| `mutex a` | Exclusive guard; transfer and sharing require `send a`; complete updates before releasing guard. |
| `arc a` | Atomic sharing requires `send a` and `sync a`; adds no synchronization to arbitrary mutation. |
| `ref a`, `mut a` | Sending `ref a` requires `sync a`; sending `mut a` requires `send a`; both need sufficient lifetime. `slice a` is shared access; `mut (slice a)` is exclusive. |

Constraints compose through products and captures (e.g., `arc (mutex u64)` crosses threads; `spawn` tasks run on another [worker](29-concurrency.md#workers) and cannot capture `rc`). Release synchronous guards before suspension. Channels transfer ownership, expose closure, and bounded channels apply backpressure. Atomic orderings are operation-specific (`release` is invalid for pure loads); volatile access gives no cross-thread ordering.

`future` holds a computation; `spawn` submits work; `.await` suspends with `async`. Sequential awaits do not imply overlap; scoped tasks cannot escape their parent; unstarted futures own their captures. Check cancellation, sendability and pinning at actual suspension points (see [scope arbitration](29-concurrency.md#scope-arbitration)).

Values cross thread boundaries at `spawn`: moved/copied captures and results need `send`; borrowed captures follow `ref`/`mut` rules above. Unspawned futures (`join`, `race` locally) need neither. Check the captured environment even for a function with an empty effect row. A function with `state` also needs its underlying places to cross. Functions with `async` (or returning/passing one, directly or in `option`) may hand type parameters to a spawned task, so those parameters must cross; unknown constructors count with their arguments (`f u32` may be `cell u32`). See [sharing cases](../tests/effects/tasks/sharing.lyr).

Follow the values reaching a task through callback results, partial
applications, fields and array selections. Every possible selected
environment must be transferable. An unrelated array of the same type
contributes no captures. For a caller-supplied function require evidence
that its environment can cross, or propagate the obligation to the
caller. An unresolved obligation at the transfer is an error. A plain
function signature alone cannot establish the absence of captures. See
[functions selected for a task](../tests/effects/tasks/chosen.lyr).

`join` combines pending work (capturing failures with `attempt` beforehand preserves ordered outcomes; escaping failure may cancel siblings). `race` cancels losers and completes cleanup before returning the winner. Preserve sequential vs parallel failure structure (including failed rollback); never retry parent cancellation. `retry 3` includes the first attempt: an outer timeout shares one deadline, while an inner timeout runs per attempt and retries only if selected by policy. Recreate consumed resources per attempt. Streams must release retained state on early abandonment; infinite definitions need separate productivity arguments. See [structured concurrency](29-concurrency.md).

### Counted owners and synchronization

Use defining modules under `env.std` and their [general names](18-interfaces.md#one-operation-one-name). `state r` refers to the object's region `r`; include selected provider and payload cleanup effects at execution sites.

- **`rc.new a` / `arc.new a`**: move `a` into a strong owner with `alloc, fail oom`. `clone` (strong -> strong), `downgrade` (strong -> weak) and `upgrade` (weak -> `option` strong) borrow the handle, update count state, and fail with `out_of_range` before overflow without mutating counts. After the last strong owner drops, `upgrade` returns `none` without resurrection (`arc` upgrade races final release atomically). Payload drops once; control storage lives until the last weak duty ends. Payload views borrow a live strong owner; weak handles inherit family transfer limits.
- **`mutex.new a` / `rw_lock.new a`**: take ownership without mandatory allocation (`rw_lock` needs `send` to transfer and `send + sync` to share; shared guards allow reads only; one writer excludes all). Waiting `lock`/`read_lock`/`write_lock` borrow the lock with `async, state r`; `try_` variants use `state r` only and report `busy`. Reject static reentry; report `reentrant` dynamically before parking (including read-to-write upgrades, with no auto-promotion). Waits finish before a guard exists.
- **Guards and recovery**: acquisition returns `result (guard a) (lock_error a)` (or `read_guard a` for shared access) with errors `busy`, `reentrant`, or `poisoned` carrying an exclusive recovery handle (never issued under a shared lock; poisoned readers release shared access, acquire exclusive recovery, and recheck poison). Guards and recovery handles are affine, task-local, never `send`, and cannot cross suspension. Reads borrow the payload; writes require a mutable exclusive guard and return the previous value; no payload loan outlives the guard; release runs once on every exit. `repair check handle` consumes the handle, runs the bound total invariant check, returns `bool`, and clears poison before unlock only on success. A `mutex` over a refinement preserves its predicate on `new` and every write (no loan widens the type); for copyable contents, `mutex.get` copies like `cell.get`. Follow [recovery](29-concurrency.md#recovery).
- **`ref_cell.new a`**: moves `a` into a cell whose loans are counted while the program runs, without a request. `ref_cell.try_read : ref {r} (ref_cell a) -> result (read_guard a) borrow_error / state r` and `ref_cell.try_write : ref {r} (ref_cell a) -> result (guard a) borrow_error / state r` answer at once. `borrow_error` has `busy`, for an exclusive loan beside any other, and `out_of_range`, for one more shared loan than the count holds. Neither changes the count. The guards are those of a lock with the same reads and writes, so a function of a `read_guard a` takes both. They never poison, since no other thread can see a write that was not finished. Like every guard they are task-local, and none spans a suspension, where another task of the worker could meet it. The end of a guard has `state r`. There is no variant that waits, since the holder could be the same task, and none that fails: write `(ref_cell.try_write c)?`.
- **`channel.new n`**: returns `(sender, receiver)` of bounded capacity `n` (`0` = rendezvous; no implicit unbounded queue) with `alloc, fail oom`. Sender cloning is explicit; endpoints transfer only for `send` payloads and transferable storage. `send x tx` and `recv rx` borrow endpoints exclusively with `async, state r`, returning `result () (a, send_error)` and `option a` in commit order (`try_` variants omit `async` and separate `full`/`empty` from `closed`). Receiver closure returns uncommitted items with `closed`; pre-commit cancellation cleans pending values once; post-commit ownership belongs to the receiver; closure wakes waiters; failed `try_` never publishes; `send` publishes only to its matching `recv`. Apply [channel transitions](51-channels.md#one-direction) to each whole value, including direct rendezvous transfers.

Apply all rules to captures, projections and derived implementations after substitution. Raw pointers derive neither `send` nor `sync`; sharing any reference (even exclusive) requires `sync` on its referent; exclusive loans never copy. Disjoint fields lend separately while overlapping parents stay suspended. Counters protect only their own updates. Guards derive neither `send` nor `sync`, mark dirty before mutable access, and bind their invariant at construction. Scoped tasks borrow only until mandatory join; no cancellation path detaches a task with live loans.
