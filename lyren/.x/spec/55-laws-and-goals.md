# Laws and open goals

[Contents](README.md) · [Foundations](48-mathematical-foundations.md) ·
[Kernel](12-kernel.md)

**The gate for laws was proposed on 2026-12-30 and is not adopted. Whether the
language gets named goals is [undecided](#undecided).** No command and no parser
implements this chapter. Its cases are pending, apart from the controls that run
today. The [decision queue](39-open.md#decisions-still-needed) lists what is left
to settle for each part. Commands and report formats below are candidates.

A checked unit says that every proof in it is right. It leaves two questions
open. Which claims were supposed to have a proof? What is left to prove in one
that is not finished? For the first this chapter proposes a gate over a module of
laws. For the second it describes a named goal, which is one candidate. The gate
does not need it. Without named goals no law has the status `open`, and the rows
below about a goal such as `?p` fall away.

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

A module of laws holds imports and laws. The gate refuses anything else in it:
a declaration without `{pub}`, a predicate or another function of values, a
proof, a number, a sum, an opaque definition and an axiom. Declare a predicate
that a law uses in another module and import it (PRF.LAW.015 and 016). So each
declaration in that file needs a proof, and a forgotten scope is an error
instead of a law that nobody asks for.

### What proves a law

A proof of a law is a checked declaration whose written type is that law. Resolve
the name first, so an import under another name still counts. A law with levels
needs a type that binds the same levels in order and applies the law to them.

| Declaration | Proves `product_law` |
| --- | --- |
| `let p : product_law := ...`, also private, opaque or registered | Yes |
| `let p : ∀ (m n : nat) -> m * n = n * m := ...` | No, it names no law |
| `let p : claim := ...` with `claim := product_law` | No, `claim` is another name |
| `let p : premise -> product_law := ...` | No, it proves a conditional claim |
| `let p : product_law := axiom` | No, also with a grant |
| `let p : product_law := ?p` | No, its goal is open |

Requiring the name keeps the question small. The gate compares resolved
names and never searches for a claim that happens to convert. A search for the
name finds the proof too. Two proofs of one law do not compete. An axiom that
states the claim of a law can stand below its proof, but only with a grant, and
the report shows it (PRF.LAW.022).

### The gate

```sh
lyr check --dependent --laws env.laws proofs.lyr
```

The driver checks `proofs.lyr`, its imports and `env.laws` as one unit, whether
or not a proof imports the laws. The gate passes only if all of these hold.

1. The ordinary check accepts the unit under the usual
   [permissions](../../compiler/dependent/modules.md#assumption-audits). Without
   `--allow-axioms` every axiom fails.
2. `env.laws` holds at least one law and nothing but laws. A gate without a law
   would pass whatever the proofs do.
3. Each law has a proof.

A package lists its pairs beside its [axioms](../../compiler/dependent/modules.md#package-policies).
A check of the package runs each pair, so CI needs no extra command. A pair
whose module is missing is an error, never an empty gate.

```lyren
let env.std.build.(package)

let {pub} project := package (laws := [(claims := "env.laws", proofs := "env.proofs")],)
```

### The report

Print one row for each law, in the order of the file: its name, a status, the
proofs, the axioms below them and the modules outside `env.core` that the claim
reaches. A law takes the best status among its proofs.

| Status | Meaning | Gate |
| --- | --- | --- |
| `proved` | One proof is complete and rests on no axiom | Passes |
| `conditional` | The complete proofs rest on granted axioms, which the row names | Passes |
| `open` | No proof is complete. Each has an open goal or waits for one | Fails |
| `missing` | No declaration has the law as its written type | Fails |

A unit with an error prints its diagnostics and no rows, as an audit does. One
that only has open goals prints those, then the rows. The command exits with zero
only if the gate passes. An input that the checker does not support stays distinct
from a law without a proof.

### What the gate does not say

- **That a law says what you mean.** `∀ (n : nat) -> n = n` is a law too. The
  claims, every module in the last column and the pair in the package need a
  review by someone other than the author of the proofs. With that rule a
  weakened claim shows in a diff that the prover may not change.
- **That a program obeys a law.** A law about a function says nothing about a
  copy of that function in the full dialect. The two checkers are
  [still separate](../../../README.md#what-works-today).
- **That the claims stayed the same.** The [ledger](../../compiler/dependent/modules.md#verify-a-saved-ledger)
  shortens long types, so it can miss a change. The
  [export](../../compiler/dependent/export.md) has the whole terms.

## Open goals

### Undecided

Does the language need a name for a goal at all? Until that is settled, no parser
should read `?name`. The other parts of this section describe one candidate and not
a rule.

The editor already shows the [goal at a cursor](../../compiler/dependent/goals.md)
without any syntax, also at an unknown name. Write `step` for `?step` in the
[example below](#what-the-checker-does), and `lyr check` reports E32 there while the
editor shows the binders in scope and the type of the missing term. A named goal would
add the same in the output of the command, several goals in one declaration, and a
name that a later run can refer to.

[An experiment](../../../tests/experiments/goals/README.md) measured whether goals
help an agent that writes proofs. Some groups saw the goal at `?name` and at errors,
and others only the errors.

- In 250 attempts from nothing and 576 behind a failed answer, seeing goals made no
  difference that counts under its plan, neither in the laws proved nor in the checks
  used.
- 15 of the 388 attempts that could use `?name` freely did so.
- When the first answer had to have an open goal, an attempt took 1.06 checks more
  (p = 0.002).

That gives no reason to add named goals for agents now, and none to rule them out.
There was one small model, and it solved most tasks at the first check. People in an
editor, other models and harder proofs were not measured.

Proofs that succeed more often or take fewer checks with a named goal than with an
unknown name and the cursor would speak for adopting them. If both do equally well,
the unknown name is enough.

### Writing an open goal

`?step` stands for a term that nobody has written yet.

1. A question mark followed directly by a name begins a goal where an expression
   can begin. The boundary is that of a [leading dot](02-language.md#projections-and-pipelines):
   `f ?x` passes a goal to f, and in `f?.x` the attached mark still propagates a
   failure. A word that continues the enclosing form names no goal, so
   `match r ?with` keeps its meaning (SYN.GOAL.001). Every other source with a
   goal is a syntax error today, so no accepted program changes.
2. The name of the declaration and that of the goal find it together. A second
   goal with the same name in one declaration is a duplicate (PRF.GOAL.015).
   The name is no use of a binder, so `?n` does not give n.
3. A goal stands in the body of a declaration. One in the written type of a
   declaration, in a level or in a usage is refused. What a declaration claims
   is never open.

### What the checker does

The unit below has one goal. The hypothesis of the induction is in scope there.

```text
let plus_zero : ∀ (n : num) -> plus n zero = n :=
  | n ->
    elim (| (m : num) -> plus m zero = m) refl (
      | (m : num) (r : plus m zero = m) -> ?step
    ) n
```

A goal has the type that its place expects. It is a constant without a value
that converts only to itself. The rest of the unit is checked as ever.

- **Errors stay errors.** One run reports every goal and every error that no
  value of a goal could repair (PRF.GOAL.004 and 009).
- **Undecided comparisons.** A comparison that needs the value of a goal reports
  nothing. Its declaration waits for that goal (PRF.GOAL.006). The number that is
  missing there can make it right or wrong (PRF.GOAL.007 and 008).
- **Uses of an open declaration.** Its name has the written type and no value, as
  if it were opaque. The user waits for the goal. If the type is not written
  either, do not check the user.
- **Inference.** An implicit input that only goals would determine is no error.
  The report writes it as `_`. A place without an expected type has a goal without
  a type.
- **Usage.** The missing term may use each binder in scope. A count that is short
  is no error there. One that is already too high is (PRF.GOAL.012 and 013).
- **Evidence.** An open declaration registers none. A search that it could have
  answered waits.

### What the report says

For each goal in source order give its place, its names, the binders in scope and
its type, then the declarations that wait for it. These are the fields of a
[goal at a cursor](../../compiler/dependent/goals.md), so the editor and the
command agree. `--ai` writes one object for each goal.

```text
plus.lyr:12:44  open[plus_zero.step]  plus (succ m) zero = succ m
  n m : num
  r : plus m zero = m
```

Write a type with the names of the source, instantiated but not unfolded. A
normal form can follow as a second line. Today's reporter has only that one. For
this goal it prints `succ (elim ...) = succ m` with the whole body of plus in it,
which hides what is left to prove. Never shorten a goal silently. If a limit cuts
one, say so.

### Where an open goal never reaches

A unit with an open goal is not accepted, and its command fails. No option
changes that. `--allow-axioms` cannot admit a goal, since an axiom is an
assumption that somebody made and [not a failed proof](48-mathematical-foundations.md#hypotheses-and-explicit-axioms).
The kernel gets no rule for a goal. None enters

- an interface, the [saved proofs](../../compiler/dependent/modules.md#checked-once)
  or the evidence that a search finds,
- a ledger or an export, which stay empty,
- a program. There is no image that runs until it needs the goal.

## Acceptance

| Rule | Cases |
| --- | --- |
| An ordinary check does not ask for proofs | PRF.LAW.001 and 002, which run |
| [What proves a law](../tests/evidence/claims/proofs.lyr) | PRF.LAW.003–013 |
| [What a module of laws holds](../tests/evidence/claims/laws.lyr) | PRF.LAW.014–020 |
| [Axioms below a proof](../tests/evidence/claims/laws.lyr) | PRF.LAW.021–023 |
| [What the checker does with a goal](../tests/evidence/goals/reports.lyr), undecided | PRF.GOAL.001–013 |
| [Where a goal stands](../tests/evidence/goals/places.lyr), undecided | PRF.GOAL.014–021 |
| [Marks that start no goal](../tests/syntax/goals/boundaries.lyr) | SYN.GOAL.001 and 002, which run |

The corpus observes one verdict for one unit. An implementation also needs tests
of the driver for these observations. Those with a goal apply only if named goals
are adopted.

| Action | Expected observation |
| --- | --- |
| Run the gate on the pair above | One row `proved`, one row `missing`, exit 1 |
| Add `let product : product_law := ?product` | `product_law` turns `open`, and the exit is still 1 |
| Grant an axiom that the proof uses | `conditional` with its name, exit 0. Without the grant, no rows |
| Delete `product_law` from `env.laws` | The gate passes, and only the diff of the laws shows it |
| Remove the file of `env.laws` | An error about the module, exit 1 |
| Check, audit or export a unit with a goal | Exit 1, no ledger row, no exported node and nothing new in `.work/proofs` |
| Fill the goal with a right term | The verdict of the same unit written without a goal |

## Alternatives

- **A keyword `law`.** Bend 2 pairs a `law` with a `def` of the same name. A type
  states a claim here already, so a second form would only repeat it.
- **Every public type of any module is a law.** `type 0` also classifies data. A
  list of modules says which types are claims.
- **A law as an `axiom` until its proof exists.** One grant would then turn the
  gate green.
- **No named goals.** An unfinished term is an unknown name and an error, as today.
  The editor shows its goal, and the command does not.
- **An anonymous `_`.** It [discards a value](37-rejected.md#alt003--argument-placeholders-in-pipelines)
  and marks the operands of an operator. A report, a second run and an agent
  need a name to refer to.
- **Warn about a goal and accept the unit.** Lean does this for `sorry`. Then
  each later step has to ask which declarations rest on it.

## References

- [Bend 2](https://github.com/bendlang/bend) at `6dda209`: `law` and `def`,
  `LAWS.bend`, `PROOF.bend` and `?name`. An open law and an open goal both fail
  its check. A proof file that skips the laws beside it is refused.
- [Lean reference: `sorry`](https://lean-lang.org/doc/reference/latest/Tactic-Proofs/Tactic-Reference/).
