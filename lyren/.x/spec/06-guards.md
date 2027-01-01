# Pure guards

[05 · Clause boundaries and bitwise OR](05-bars.md) · [Contents](README.md) · [07 · Construction and derived defaults](07-defaults.md)

This is the next-dialect contract for every clause with `when`, including
ordinary functions and match arms. See [decisions and evidence](10-elaboration.md#decidable-guards-and-relation-laws).

```lyren
let env.core.option.(none, some)

let take_if_ready :=
  | some x when ready x -> some x
  | _                   -> none
```

Here ready inspects the payload through a shared loan. The first body
receives ownership only after the test succeeds.

## Check

Check every guard, even if this particular subject cannot match. Require
a pure Boolean or the total pure decision of a proposition. Resolve all
latent effects of the actual call, including those of dictionaries,
defaults, closure invocation and cleanup. No unresolved effect may be
assumed empty. A polymorphic predicate can be instantiated at a pure
signature. Apply ordinary termination and purity rules. Reject potential
divergence, failure, suspension and observable effects. Conditional
execution alone cannot hide an effect.

External places, including captures and the candidate payload, are
available for shared inspection only. Copying a copyable value is fine.
Reject taking ownership, exclusive borrowing, escaping loans or consuming
a linear capture. Shared access does not authorize interior mutation,
volatile loads or synchronization. Pure local temporaries may be consumed
normally. Hidden local state must satisfy the language's existing
[isolation rules](21-resources.md). No guard-specific effect
mask exists.

### Combining conditions

The guard decides a **whole** proposition. It does not insert decisions
inside a connective. Resolve [both operands](12-kernel.md#logical-elaboration)
before looking for a decision. Assume `n : u32` and `ready : bool`.

| Condition | Reading |
| --- | --- |
| `(n = 0) ∧ (ready = true)` | Decide the conjunction. Success supplies both facts. |
| `decide_bool (n = 0) ∧ ready` | Short-circuit two Booleans. Also valid as a returned `bool`. |
| `(n = 0) ∧ ready`, `ready ∧ (n = 0)` | Reject either mixed order. |
| `(n = 0) ∨ ready`, `ready ∨ (n = 0)` | Reject either mixed order. |

Use the first form to keep a proposition and the second to request
a Boolean result. An expected `bool` at a binding, argument, return or
match cannot change the meaning of `=`. Naming the comparison or
extracting a predicate cannot silently introduce a decision procedure.

In the built-in decisions of conjunction and disjunction, as for
Boolean evaluation, test the left operand once. Test the right once
only after a true left for `∧` or a false left for `∨`. Check purity
and totality on both sides. After a successful disjunction, keep the
disjunction and any facts common to both paths. Neither disjunct alone
follows. For Boolean results use only [checked implications](54-refactoring.md#deriving-and-using-the-implications).
See [both operand orders](../tests/evidence/relations/guards.lyr)
and [value positions](../tests/syntax/bindings/paths.lyr).

## Execute

1. Evaluate the subject once. On mismatch skip the guard.
2. On a match expose provisional bindings. Evaluate the guard once in
   source order. Release guard-only loans on either outcome.
3. On false discard provisional bindings and try the next pattern with
   the original owner intact. Never destroy a part of the subject on this edge.
4. On true commit the pattern moves and enter the body. Keep normal
   ownership and drop obligations. The body may have effects.

A positive decision carries checked evidence for that exact proposition.
A Boolean alone does not. A resolved pure predicate can have
[checked implications](54-refactoring.md#a-condition-across-a-call)
for both outcomes, including when its answer has a local name.
Use each implication on its own edge. The derived fact cannot outlive
its evidence or justify a later read after mutation. Do not infer a negative fact at a join that
also admits pattern mismatch. A guarded row leaves all its inputs for the
[coverage check](53-coverage.md#two-questions-about-each-arm). A guard
on a later row cannot rescue it from earlier unconditional patterns. Optimizations must preserve observable behavior and proof
validity. Reference evaluation counts need not survive optimization.

## Extractor patterns

A pattern can test the result of a function on its input. In this example
`short` asks `half` once. On 8 it returns 4. On 5 the extractor gives
`none`. On 20 it gives `some 10` but the guard fails. Both misses go on
with the original number.

```lyren
let env.core.(
  arith.(div, mod),
  num.(u32),
  option.(none, option, some),
)

let half : u32 -> option u32 :=
  | n -> match mod n 2 with
    | 0 -> some (div n 2)
    | _ -> none

let short : u32 -> u32 :=
  | (half n) when n < 10 -> n
  | x -> x
```

### Choosing the function

The same rule applies in `match`, in a clause and inside a larger pattern.
In a [text pattern](14-data.md#text-patterns) the input is the whole
captured view, determined before any extractor in that literal runs.
Group an application that fills one column as in `(half n)` above. A
bare binder still binds. Reject one without a written type when no name in
scope is spelled so but a constructor of the subject's sum is: as a binder it
would take every value. Import the constructor or choose another name.
Hidden constructors of a sealed type do not reserve binder names in client modules.
Resolve an applied head in the [lexical
scope](17-library.md#discovery-and-scope) of the pattern. A constructor
or record pattern keeps its meaning, including through an import alias.
An error in its arguments cannot turn it into a call.

For a function, type the application to the subject at this position,
using the ordinary [input selection](42-inference.md#decision-procedure)
and implicit arguments. Require the result of that call to be `option b`
after conversion. Use the declared or inferred type, also across modules.
Resolve the head without inspecting the function body or selecting by
result type. An ambiguous call remains an error. In `f p`, check
p against b. In `f p q`, check `(p, q)` against b, likewise for longer
products. The call still has one explicit input.

### Trying an arm

A plain arm may precede a borrowing extractor. A move in the plain
arm's body belongs only to its successful path. If its pattern or guard
fails, the extractor can still borrow the same subject.

1. Evaluate the subject once. Visit pattern columns and nested components
   from left to right in source order. Test an enclosing constructor
   before its payload. At an extractor, make the call once. Supply a
   shared loan, including a reborrow, or pass a value that
   [copies](21-resources.md#copying). A call cannot take the subject
   exclusively or move a noncopyable part before commitment. Check
   captured accesses against these same loans and obligations.
2. `none` ends this attempt. With `some v`, match its payload pattern
   against v using [loan rules](26-destruction.md#patterns-through-a-loan).
   A mismatch skips the rest of this arm. Only after all patterns succeed
   may the [pure guard](#check) run. Its bindings are provisional.
3. On mismatch or a false guard, release provisional loans and clean up
   owned extractor results in [reverse order](26-destruction.md#exit-paths)
   before trying the next arm. Keep any loans needed by cleanup until
   their last use. The subject still owns its parts. A fresh occurrence
   of the same extractor in another arm makes a fresh call.
4. On success commit the moves and enter the body. A result loan keeps
   its original source and region. A loan into a temporary payload cannot
   escape it. Drop any residual owners on the paths that leave the arm.
   Reject a linear duty that any path would silently discard.

Extractor calls have ordinary [effects](28-computation.md#effects).
Include them and their cleanup in the enclosing computation. A miss
keeps earlier effects. A raised failure takes its handler path, never
the next arm. Do not speculate a call across a test or share calls
unless their effects, cleanup and results are preserved.

Only this arm gains the bindings and refinements of a successful payload
pattern. An optional result alone supplies no proof about the original
subject. An extractor contributes no coverage, even if its implementation
always succeeds. Require coverage by the remaining patterns.

See [R067](../tests/types/matches/decisions.lyr) and
[payload loans](../tests/types/matches/extractors.lyr). The
[current stage](../../elaborate/guards.md#extractors) recognizes only
some local forms and nesting depths.

## Tests

[R146](../tests/evaluation/terms/clauses.lyr#L25) keeps its empty trace. The evaluator
observes guard entries from outside the program. The old book's probe
description is superseded. The probe itself is pure. R147 still tests an
effectful expression outside a guard.

[Cases](../tests/guards.jsonl) are independent next-dialect scenarios.
Use an option of a noncopyable handle unless stated otherwise. Bind
the indicated predicate in the following template. The miss predicate
returns false, the hit predicate true. Both inspect by shared loan.

```lyren
let env.core.option.(none, some)

let run :=
  | subject -> match subject with
    | some x when probe x -> use x
    | some x              -> recover x
    | none                -> empty
```

Both payload bodies consume once. For accepted rows check evaluator
entries and the selected body. For rejection check the violated rule
without matching diagnostic text. The
[guard suite](../../../tests/compiler/guards/README.md) replays them. Two rows
still [wait for the checker](../tests/guards/README.md).
