# Formal judgments and evidence

[Contents](README.md) · [Cases](../tests/judgments.jsonl)

## One checking boundary

A fragment declares its syntax, well-formed contexts, definitional
equalities, typing rules, operational observations, erasure and permitted
external hypotheses. Pin dependencies by semantic revision. An extension
must discharge its interactions with every imported rule before inheriting
a theorem. The legacy [F1–F4](core.lyr) and [F5–F8](contracts.lyr) files
are mathematical fragments using historical spelling. Their examples do
not change the [binding rules](10-elaboration.md).

Write Γ for checked persistent declarations and dimension assumptions,
Δ for the ordered live places with permissions, and Σ for store typing
with generations. The following are metanotation, independent of parsing.

| Judgment | Required evidence |
| --- | --- |
| Γ ⊢ A type at ℓ | scoped formation and level derivation |
| Γ ⊢ a ≡ b at A | kernel conversion with transparency and faces |
| Γ ⊢ p : a = b | typed path, with no conversion reflection |
| Γ ⊢ s ⇝ t : A | fully elaborated term with every implicit argument |
| Γ,Σ ⊢ t : A / E [Δ → exits] | effects and post-context per exit |
| Γ,Σ ⊢ state → event,state′ | one control step with successor store typing |
| Γ ⊢ t ↝ code | erasure and lowering simulation for retained observations |

Each exit records result or typed cause, live permissions, pending cleanup
and resource summary. Compose only normal exits with the next expression.
Other exits enter matching handlers or cleanup. A join may forget permissions
but cannot silently discard mandatory duties. Require both branches well
typed. Eliminate impossible branches only by checked evidence. No term
in conversion can consume an owner or execute a runtime operation.

## First proof target

Take the closed fragment of octets, Booleans, wrapping addition and
conditional choice in F1–F4. Type equality is decidable by its two tags.
The declarative introduction rules are exactly the constructors of tm.
An evaluation step first reduces the left nonvalue operand of addition,
then the right, then adds two literal residues modulo 256. Choice reduces
only its condition and selects exactly one branch. A value has no step.

For a typed tree t of sort s, infer (erase t) returns some s. Proof by
structural induction follows.

* For lit, conversion to a natural yields a value below 256. The range
  test succeeds and infer returns octet. For flag it returns truth.
* For add8 the two induction hypotheses rewrite both recursive results
  to some octet, the sole accepted pair for addition.
* For branch the hypotheses yield some truth and two copies of some s.
  Case analysis on s proves same s s. The selected result is some s.

Conversely each successful inference uniquely reconstructs a tree by
recursion on the input. At number use the range witness. At plus invert
the two octet checks. At choose invert truth and equality of the result
sorts. Erasure recovers the original input in each case. A value of sort
truth must be a flag and a value of sort octet a literal. Thus the
evaluation contexts select a unique step on a well-typed nonvalue. Each
root step preserves the sort, as does replacement in either context.
Each step strictly decreases the number of constructors, so evaluation
terminates with eval's result. This paper argument assumes total natural
arithmetic and the stated octet rules. It covers neither arbitrary recursion
nor effects. [The finite Lyren model](../tests/judgments.lyr) checks the
local rules.

[The dependent model](../../../tests/dependent/theorems/octets.lyr) proves
progress by induction on raw terms and preservation by induction on steps.
Its typing predicate unfolds to the premises above. An addition step records
a quotient q and a result z with 256q + z = m + n and z below 256. Progress
constructs both witnesses using natural division. The proof of `done` excludes
steps from values. The proof of `safety` carries the sort and progress through
every finite run. In particular, 255 + 1 steps to 0, while a literal 256
invalidates a choice even in the arm that does not run.

The measure `cost` counts additions and choices, including both arms.
The proof of `decreases` shows that every step strictly lowers this
natural number, even on raw terms. By induction on a bound for the cost,
`evaluates` constructs a finite run from any typed term to a value of
the same sort. At cost zero, progress can only yield a value.

The function `inspect` computes one action on the raw syntax. By
induction on steps, `follows` shows that a step to r forces that action
to be `advance r`. Addition uses uniqueness of the remainder. Projecting
the successor gives `deterministic` for any two steps from the same term.
Suppose t steps to r and a run from t reaches a value v. This run cannot
be empty, since a value cannot step. Its first step must reach r, so
`after_step` gives a run from r to v. Induction on one run now gives
`unique_value` for any two runs to values from the same input.
In particular, every run of 255 + 1 that ends at an octet value ends at 0.

The indexed family `tree s` records the literal bound and the common
sort of both arms. The proof `erased` types its erasure at s. In the other
direction, `rebuild` converts a typing derivation into a tree together
with an equality between its erasure and the input.

The model separates guessing from checking. The function `hint` takes
the sort of a choice from its first arm. By `only_sort`, any derivation
must have this sort. Then `check_sort` decides all premises, including
the guard and the other arm. A failed check at the candidate sort rules
out every sort. The proof `round_trip` shows that inferring after erasure
returns the original sort. Conversely, `reconstructed` recovers a tree
from any successful inference, and `inferred_run` gives a finite run to
a value of the inferred sort. At every finite prefix, `inferred_prefix`
shows that inference still returns the same sort. These results do not
require unique proof terms.

The function `meaning` computes an observation from syntax alone. It
adds numbers modulo 256 and uses the Boolean guard to choose between
observations. It also handles raw input. In particular, the choice that
skips 256 still yields 0, although inference rejects it. The proof
`same_result` shows that every finite run preserves the observation.
Combining this with `inferred_run`, the proof `agreement` gives a run
from every accepted expression to a value of the inferred sort whose
observation is the one computed directly.

Replay with `lyr check --dependent tests/dependent/theorems/octets.lyr`.
[Suite 92](../../../tests/compiler/evidence/theorems.md) also checks the
rejection of a derivation for 0 used at 256. Correspondence with the
implementation and independent certification remain open.

## Certification

Use the [kernel ledger](12-kernel.md) with explicit statement, dependencies,
universe and transparency context, checker revision, external assumptions
and proof artifact. Separate stated, paper argument, finite replay,
independently checked and invalidated records. Require independent checking
of the exact claim and every reachable proof for certification. Reject
circular imports, holes, unsupported primitives and unchecked rewrites.
Hash changes invalidate affected obligations transitively, including
negative lookups. Self-host agreement supplies no theorem.

For erasure relate results, observable trace, termination or divergence,
trap and live obligations. For lowering connect the erased machine to
[Coda transitions](../../../coda/.x/spec/semantics.md) via a representation
relation, including finite internal steps and a well-founded stutter
measure. A proved pure fragment cannot certify an imported foreign call.
Publish the strongest verified fragment, listing omitted rules explicitly.
