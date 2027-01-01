# Storage regions in the next-dialect checker

Rules in the [checker](README.md) ensuring no `box` or [vec](vecs.md) outlives its arena ([chapter 25](../.x/spec/25-placement.md#regions-and-checking)), alongside [core rules](rules.md).

| File | Role |
| --- | --- |
| [regions.lyr](regions.lyr), [arenas.lyr](arenas.lyr) | Records serving region on box/vec/provider types and arena annotations on functions, futures, records, and sums. |
| [owners.lyr](owners.lyr), [product_regions.lyr](product_regions.lyr) | Tracks arena propagation across bindings/calls/arms/closures/signatures and [direct-call returned products](#boxes-returned-in-a-product). |
| [sure_regions.lyr](sure_regions.lyr), [storage.lyr](storage.lyr), [unread.lyr](unread.lyr), [writes.lyr](writes.lyr), [raises.lyr](raises.lyr) | Proves [surely escaping writes](#a-write-that-surely-escapes), `alloc p` scopes, [unread inputs](#inputs-that-a-callee-never-reads), writes/calls, and raised failures. |

## Where an arena ends

Top-level arenas outlive all scopes; unnamed `with (alloc (arena n)) (e)` ends with its scope; local `let p := arena 1` ends in reverse binding order; value-owned arenas (`build (arena 1)`, `pack (store := arena 1)`, `mk ()`) end with their owner and move on whole moves (`let w := v`, [chapter 26](../.x/spec/26-destruction.md#storage-obligations)). The [evaluator](../interpret/storage.md) ends arenas identically (runtime escape = `invalid 5`).

## What is rejected

Proven escapes reject `region` (at the serving scope/call, extracting pattern, or exiting result):

- **Scopes & sequences**: returning a box, option, record (including defaulted fields, [MEM.ALLOC.799–800](../.x/tests/ownership/allocation/records.lyr)), handle-sum [tree](../.x/tests/ownership/allocation/trees.lyr), or single-stored-side `result`/attempt (`stored_side` in [regions.lyr](regions.lyr), [MEM.ALLOC.780–788](../.x/tests/ownership/allocation/results.lyr)) that definitely depends on an ending local/scope arena (unwrapping an outer box keeps inner dependencies; returning only a number is safe, [owners.lyr](../.x/tests/ownership/allocation/owners.lyr)).
- **Calls building or forwarding storage**:
  - `builds_anew` ([storage.lyr](storage.lyr)): full calls whose clauses/arms all construct a payload of a handle sum (e.g. `sample`, MEM.ALLOC.580) inherit the call's provider (unless shadowed).
  - `made_by_call`: full calls to single unguarded whole-input clauses returning one input (`choose := | x y -> y`, forgetting [unread inputs](#inputs-that-a-callee-never-reads); [MEM.ALLOC.820, 822–823](../.x/tests/ownership/allocation/given_back.lyr); multi-input/part returns stay uncertain, 825–826).
  - `built_by_input`: full calls whose clauses/arms all run `with alloc p` / `let _ := with (alloc p);` for one provider input and build anew (unless shadowed; [MEM.ALLOC.791–792, 796–797, 803, 805–810](../.x/tests/ownership/allocation/builders.lyr), [811, 813](../.x/tests/ownership/allocation/builder_bindings.lyr)).
- **Handlers, providers & closures**: returning `alloc p` (directly, via local/arm/product/option -> reason `handler`; [chapter 28](../.x/spec/28-computation.md#handler-values), [EFF.HANDLE.161](../.x/tests/effects/handlers/values.lyr), [249–251](../.x/tests/effects/handlers/held.lyr)), returning a local `provider` directly or via call (`provider`, [MEM.ALLOC.582, 746](../.x/tests/ownership/allocation/providers.lyr)), or returning a closure capturing a box/tree/provider/handler (`arena`, [EFF.HANDLE.254](../.x/tests/effects/handlers/held.lyr), [MEM.ALLOC.747–749](../.x/tests/ownership/allocation/trees.lyr); captured numbers are safe).
- **Writes, failures & constructors**: `cell.set`/`cell.replace` into an older/lent cell (including from closures/arms/patterns; `mem.replace` is unsupported), `vec.push`/`xs[i] := e;` into an older vec, `fail` raising a box from an arena newer than its `attempt` (or local with no `attempt`), boxes from arena-owning functions/call-created providers/sole-field records, `vec.empty_in (arena n) ()`, and higher-kinded `pick old new` (earliest-ending arena wins, [declarations.md](declarations.md#higher-kinds)). Parenthesized heads `(cell.set) c b` and `(fail) b` enforce the same checks ([MEM.ALLOC.852–856](../.x/tests/ownership/allocation/values.lyr), [EFF.FAIL.410–412](../.x/tests/effects/failure/named.lyr)).

## A write that surely escapes

When a record or mutated vec lacks a type-level region, writing it to an older place rejects `region` if: (1) the value is constructed around a fresh box/vec from the arena (following single-name `let`/sequential writes, e.g. `let _ := vec.push (with (alloc s) (box 1)) xs; cell.set c xs`, [MEM.ALLOC.151](../.x/tests/ownership/allocation/vec_regions.lyr)), and (2) the target still holds it when the arena ends ([MEM.ALLOC.220](../.x/tests/ownership/allocation/vec_fields.lyr); arena only lent to `alloc`/new vec).

The [direct helper check](sure_regions.lyr) also follows a single unguarded
clause `(let _ := vec.push (box e) xs; ())`. The wildcard discards the push
result. On success the caller's vec still holds the box, so a call rejects
if `xs` outlives the current arena. A helper that only allocates and drops a
temporary box leaves the vec unchanged
([MEM.ALLOC.150, 876](../.x/tests/ownership/allocation/vec_regions.lyr)).

Both require a single unaliased name with only unconditional sequential writes before it (no branches, loans, or function/closure cell inputs; else `unsupported`, see [regions.md](../../tests/compiler/judgments/regions.md)). Proofs quantify over runs where the writes succeed (dead-arm writes also reject).

## Boxes returned in a product

Direct calls returning box tuples track per-component arenas so surviving boxes can leave after unpacking inside the scope (e.g. `turn (x, y)` for `| (a, b) -> (b, a)`, [products.lyr](../.x/tests/ownership/allocation/products.lyr)).

- **Literal matches, helpers & forwarding**: [literal_arms.lyr](literal_arms.lyr) selects arms for literal `u32` inputs (numerals, wildcards, guards, one `let` before/around match), substituting caller providers into the chosen arm's un-erased box types ([matches.lyr](../.x/tests/ownership/allocation/matches.lyr)), through helper calls ([arm_calls.lyr](../.x/tests/ownership/allocation/arm_calls.lyr)) and final calls/`let p := value; p` blocks ([forwarding.lyr](../.x/tests/ownership/allocation/forwarding.lyr); never across [writes](../../tests/soundness/ownership/arenas_forwarded_changed.lyr)).
- **Recursive & mutual counters**: tracks direct recursion (`turn n r s`, [turns.lyr](../.x/tests/ownership/allocation/turns.lyr), [call_changing.lyr](../../tests/compiler/placement/values/call_changing.lyr)) and mutual 2-function recursion ([mutual.lyr](../.x/tests/ownership/allocation/mutual.lyr), step count mod 4 gives provider order; unequal decrements `a, b` step by `a + b`, [unequal.lyr](../.x/tests/ownership/allocation/unequal.lyr), [call_unequal_stop.lyr](../../tests/compiler/placement/values/call_unequal_stop.lyr)) with multiple literal exits ([exits.lyr](../.x/tests/ownership/allocation/exits.lyr), [call_exits.lyr](../../tests/compiler/placement/values/call_exits.lyr)), positive strides `d` ([strides.lyr](../.x/tests/ownership/allocation/strides.lyr), [call_stride_skip.lyr](../../tests/compiler/placement/values/call_stride_skip.lyr)), and guarded exits ([guard_exits.lyr](../.x/tests/ownership/allocation/guard_exits.lyr); earliest step, source order on ties).
- **Guard arithmetic, logic & bitmasks**: handles linear/scaled/quadratic `u32` comparisons (`=`, `<`, `>`, `≤`, `≥`) with exact [unsigned wrap](../.x/spec/14-data.md#arithmetic) bounds ([arm_guards](../.x/tests/ownership/allocation/arm_guards.lyr), [scaled](../.x/tests/ownership/allocation/scaled.lyr), [quadratic](../.x/tests/ownership/allocation/quadratic.lyr), [call_square_flat](../../tests/compiler/placement/values/call_square_flat.lyr), [call_square](../../tests/compiler/placement/values/call_square.lyr)), `∧`/`∨`/`¬` (checking [both operands for type and purity](../.x/spec/06-guards.md#check); [conditions](../.x/tests/ownership/allocation/conditions.lyr), [decisive](../.x/tests/ownership/allocation/decisive.lyr), [negated](../.x/tests/ownership/allocation/negated.lyr)), and bit ops `&`/`|`/`^`/`~`/shifts 0–31 ([guard_bits.lyr](guard_bits.lyr), [bits](../.x/tests/ownership/allocation/bits.lyr), [arenas_turn_bits](../../tests/soundness/ownership/arenas_turn_bits.lyr)).
- **Periodic and sparse bitmasks**: interval skipping uses bit-by-bit periodicity (<= 32 steps: [periodic](../.x/tests/ownership/allocation/periodic.lyr), [periodic_together](../../tests/soundness/ownership/arenas_turn_periodic_together.lyr), [periodic_tie](../../tests/soundness/ownership/arenas_turn_periodic_tie.lyr)), missing-bit sums (<= 4 / <= 2 gaps: [sparse](../.x/tests/ownership/allocation/sparse.lyr), [sparse_carry](../../tests/soundness/ownership/arenas_turn_sparse_carry.lyr), [sparse_aligned](../../tests/soundness/ownership/arenas_turn_sparse_aligned.lyr), [sparse_both](../../tests/soundness/ownership/arenas_turn_sparse_both.lyr)), gap-distance bounds ([sparse_gaps](../.x/tests/ownership/allocation/sparse_gaps.lyr), [gap_fixed](../../tests/soundness/ownership/arenas_turn_gap_fixed.lyr), [call_sparse_gap](../../tests/compiler/placement/values/call_sparse_gap.lyr), [call_sparse_gap_edge](../../tests/compiler/placement/values/call_sparse_gap_edge.lyr), [gap_early](../../tests/soundness/ownership/arenas_turn_gap_early.lyr)), low-bit parity and shared-flip cancellation ([sparse_visits](../.x/tests/ownership/allocation/sparse_visits.lyr), [sparse_limit](../../tests/soundness/ownership/arenas_turn_sparse_limit.lyr), [sampled_pair](../../tests/soundness/ownership/arenas_turn_sampled_pair.lyr), [call_sparse_tie](../../tests/compiler/placement/values/call_sparse_tie.lyr)), per-offset residue sequences ([sparse_offsets](../.x/tests/ownership/allocation/sparse_offsets.lyr), [sampled_limit](../../tests/soundness/ownership/arenas_turn_sampled_limit.lyr), [call_sparse_offset_even](../../tests/compiler/placement/values/call_sparse_offset_even.lyr)), short cycles ([sparse_cycles](../.x/tests/ownership/allocation/sparse_cycles.lyr), [offset_limit](../../tests/soundness/ownership/arenas_turn_offset_limit.lyr), [call_sparse_cycle_tie](../../tests/compiler/placement/values/call_sparse_cycle_tie.lyr)), shared highest-bit flips ([sparse_flips](../.x/tests/ownership/allocation/sparse_flips.lyr), [call_sparse_flip](../../tests/compiler/placement/values/call_sparse_flip.lyr), [flip_direct](../../tests/soundness/ownership/arenas_turn_flip_direct.lyr)), and longer cycles up to length 9 ([sparse_jumps](../.x/tests/ownership/allocation/sparse_jumps.lyr), [call_sparse_jump](../../tests/compiler/placement/values/call_sparse_jump.lyr), [call_sparse_jump_tie](../../tests/compiler/placement/values/call_sparse_jump_tie.lyr)).
- **Bounds & fallback**: exits must cover `0`; final wildcard recurses with positive literal decrement and permuted providers; max 64 intervals per function. Unknown counts work only for order-preserving single-exit self calls ([arenas_turn_stable_twin.lyr](../../tests/soundness/ownership/arenas_turn_stable_twin.lyr)). Mixed inputs, cubics, wrap-without-exit, exhausted 64-interval budgets, local callees, or unknown-order helpers fall back conservatively ([arenas_swapped_mixed](../../tests/soundness/ownership/arenas_swapped_mixed.lyr), [arenas_turn_cube](../../tests/soundness/ownership/arenas_turn_cube.lyr), [arenas_turn_unequal_skip](../../tests/soundness/ownership/arenas_turn_unequal_skip.lyr), [arenas_turn_square_limit](../../tests/soundness/ownership/arenas_turn_square_limit.lyr), [arenas_turn_jump_limit](../../tests/soundness/ownership/arenas_turn_jump_limit.lyr), [arenas_turn_limit](../../tests/soundness/ownership/arenas_turn_limit.lyr), [arenas_called_joined](../../tests/soundness/ownership/arenas_called_joined.lyr)). Independent of [termination](../.x/spec/08-recursion.md).

## Inputs that a callee never reads

`pass_unread` ([unread.lyr](unread.lyr)) discards arenas/regions brought by an argument whose parameter is `_` or an unreferenced name in every clause of a checked unit function (moves/loans stay; partial apps keep arenas, [unread_input_partial](../../tests/soundness/ownership/unread_input_partial.lyr); [unread_inputs.lyr](../.x/tests/ownership/allocation/unread_inputs.lyr), MEM.ALLOC.794, 821, [read_later](../../tests/soundness/ownership/unread_input_read_later.lyr), [served_locally](../../tests/soundness/ownership/unread_input_served_locally.lyr)). Any matching body name or destructuring pattern counts as a read; a provider used only in `with alloc p` calling a provider-selecting callee on `()`/locals stays unread (MEM.ALLOC.813, 879–880).

## Callees that select a provider

`clauses_select` ([storage.lyr](storage.lyr)) drops the caller's serving provider when every clause/arm of a full call wraps its entire body in `with alloc r` (or leading `let _ := with alloc r;`) for an unshadowed top-level `arena n` or `let local := alloc r` ([selected_providers.lyr](../.x/tests/ownership/allocation/selected_providers.lyr), MEM.ALLOC.845–851, [selected_value_hidden](../../tests/soundness/ownership/selected_value_hidden.lyr), [selected_overapplied](../../tests/soundness/ownership/selected_overapplied.lyr)). Callees requesting host/program handlers keep the caller's provider; bounded by `clauses_most` and `hides` (local-named calls stay unsupported, MEM.ALLOC.813).

## Texts that an arena serves

The type `string` has no region. So [scoped_texts.lyr](scoped_texts.lyr) follows the value
of a [text with holes](../.x/spec/14-data.md#literal-ownership) or a `string.copy` through
the tree, and [text_uses.lyr](text_uses.lyr) each use of a name that takes it. An owned
literal without holes lies in no arena and is free to leave
([MEM.TEXT.088](../.x/tests/ownership/text/served.lyr)).

| Where the value goes | Verdict |
| --- | --- |
| It ends before the arena: a loan by `string.view`, `log`, a hole, a comparison, a match on literals, a call of a declared function whose row and result have no room for a text, or a name, a pattern or a place in the scope whose uses all do so | accepted |
| Out of the scope of the arena, alone, in a product, a record, an array or under a constructor, by `fail`, or into a cell, a vec or a place from before the arena that nothing else uses there | rejected `region` at the text ([MEM.TEXT.075](../.x/tests/ownership/text/served.lyr)) |
| Anywhere else, as into a function value, a component read by name, a function whose result may hold it, or a place that is written again | unsupported `region` |

The arena ends with the scope of `alloc (arena n)`, or with the name that owns it. One that
is an input of the function shows no end, so its text may not leave the function.
A failure goes to an attempt that surely takes it: a bare `attempt`, or `attempt string`
where the text is the whole payload. Any other one is passed
([pair](../../tests/soundness/ownership/text_with_hole_raised_in_pair.lyr)), and a row
with `fail` and no payload has room for a text
([unnamed](../../tests/soundness/ownership/text_with_hole_raised_unnamed.lyr)).
The walk looks names up where the text was made. If a pattern in between binds such a
name again, the walk does not tell
([function](../../tests/soundness/ownership/text_with_hole_function_hidden.lyr)). Where a
place from before the text takes it, this holds from the `let` of the place on
([before](../../tests/soundness/ownership/text_with_hole_word_hidden_before.lyr)).
The word `mut` counts only where nothing hides it
([mut](../../tests/soundness/ownership/text_with_hole_mut_hidden.lyr)).
The word `future` delays its input unless something surely hides it
([future](../../tests/soundness/ownership/text_with_hole_future_hidden.lyr)).
A function that reads the text may do so if a `let` names it and each use calls it in the
scope ([captured](../../tests/soundness/ownership/text_with_hole_captured_twin.lyr)).
What a call gives takes the same way, but a call that may let a text go is only
unsupported, since its type does not tell whether the arena served it. The programs
[text_with_hole](../../tests/soundness/ownership/text_with_hole_named.lyr) go through
each row.

## Unsupported region cases

Uncertain lifetimes stop as `unsupported region` (never falsely accepted):

- Unnamed-arena scopes returning non-scalar values while requesting storage; sequences/arms returning values that only *may* keep a local arena (e.g. [MEM.ALLOC.795, 809](../.x/tests/ownership/allocation/builders.lyr), [813](../.x/tests/ownership/allocation/builder_bindings.lyr), [825](../.x/tests/ownership/allocation/given_back.lyr)); written-result functions returning local-arena trees (MEM.ALLOC.786); two-stored-side `result`s (`result (box u32) (box u32)`) from matches/signatures (MEM.ALLOC.790; in-place `ok` uses `held_region` and rejects MEM.ALLOC.802).
- Writes into older cells later referenced or lent; unifying boxes or providers from different arenas (`(box in r, box in s)` vs `(box in s, box in r)`, `(r, s)` vs `(s, r)`, different-arena closures); writing through `mut`/`ref (cell _)` inputs; `mut`/cell locals after any write (`mark_place` also rejects new arenas while aliases or in-flight expressions exist, [renewed_behind_loan.lyr](../../tests/soundness/ownership/renewed_behind_loan.lyr)).
- Writing/awaiting calls in local arenas (including callbacks with effect letters, potentially cell-capturing functions, older cells behind pairs/clones, [cell_stored_through_pair](../../tests/soundness/ownership/cell_stored_through_pair.lyr), [cell_stored_through_clone](../../tests/soundness/ownership/cell_stored_through_clone.lyr); guards use loans, [mutexes.md](mutexes.md#operations)) and failing calls whose payload may hold storage.
- `nat`/`int`/`string` values allocated under a provider where the tree does not tell [where they end](#texts-that-an-arena-serves) (a call waits until unit end and drops if nothing in the unit asks for text or digits that may go anywhere, [MEM.TEXT.046](../.x/tests/ownership/text/copies.lyr)): returning ([leaves_arena](../../tests/soundness/ownership/text_copy_leaves_arena.lyr)), raising ([raised](../../tests/soundness/ownership/text_copy_raised.lyr)), storing through pairs/closures/cells/providers/earlier places ([through_pair](../../tests/soundness/ownership/text_copy_stored_through_pair.lyr), [by_closure](../../tests/soundness/ownership/text_copy_stored_by_closure.lyr), [in_cell](../../tests/soundness/ownership/text_copy_in_cell.lyr), [by_provider](../../tests/soundness/ownership/text_copy_stored_by_provider.lyr), [taken_from_cell](../../tests/soundness/ownership/text_copy_taken_from_cell.lyr)), awaiting ([awaited](../../tests/soundness/ownership/text_copy_awaited.lyr)), field initializers ([initialized](../../tests/soundness/ownership/text_copy_initialized.lyr)), refinements ([digits_refined](../../tests/soundness/ownership/digits_refined.lyr)), closures/type letters/pure functions/operations ([captured](../../tests/soundness/ownership/text_copy_captured.lyr), [as_letter](../../tests/soundness/ownership/text_copy_as_letter.lyr), [lent_by_function](../../tests/soundness/ownership/text_copy_lent_by_function.lyr), [handed_to_operation](../../tests/soundness/ownership/text_copy_handed_to_operation.lyr)).
- Arena-taking calls returning arena-keeping values (`| (p : provider) -> p`), moving used arena owners or capturing them in closures/futures, arenas created in constructors/initializers/recursions/matches or stored in older cells/vecs, `unplaced` type parameters/unknown constructors ([owners.lyr](owners.lyr)), and unawaited tasks (or tasks in `attempt`) using body-ending arenas:

```lyren full
let env.core.(mem.(alloc, arena, box), task.(future, scope, spawn))

let main :=
  | () -> with scope
    let p := arena 1
    let _ := spawn (
      future (
        with alloc p
          let b := box 1
          3
      )
    )
    3
```

See [escapes](../.x/tests/ownership/allocation/escapes.lyr), [values](../.x/tests/ownership/allocation/values.lyr), [callbacks](../.x/tests/ownership/allocation/callbacks.lyr), [owners](../.x/tests/ownership/allocation/owners.lyr), and [judgment replay regions](../../tests/compiler/judgments/regions.md).
