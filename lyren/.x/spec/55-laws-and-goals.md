# Laws and open goals

[Contents](README.md) · [Foundations](48-mathematical-foundations.md) ·
[Kernel](12-kernel.md)

A package can require a checked proof for every claim in a designated
module. This check runs after elaboration. It adds no keyword, inference
rule or runtime test. Open goals are observations about a document while
editing it. There is no `?name` term.

The laws check and package field below specify the target. The driver
does not implement them yet. The ordinary proof checks, parser and
[cursor query](../../compiler/dependent/goals.md) already run.

## The gap

One module states claims and another proves them.

```lyren
let env.core.(num.(nat), universe.(type))

let {pub} square_law : type 0 :=
  ∀ (m n : nat) -> (m + n) * (m + n) = m * m + 2 * m * n + n * n

let {pub} product_law : type 0 := ∀ (m n : nat) -> m * n = n * m
```

```lyren
let env.core.proof.(refl)
let env.laws.(square_law)

let square : square_law :=
  | m n -> refl
```

`lyr check --dependent` accepts both files. Neither answer says that
`product_law` has no proof (PRF.LAW.002). Whoever writes the proofs, a person
or an agent, can leave out a law, and a reader has to notice it.

## Laws

### What a module of laws holds

A law is a `{pub}` definition of a type whose body everybody can see. It needs
no new form. A claim about every [level](11-levels.md) is a function from levels
to types, as in `∀ (u : level) -> type (u + 1)` (PRF.LAW.011 and 012).

A module of laws holds imports and laws. The gate refuses declarations
without `{pub}`, predicates and other functions of values, proofs,
numbers, sums, opaque definitions and axioms. Declare a predicate
in another module and import it into the claims module (PRF.LAW.015
and 016). Every declaration in the claims module therefore needs a proof.
Omitting its visibility is an error.

### What proves a law

For each checked proof definition in the proof module or the transitive
closure of its imports, inspect the **written type** after resolving
names and before conversion.
A direct reference to a law covers that law. For a law parameterized by
levels, bind exactly those levels, up to renaming, and pass each once in
order. An extra premise or a specialization changes the obligation.

Follow imports, qualification and transparent forwarding aliases. Outside
the designated claims module, such an alias names a single declaration in
its body, possibly forwarding its level binders unchanged. Grouping does
not matter. Stop at the first declaration in the claims module. Two laws
there always have distinct obligations, even if one names the other.
Stop without a match at an opaque alias, a fresh type, an application
that computes a type, or a restatement of the claim.

| Declaration | Covers `product_law` |
| --- | --- |
| `let p : product_law := helper` | Yes, including a private, opaque or legally registered definition |
| `let p : claim := helper` with `let claim : type 0 := product_law` outside the claims module | Yes, also across imports |
| `let p : ∀ (m n : nat) -> m * n = n * m := helper` | No, it names no law |
| `let p : premise -> product_law := ...` | No, it needs another input |
| `let p : product_law := axiom` | No, even with a grant |

The ordinary checker still uses conversion to check the body. A programmer
can extract a helper, move it to an imported module or replace the body
by a checked reference without losing coverage. The [paired cases](../tests/evidence/claims/proofs.lyr)
change only the forwarding definition. Repeating the formula proves the
same proposition but no longer identifies which law the proof covers.
This distinction also prevents an unrelated theorem from silently
covering a newly added law.

Index the checked declarations by resolved identity. Memoize forwarding
targets, visiting each alias edge at most once per pair. A cycle cannot
establish a link. Matching needs no normalization of claim bodies, search
over convertible types or rerun of inference. Multiple proofs create no
choice for the checker. The gate supplies no implicit arguments.

The [reference model](../../../tests/dependent/library/law_reports.lyr)
starts with a finite chain of resolved declarations. A claim carries its
own identity. A forwarding alias preserves the destination and an opaque
alias hides it. Other stopping points, including detected cycles, have
no destination. The proofs `follows` and `complete` relate this computation
in both directions to a derivation built from direct references and
forwarding steps. The proof `unique` rules out two distinct destinations.

For each transparent alias, number the level binders from zero in written
order. Represent a bare binder by its position and any other argument by
`expression`. The model takes this classification, name resolution and
cycle detection as inputs. The decision `check_levels` checks both counts
against the law's arity and checks each position in order. The proof
`pass_levels` shows that passing the binders unchanged preserves a link.
Conversely, given a link through the alias, `requires_positions` proves
that its target links to the same law, the binder count matches the
arity and the arguments are exactly the binders in order.

### The gate

```sh
lyr check --dependent --laws env.laws proofs.lyr
```

Resolve the claims and proofs modules in the same [package graph](44-packages.md#resolution-inputs).
Check each with its declared imports, even when the proofs never import
the claims. Requesting the gate introduces no names, instances or grants
into either scope. Require all three conditions.

1. Both modules and all imports pass ordinary checking and kernel recheck
   under the selected [assumption policy](../../compiler/dependent/modules.md#assumption-audits).
   Without an explicit grant every axiom fails, even an unused one.
2. The claims module contains at least one law and only laws and imports.
   A missing module or invalid pair is an error.
3. Every law has at least one qualifying definition. A proof using admitted
   assumptions can satisfy this condition only as `conditional`.

Declare pairs beside [axioms](../../compiler/dependent/modules.md#package-policies).
An absent or empty list adds no obligations.

```lyren
let env.std.build.(package)

let {pub} project := package (
  laws := [(claims := "env.package.laws", proofs := "env.package.proofs")],
)
```

An ordinary file check promises only that the checked declarations are
valid. Every check or build certifying a package runs all its declared
pairs, including those unreachable from the program entry. Apply the
same rules to cold, incremental and separate builds, independent of
the target. A package build cannot publish success when the gate is
unsupported, skipped or incomplete. Never retry a failed check under S0.

Reuse a result only for the same pair, checking profile, resolved graph,
trust policy and verified inputs. Include the complete claims, proof
definitions, forwarding edges and transitive dependencies, including
private proofs. A change to an alias can change coverage while leaving
its normalized type unchanged. Require [verified interfaces](18-interfaces.md#interface-contracts)
or recheck the sources when a dependency lacks that information. An
erased program, a shortened ledger or a cached exit code cannot certify
a pair.

### The report

Report one row per law in declaration order. Give its resolved name,
the modules outside `env.core` reached by its claim, and each qualifying
proof in module and declaration order with its own
[transitive assumptions](48-mathematical-foundations.md#tracking-and-checking-trust).
Count dependencies in both the claim and the proof, including opaque
bodies and inserted evidence. Keep every conditional proof visible
even when an unconditional proof also exists. If one qualifying
proof merely calls a granted axiom, it still carries that dependence.

| Status | Meaning | Gate |
| --- | --- | --- |
| `proved` | At least one proof depends on no axiom | Passes |
| `conditional` | At least one proof exists and each uses granted axioms | Passes under those grants |
| `missing` | No qualifying proof | Fails |

An invalid unit or policy prints diagnostics and no rows. Unsupported
input remains distinct from missing coverage. Exit successfully only
when every requested pair passes. A conditional proof never counts as
unconditional evidence for removing a runtime check.

The [row model](../../../tests/dependent/library/law_reports.lyr)
decides whether a chain reaches a given law by comparing resolved
identities. The proofs `counted` and `ignored` show how a declaration
contributes to the row. The proof `assumption_ignored` excludes axioms
even when the written type names the law. For any list of contributions,
`exact` relates the status to independent counts. A grant needed by the
claim makes every qualifying proof conditional. A missing proof stays
missing.

The model takes a finite tree of resolved dependencies for each claim
and definition. An admitted axiom has a resolved identity. Local evidence
adds no assumption. The decision `audit` returns either an identity with
a path to that axiom or a proof that no such path exists. The proofs
`claim_depends` and `proof_depends` show that a path on either side makes
a qualifying definition conditional. The proof `needs_neither` covers
the case where both trees are free of assumptions.

For any ordered list of definitions, `collect` checks each written
reference and audits the shared claim with the corresponding body.
When the claim needs a grant, `charge_once` proves that applying
`under_grant` once to the row computed from the bodies alone gives
the same sequence of contributions. Unmatched definitions stay in place.
By `charged_status`, missing coverage stays missing and every covered
law in this case is conditional. The proof `requires_grant` excludes
an unconditional result for any such list.
The [two-proof example](../../../tests/dependent/library/charged_pair.lyr)
keeps a conditional proof beside a closed one. The law is proved when
the claim is closed and conditional when the claim needs a grant.

Recovering these trees from checked terms and verifying imports remain
obligations of the [trust ledger](48-mathematical-foundations.md#tracking-and-checking-trust).
The model does not implement the package gate.

### What the gate does not say

- **That a law says what you mean.** `∀ (n : nat) -> n = n` is a law too. The
  claims, the modules they depend on and the pair in the package need
  independent review. An edit that weakens a claim can leave all the
  proofs valid.
- **That a program obeys a law.** A proof about a separately written
  copy cannot establish a property of executable code. A claim about the
  running function must refer to that same checked definition and its
  dependencies. Preserve this identity across lowering and erasure.
- **That the claims stayed the same.** Review changes to the checked
  terms and dependency graph. The [ledger](../../compiler/dependent/modules.md#verify-a-saved-ledger)
  shortens long types. The [export](../../compiler/dependent/export.md)
  contains the whole terms.

## Open goals

A goal is a query about the expected type at a source position in a
particular document revision. Use the checker's existing context. Give
the relevant source span, enclosing declaration, binders with their
usages and the expected type if known. If checking stopped earlier,
identify the context actually reached. A missing expectation stays
unknown. A truncated display must say so.

For example, replace `up r` by `step` in
[PRF.GOAL.001](../tests/evidence/goals/reports.lyr). In that branch
the hypothesis is `r : plus m zero = m` and the expected type is
`plus (succ m) zero = succ m`. Prefer these source names in a
query. The current reporter can unfold them into normal forms.
The check rejects the unbound name
`step`. Restoring `up r` proves the step. If a binder named `step`
exists, the occurrence refers to it under ordinary scope rules.

A query cannot change inference, usage counts or the search for evidence.
A rejected declaration gives its users no checked result. Never export
it, cache it as a proof, register it as evidence, or run it. An explicit
axiom grant cannot repair an incomplete term. A later edit must be
checked against the new revision.

A prefix question mark introduces no expression, binder or proof
constant. Keep the [existing postfix syntax](../tests/syntax/goals/boundaries.lyr),
including `match r? with` and `f?.x`. Thus no new boundary or waiting
state enters the grammar, checker, kernel or ABI.

The [experiment for #8200](../../../tests/experiments/goals/README.md)
found no improvement in completed proofs or checks used when an agent
could request named goals. It studied one model and mostly easy tasks.
The reason to keep goals as queries is that the editor can already
provide the context without a second semantics for unfinished programs.

## Acceptance

| Rule | Cases |
| --- | --- |
| An ordinary check does not require law coverage | PRF.LAW.001 and 002, which run |
| [What proves a law](../tests/evidence/claims/proofs.lyr) | PRF.LAW.003–013 |
| [What a module of laws holds](../tests/evidence/claims/laws.lyr) | PRF.LAW.014–020 |
| [Axioms below a proof](../tests/evidence/claims/laws.lyr) | PRF.LAW.021–023 |
| [Missing terms and their repairs](../tests/evidence/goals/reports.lyr) | PRF.GOAL.001–013 |
| [Scope and evidence](../tests/evidence/goals/places.lyr) | PRF.GOAL.014–021 |
| [Forwarding and distinct obligations](../tests/evidence/claims/proofs.lyr) | PRF.LAW.024–027 |
| [Postfix marks and argument recovery](../tests/syntax/goals/boundaries.lyr) | SYN.GOAL.001–003 |

The corpus observes one verdict for one unit. Driver tests must also
cover these transitions on both a fresh build and a warm cache.

| Action | Expected observation |
| --- | --- |
| Check the pair above | One row `proved`, one row `missing`, failure |
| Supply a proof with an unknown name | Ordinary rejection, no report, no new proof entry |
| Supply a correct proof for the missing law | Both rows `proved`, success |
| Grant the axiom used in PRF.LAW.022 | `conditional` with its name. Revoke the grant and get a rejection with no rows |
| Add a proof without assumptions to that pair | `proved`, both proofs listed with their own dependencies |
| Replace the alias of PRF.LAW.024 by the body in 025 | `missing` on every target, even with the old interface cached |
| Remove the file of `env.laws` | Module error, even with no import of that module |

## Alternatives

- **A keyword `law`.** Bend 2 pairs a `law` with a `def` of the same name. A type
  states a claim here already, so a second form would only repeat it.
- **Every public type of any module is a law.** `type 0` also classifies data. A
  list of modules says which types are claims.
- **A law as an `axiom` until its proof exists.** One grant would then turn the
  gate green.
- **A named or anonymous hole.** Use the cursor query above. An
  [underscore](37-rejected.md#alt003--argument-placeholders-in-pipelines)
  already discards a value and marks the operands of an operator.
- **Warn about a goal and accept the unit.** Lean does this for `sorry`. Then
  each later step has to ask which declarations rest on it.

## References

- [Bend 2](https://github.com/bendlang/bend) at `6dda209`: `law` and `def`,
  `LAWS.bend`, `PROOF.bend` and `?name`. An open law and an open goal both fail
  its check. A proof file that skips the laws beside it is refused.
- [Lean reference: `sorry`](https://lean-lang.org/doc/reference/latest/Tactic-Proofs/Tactic-Reference/).
