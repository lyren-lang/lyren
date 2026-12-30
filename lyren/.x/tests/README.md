# Conformance by behavior

Follow the [task loop](../../../.agents/skills/lyren-conformance/SKILL.md).
The [specification](../spec/README.md) owns rules. Cases own observations.
Replay must reproduce every pass. Pending and absent phases earn no credit.

## Where to add a case

Keep one numbered product per behavior in `<domain>/<family>/`. Register
each shard below and in alphabetical order in the runner. Use
[shards.txt](../runner/shards.txt) for paths before `ownership/` and
[shards_2.txt](../runner/shards_2.txt) for `ownership/` and later paths.
Keep adapters in [the runner directory](../runner/). Totals are computed.

This index covers selected syntax, inference, checking, effect and resource rules.
Older fixtures and JSONL manifests still feed other suites. Before retiring one,
compare its source, context, phase and expected observations. Keep distinct
obligations for shared programs and each old ID as its case's `legacy`.
Resolve conflicting expectations against the rule before counting either
as covered. Cases from tests/cases keep their IDs and observations as
[legacy cases](../runner/legacy/README.md), read by their own reader.

## Finding work

[Decisions](../spec/39-open.md#implementation-questions) · [Remaining work](finish.md)

| Family | Owner | Inputs |
| --- | --- | --- |
| INF.DICT | [Implicit bindings](../spec/18-interfaces.md#implicit-bindings) | [Selection](inference/evidence/selection.lyr), [calls](inference/evidence/calls.lyr), [blocks](inference/evidence/blocks.lyr), [owners](inference/evidence/owners.lyr) |
| INF.GROUP | [Precedence](../spec/02-language.md#declaring-operator-groups) | [Group scopes](inference/operators/group_scopes.lyr), [Groups](inference/operators/groups.lyr), [imports](inference/operators/imports.lyr), [own uses](inference/operators/own_uses.lyr) |
| TYP.INDIRECT | [Layout](../spec/25-placement.md#finite-representation-and-costs) | [Function edges](types/layout/functions.lyr), [mutual sums](types/layout/mutual.lyr) |
| LIB.DERIVE | [Derived operations](../spec/46-library-laws.md) | [Utilities](library/derived.lyr) |
| PRF.UTIL | [Function laws](../spec/46-library-laws.md#function-proof-coverage) | [Proofs](evidence/functions/utilities.lyr) |
| RUN.EGC | [Grapheme model](models.md#grapheme-model) | [Edges](operations/unicode/edges.lyr), [Hangul](operations/unicode/hangul.lyr), [Joining](operations/unicode/joining.lyr), [Emoji](operations/unicode/emoji.lyr), [Flags](operations/unicode/flags.lyr), [Contexts](operations/unicode/contexts.lyr) |
| RUN.UTF | [Unicode algorithms](../spec/49-unicode.md) | [Coordinates and decoding](operations/unicode/coordinates.lyr), [Lossless bytes and exact search](operations/unicode/matching.lyr), [Pattern decomposition](operations/unicode/decomposition.lyr), [Numeric rendering](operations/unicode/rendering.lyr), [Line bodies](operations/unicode/lines.lyr), [Callbacks](operations/unicode/line_callbacks.lyr), [Reader](operations/unicode/line_scan.lyr), [Words and trimming](operations/unicode/words.lyr), [Mixed word reads](operations/unicode/word_scan.lyr), [Regex traversal](operations/unicode/regex_stage.lyr) |
| MEM.TEXT | [Literal ownership](../spec/14-data.md#literal-ownership) | [Literals](ownership/text/literals.lyr), [copies](ownership/text/copies.lyr), [construction effects](ownership/text/construction.lyr), [Reusing a prefix](ownership/text/prefix.lyr) |
| INF.TEXT | [Text operations](../spec/14-data.md#text-operations) | [Units](operations/unicode/units.lyr), [Clusters](operations/unicode/clusters.lyr), [Comparison](operations/unicode/comparison.lyr), [Canonical](operations/unicode/canonical.lyr), [Ranges](operations/unicode/ranges.lyr), [Proofs](operations/unicode/proofs.lyr), [Domains](operations/unicode/domains.lyr), [Evidence, cuts and counts](operations/unicode/views.lyr), [Line spans](operations/unicode/line_views.lyr), [Fields and word boundaries](operations/unicode/word_views.lyr), [Indexed hits](operations/unicode/regex_views.lyr) |
| RUN.LAW | [Operator models](models.md#operator-models) | [Rotate](inference/operators/rotate.lyr), [Swap](inference/operators/swap.lyr), [Empty](inference/operators/empty.lyr), [Merge](inference/operators/merge.lyr), [Evidence](inference/operators/evidence.lyr) |
| INF.OP | [Operators as functions](../spec/02-language.md#operators-as-functions) | [Functions](inference/operators/functions.lyr), [Loans](inference/operators/loans.lyr), [Names](inference/operators/names.lyr), [Adapters](inference/operators/adapters.lyr), [Values behind a loan](inference/operators/shown.lyr) |
| RUN.VEC | [Storage models](models.md#storage-models) | [Growth](operations/storage/growth.lyr), [Limits](operations/storage/limits.lyr), [Publication](operations/storage/publish.lyr), [Rollback](operations/storage/rollback.lyr) |
| INF.VEC | [Collection storage](../spec/43-operations.md#collection-storage) | [Access](operations/storage/access.lyr), [Guards](operations/storage/guards.lyr), [Moves](operations/storage/moves.lyr), [Room](operations/storage/room.lyr), [Remaining room](operations/storage/remaining.lyr), [Members](operations/storage/members.lyr), [Elements](operations/storage/elements.lyr), [Ranges](operations/storage/ranges.lyr), [Pours](operations/storage/pours.lyr), [Loans in place](operations/storage/loans.lyr), [Matched reservations](operations/storage/granted.lyr) |
| RUN.LANE | Vectors and masks of [chapter 14](../spec/14-data.md) and rules R085 and R086, loads and stores of [chapter 43](../spec/43-operations.md#storage-text-and-services) | [Vectors](evaluation/lanes/vectors.lyr), [Masks](evaluation/lanes/masks.lyr), [Loads and stores](evaluation/lanes/memory.lyr), [Single lanes, orders and roots](evaluation/lanes/parts.lyr) |
| RUN.ITER | [Traversal models](models.md#traversal-models) | [Loans](operations/traversal/loans.lyr), [Polls](operations/traversal/polls.lyr), [Tiles](operations/traversal/tiles.lyr) |
| RUN.LINE | [Line model](models.md#line-model) | [Message commitment and cancellation](effects/tasks/line_model.lyr) |
| RUN.BUILD | [Build work model](models.md#build-work-model) | [Cold and cached charges](effects/staging/work.lyr) |
| INF.ITER | [Traversal operations](../spec/43-operations.md#one-traversal-protocol) | [Contracts](operations/traversal/contracts.lyr), [Policies](operations/traversal/policies.lyr) |
| EFF.BATCH | [Scope arbitration](../spec/29-concurrency.md#scope-arbitration) | [Two-child matrix](effects/batch/), [awaited](effects/batch/awaited.lyr) |
| EFF.FAIL | [Typed failure composition](../spec/21-resources.md#typed-failure-composition) | [syntax](effects/failure/syntax.lyr), [propagation](effects/failure/propagation.lyr), [identity](effects/failure/identity.lyr), [selection](effects/failure/selection.lyr), [scopes](effects/failure/scopes.lyr), [values](effects/failure/values.lyr), [boundaries](effects/failure/boundaries.lyr), [ownership](effects/failure/ownership.lyr), [loans](effects/failure/loans.lyr), [discards](effects/failure/discards.lyr), [kept](effects/failure/kept.lyr), [postfix](effects/failure/postfix.lyr), [payloads](effects/failure/payloads.lyr), [payloads of callees](effects/failure/raised.lyr), [captures](effects/failure/captures.lyr), [several](effects/failure/several.lyr), [names](effects/failure/named.lyr), [results that own](effects/failure/owned.lyr), [texts that errors borrow](effects/failure/lent.lyr), [letters](effects/failure/letters.lyr), [sums](effects/failure/sums.lyr), [order](effects/failure/ordered.lyr), [order by parts](effects/failure/held.lyr), [text literals](effects/failure/texts.lyr), [public bindings](effects/failure/exposed.lyr), [delayed cleanup](effects/failure/deferred.lyr), [work of a defer that fails](effects/failure/deferred_work.lyr) |
| SYN.PIPE | [Stage boundaries](../spec/02-language.md#stage-boundaries-and-partial-application) | [Trees and recovery](inference/pipelines/stages.lyr) |
| INF.PIPE | [Pipeline evaluation](../spec/02-language.md#checking-and-evaluation) | [Binders](inference/pipelines/binders.lyr), [Effects](inference/pipelines/effects.lyr), [Inputs](inference/pipelines/inputs.lyr), [Order](inference/pipelines/order.lyr) |
| SYN.PROJ | [Projection syntax](../spec/02-language.md#projections-and-pipelines) | [Trees](syntax/inputs/projections.lyr) |
| INF.PROJ | [Projection checking](../spec/02-language.md#projections-and-pipelines) | [Receivers](inference/patterns/projections.lyr), [record fields](inference/patterns/records.lyr), [lending](inference/patterns/lending.lyr) |
| SYN.APP | [Application](../spec/02-language.md#positional-application) | [Tree product](../runner/matrix.lyr) |
| SYN.INPUT | [One application rule](../spec/04-typed-clauses.md#one-application-rule) | [Clause inputs](syntax/inputs/arity.lyr), [annotations](syntax/inputs/components.lyr) |
| SYN.BAR | [Clause boundaries and bitwise OR](../spec/05-bars.md) | [Infix bars](syntax/bars/infix.lyr), [bars between clauses](syntax/bars/clauses.lyr), [recovery](syntax/bars/recovery.lyr) |
| SYN.BIND | [Binding, update and equality](../spec/10-elaboration.md#binding-update-and-equality) | [Ordinary GPU names](syntax/bindings/gpu.lyr), [Paths](syntax/bindings/paths.lyr), [fields](syntax/bindings/fields.lyr), [updates](syntax/bindings/updates.lyr), [writes](syntax/bindings/writes.lyr), [writes of a field](syntax/bindings/written_fields.lyr), [blocked writes](syntax/bindings/blocked.lyr), [writes of a place around a function](syntax/bindings/around.lyr) |
| INF.PAT | [Pattern annotations](../spec/04-typed-clauses.md#pattern-annotations) | [Components](inference/patterns/components.lyr), [contexts and previews](inference/patterns/contexts.lyr), [signatures](inference/patterns/signatures.lyr), [groups](inference/patterns/groups.lyr) |
| MEM.RES | [Resource boundaries](../spec/31-cost.md#resource-boundaries) | [No root](ownership/resources/none.lyr), [Owner A](ownership/resources/own_a.lyr), [Owner B](ownership/resources/own_b.lyr), [Weak A](ownership/resources/weak_a.lyr), [Frames](ownership/resources/frames.lyr), [Reuse](ownership/resources/reuse.lyr), [Stack depth](ownership/resources/depth.lyr) |
| INF.APP | [Inference across an application](../spec/42-inference.md#inference-across-an-application) | [Shapes](inference/application/shapes.lyr), [constraints](inference/application/constraints.lyr), [boundaries](inference/application/boundaries.lyr), [locals](inference/application/locals.lyr), [constructions](inference/application/constructions.lyr), [calls](inference/application/calls.lyr), [function arguments](inference/application/functions.lyr), [applied clauses](inference/application/heads.lyr) and [the clause values that they take](inference/application/applied_callbacks.lyr), [numerals](inference/application/numerals.lyr), [loans of letters](inference/application/loans.lyr), [nested calls](inference/application/nested.lyr), [nested arguments](inference/application/arguments.lyr), [texts that clause values give](inference/application/texts.lyr) and [their clauses](inference/application/text_clauses.lyr), [a renderer with a failure path](inference/application/renderers.lyr) |
| INF.NUM | [Literal elaboration](../spec/14-data.md#literal-elaboration), [solving order](../spec/10-elaboration.md#from-source-to-an-explicit-term) | [Locals](inference/numerals/locals.lyr), [Open types](inference/numerals/open.lyr), [top-level declarations](inference/numerals/top_level.lyr) |
| INF.KIND | [Higher kinds](../spec/42-inference.md#recovering-omitted-constructors) | [Explicit arguments](inference/constructors/explicit.lyr), [recovery](inference/constructors/recovery.lyr), [constraints](inference/constructors/constraints.lyr), [functions](inference/constructors/functions.lyr), [loans](inference/constructors/loans.lyr) |
| INF.INDEX | [Natural indices](../spec/42-inference.md#recovering-natural-indices) | [Affine](inference/indices/affine.lyr), [squares](inference/indices/squares.lyr), [systems](inference/indices/systems.lyr), [symbolic](inference/indices/symbolic.lyr), [retention](inference/indices/retention.lyr), [products of matrices](inference/indices/products.lyr) |
| INF.RANK | [Higher-rank parameters](../spec/10-elaboration.md#higher-rank-parameters) | [Domains](inference/rank/domains.lyr), [conflicts](inference/rank/conflicts.lyr), [inputs](inference/rank/inputs.lyr), [levels](inference/rank/levels.lyr), [uses](inference/rank/uses.lyr) |
| INF.DOMAIN | [Check a known domain](../spec/10-elaboration.md#check-a-known-domain) | [Names](inference/domains/names.lyr), [clause values](inference/domains/values.lyr), [loans that they take](inference/domains/loans.lyr) |
| INF.NAME | [Which names can be omitted?](../spec/10-elaboration.md#which-names-can-be-omitted) | [Shorthand](inference/names/shorthand.lyr), [clauses](inference/names/clauses.lyr), [signatures](inference/names/signatures.lyr), [schemes](inference/names/schemes.lyr), [instances](inference/names/instances.lyr), [spellings of clauses](inference/names/spellings.lyr), [inferred types](inference/names/inferred.lyr), [inferred function inputs](inference/names/functions.lyr), [callback effects](inference/names/callbacks.lyr), [forwarded effects](inference/names/forwarded.lyr), [locals that run once](inference/names/once_locals.lyr) |
| MEM.PROJ | [Field projection functions](../spec/26-destruction.md#field-projection-functions) | [Receivers](ownership/projections/receivers.lyr), [Places](ownership/projections/places.lyr), [Defaults](ownership/projections/defaults.lyr), [What a loan keeps](ownership/projections/kept.lyr), [Results](ownership/projections/results.lyr), [lent results](ownership/projections/lent_results.lyr) |
| MEM.PLACE | [Exclusive arguments and explicit `mut`](../spec/21-resources.md#exclusive-arguments-and-explicit-mut), [initially empty places](../spec/26-destruction.md#initially-empty-places) | [Origins](ownership/places/origins.lyr), [inward loans](ownership/places/inward_loans.lyr) and [their errors](ownership/places/inward_errors.lyr), [reborrows](ownership/places/reborrows.lyr), [loans that meet](ownership/places/overlapping.lyr), [new values](ownership/places/temporaries.lyr), [call results](ownership/places/call_results.lyr), [places whose type comes later](ownership/places/told_later.lyr), [names in clauses](ownership/places/clause_names.lyr), [empty places](ownership/places/initialization.lyr), [what fills them](ownership/places/empty_runs.lyr), [their types](ownership/places/empty_types.lyr), [one field at a time](ownership/places/empty_fields.lyr), [fields across paths](ownership/places/empty_paths.lyr), [writes across turns](ownership/places/empty_cancel.lyr), [loop headers](ownership/places/iterations.lyr), [state transfer](ownership/places/iteration_states.lyr), [loans in the state](ownership/places/iteration_loans.lyr), [arenas of a turn](ownership/places/iteration_arenas.lyr), [turns and cancellation](ownership/places/iteration_turns.lyr), [suspended tuples and attempts](ownership/places/iteration_parts.lyr), [early uses](ownership/places/empty_uses.lyr) and [`mem.uninit` elsewhere](ownership/places/empty_storage.lyr), [destructors](ownership/places/destructors.lyr), [what a scope lends](ownership/places/scoped.lyr) |
| MEM.FACT | [Evidence across mutation](../spec/26-destruction.md#evidence-across-mutation) | [Stores](ownership/evidence/stores.lyr), [Places](ownership/evidence/places.lyr), [Joins](ownership/evidence/joins.lyr), [Guards](ownership/evidence/guards.lyr), [Lengths](ownership/evidence/lengths.lyr) |
| MEM.ALLOC | [Placement and costs](../spec/21-resources.md#placement-and-costs), [placement](../spec/25-placement.md) | [Storage](ownership/allocation/storage.lyr), [escapes](ownership/allocation/escapes.lyr), [trees](ownership/allocation/trees.lyr), [providers](ownership/allocation/providers.lyr), [what a call builds with one](ownership/allocation/builders.lyr) and [behind bindings](ownership/allocation/builder_bindings.lyr), [inputs that a callee never reads](ownership/allocation/unread_inputs.lyr) and [gives back](ownership/allocation/given_back.lyr), [providers that a callee selects](ownership/allocation/selected_providers.lyr), [functions that a call runs](ownership/allocation/callbacks.lyr), [calls in arms](ownership/allocation/arm_calls.lyr), [forwarded calls](ownership/allocation/forwarding.lyr), [recursive calls](ownership/allocation/turns.lyr), [early exits](ownership/allocation/exits.lyr), [mutual recursion](ownership/allocation/mutual.lyr), [fixed decrements](ownership/allocation/strides.lyr), [guarded exits](ownership/allocation/guard_exits.lyr), [guard arithmetic](ownership/allocation/arm_guards.lyr), [unequal steps](ownership/allocation/unequal.lyr), [scaled counters](ownership/allocation/scaled.lyr), [quadratic guards](ownership/allocation/quadratic.lyr), [compound guards](ownership/allocation/conditions.lyr), [decisive operands](ownership/allocation/decisive.lyr), [negated guards](ownership/allocation/negated.lyr), [bit operations](ownership/allocation/bits.lyr), [periodic masks](ownership/allocation/periodic.lyr), [masks with gaps](ownership/allocation/sparse.lyr), [short cycles](ownership/allocation/sparse_cycles.lyr), [shared bit flips](ownership/allocation/sparse_flips.lyr), [word differences](ownership/allocation/sparse_gaps.lyr), [longer cycles](ownership/allocation/sparse_jumps.lyr), [candidate offsets](ownership/allocation/sparse_offsets.lyr), [matching visits](ownership/allocation/sparse_visits.lyr), [match arms](ownership/allocation/matches.lyr), [owners](ownership/allocation/owners.lyr), [returned products](ownership/allocation/products.lyr), [values](ownership/allocation/values.lyr), [records](ownership/allocation/records.lyr), [results and options](ownership/allocation/results.lyr), [vecs](ownership/allocation/vecs.lyr), [slices behind them](ownership/allocation/vec_appends.lyr), [their new lengths](ownership/allocation/vec_truncates.lyr), [elements that move](ownership/allocation/vec_turns.lyr), [their bounds](ownership/allocation/vec_bounds.lyr), [fields of their elements](ownership/allocation/vec_fields.lyr), [their functions](ownership/allocation/vec_functions.lyr), [texts and views of them](ownership/allocation/vec_texts.lyr), [views that move between vecs](ownership/allocation/vec_moved_views.lyr), [the vecs in them](ownership/allocation/vec_inner.lyr), [their loans](ownership/allocation/vec_lent.lyr), [those in fields](ownership/allocation/vec_places.lyr) and [their elements](ownership/allocation/vec_field_parts.lyr) and [guards](ownership/allocation/vec_field_guards.lyr), [those that a function changes](ownership/allocation/vec_fields_lent.lyr), [their last elements](ownership/allocation/vec_pops.lyr), [loans of their ranges](ownership/allocation/vec_ranges.lyr), [their regions](ownership/allocation/vec_regions.lyr), [their views](ownership/allocation/vec_views.lyr), legacy [regions](ownership/allocation/regions.lyr), [pins](ownership/allocation/pins.lyr), [futures](ownership/allocation/futures.lyr) |
| MEM.CHECK | [Places, bits and raw memory](../spec/21-resources.md#places-bits-and-raw-memory), [external boundaries](../spec/35-abi.md), [model checks](../spec/23-provenance.md) | Legacy [machine](ownership/validation/machine.lyr), [boundaries](ownership/validation/boundaries.lyr), [models](ownership/validation/models.lyr) |
| MEM.OWN | [Usage and lifetime](../spec/21-resources.md#usage-and-lifetime) | [Uses](ownership/owners/uses.lyr), [calls](ownership/owners/calls.lyr), [repeats](ownership/owners/repeats.lyr), [copies](ownership/owners/copies.lyr), [drops](ownership/owners/drops.lyr), [captures of an immediate call](ownership/owners/temporary_calls.lyr), [what a call leaves](ownership/owners/called_rests.lyr), [duties](ownership/owners/duties.lyr), [those that a future or a failure holds](ownership/owners/obligations.lyr), [replaced and swapped](ownership/owners/exchanges.lyr), [elements of any type](ownership/owners/generic_elements.lyr), [assigned](ownership/owners/assigned.lyr), [assigned in parts](ownership/owners/assigned_parts.lyr), [filled again](ownership/owners/refilled.lyr), [in parts](ownership/owners/refilled_parts.lyr), [around function values](ownership/owners/refilled_around.lyr), [handed on](ownership/owners/handed.lyr), [vecs and cells](ownership/owners/contents.lyr), [elements of vecs](ownership/owners/vec_elements.lyr), [arrays in them](ownership/owners/vec_element_arrays.lyr), [read by patterns](ownership/owners/read_elements.lyr), [in clauses](ownership/owners/captured_elements.lyr), [options in clauses](ownership/owners/captured_options.lyr), [exits](ownership/owners/exits.lyr), legacy [moves](ownership/owners/moves.lyr), [closures](ownership/owners/closures.lyr), [cleanup](ownership/owners/cleanup.lyr) |
| MEM.BORROW | [Usage and lifetime](../spec/21-resources.md#usage-and-lifetime), [borrow checking](../spec/26-destruction.md#borrow-checking), [scope arbitration](../spec/29-concurrency.md#scope-arbitration) | [Names](ownership/borrows/locals.lyr), [values](ownership/borrows/values.lyr), [paths](ownership/borrows/paths.lyr), [results](ownership/borrows/results.lyr), [parts](ownership/borrows/parts.lyr), [elements](ownership/borrows/elements.lyr), [parts that copy](ownership/borrows/fields.lyr), [functions and futures](ownership/borrows/given.lyr), [what their bodies hold](ownership/borrows/held.lyr), [what a pattern lends](ownership/borrows/shown.lyr), [records that it opens](ownership/borrows/opened.lyr), [fields that it reads](ownership/borrows/lent_fields.lyr), [what it lends of a place that changes](ownership/borrows/changed.lyr), [functions that change something](ownership/borrows/alone.lyr), [tasks](ownership/borrows/tasks.lyr), [dropped tasks](ownership/borrows/drops.lyr), [what they read or change](ownership/borrows/left_tasks.lyr), [turns of a loop](ownership/borrows/turns.lyr), [where an owner without a name ends](ownership/borrows/unnamed.lyr), [what keeps its loan](ownership/borrows/unnamed_kept.lyr), [what `ref` lends of one](ownership/borrows/unnamed_refs.lyr), [calls](ownership/borrows/passed.lyr), [stores](ownership/borrows/stores.lyr), [views read from a cell](ownership/borrows/cell_texts.lyr), [functions in cells](ownership/borrows/keepers.lyr), [bodies](ownership/borrows/bodies.lyr), [places that clause values hold](ownership/borrows/captured_places.lyr), [values beside a loan](ownership/borrows/beside.lyr), [the regions that a call chooses](ownership/borrows/chosen.lyr), [slices](ownership/borrows/slices.lyr), [parts of elements](ownership/borrows/places.lyr), [disjoint fields](ownership/borrows/disjoint.lyr), [calls, guards and arms with them](ownership/borrows/slice_calls.lyr), legacy [borrows](ownership/borrows/borrows.lyr) |
| MEM.RAW | [Places, bits and raw memory](../spec/21-resources.md#places-bits-and-raw-memory) | [Unsafe](ownership/raw/unsafe.lyr), legacy [pointers](ownership/raw/pointers.lyr), [representation](ownership/raw/representation.lyr) |
| MEM.ADDR | [Pointer signatures](../spec/23-provenance.md#pointer-signatures), [device access](../spec/23-provenance.md#device-access) | [Access](ownership/pointers/access.lyr), [derived pointers](ownership/pointers/derived.lyr), [functions](ownership/pointers/functions.lyr), [loans](ownership/pointers/loans.lyr), [ranges](ownership/pointers/ranges.lyr), [reads](ownership/pointers/reads.lyr), [scalars](ownership/pointers/scalars.lyr) |
| MEM.SHARE | [Sharing and asynchronous work](../spec/21-resources.md#sharing-and-asynchronous-work), [counted owners and synchronization](../spec/21-resources.md#counted-owners-and-synchronization), [workers](../spec/29-concurrency.md#workers), [scope arbitration](../spec/29-concurrency.md#scope-arbitration) | [Handles](ownership/sharing/handles.lyr), [reference counts](ownership/sharing/counts.lyr), [mistakes with counted owners](ownership/sharing/count_errors.lyr), [destructors](ownership/sharing/cleanup.lyr), [moves across failures](ownership/sharing/attempts.lyr), [races](ownership/sharing/races.lyr), [captures of a race](ownership/sharing/race_captures.lyr), [joins](ownership/sharing/joins.lyr), [slots of a join](ownership/sharing/join_slots.lyr), [owners in child results](ownership/sharing/contents.lyr), [owners in options and results](ownership/sharing/sums.lyr), [payload views](ownership/sharing/views.lyr), [mutex payloads](ownership/sharing/mutexes.lyr), [guards](ownership/sharing/guards.lyr), [worker transfer](ownership/sharing/workers.lyr), [transfer of records](ownership/sharing/products.lyr), [spawned groups and partial futures](ownership/sharing/spawned_groups.lyr), [nested handles and guards](ownership/sharing/transfers.lyr) |
| MEM.ATOMIC | [Operations](../spec/22-memory.md#operations), [authority and targets](../spec/22-memory.md#authority-and-targets) | [Cells](ownership/atomics/cells.lyr), [orders](ownership/atomics/orders.lyr), [updates](ownership/atomics/updates.lyr), [exchanges](ownership/atomics/exchanges.lyr), [fences and comparisons](ownership/atomics/fences.lyr), [order pairs](ownership/atomics/pairs.lyr), [states](ownership/atomics/states.lyr) |
| ABI.CALL, ABI.EDGE | [External boundaries](../spec/35-abi.md), [preconditions](../spec/30-execution.md#operation-preconditions) | [Unsafe calls](abi/calls/unsafe.lyr), [foreign bodies](abi/calls/foreign.lyr), [the bits they define](abi/calls/defines.lyr), [callbacks](abi/boundaries/callbacks.lyr), [their obligations](abi/boundaries/obligations.lyr), [layouts and targets](abi/boundaries/signatures.lyr), [arms for targets](abi/boundaries/targets.lyr) |
| ABI.CPU | [Features of the processor](../spec/35-abi.md#features-of-the-processor) | [Tests and evidence](abi/cpu/features.lyr), [evidence of a feature](abi/cpu/evidence.lyr) |
| ABI.DYN | [Dynamic linking](../spec/36-freestanding.md#dynamic-linking-and-plugins) | [Models](abi/dynamic/models.lyr), [provider cases](abi/dynamic/providers.lyr) |
| ABI.LINK | [External boundaries](../spec/35-abi.md#binding-and-target-selection) | [Symbols](abi/link/symbols.lyr), [fields](abi/link/fields.lyr), [types](abi/link/types.lyr), [pairs](abi/link/pairs.lyr), [profiles](abi/link/profiles.lyr), [shapes](abi/link/shapes.lyr), [slices](abi/link/spans.lyr), [lengths](abi/link/lengths.lyr), [loans](abi/link/loans.lyr), [gaps](abi/link/gaps.lyr), [headers](abi/link/headers.lyr) |
| ABI.WEB | [Web hosts](../spec/36-freestanding.md#web-hosts) | [Host contracts](abi/web/hosts.lyr) |
| SYN.GRAMMAR | [Operators and extension scopes](../spec/02-language.md#operators-and-extension-scopes), [editing and conformance](../spec/32-toolchain.md#editing-and-conformance) | Legacy [scope](syntax/grammars/scope.lyr), [expansion](syntax/grammars/expansion.lyr), [parsing](syntax/grammars/parsing.lyr), [runtime](syntax/grammars/runtime.lyr) |
| SYN.OP | [Tokens and source spans](../spec/03-syntax.md#tokens-and-source-spans), [operators and extension scopes](../spec/02-language.md#operators-and-extension-scopes) | [Tokens](syntax/operators/tokens.lyr), [comments](syntax/operators/comments.lyr), legacy [names](syntax/operators/names.lyr), [precedence](syntax/operators/precedence.lyr), [resolution](syntax/operators/resolution.lyr) |
| SYN.LIT | [Literal elaboration](../spec/14-data.md#literal-elaboration), [text representations](../spec/14-data.md#text-representations), [quotation and interpolation](../spec/14-data.md#quotation-and-interpolation), [tokens and source spans](../spec/03-syntax.md#tokens-and-source-spans) | [Holes](syntax/literals/holes.lyr), [fin](syntax/literals/fin.lyr), [bounds](syntax/literals/bounds.lyr), [multiline strings](syntax/literals/blocks.lyr), [templates](syntax/literals/templates.lyr), [the function hole](syntax/literals/turns.lyr), [characters](syntax/literals/chars.lyr), [characters that reorder text](syntax/literals/reorders.lyr), [digits of a scalar](syntax/literals/scalar_digits.lyr), [spellings that no normal form joins](syntax/literals/spellings.lyr), [bytes outside UTF-8](syntax/literals/malformed.lyr), [line breaks](syntax/literals/line_breaks.lyr), [literal vectors](syntax/literals/vectors.lyr), legacy [numerals](syntax/literals/numerals.lyr), [values](syntax/literals/values.lyr), [ranges](syntax/literals/ranges.lyr), [bytes](syntax/literals/bytes.lyr), [characters](syntax/literals/characters.lyr), [text](syntax/literals/text.lyr), [escapes](syntax/literals/escapes.lyr), [interpolation](syntax/literals/interpolation.lyr), [quotes](syntax/literals/quotes.lyr), [scalars](syntax/literals/scalars.lyr), [signed](syntax/literals/signed.lyr), [unsigned](syntax/literals/unsigned.lyr), byte escapes [00–1f](syntax/literals/byte_escapes_00_1f.lyr), [20–3f](syntax/literals/byte_escapes_20_3f.lyr), [40–5f](syntax/literals/byte_escapes_40_5f.lyr), [60–7f](syntax/literals/byte_escapes_60_7f.lyr), [80–9f](syntax/literals/byte_escapes_80_9f.lyr), [a0–bf](syntax/literals/byte_escapes_a0_bf.lyr), [c0–df](syntax/literals/byte_escapes_c0_df.lyr), [e0–fe](syntax/literals/byte_escapes_e0_fe.lyr), text octets [00–1f](syntax/literals/text_octets_00_1f.lyr), [20–3f](syntax/literals/text_octets_20_3f.lyr), [40–5f](syntax/literals/text_octets_40_5f.lyr), [60–7f](syntax/literals/text_octets_60_7f.lyr), [80–9f](syntax/literals/text_octets_80_9f.lyr), [a0–bf](syntax/literals/text_octets_a0_bf.lyr), [c0–df](syntax/literals/text_octets_c0_df.lyr), [e0–ff](syntax/literals/text_octets_e0_ff.lyr) |
| RUN.NUM | [Equality](../spec/10-elaboration.md#binding-update-and-equality), [arithmetic](../spec/14-data.md#arithmetic), [floating semantics](../spec/15-numeric.md#floating-semantics), [integer division](../spec/16-division.md#arithmetic) | [Fixed widths](evaluation/numbers/fixed.lyr), [floating types](evaluation/numbers/float_types.lyr), [rounding](evaluation/numbers/rounding.lyr), [float operators](evaluation/numbers/float_operators.lyr), [float relations](evaluation/numbers/float_relations.lyr), [float bits](evaluation/numbers/float_bits.lyr), [float sums](evaluation/numbers/float_sums.lyr), [other widths](evaluation/numbers/widths_arbitrary.lyr), [128-bit floats](evaluation/numbers/quadruple.lyr), [fused](evaluation/numbers/fused.lyr), [fast types](evaluation/numbers/fast.lyr), [`nat` and `int`](evaluation/numbers/exact_integers.lyr), [checked sums](evaluation/numbers/sums.lyr), [their differences and products](evaluation/numbers/bounded.lyr), [operators](evaluation/numbers/operators.lyr), [comparisons](evaluation/numbers/comparisons.lyr), [equality](evaluation/numbers/equality.lyr), [payloads](evaluation/numbers/payloads.lyr), [bits](evaluation/numbers/bits.lyr), [conversions](evaluation/numbers/conversions.lyr), [narrowing](evaluation/numbers/narrowing.lyr), [quotients](evaluation/numbers/quotients.lyr), [their other widths](evaluation/numbers/quotient_widths.lyr), [divisors](evaluation/numbers/divisors.lyr), [shifts](evaluation/numbers/shifts.lyr), legacy [addition](evaluation/numbers/addition.lyr), [division](evaluation/numbers/division.lyr), [widths](evaluation/numbers/widths.lyr), [exact](evaluation/numbers/exact.lyr), [floats](evaluation/numbers/floats.lyr), [approximation](evaluation/numbers/approximation.lyr), [constructions](evaluation/numbers/constructions.lyr), [negative by negative](evaluation/numbers/negative_by_negative.lyr), [negative by positive](evaluation/numbers/negative_by_positive.lyr), [zero by nonzero](evaluation/numbers/zero_by_nonzero.lyr), [positive by negative](evaluation/numbers/positive_by_negative.lyr), [positive by positive](evaluation/numbers/positive_by_positive.lyr), byte successors [00–1f](evaluation/numbers/byte_successors_00_1f.lyr), [20–3f](evaluation/numbers/byte_successors_20_3f.lyr), [40–5f](evaluation/numbers/byte_successors_40_5f.lyr), [60–7f](evaluation/numbers/byte_successors_60_7f.lyr), [80–9f](evaluation/numbers/byte_successors_80_9f.lyr), [a0–bf](evaluation/numbers/byte_successors_a0_bf.lyr), [c0–df](evaluation/numbers/byte_successors_c0_df.lyr), [e0–fe](evaluation/numbers/byte_successors_e0_fe.lyr) |
| RUN.COST | [Resource contracts and cost queries](../spec/31-cost.md), [inductive computation](../spec/08-recursion.md#inductive-computation) | Legacy [recursion](evaluation/costs/recursion.lyr), [budgets](evaluation/costs/budgets.lyr) |
| RUN.EVAL | [Declarations and scope](../spec/02-language.md#declarations-and-scope), [effects and handlers](../spec/21-resources.md#effects-and-handlers) | [Connectives](evaluation/terms/connectives.lyr), [calls](evaluation/terms/calls.lyr), [prefixes](evaluation/terms/prefixes.lyr), [returned clause values](evaluation/terms/closures.lyr), legacy [sharing](evaluation/terms/sharing.lyr), [order](evaluation/terms/order.lyr), [clauses](evaluation/terms/clauses.lyr), [application](evaluation/terms/application.lyr) |
| RUN.STORE | [Construction in place](../spec/25-placement.md), [storage obligations](../spec/26-destruction.md#storage-obligations) | [Boxes](evaluation/units/storage.lyr), [scopes and arenas](evaluation/units/arenas.lyr), [vecs](evaluation/units/vecs.lyr), [their parts](evaluation/units/vec_parts.lyr), [slices behind them](evaluation/units/vec_appends.lyr), [their new lengths](evaluation/units/vec_truncates.lyr), [elements that move](evaluation/units/vec_turns.lyr), [their ranges](evaluation/units/vec_ranges.lyr), [Backing storage](evaluation/units/backing.lyr) |
| RUN.PROG | [Whole programs](../spec/02-language.md) of the first day | [Numbers](evaluation/programs/numbers.lyr), [functions](evaluation/programs/functions.lyr), [data](evaluation/programs/data.lyr), [loans](evaluation/programs/loans.lyr), [effects](evaluation/programs/effects.lyr). From 101 on, what the [ticks](finish.md) still ask for: [reads](evaluation/programs/reads.lyr), [parts](evaluation/programs/parts.lyr), [places](evaluation/programs/places.lyr), [endings](evaluation/programs/endings.lyr), [duties](evaluation/programs/duties.lyr), [owned holder edges](evaluation/programs/owned_holder_edges.lyr), [owned holders](evaluation/programs/owned_holders.lyr), [owned inputs](evaluation/programs/owned_inputs.lyr), [ownership paths](evaluation/programs/owned_paths.lyr), [owners that are required](evaluation/programs/required_paths.lyr), [lengths](evaluation/programs/lengths.lyr), [checks](evaluation/programs/checks.lyr), [proofs](evaluation/programs/proofs.lyr), [lemmas](evaluation/programs/lemmas.lyr), [decisions](evaluation/programs/decisions.lyr), [claims](evaluation/programs/claims.lyr) and [requests](evaluation/programs/requests.lyr). A pending phase of one is a good next task. |
| RUN.UNIT | [Integrated mode](../spec/30-execution.md#integrated-mode) | [Boxes](evaluation/units/boxes.lyr), [boxed sums](evaluation/units/boxed_sums.lyr), [calls](evaluation/units/calls.lyr), [copies](evaluation/units/copies.lyr), [greetings](evaluation/units/greetings.lyr), [suspended indexed writes](evaluation/units/index_turns.lyr), [openings](evaluation/units/openings.lyr), [options](evaluation/units/options.lyr), [failures](evaluation/units/failures.lyr), [rules](evaluation/units/rules.lyr), [functions](evaluation/units/functions.lyr), [futures](evaluation/units/futures.lyr), [suspended await receivers](evaluation/units/await_turns.lyr), [texts](evaluation/units/texts.lyr), [maps](evaluation/units/maps.lyr), [moved fields](evaluation/units/moved_fields.lyr), [the fields beside them](evaluation/units/other_fields.lyr), [records](evaluation/units/records.lyr), [owners](evaluation/units/owners.lyr), [loans of parts](evaluation/units/lent_parts.lyr), [loans of owners](evaluation/units/lent_owners.lyr), [numbers that a future borrows](evaluation/units/lent_numbers.lyr), [passed places](evaluation/units/passed_places.lyr), [products](evaluation/units/products.lyr), [runs](evaluation/units/runs.lyr), [tuples](evaluation/units/tuples.lyr), [scopes](evaluation/units/scopes.lyr), [slices](evaluation/units/slices.lyr), [tasks](evaluation/units/tasks.lyr), [times](evaluation/units/times.lyr), [turns](evaluation/units/turns.lyr), [turns in operands](evaluation/units/operand_turns.lyr), [suspended payloads](evaluation/units/payload_turns.lyr), [turns of children](evaluation/units/child_turns.lyr), [nested groups](evaluation/units/nested_turns.lyr), [selected handles](evaluation/units/task_handles.lyr), [returned groups](evaluation/units/group_values.lyr), [conditional spawns](evaluation/units/task_paths.lyr), [task races](evaluation/units/task_races.lyr), [task results](evaluation/units/task_results.lyr), [futures and handlers that main gives](evaluation/units/future_results.lyr), [lists in what main gives](evaluation/units/held_sums.lyr), [boxes in their slots](evaluation/units/held_boxes.lyr), [options of sums in them](evaluation/units/held_options.lyr), [nested scopes](evaluation/units/task_turns.lyr), [calls between scopes](evaluation/units/scope_calls.lyr), [cancellation](evaluation/units/cancellation.lyr), [owned collections](evaluation/units/owned_collections.lyr) |
| EFF.HOST | [Operations](../spec/28-computation.md#operations), [required operation contracts](../spec/19-services.md#required-operation-contracts) | [Operations](effects/host/operations.lyr), [answers](effects/host/answers.lyr), [files](effects/host/files.lyr), [open files](effects/host/opened.lyr), [scoped closes](effects/host/cleanup.lyr), [bytes for a vec](effects/host/poured.lyr), [programs, files, connections and names of hosts beside the tasks](effects/host/waits.lyr) |
| EFF.KERNEL | [Propositions and equality](../spec/09-types.md#propositions-and-equality), [effects](../spec/28-computation.md#effects) | [Conversion of closed rows](effects/kernel/conversion.lyr), by [the kernel](../../compiler/dependent/rows.md) and for [proofs as inputs](../../elaborate/propositions.md) |
| EFF.ROW | [Effects and handlers](../spec/21-resources.md#effects-and-handlers), [effects](../spec/28-computation.md#effects), [Which names can be omitted?](../spec/10-elaboration.md#which-names-can-be-omitted) | [Written rows](effects/rows/written.lyr), [several entries](effects/rows/several.lyr), [names of rows](effects/rows/named.lyr), [host effects](effects/rows/host.lyr), [solved variables](effects/rows/solved.lyr), [parameters](effects/rows/parameters.lyr), [signatures](effects/rows/signatures.lyr), [places](effects/rows/places.lyr), [joined rows](effects/joins/) (EFF.JOIN) |
| RUN.PTR | [Addresses and access authority](../spec/23-provenance.md), [raw access model](../spec/18-interfaces.md#raw-access-model) | [Pointers](evaluation/units/pointers.lyr), [to parts](evaluation/units/pointer_parts.lyr), [under other names](evaluation/units/pointer_names.lyr), [tail calls](evaluation/units/pointer_tails.lyr) |
| EFF.STATE | [Effects and handlers](../spec/21-resources.md#effects-and-handlers) | [Regions](effects/state/regions.lyr), [reads](effects/state/reads.lyr) |
| EFF.STAGE | [Stages](../spec/09-types.md#stages), [build evaluation](../spec/52-comptime.md), [typed quotations](../spec/40-reflection.md#typed-quotations) | [Values](effects/staging/values.lyr), [composed ones](effects/staging/composed.lyr), [clauses with captures](effects/staging/captures.lyr), [phases](effects/staging/phases.lyr), [expansions](effects/staging/expansions.lyr), [typed code](effects/staging/code.lyr), legacy [comptime](effects/staging/comptime.lyr), [quotation](effects/staging/quotation.lyr), [conversion](effects/staging/conversion.lyr), [initialization](effects/staging/initialization.lyr), [types that the checker tells](effects/staging/told_types.lyr), [calls at another type](effects/staging/widened.lyr), [known arguments](effects/staging/known.lyr), [private state](effects/staging/local.lyr) |
| EFF.TASK | [Sharing and asynchronous work](../spec/21-resources.md#sharing-and-asynchronous-work), [commitment](../spec/29-concurrency.md#commitment), [scope arbitration](../spec/29-concurrency.md#scope-arbitration), [channel commitment](../spec/51-channels.md) | [Spawning tasks](effects/tasks/spawn.lyr), [what they share](effects/tasks/sharing.lyr), [many generic calls](effects/tasks/generic.lyr), [futures that a match chose](effects/tasks/chosen.lyr), legacy [tasks](effects/tasks/tasks.lyr), [Retained states](effects/tasks/retention.lyr), [Framed messages](effects/tasks/channel.lyr) |
| EFF.HANDLE | [Effects and handlers](../spec/21-resources.md#effects-and-handlers), [operations of a program](../spec/28-computation.md#operations-of-a-program), [handler values](../spec/28-computation.md#handler-values), [handlers by clauses](../spec/28-computation.md#handlers-by-clauses) | [Values](effects/handlers/values.lyr), [handlers of a type](effects/handlers/selected.lyr), [of the failures of the language](effects/handlers/selected_failures.lyr), [around loans and storage](effects/handlers/selected_storage.lyr), [their written types](effects/handlers/typed.lyr), [kept in parts](effects/handlers/held.lyr), [requests](effects/handlers/requests.lyr), [box replacements](effects/handlers/replacements.lyr), [promises](effects/handlers/promises.lyr), [meetings](effects/handlers/meetings.lyr), [leaving](effects/handlers/leaving.lyr), [exits](effects/handlers/exits.lyr), [after](effects/handlers/after.lyr), [answers](effects/handlers/answers.lyr), [loans](effects/handlers/lent.lyr), [failing clauses](effects/handlers/failing.lyr), [entries with parameters](effects/handlers/entries.lyr), [operations of the host](effects/handlers/host.lyr), [callers](effects/handlers/callers.lyr), [locals](effects/handlers/locals.lyr) and [their clauses](effects/handlers/local_clauses.lyr), legacy [operations](effects/handlers/operations.lyr), [resumption](effects/handlers/resumption.lyr) |
| TYP.ARITH | [Numeric conversions](../spec/15-numeric.md#shifts-and-numeric-conversions) | [Conversions](types/arithmetic/conversions.lyr), [integers to floats](types/arithmetic/integer_floats.lyr), [runtime](types/arithmetic/runtime.lyr), [storage](types/arithmetic/storage.lyr), [widths](types/arithmetic/widths.lyr), [Square roots](types/arithmetic/roots.lyr), [Exact digit storage](types/arithmetic/digits.lyr) |
| TYP.CONV | [Propositions and equality](../spec/09-types.md#propositions-and-equality), [binding visibility](../spec/18-interfaces.md#binding-visibility), [effects and handlers](../spec/21-resources.md#effects-and-handlers) | Legacy [conversion](types/conversion/conversion.lyr) |
| TYP.LAYOUT | [Validity, layout and optimization 1](../spec/24-layout.md), [places, bits and raw memory](../spec/21-resources.md#places-bits-and-raw-memory), [draft 0.15, 8.11](../book/language-design.html) | [Packed](types/layout/packed.lyr), [queries](types/layout/queries.lyr), [sums of names](types/layout/alternatives.lyr), [of payloads](types/layout/payloads.lyr), [their bounds](types/layout/bounds.lyr), [bit fields](types/layout/bits.lyr), [C and aligned](types/layout/forms.lyr), [their fields](types/layout/fields.lyr), [nested forms](types/layout/nesting.lyr), [packed places](types/layout/places.lyr), [declared words](types/layout/names.lyr) |
| TYP.ARRAY | [Placement and costs](../spec/21-resources.md#placement-and-costs), [copying](../spec/21-resources.md#copying), [operation preconditions](../spec/30-execution.md#operation-preconditions) | [Literals](types/arrays/literals.lyr), [copies](types/arrays/copies.lyr), [elements](types/arrays/elements.lyr), [guards](types/arrays/guards.lyr), [arrays of arrays](types/arrays/nested.lyr) and [their rows](types/arrays/rows.lyr), [proofs](types/arrays/proofs.lyr), [storage](types/arrays/storage.lyr), [writes](types/arrays/writes.lyr), [whole arrays](types/arrays/whole.lyr), [elements that own something](types/arrays/owners.lyr) and [their exchanges](types/arrays/owner_exchanges.lyr), [what clauses hold of them](types/arrays/captured.lyr), [share with them](types/arrays/shared_captures.lyr), [hold of hidden lengths](types/arrays/hidden_captures.lyr) and [copy into new places](types/arrays/new_places.lyr), [rows that leave with a clause](types/arrays/leaving_rows.lyr), [arrays of cells](types/arrays/cell_arrays.lyr), [places inside them](types/arrays/inside.lyr), [replaced arrays](types/arrays/replaced.lyr), [in fields](types/arrays/fields.lyr), [in sums](types/arrays/sums.lyr) and [values that hold them](types/arrays/held.lyr) |
| TYP.SLICE | [Places, bits and raw memory](../spec/21-resources.md#places-bits-and-raw-memory), [storage operations](../spec/43-operations.md#storage-text-and-services) | [Operations](types/slice/operations.lyr), [ranges](types/slice/ranges.lyr), [checked ranges](types/slice/checked.lyr), [lengths](types/slice/lengths.lyr), [`slice.at`](types/slice/bounded.lyr), [hidden lengths](types/slice/hidden.lyr), [ranges of parts](types/slice/parts.lyr), [ranges in results](types/slice/results.lyr) |
| TYP.BYTES | [Text representations](../spec/14-data.md#text-representations), [quotation and interpolation](../spec/14-data.md#quotation-and-interpolation) | [Bytes](types/text/bytes.lyr) |
| TYP.STR | [Text representations](../spec/14-data.md#text-representations), [views and evidence](../spec/14-data.md#views-and-evidence), [operations of the prelude](../spec/14-data.md#operations-of-the-prelude) | [Parts](types/text/parts.lyr), [literals](types/text/literals.lyr), [Normalized views](types/text/normalized.lyr), [Text patterns](types/text/patterns.lyr), [Rendering a value](types/text/rendering.lyr) |
| TYP.PROOF | [Propositions and equality](../spec/09-types.md#propositions-and-equality), [checked transport](../spec/27-transport.md) | [Refinements](types/proofs/refinements.lyr), legacy [proofs](types/proofs/proofs.lyr) |
| TYP.SPEC | [Higher kinds and dictionaries](../spec/09-types.md#higher-kinds-and-dictionaries), [derived functions](../spec/40-reflection.md#derived-functions) | [Derived functions](types/specialization/derived.lyr), legacy [specialization](types/specialization/specialization.lyr), [dictionaries](types/specialization/dictionaries.lyr) |
| TYP.PROD | [Products, sums and nominal identity](../spec/02-language.md#products-sums-and-nominal-identity), [labels, spread and assignment](../spec/02-language.md#labels-spread-and-assignment), [pattern annotations](../spec/04-typed-clauses.md#pattern-annotations), [products](../spec/07-defaults.md#products) | [Components](types/products/components.lyr), [patterns](types/products/patterns.lyr), legacy [labels](types/products/labels.lyr), [defaults](types/products/defaults.lyr), [spreads](types/products/spreads.lyr), [assignment](types/products/assignment.lyr), [scopes](types/products/scopes.lyr), [components with labels](types/products/named.lyr), [cells in fields](types/products/cell_fields.lyr), [patterns with labels](types/products/labeled_patterns.lyr), [expected records](types/products/expected.lyr), [products made elsewhere](types/products/made_elsewhere.lyr), [fields of a type of its own](types/products/fields.lyr), [selections](types/products/selections.lyr) |
| TYP.MATCH | [Coverage](../spec/53-coverage.md), [Grouping and evaluation](../spec/02-language.md#grouping-and-evaluation), [labels](../spec/02-language.md#labels-spread-and-assignment) | [Options](types/matches/options.lyr), [records](types/matches/records.lyr), [Booleans](types/matches/booleans.lyr), [integers](types/matches/integers.lyr), [declared sums](types/matches/sums.lyr), [their parameters](types/matches/parameters.lyr), [constructors that tell part of theirs](types/matches/told.lyr), [records with parameters](types/matches/families.lyr), [their payloads](types/matches/payloads.lyr), [their fields](types/matches/fields.lyr), [results](types/matches/results.lyr), [sums without a name](types/matches/alternatives.lyr), [extractors](types/matches/extractors.lyr), [Extractor decisions](types/matches/decisions.lyr), [shadowed arms](types/matches/usefulness.lyr), [boundaries](types/matches/boundaries.lyr) |
| TYP.CLAUSE | [One lexical overload set](../spec/04-typed-clauses.md#one-lexical-overload-set) | [Matches](types/clauses/matches.lyr), [coverage](types/clauses/coverage.lyr), [guards](types/clauses/guarded.lyr), [types](types/clauses/types.lyr), [shared types](types/clauses/shared.lyr), [numbers](types/clauses/numbers.lyr), [several inputs](types/clauses/inputs.lyr), [owners](types/clauses/owners.lyr), [mut inputs](types/clauses/mut_guards.lyr), [values](types/clauses/values.lyr), [locals](types/clauses/locals.lyr), [the chosen clause](types/clauses/chosen.lyr) |
| TYP.USAGE | [Usage annotations](../spec/04-typed-clauses.md#usage-annotations) | [Annotations](types/usage/annotations.lyr), [rejections](types/usage/rejections.lyr), [counted](types/usage/counted.lyr), [inline](types/usage/inline.lyr) |
| TYP.ERASE | [Inferred erasure](../spec/10-elaboration.md#inferred-erasure-and-explicit-zero) | [Inputs](types/erasure/inputs.lyr), [calls](types/erasure/calls.lyr), [evidence](types/erasure/evidence.lyr), [interfaces](types/erasure/interfaces.lyr) |
| TYP.INDEX | [Runtime indices](../spec/10-elaboration.md#runtime-indices), [closed indices](../spec/42-inference.md#closed-indices) | [Reads](types/indices/reads.lyr), [closed](types/indices/closed.lyr), [explicit inputs](types/indices/explicit.lyr), [inputs](types/indices/inputs.lyr), [sums](types/indices/sums.lyr) |
| TYP.TERM | [From source to an explicit term](../spec/10-elaboration.md#from-source-to-an-explicit-term) | [Steps](types/terms/steps.lyr), [endpoints](types/terms/endpoints.lyr), [holes](types/terms/holes.lyr), [omitted input types](types/terms/inputs.lyr), [clause values that locals give](types/terms/returned.lyr), [clause values that they hold](types/terms/held.lyr), [owners in those](types/terms/held_owners.lyr), [tables of clause values](types/terms/tables.lyr) |
| TYP.IDENT | [Binding and identity](../spec/10-elaboration.md#binding-and-identity), [inference of levels](../spec/11-levels.md#inference) | [Openings](types/identity/openings.lyr), [origins](types/identity/origins.lyr), [unit](types/identity/unit.lyr), [quantities](types/identity/quantities.lyr), [signatures](types/identity/signatures.lyr), [stated levels](types/identity/stated_levels.lyr) |
| INF.USE | [Usage inference](../spec/10-elaboration.md#usage-inference-and-polymorphism), [higher-order use](../spec/10-elaboration.md#higher-order-use) | [Contracts](inference/usage/contracts.lyr), [calls](inference/usage/calls.lyr), [linear captures](inference/usage/prefixes.lyr) |
| INF.VIEW | [Borrowed views](../spec/10-elaboration.md#borrowed-views) | [Built-ins](inference/views/builtins.lyr), [overlaps](inference/views/overlaps.lyr), [projections](inference/views/projections.lyr), [certificates](inference/views/certificates.lyr) |
| PRF.REL | [Decidable guards and relation laws](../spec/10-elaboration.md#decidable-guards-and-relation-laws) | [Laws](evidence/relations/laws.lyr), [deductions](evidence/relations/deductions.lyr), [guards](evidence/relations/guards.lyr) |
| PRF.FUN | [Eta for functions](../spec/12-kernel.md#eta-for-functions) | [Eta](evidence/functions/eta.lyr) |
| PRF.POINT | [Paths by points](../spec/12-kernel.md#paths-by-points) | [Points](evidence/paths/points.lyr), [lines](evidence/paths/lines.lyr) |
| PRF.MOVE | [Transport](../spec/12-kernel.md#transport) | [Induction along points](evidence/paths/transport.lyr) |
| PRF.COMP | [Composition](../spec/12-kernel.md#composition) | [Joined paths](evidence/paths/composition.lyr) |
| PRF.GLUE | [Glued types](../spec/47-glued-types.md) | [Paths between types](evidence/paths/glue.lyr), [elements](evidence/paths/elements.lyr), [moved values](evidence/paths/moves.lyr), [joined paths](evidence/paths/joined.lyr) |
| PRF.PATH | [Path induction](../spec/12-kernel.md#path-induction) | [Induction](evidence/paths/induction.lyr) |
| PRF.PAIR | [Dependent pairs](../spec/12-kernel.md#dependent-pairs) | [Pairs](evidence/pairs/dependent.lyr), [structures](evidence/pairs/structures.lyr) |
| PRF.SUM | [Declared sums](../spec/12-kernel.md#declared-sums), [nested types](../spec/08-recursion.md#nested-types) | [Sums](evidence/sums/declared.lyr), [induction](evidence/sums/induction.lyr), [families](evidence/sums/families.lyr), [groups](evidence/sums/groups.lyr), [functions](evidence/sums/functions.lyr), [nested types](evidence/sums/nested.lyr) |
| PRF.HIGHER | [Sums with paths](../spec/12-kernel.md#sums-with-paths) | [Circle, suspension, truncation](evidence/sums/higher.lyr) |
| PRF.SQUARE | [Set quotients](../spec/12-kernel.md#sums-with-paths) | [Parallel paths and induction](evidence/sums/squares.lyr) |
| PRF.UNIT | [Declarations and scope](../spec/02-language.md#declarations-and-scope) | [Order](evidence/units/order.lyr) |
| PRF.MOD | [Discovery and scope](../spec/17-library.md#discovery-and-scope) | [Modules of proofs](evidence/units/modules.lyr), [registered evidence](evidence/units/registered.lyr), [proof owners](evidence/units/owners.lyr) |
| PRF.NUMBER | [Numbers](../spec/12-kernel.md#numbers) | [Laws](evidence/numbers/laws.lyr), [numbers in other terms](evidence/numbers/terms.lyr), [proofs of orders](evidence/numbers/orders.lyr), [lemmas](evidence/numbers/lemmas.lyr) and [executable programs](evidence/numbers/programs.lyr) |
| PRF.OPAQUE | [Opaque definitions](../spec/12-kernel.md#opaque-definitions) | [Bodies](evidence/units/opaque.lyr) |
| LIB.LEN | [One operation, one name](../spec/18-interfaces.md#one-operation-one-name), [storage operations](../spec/43-operations.md#storage-text-and-services) | [General `len`](library/len.lyr) |
| LIB.MOD | [Discovery and scope](../spec/17-library.md#discovery-and-scope), [binding visibility](../spec/18-interfaces.md#binding-visibility) | [Imports](library/modules/imports.lyr), [order](library/modules/order.lyr), [packages](library/modules/package.lyr), [patterns](library/modules/patterns.lyr), [renames](library/modules/renames.lyr), [scopes](library/modules/scopes.lyr), [words of the prelude](library/modules/prelude_words.lyr), [their declarations](library/modules/core_words.lyr), [inferred interfaces](library/modules/interfaces.lyr) |

Start with the first pending observation you can independently check.
For new families, search the [older corpus](../../../tests/README.md), the
[elaboration cases](../../../tests/elaboration/README.md) and compiler suites first.
Link or migrate a matching case. Never count both versions. The new index
is partial. An unindexed section has unknown coverage.

Generate the review inventory from the checkout. It includes the standard
library crosswalk even though it has no subheadings. Inspect unheaded
rules, lists, tables and exceptions under each heading. Review decisions
against the current chapter, including any later overrides.

```bash
git grep -n -E '^#{1,3} ' -- 'lyren/.x/spec/[0-9]*.md'
git grep -n '^| D' -- lyren/.x/spec/37-decisions.md
git grep -n 'pending' -- 'lyren/.x/tests/inference/*/*.lyr' 'lyren/.x/tests/ownership/*/*.lyr' \
  'lyren/.x/tests/effects/*/*.lyr' 'lyren/.x/tests/types/*/*.lyr' 'tests/compiler/*/rows.txt'
```

The chapter number is a reading order. D numbers identify historical
decisions, R numbers identify existing laws and P identifies legacy pairs.
Keep all of them stable. New IDs are DOMAIN.FAMILY.NNN. Use SYN for syntax,
INF inference, TYP checking, PRF evidence, MEM ownership and memory, EFF
effects, RUN evaluation, LIB library, ABI linkage, PKG packages, BLD builds,
OPT optimization and IDE tooling. Use the primary observable to choose one
owner. Cross-link interactions. Allocate the next unused serial in the
family, never recycle or renumber. Do not encode a verdict, stage, order
or file position. For a matrix, append the axis values to reproduce one
point. Count its obligations separately from the number of samples.

Keep a family's shards in `<domain>/<family>/`, where the domain is the
word after its code above, such as `inference/application/` for INF.APP.
Name shards for shared behavior, as in [boundaries.lyr](inference/application/boundaries.lyr)
or [selections.lyr](inference/application/selections.lyr) for calls through fields
and array elements. Keep IDs, verdicts and serials out of file names.
Moving a case between shards preserves its ID.

## Authoring

Use the products in [constraints.lyr](inference/application/constraints.lyr).
For a prefix, compare both groupings as in
[domains.lyr](inference/application/domains.lyr). A function
has a signature and names its inputs in the clause. A type stays there, as in `(x : u8)`,
only if the case is about that or about an inferred result. Each source is self-contained
but for the modules of the [library](../../std/next/README.md) that it imports, and
[`lyr fmt`](../../fmt/README.md#programs-in-raw-texts) lays it out unless `// verbatim` stands above it.
The [reader](../runner/ir.lyr) parses [phase claims](../runner/claims.lyr) without running its declarations. Raw multiline strings
preserve embedded escapes. Use a longer delimiter around an embedded triple quote. A
character that no raw string holds, such as U+202E, stands in a text that is not raw and
writes it with an escape, which the reader decodes, as in
[reorders.lyr](syntax/literals/reorders.lyr). A byte outside UTF-8 stands in a byte
literal, `bytes "..."`, whose `\xHH` the reader decodes, as in
[malformed.lyr](syntax/literals/malformed.lyr).

If a token itself would cross the width limit, write `source` as a product of
two or more ordinary quoted strings, as in the
[literal vectors](syntax/literals/vectors.lyr).
The reader decodes escapes in each part and joins the bytes in order with no
separator. The same output limit applies to the whole source. Only string
literals are allowed in this product.

A case is an ID, a source and one product for each phase it observes,
in this order. A phase without a product does not apply. A case that
replaces a row of an older suite names that row's ID as `legacy`, after
its own. A source in the earlier full language of
[02-language](../spec/02-language.md) says `dialect := draft` before it,
as in TYP.IDENT.002. No adapter reads that dialect, so such a case claims
no tree, no checker sees its source and its check stays pending. An
expression checked in a context that has no syntax yet, such as a callback
that promises one call, names it as `environment := callback` before its
source, and the shard's comments define it, as for INF.USE. No adapter
supplies an environment, so no checker sees that source either, but the
replay still parses it. With `environment := syntax_scope` the parser reports
complete or recovered for a pending unit with scoped declarations. Neither earns
credit. Remove the environment once the declaration grammar is available.

A case that shows a [rule](../spec/38-rules.md) of the specification names it
after its ID and `legacy`, as `law := "R131"` in RUN.NUM.711 and 721. An
accepted case names the rule without which its source would be refused or
give another result. If the rule only forbids something, that is the nearest
source that it still allows. A rejected case names the rule that it breaks.
Read the text of the rule first. Leave the field out where the rule is in
doubt, or where only a pending claim would show it. A case names one rule.
[The report](../../../.x/coverage.md#rules-and-their-evidence) lists both
cases of every rule. It also reads the rows of six older suites, which name
their rule as `"law": "R146"`.

```lyren
let output := (
  id     := "INF.APP.010",
  source := raw """
    let apply : (a -> b) -> a -> b :=
      | f x -> f x

    let pick :=
      | (x : u8)  : bool -> true
      | (x : u32) : u32  -> x

    let target : bool := apply pick 7
    """,
  check := (
    status  := pending,
    context := "bool",
    verdict := reject,
    rule    := ambiguous_input,
    at      := (line := 8, text := "pick"),
    message := "Specify the input of pick. Both u8 and u32 remain possible.",
  ),
)
```

- `syntax := (status, tree)` compares the entire spelled tree. A
  recovered source adds the `rule`, `at` and `message` of the missing
  node it stands for, before the tree. Recovery must preserve siblings.
  If the dependent lexer stops at a different reordering control, give
  its location as `dependent_at := (line, text)` after the message.
  The text must be one whole control. See [the dependent checker](#the-dependent-checker).
- `check := (status, context, verdict, ...)` gives the type `target` is
  declared with as `context`, empty when it has none. A check that
  leaves `context` out covers its entire unit, which then needs no
  `target`, as for the module fragments of TYP.INDEX. Accept adds the
  exact `inferred` type of `target`, compared by conversion, unless the
  rules leave that type open. It may add `zero := ("n", "h")`, the inputs
  of target's own telescope that are erased, written or inferred, or
  `zero := ()` for none. A check of a unit adds neither. An accept may
  also give the `identity` of a declaration, as `identity := (name :=
  "user_id", origin := fresh)` for a new nominal origin or `origin :=
  "u64"` for that of u64, compared by origin, not by name. No adapter
  observes an identity yet, so such a check stays pending. An accept may
  also say in prose what elaboration must show, as `observation := "one
  consumption per path"`, until an adapter compares it. Reject adds the
  failed obligation as `rule`, where it fails as `at` and an
  illustrative `message`. A parser error, crash, timeout, unsupported
  feature or unrelated error never satisfies a negative case. A check
  that says `pass` names the checker that observes it right after its
  status, as `checker := next` or `checker := dependent`. A pending check
  names none.
- `execute := (status, value)` and `editor := (status, at, preview,
  message)` follow only an accepted check. Run compares the resulting
  value, spelled as Lyren writes it, as `"3"` or `"\"hello Lyren\""`.
  Keep effects, drops and allocation traces separate when observable: a
  run that records events gives them in order as `trace := ("g",)`
  instead of a value, as INF.USE.021 does, then its drops, see below, and
  `native := pass` or `pending` claims the same of compiled code, as
  RUN.UNIT.001 and 012 do. A unit that asks the host has its
  [recorded run](../../interpret/record.md) before the value, as `host := raw """`,
  as EFF.HOST.001 does. Preview checks the original type, then the
  specified edits in order against clean sessions. Check surviving
  candidates after evidence disappears.
- `at := (line, text)` counts lines from 1 in the decoded source and
  names the first occurrence of `text` on that line.

Shards are Lyren sources under the repository lint. Keep code, the lines
of a source among them, within 88 columns. Put a longer string value on
the line after its `:=`. The lint reads a multiline string as text. A
tree comes last in its product, so one that ends past the width can
leave out its comma.

A case observes a tree, a check or a [reference model](models.md). A complete tree may
also come with the check of its unit, as in SYN.BIND, since the replay of
the tree parses the unit completely. The parser has an adapter, so a
syntax claim says `pass`. A check says `pass` only where the checker that
it names observes it: [the next-dialect checker](#the-next-dialect-checker)
or [the dependent checker](#the-dependent-checker). A run says `pass`
only where [the reference evaluator](#the-reference-evaluator) observes
it, and a native run only where [compiled code](#compiled-code) does.
A preview says `pass` only where [the editor](editor.md) shows it. Others stay `pending`
until an adapter observes them. Neither a pending nor a missing phase earns a pass.

[cases.lyr](../runner/cases.lyr) is the only reader of case data,
[lists.lyr](../runner/lists.lyr) adds request `U`, whose counts
[summary.lyr](../runner/summary.lyr) prints,
[runs.lyr](../runner/runs.lyr) the claims of a run,
[aliases.lyr](../runner/aliases.lyr) writes out a type that a claim names,
[previews.lyr](../runner/previews.lyr) asks the editor, and [pairs.lyr](../runner/pairs.lyr)
completes it with the requests that pair cases with observations. It reads
each shard with the lexer alone and checks every case before any replay:
the ID is DOMAIN.FAMILY.NNN in the family of the shard's first case, each
`at` lies on its line, and each claim fits its phase. Request `T` lists
one shard, request `U` reads the lists of all shards, requires each ID
once and counts the claims of each phase, pending ones included, and
request `R` writes what an adapter must observe. A second program,
[tally.lyr](../runner/tally.lyr), counts the same over the text of the
shards, by the lines that begin a case and its phases. So `check := (` ends its line,
which `lyr fmt` undoes for a short one, and the suite fails if the counts differ. The
[replay](../runner/replay.lyr) reads those requests with the parser,
compares trees and checks models. A recovered source's first missing node
must lie just after the text of its finding, past spaces and tabs at most.
If there is no missing node and a malformed byte or reordering control ends
the first error token, that token must end exactly where the finding ends.
This includes a token that starts at a literal's opening quote. Other recoveries
report their location unchecked. Outside syntax_scope each check input must
parse completely, with `target` declared once at its `context` unless the check covers the unit, or stop at
the [rule of operators](../../elaborate/notation.md#what-the-errors-say) that its check names. Each request
runs once per shard in a fresh process. A shard holds at most 65,535 bytes and each decoded string 8,184. A
longer one stops the reader, never a truncated copy. Never trim an input to evade a resource limit. A pairing
request reads its shard twice in one arena of about 1 MB that nothing frees, and each string literal that runs
allocates there, as suite_input explains.
Keep a shard to about a dozen cases.

## The next-dialect checker

Every check source also goes to the next-dialect checkers of
[lyren/elaborate](../../elaborate/README.md). Request `S` with a number
writes the source of that check case. The parse filter turns it into a
tree image, and the group filter and the checker each print one line for
it. A third line follows from [the reference evaluator](#the-reference-evaluator)
and a fourth from [compiled code](#compiled-code). Request `O` takes
those four lines for every check case and pairs them, as in
`INF.APP.014 observed groups accepted, check unsupported type at 2:10`,
where a trailing source offset reads as a line and column. A filter that
fails shows its exit status, never a verdict.

- A check that names `checker := next` must hold of the checker's line
  before the line is shown, and the line then ends in `, check pass`. An
  accept must print `accepted`, which the type of `target` follows where
  the checker [can spell it](../../elaborate/spelling.lyr), as in
  `accepted : u8 -> u8` for INF.OP.014. An `inferred` type must then be
  that text, so a type that converts to it and is written otherwise fails.
  Only `unit` may stand for the `()` that the checker writes, as in
  TYP.IDENT.029. Where no type follows, as for the two failures of
  EFF.FAIL.020, only the `context` may stand as `inferred`: the checker
  gives a declaration with a signature exactly that type, and the replay
  requires the signature of `target` to parse as the `context`. Request `Z`
  prints `, zero (...)` for a single-clause `target`, which `zero` compares.
- A rejection must print the word of its rule at an offset within the text
  of its `at`, as in `rejected scope@13`. The checker's
  [report.lyr](../../elaborate/report.lyr) names the words. At a call that needs
  a proof, `missing_evidence` and `refuted_precondition` give `evidence` at the
  call (MEM.FACT.002 and 005). An index known to equal the length gives
  `out_of_range`, reported as `type` at the index (MEM.FACT.028). `scope` covers
  `unbound_name`, `unbound_index` and `forward_reference` at the earlier use
  (INF.NAME.004, 008 and 021), as well as `private_name`, `duplicate_name` and
  `misplaced_import` (LIB.MOD.004, 007 and 006), and `unsolved_hole` at a lone `_`
  (TYP.TERM.009). What a public name shows without writing it is `scope` there, so
  `private_failure` is scope, as EFF.FAIL.057 observes. A value where a type or an
  effect belongs is `type` at that name, so `kind_mismatch` is type, as INF.NAME.006 and
  EFF.ROW.061 observe. A letter that stands for both in one signature is `type` at the
  second one, so `conflicting_roles` is type, as EFF.ROW.059 and 060 observe. A value of
  one type where another belongs is `type` at that value, so `type_mismatch` is type, as
  RUN.UNIT.017 observes, and so are `result_mismatch` and `input_mismatch`, as
  INF.NAME.018 and 019 observe. A prohibited bare numeric conversion is `type` at
  the destination, as `unsupported_conversion` in TYP.ARITH.019 and 021 observes.
  An input that does not fit the written signature is
  `type` at that input, as INF.NAME.031 and INF.PAT.028 observe, and `missing_awaitable`
  is type at the `.await` of a value that is no future, as INF.PROJ.011 observes. A race
  without a child is `type` at the call and one whose children give different types at
  the child that differs, so `empty_race` and `race_domain` are type, as EFF.BATCH.252
  and 256 observe. A postfix `?` after a value that is no result is `type` at the
  operand, so `expected_result` is type, as EFF.FAIL.015 and INF.PIPE.015 observe. A
  function without the inputs or the result that another function asks of it is `type`
  at it, so `expected_product`, `expected_arrow` and `expected_pair` are type, as
  INF.OP.009, 010 and 012 observe. A
  label that a record does not declare, in a projection or a pattern, and a field of a
  scalar are `type` at the label, so `missing_field` is type, as INF.PROJ.017, 018 and
  TYP.MATCH.017 observe, and a record pattern by position is `type` at it, so
  `pattern_labels` is type, as TYP.MATCH.018 observes. A pattern
  that has another shape than what it matches, or states another type, is
  `type` at the pattern, so `pattern_shape` and `pattern_domain` are type,
  as INF.PAT.005 and 007 observe. A pipeline whose stage does not take its
  input, or takes no input at all, is `type` at the stage, so
  `domain_mismatch` and `not_callable` are type, as INF.PIPE.004, 005 and
  021 observe. An operand or an argument of another type is `type` there, so
  `operand_type` and `argument_type` are type (INF.OP.018, MEM.TEXT.004), and
  `operator_domain` is type at an operator that takes no such input, as
  INF.OP.019 observes. An input that two functions take as different
  polymorphic types is `type` at its name, so `conflicting_domains` is type, as
  INF.RANK.010 observes. An input whose type would contain itself is `type`
  at that input, so `occurs_check` is type, as TYP.TERM.014 observes. A
  universe where braces take a type of level zero is `type` at it, so
  `level_mismatch` is type, as INF.KIND.008 observes, and an argument whose
  type disagrees with what braces gave a constructor is `type` within it, so
  `constructor_argument` is type, as INF.KIND.024 observes. An array of another
  length than an earlier argument has and a numeral from the bound of its `fin` on
  are `type` at it, so `endpoint_mismatch` and `out_of_range` are type, as
  RUN.PROG.210 and 212 observe; `inconsistent_index`, `blocked_index`, `index_mismatch`
  and `unstable_index` are type (INF.INDEX.006/031, TYP.INDEX.002/003). An argument that
  proposes another constructor than an earlier one, or none at all, is `type` at it, so
  `constructor_conflict` and `missing_constructor` are type, as INF.KIND.021 and 017
  observe, and a name in braces that the function does not bind is an `input_mismatch`
  at that name, as INF.KIND.031 observes. A use of a place that an earlier use moved is
  `ownership` at that use, so `use_after_move` is ownership (INF.PROJ.020,
  TYP.MATCH.019), and so are `moved_field` and `moved_receiver` (MEM.PROJ.019, 020),
  `moved_input`, where the pipeline moved it (INF.PIPE.011), and `moved_future`, where a
  scope took the future (EFF.BATCH.263, 264), and a loan that overlaps an exclusive loan
  of the same call, `overlapping_loans` (INF.PROJ.025). A linear
  value that a path leaves is `ownership` where it is left, so `unused_linear`,
  `linear_discard`, `linear_exit` and `linear_loser` are ownership, as MEM.OWN.095,
  EFF.FAIL.062, EFF.FAIL.063 and EFF.BATCH.265 observe. A failure payload that keeps
  a loan of the frame it leaves is `ownership` at the payload, so `escaping_loan` is
  ownership, as EFF.FAIL.073 observes. A write to a place that `mut` did not bind is `ownership` there, as is a new value for a `mut` input, so
  `immutable_place` and `exclusive_place` are ownership (TYP.ARRAY.092, MEM.PLACE.007). Places of one write that overlap are too, as `overlapping_places` (SYN.BIND.018). A write through a shared
  loan is `type` there, so `shared_place` and `shared_to_exclusive` are type
  (RUN.PROG.131, MEM.PROJ.012), and so is `permission`, a pointer that lacks one, at the
  pointer (MEM.ADDR.004, 011). For [vec storage](operations/storage/access.lyr),
  `missing_growth` and `element_type` are type errors. A `loan_conflict` or
  use of a `moved_guard` is ownership. A `put` with `missing_room` needs
  evidence (INF.VEC.027). An owner that would leave a loan or an element is
  `ownership` at that part, so `move_from_borrow` is ownership (MEM.PROJ.010). So are a
  use of a place that nothing has filled for sure, `uninitialized` (MEM.PLACE.014), and
  `mem.uninit` anywhere but in a typed local of `mut`, `initializer_only`
  (MEM.PLACE.018). A read of
  a cell whose contents do not copy is `ownership` at the call, so `missing_copy` is
  ownership, as RUN.PROG.113 observes. An owner that a function would copy is `copy` at
  the argument, so `copied_owner` is copy (MEM.OWN.118), and `invalid_destructor` is
  destructor (MEM.PLACE.019). A cell that a task would share is `ownership` at its name
  in the future, so `missing_sync`, `thread_transfer` and `guard_suspension` are ownership. A box that
  leaves the scope of its arena and a task that leaves its scope are `region` there, as
  MEM.ALLOC.025 and EFF.TASK.011 observe. A field of an external binding that chapter 35
  does not admit is `type` at its value, so `abi_symbol`, `abi_direction`, `abi_target`, `target_binding` (ABI.EDGE.006),
  `abi_convention`, `abi_failure`, `abi_subject` and `abi_signature` are type, and
  `abi_duplicate` is type at the second symbol, as ABI.LINK.006 and 015 to 021 observe. A
  use that leaves more than one candidate of an overload set is `ambiguous`, so
  `ambiguous_input` is ambiguous, as TYP.TERM.007 observes, and so are `ambiguous_index`
  (INF.INDEX.017) and `ambiguous_evidence` at the call (INF.DICT.007). A call that leaves
  out a dictionary which no binding gives is `evidence` there, so `missing_evidence` is
  evidence (INF.DICT.002), and so are `duplicate_evidence` and `foreign_evidence` at the
  name of the binding (INF.DICT.005, 011). A public one whose type fewer modules see is
  `scope` at the hidden name in its signature, so `invalid_scope` is scope
  (INF.DICT.010, 050). A match whose arms
  leave a value of its subject uncovered is `coverage` at the match, so `missing_case` is
  coverage, as RUN.UNIT.009 observes. A
  clause or arm hidden by earlier rows is `coverage` at its bar, so
  `unreached_clause` is coverage, as TYP.CLAUSE.022 and TYP.MATCH.379 observe. Uses at run time of
  `x @ 0`, a second use of `x @ 1`, a missing use and a computed retained index are
  `usage`: `erased_use`, `repeated_linear`, `missing_use` and `retained_index`, as
  TYP.ERASE.026, TYP.USAGE.021, 023 and INF.INDEX.034 observe. An effect not in a signature
  is `effect` there (EFF.STATE.002), as are `effect_mismatch` (EFF.JOIN.003), `unhandled_failure` (EFF.FAIL.132), `missing_unsafe` (MEM.ADDR.008),
  `unstable_failure_set` (EFF.FAIL.054) and `callback` (ABI.EDGE.004). A guard stating an equality with no decision
  procedure is `decision` at the equality, so `undecidable_guard` is decision, as PRF.REL.028 observes. An
  operator that the dialect does not have is `operator` at the operator, so `unbound_operator` is operator, as
  PRF.REL.031 observes, and so are `precedence_cycle`, `unrelated_groups`, `reserved_token` and
  `non_associative` (INF.GROUP.009, 006, 010, 011). An escape that an ordinary string does not know, or that
  names no scalar, is `literal` at its backslash, so `invalid_escape` is literal (SYN.LIT.413). A rule without a
  word stays `pending`.
- The group filter runs first, so its line must hold instead when it does not accept the
  unit. A value of the running program where `comptime` needs a known one is `stage`, so
  `runtime_value` is stage (EFF.STAGE.018). A call that nothing shows to end is
  `termination` (RUN.PROG.208), and a `negative_occurrence` is `positivity` (TYP.INDIRECT.004).
- Any other line is evidence, not a claim. An unsupported feature, an
  exhausted limit or a false rejection never earns a pass.

## The reference evaluator

The [reference evaluator](../../interpret/README.md) runs `main` of a
unit with request `D` on the same image and on what the checker's request `E`
solved for it, but only once the checker prints `accepted`. Nothing runs a unit that the checker refused, and its third
line reads `unchecked`, which the pairing requires. After an acceptance
the line shows the run, as in
`RUN.UNIT.001 observed groups accepted, check accepted, check pass, run
entries 0 body - drops - value 3, execute pass`, what each drop
destroyed after `destroys`, and the log entries of a run that logged, in
order, after `logs`, as in `logs start,note value 5` for RUN.UNIT.012. A
unit without `main` shows `run unsupported 4`, the evaluator's missing
entry. The observer spells a line break in a text as `\n`, and any line
breaks in its output would become spaces, so each run stays one line.

- A run says `pass` only after a check that passes by `next` and accepts,
  for a unit with `main` or a top-level value `target`. The run must complete, so its line starts with
  `entries`. A `value` must end it after ` value `, and a `trace` must
  give exactly its events as the log entries, so `trace := ("start",
  "note")` holds of `logs start,note value 5` and `trace := ()` of a run
  that logged nothing. `drops := ("close", "main")` names the frame that
  dropped each value, in order, `drops := ()` none, and `destroys` the
  declaration of each value destroyed, or `box` or `vec`, each list whole,
  as RUN.UNIT.036 to 038, RUN.STORE.001 and 023 claim, and the line ends in
  `, execute pass`. A failed, invalid, unsupported or exhausted run,
  another value or other entries never earn a pass. A log text with a
  comma or ` value ` in it is ambiguous.
- The evaluator prints a text value as a literal of its decoded bytes
  spells them, with each hole rendered, so a claim of a text value spells
  that value, whatever its literal's spelling. RUN.UNIT.006 decodes
  `\u{4c}` to L and shows `"hello Lyren"`, RUN.UNIT.003 and 004 show each
  input in the hole, and the raw literal of RUN.UNIT.023 keeps the
  backslash that RUN.UNIT.021 decodes. A text nested more than 16 deep
  prints `other`, so the run of RUN.UNIT.025 stays `pending` and only its
  native run passes.
- No adapter observes events besides drops and logs, so those stay `pending`.

## Compiled code

The [generator](../../generate/README.md) writes an S0 program for the
same image, the table of its declarations, which the generator's
collect filter writes, and what request `E` solved, with request `V`,
again only once the checker accepts the unit. C0 compiles it after the
generator's runtime, [with room for more tokens](../../bootstrap/c0/core/README.md#units-with-more-tokens).
The native lowerer links it, and it runs on the recorded run of the case, or on no input.
Its lines, joined by spaces, are the fourth line, as in
`native heap 0 success value 3, native pass` for RUN.UNIT.001. As in the evaluator,
[a value `target`](../../generate/README.md#values) runs in a unit without `main`, as
in INF.APP.017. A unit
that the collect filter or the generator refuses shows its verdict, as
`native unsupported expression at 8:12` at the `fail` of EFF.FAIL.151. A
program that C0 rejects shows `compile`, the code and the byte of the
runtime and program where C0 stopped, as in `compile E17 at byte 15873`,
so the remaining units still run. A program that fails shows its exit status.

Only the [replay of the corpus](../../../.x/checks.md) tells whether a native run passes.
It runs on Linux. A program with `main` can be tried by hand before that:
`lyr exec --dialect full --native --memory 64 FILE` asks this generator, too. Without a
memory size `lyr` first asks `next_coda`, which also compiles programs that this
generator refuses. The command does not take a `target` without `main`, as in
INF.APP.017, and shows the value and the log but not the line that a claim has to match.

- A native run says `pass` under the same conditions as a run. For a value its line
  must end in `success`, then ` value ` and the claimed value. For a trace its `log`
  entries before `heap` must match the claimed events in order, allowing heap slots
  (`heap+...`, `heap-...`) and no other event. After `native`, `buffers` may require
  each buffer event of a trace in order, as `buffers := "r+[1] r![2] r-[1]"` of
  RUN.UNIT.352. There `heap := "0"` may require the number of
  [requests to the heap](ownership/allocation/requests.lyr), as MEM.ALLOC.415 does. A
  refusal, trap, failure or a missing `success` never earns a pass.
- The generator reports a number in decimal, unit as `()`, an option and a
  result as their constructor applies, text between quotes, and a tuple and an
  array of these as they are written, and refuses any other value. It runs a text
  literal, decoded, rendered and spelled as the evaluator decodes, renders and
  spells it, with holes of an integer or a text, as in
  `native heap 0 success value "hello Lyren", native pass` for
  RUN.UNIT.002. Integers of 1 to 128 bits run, as the `u8` hole of RUN.UNIT.020, the
  `i33` of TYP.ARITH.081 and the `u128` of RUN.NUM.549, and so does a `nat` or an `int`
  whose [range is known](../../generate/exact.md), as in TYP.ARITH.009. Wider ones
  stay `pending`.

## The dependent checker

Every check source and every recovered source also goes to the CLI
filter of the [dependent checker](../../compiler/dependent/README.md).
Request `W` with a number writes the source of that case. The filter's
request X checks it in the dependent grammar and prints the expanded type
of each name, inferred quantities included, or one rejection such as
`E49@17`, which a message may follow after a space, as in
`E38@20 Expected type 0, found type 1.` Request `D` takes the number,
the exit status, the reply and an empty line, as in
`TYP.USAGE.015 dependent E32 at 1:22, check pass`.

- A recovered source must be a syntax error there, E31. The line says
  whether it lies at the finding, in its text or past it after spaces
  and tabs, or elsewhere. The filter checks modules, so a fragment such
  as INF.APP.003 fails at its first byte. The filter knows no texts, so it
  stops at their quotes with E30, and the line says `not read there`, as
  for SYN.LIT.419. It stops with E30 at a byte that no source holds, outside
  UTF-8 or a character that reorders text, even inside a text, which has to
  be in the finding then, and the line says the same, as for SYN.LIT.707.
  With `dependent_at`, only E30 at the first byte of that control passes.
  In [SYN.OP.074 and 075](syntax/operators/comments.lyr) the parser must
  still find the missing operand at `+`. The dependent lexer rejects
  U+202E in the trailing comment before it can parse that expression.
- A check that names `checker := dependent` must accept, and its
  `inferred` type must be the type of the first fact named `target`,
  without the `∀` that the filter writes before each binder. Text
  equality is stricter than conversion, so a renamed binder fails. Its
  `zero` list must name the binders of that type's outer telescope that
  print `@ 0`, in order. A quantity inside a domain belongs to a nested
  function.
- A rejection that names it must report the code of its rule at an
  offset within the text of its `at`. Its README gives the codes:
  `unbound_quantity` is E32, `quantity_kind` E48, and `erased_use`,
  `unused_linear` and `repeated_linear` E49. A name that no scope resolves is E32 at that name,
  so `unbound_name` and `forward_reference`, a later binder's name, are
  E32 too, as INF.NAME.007 and 012 observe. The second declaration of a
  name is E33 at it, so `duplicate_name` is E33, as PRF.UNIT.008 observes. An
  argument that leaves an implicit input open is E36 at it and so is the name of
  an input that no expected type determines, so `undetermined_input` is E36, as
  PRF.SUM.034 and INF.DOMAIN.007 observe. An argument outside its domain is E37
  at it, so `input_mismatch` is E37, as PRF.REL.012 observes. A value whose type or universe is not the declared one is
  E38, so `result_mismatch` and `level_mismatch` are E38, as PRF.REL.013
  and TYP.TERM.003 observe. `refl` for a path whose endpoints do not
  convert is E38 at it, so `endpoint_mismatch` is E38, as TYP.TERM.010
  observes. `type_mismatch`, a type where a value belongs, is E38 too, as
  SYN.BIND.004 observes. A payload that breaks strict positivity is E58
  at it, so `positivity` is E58, as PRF.SUM.004 observes. A body that cannot be
  opaque is E31 at it, so `opaque_body` is E31, as the PRF.OPAQUE cases observe.
  A rule without a code stays `pending`.
- A pending check shows the reply and claims nothing, and so does a check
  that names the next-dialect checker.

The fragment has no shorthand type binders or literal patterns, and a
numeral is a `u32` unless a `nat` is expected or it does not fit a `u32`.
A case whose rules leave a type open, as for the numeral in TYP.USAGE.003,
claims acceptance alone, or only its zero list as TYP.ERASE.012 does.

## Reproduce

[Replay the cases by hand](reproduce.md) has the commands for focused runs.

Count unique obligations by phase, including pending ones. The last request there
prints them, as in `phases: syntax 82 pass and 0 pending, check 1321 pass and 538
pending, ...`.
The document runner checks the count against [tally.lyr](../runner/tally.lyr) without
recording the total. It pins how many [rules have
evidence](../../../.x/coverage.md#rules-and-their-evidence). Report failed, unsupported,
missing and interrupted observations separately. Passing examples divided by selected
examples do not measure language coverage. Keep the [historical report](../../../.x/coverage.md)
apart until adapter identities and denominators match.
