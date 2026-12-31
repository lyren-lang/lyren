# Mathematical foundations and proof ergonomics

[Contents](README.md) · [Propositions](09-types.md#propositions-and-equality) ·
[Kernel](12-kernel.md)

**Direction adopted on 2026-12-28.** This records the full-language design,
not a claim that any new form is accepted by a compiler stage. The existing
[stage contracts](contracts.md) still determine executable support. Example
notation below describes judgments and intended APIs; it does not freeze
new syntax, module paths or a CLI grammar.

## One foundation, convenient mathematics

Keep the predicative, non-cumulative Cubical Type Theory of
[levels](11-levels.md) and the [kernel](12-kernel.md). Seek the convenience
of Lean for everyday mathematics without replacing computational Paths
with a separate logical equality. Keep the trusted core small: the
elaborator, library and independent evidence checker must justify what
the programmer omits. In particular, a tactic is not a conversion rule.

| Concept | Representation |
| --- | --- |
| Proposition | A type together with evidence that all its inhabitants are path-equal |
| Proof | An ordinary inhabitant of the proposition |
| Equality | Cubical Path, not necessarily a proposition |
| Set | A proposition-valued predicate on a carrier (a mathematical subset) |
| Subtype | A dependent pair with a propositional fiber |
| Theorem | An ordinary total function or term |
| Hypothesis | An explicit or implicit ordinary argument |
| Axiom | An explicitly admitted typed constant with no reduction rule |
| Proof search | Elaboration to independently checked terms |
| Erasure | A separate checked usage judgment |

The carrier of an h-set is a type whose identity types are propositions;
it is not the same concept as a subset of a carrier. Standardize the
homotopy-level vocabulary: contractible types, propositions, h-sets and
higher levels. Provide their closure lemmas, extensionality, truncated
existentials and logical connectives in the library rather than creating
one primitive for each mathematical operation.

## Predicative propositions and resizing

Do not introduce an impredicative `Prop` sort or a special formation rule
for products returning propositions. The general universe rules continue
to apply to every type, including propositions.

In mathematical notation, write:

```text
is_prop A = forall (x y : A), Path A x y
hprop u   = (P : type u, is_prop P)
subset A  = A -> hprop u     (when A : type u)
```

Here `hprop u : type (u + 1)`, and a subset has sort `type (u + 1)`.
Its membership proposition has a carrier in `type u`. In an arbitrary
family of subsets, however, quantifying over the subsets raises the
membership formula to at least `u + 1`. Inference must not pretend that
the larger formula already lives in `u`.

Adopt propositional resizing as a **scoped hypothesis and library
operation**, not a consequence of conversion. At a pair of instantiated
levels `u, v`, its mathematical type is:

```text
resizing u v =
  forall (P : hprop u),
    (Q : hprop v, P.carrier <-> Q.carrier)
```

The equivalence consists of checked maps in both directions; proposition
witnesses establish the appropriate inverse laws. Use a cross-universe
equivalence, not a Path between types at different levels. Neither an
arbitrary data type nor the universe hierarchy itself is resized.
A resizing witness yields a small proposition with introduction and
elimination maps. It neither creates cumulativity nor makes the two
carriers definitionally equal.

For example, given `A : type u`, and a family `ss` of small subsets of
`A`, the formula

```text
exists (s : subset A), s in ss and x in s
```

belongs to a larger universe. Define membership in the union by resizing
that proposition to level `u` with the relevant hypothesis, and supply
a membership equivalence. Similarly, for a monotone endomap `f` on small
subsets, define membership in its least fixed point by resizing

```text
forall (s : subset A), (f s is a subset of s) -> x in s
```

and prove the fixed-point and leastness laws separately using monotonicity.
Without the resizing hypothesis, a larger result may be expressible, but
a same-level result must not be inferred from these formulas alone.
Small indexed families that already fit the required level do not need
resizing.

Constructive, resizing-dependent and classical mathematics must coexist
in one project. The excluded middle for propositions at the source level
gives a resizing witness by selecting an equivalent unit or empty type at
the destination level. Supply that derivation as a library theorem, not a
second trusted assumption. Other sources of resizing can be supplied
independently. Importing ordinary mathematics does not admit either
excluded middle or resizing.

## Hypotheses and explicit axioms

Use the existing dependent function, implicit argument and
[universe schema](11-levels.md) machinery for logical hypotheses. In a
declaration that needs a hypothesis, the elaborator may resolve a unique
explicit or locally authorized implicit witness, or generalize an eligible
unsolved requirement into a visible parameter. Generalization yields a
conditional theorem, not evidence that the hypothesis holds. An explicitly
restricted signature cannot acquire a new requirement silently. Respect
the ordinary scope, coherence and generalization rules.

For example, a result that needs excluded middle at level u and choice
for two levels is conceptually elaborated as follows:

```text
theorem : {u v : level}
       -> {em : excluded_middle u}
       -> {ac : set_choice u v}
       -> A -> B
```

The two level binders are schema binders, not first-class values.
Instantiations of an axiom schema follow the same rule. There is no
function argument ranging over all universe levels.

Adopt an explicit top-level axiom declaration; `:= axiom` is the candidate
spelling, analogous in position to `opaque` and `foreign`. Its checked
type, origin and schema must be recorded. These three forms are distinct:

- An opaque definition has a body checked before the constant is admitted.
  Its body remains available to the trust ledger and runtime as appropriate.
- An axiom has no proof body and is admitted only as an identified assumption.
  It has no computation rule, cannot supply itself through recursion and
  does not stand for a failed proof obligation.
- A foreign definition names an external implementation and remains subject
  to the foreign and effect contracts. Foreign behavior alone is not proof
  evidence.

An explicit scope must authorize use of an admitted axiom. Ordinary
imports, a missing proof, an ambiguous instance or an exhausted tactic
cannot admit one. In particular, proof search cannot use a hidden global
pool of classical assumptions. Inferred hypotheses propagate like
implicit parameters; effects remain a different judgment. No runtime
effect handler can discharge an axiom.

Provide excluded middle only for propositions, and distinguish its
logical statement from a runtime decision procedure. Formulate classical
choice for families of h-sets over an h-set, with mere existence and
merely existing choice functions. Do not postulate a general eliminator
from propositional truncation into arbitrary data: this is not HoTT
choice and conflicts with univalence. Follow the existing
[truncation elimination rule](12-kernel.md#logical-elaboration).

### Tracking and checking trust

Record two things separately for each published declaration:

1. The ordinary parameters and their instantiated hypothesis types, which
   a caller must supply or abstract over.
2. The transitive set of admitted axioms on which the type and body depend,
   identified by origin, checked signature and instantiated schema.

Include dependencies through opaque bodies, inserted evidence, type-level
terms and imported interface records. Supplying locally proved evidence
adds no axiom merely because its type names a classical principle.
Supplying an admitted constant does. A conditional theorem without
admitted constants has no admitted-axiom dependency.

The kernel and interface reader must recover or verify this dependency
information from checked terms and verified imports. Preserve it across
proof erasure, caching, serialization and separate compilation. Changes
to the assumption set or permitted trust profile invalidate cached
judgments that depend on it. Expose the requirements and actual admitted
dependencies in expanded type queries and a machine-readable report.
Support a policy that rejects admitted axioms and an explicit allowlist
of permitted assumptions. Exact command spelling is deferred. The
[law gate](55-laws-and-goals.md#the-report) uses this same information
to report conditional proofs separately and detect missing ones.

A theorem checked against axioms is conditional on those axioms; it is
not an unconditional soundness claim. Check bodies and relevance even if
their terms will disappear. A noncomputing axiom provides no executable
data. A proof relying on admitted assumptions must not silently justify
removing a safety check or certify a safe runtime operation. Such a
runtime claim needs the existing independently checked evidence under
its explicit trust policy, or the compiler must keep the checked path
where the operation specifies one, or refuse the operation. Do not use
classical axioms to bypass ownership, effects, termination or resource
transport. This restriction also applies through opaque lemmas.

## Proof irrelevance, conversion and erasure

Distinguish three independent statements:

- Propositional proof irrelevance gives a Path between inhabitants.
- Definitional proof irrelevance makes inhabitants convertible without a
  Path supplied by the programmer.
- Erasure removes a value from the runtime program after relevance and
  resource checks.

For a dependent pair with a propositional fiber, prove the standard
subtype extensionality lemma: a Path between first projections extends
to a Path between the pairs. Transport the first fiber's proof to the
second before using its proposition witness. At equal first projections,
the extension is just the pointwise pair of that value and the Path
between proofs.

For example, two elements of `fin 10` with first projection 3 and
different bound proofs should be easy to prove equal. Standardize
structural derivation of `is_prop` evidence and subtype extensionality in
proof search. The elaborator can construct the proof using checked
lemmas and the established deterministic search profile. It must not
insert new conversion equations, make an unknown proof disappear or
claim that a general `refl` is valid when endpoints are not convertible.
For the already specified [order proofs](12-kernel.md#proofs-of-orders),
retain their existing rules.

For an implicit hypothesis, try local implicit inputs first. With no
local match, look for [registered definitions](../../compiler/dependent/modules.md#registered-evidence)
of this module and visible ones of closed modules in the joined unit.
Write `let {name : claim} := value` to register a checked witness. The
scope of its name governs its use as evidence. Importing the name adds
no candidate. An ordinary definition requires an explicit reference.

For a dependent proof rule, skip the leading implicit binders of its
written claim. If the conclusion applies a family, allow registration in
the module defining that family or the one defining the nominal head of
its first explicit argument. A declared sum or an opaque type supplies
such a head. An alias preserves its origin. A variable, a built-in type,
a structural type or a later argument grants no such right. This check
precedes insertion in the search list. A path, pair, order or explicit
function written directly as the claim needs no family owner. See
[PRF.MOD.042–065](../tests/evidence/units/owners.lyr). The full dialect's
[canonical dictionaries](18-interfaces.md) have their own ownership rule.

Infer leading implicit parameters from the required conclusion. A tie
at either stage needs an explicit argument, even if only one rule has
solvable premises. For a unique registration, solve its premises by the
same search. A cycle or a missing premise leaves the input open. The
dependent checker bounds a chain at 32 registrations. Each insertion
undergoes the ordinary kernel and usage checks. See
[PRF.MOD.017–041](../tests/evidence/units/registered.lyr).

Only an empty search permits structural derivation. In the absence of a
witness, the [dependent elaborator](../../compiler/dependent/implicits.md#hypotheses)
recognizes `∀ (x y : P) -> x = y` after substitution when `P` is an order
on natural numbers. Both inputs are explicit, with no written usage, and
each endpoint names the corresponding input. Insert `| x y -> refl` and
check it as an ordinary argument. This proves uniqueness even when the
order is false. It supplies no proof of the order itself.

The same search can construct a path pointwise for a function with a
plain explicit input, or componentwise for a pair. At each step prefer a
unique implicit witness for the whole type. For a family B over A, a
unique implicit `k : ∀ (x : A) -> is_prop (B x)` with a plain explicit x
can supply the result at every input. Compare the domains and compare
the fibers under the same binder. A direct witness for a fixed result
takes precedence over k.

For functions, apply k at a fresh input or recurse on the result there.
For pairs, construct a path between first projections. Use path induction
along it with k at the start, as in the [library](../../std/proof/prop.lyr)
law `over`. Without k, a fixed second type permits independent recursion.
For a varying order on naturals, the checked uniqueness theorem for
orders supplies the method at the start. The fiber must be an order
under its own binder, before choosing an index. Take both paths at
the same dimension.

For an implicit path `s = t` of particular pairs, first try a witness
for that path. Otherwise try a local implicit path `p : s.0 = t.0`.
If there is none, use `refl` when the projections convert. Failing that,
derive p from uniqueness of the first type as above.

- If the second type is fixed, try a local implicit `q : s.1 = t.1` in the
  same way, including the fallback to `refl`. Return `| i -> (p i, q i)`.
  With neither, derive a path using uniqueness as above. For example,
  `h : is_prop B` gives `q := h s.1 t.1` for `s t : (A, B)`.
- If the checker chose `refl` for p, apply the same rule at `B s.0` even
  for a varying family B. The index stays at `s.0` throughout the path.
  A direct proof of uniqueness there takes priority over a proof for
  every index.
- Otherwise, for a varying family lift p with a local implicit k or,
  in its absence, with order uniqueness as above. Even when the indices
  convert, a given loop p can change the fiber. A witness at one index
  alone cannot justify this step.

A tie at any step blocks its fallback. Missing or ambiguous evidence
leaves the input open (E36). The usual usage checks apply to every
inserted witness ([PRF.PAIR.034–041](../tests/evidence/pairs/dependent.lyr),
[PRF.PAIR.042–051](../tests/evidence/pairs/paths.lyr) and
[PRF.PAIR.052–064](../tests/evidence/pairs/fibers.lyr)).

Do not identify arbitrary equality proofs. For two paths in the Boolean
universe, the constant path and the univalence path given by Boolean
negation have observably different transports:

```text
transport refl true           = true
transport (ua not_equiv) true = false
```

This is a check on computation, not merely a philosophical distinction.
Keep computationally relevant Paths and enforce
[usage and erasure](10-elaboration.md#ownership-and-erasure) independently.
Do not erase a term just because its type was described as a proposition.

Investigate a restricted definitionally proof-irrelevant proposition
fragment for static obligations such as bounds and refinements. This is
a deferred kernel enhancement, not an adopted new sort or conversion
rule. In particular, arbitrary evidence for `is_prop P` cannot change
conversion on all inhabitants of `P`. Before enabling a strict fragment,
specify its formation, elimination, conversion and universe interactions,
and mechanize the relevant substitution, consistency, normalization and
canonicity statements for Lyren's actual cubical and usage calculus.
Preserve general Paths and computational univalence. No impredicativity
is required for this investigation.

## Nested inductive types

Support ordinary strictly positive nested inductive declarations in the
full language. For example, a mathematical tree has a leaf holding an
element and a node holding a list of trees; an expression can have a
call constructor holding a list of expressions. This extends the
[existing inductive contract](08-recursion.md#inductive-declarations),
not the S0 grammar.

Use a checked strict-positivity summary for every nested constructor
argument, at its defining origin. A pure list, option, positive product
or suitably checked array parameter may be positive. A function
codomain can contain a recursive occurrence only when its domain is
free of the recursive group. Reject negative occurrences even under
two negative arrows. Reject a recursive occurrence in an unknown or
unverified parameter, or in an invariant mutable cell. Covariance,
storage indirection and an ownership capability are not positivity
proofs.

For the ordinary regular nested fragment, investigate elaboration into
auxiliary mutually inductive families, followed by the usual kernel
checks. The surface constructor must still accept the written nested
type, not accidentally expose the auxiliary representation. Check the
correspondence, elimination and induction principles, substitution and
computation/constructor equations. A generated conversion or fold is a
checked term, not a new kernel reduction by convention. More general
non-regular nested families may need a distinct checked translation;
reject unverified cases rather than silently treating them as regular.
Preserve the normal layout, ownership and termination checks for
resource-bearing containers. No allocation or copying follows solely
from a positive parameter.

## Acceptance observations

The following are independently motivated target observations, not
passing tests. Materialize each as a conformance case with the selected
dialect and a nearby repaired control as its surface API is fixed.

| Distinction | Accept | Refuse or retain |
| --- | --- | --- |
| Universes | A small indexed union; a general small union with the appropriate resizing witness | A general small union without that witness or an implicit universe coercion |
| Hypotheses | A conditional theorem and a call passing verified local evidence | An unconditional call for which no authorized hypothesis can be resolved |
| Axiom schema | Fresh instantiations at independent finite levels | Treating a level as a first-class runtime value |
| Trust | An axiom-free theorem passing an axiom-free policy | A theorem depending on an axiom through an opaque import under that policy |
| Choice | The ordinary h-set choice statement, under explicit admission | Silently extracting an inhabitant of any type from mere existence |
| Subtypes | A checked extensionality proof relating equal values with distinct propositional evidence | Using `refl` solely because a fiber is a proposition, outside existing conversion rules |
| Cubical computation | Transport along the Boolean negation equivalence computes false from true | Identifying that path with the constant path or erasing it without a checked replacement |
| Relevance and safety | Erasure of a checked unused proof under its usage contract | Returning arbitrary axiom data or using unadmitted evidence to discharge a runtime safety obligation |
| Nesting | The regular list-of-trees example, with a checked eliminator and structural recursion | The same recursive occurrence in a function domain or unchecked constructor parameter |

Do not change a conformance expectation just to accept a proposal.
Measure actual stage behavior separately: rejected, unsupported,
incomplete and accepted are distinct. The acceptance observations above
belong to the full-language target only; this document changes no reader,
test manifest or current executable subset.

## Implementation order

Run beside, not in place of, the existing [implementation roadmap](../roadmap.md).

| Priority | Work |
| --- | --- |
| P0 | Mechanize the existing kernel and clarify its trusted base, especially Path, Glue, HIT and usage. No new soundness claim before independent review. |
| P0 | Standardize homotopy-level and subtype libraries, derive proposition witnesses and construct extensionality proofs through the elaborator. |
| P0 | Define universe-polymorphic hypotheses, explicit axiom declarations, scope and transitive trust reporting, with separate-compilation checks. |
| P1 | Provide resizing and its derived classical witnesses, small subsets, general unions and least-fixed-point laws. |
| P1 | Add checked regular nested inductive declarations, their eliminators and positive, negative and runtime controls. |
| P1 | Build constructive and opt-in classical mathematics libraries with checked laws. |
| P2 | Investigate a strictly proof-irrelevant fragment and publish its metatheory before any kernel extension. |
| Deferred | Impredicative `Prop`; no plan to add it to the current core. |

This leaves the foundations uniform and the convenience in elaboration
and libraries. The next implementation change must fix the corresponding
API, identify its checker and reader, add the positive and refusal cases
to the conformance corpus and report what actually ran. See
[kernel soundness obligations](12-kernel.md#soundness-obligations) and
[trusted base](../../compiler/dependent/trusted.md).

## References

- Cohen, Coquand, Huber and Mörtberg,
  [Cubical Type Theory: A Constructive Interpretation of the Univalence Axiom](https://arxiv.org/abs/1611.02108).
- The Univalent Foundations Program, [Homotopy Type Theory, Chapter 3:
  Sets and Logic](https://homotopytypetheory.org/book/), especially
  propositional resizing, truncation and choice.
- Martín Escardó, [Introduction to Univalent Foundations of Mathematics
  with Agda](https://martinescardo.github.io/HoTT-UF-in-Agda-Lecture-Notes/HoTT-UF-Agda.html)
  (propositional resizing and unions).
- [Cubical Agda: dependent pair properties](https://agda.github.io/cubical/Cubical.Data.Sigma.Properties.html)
  (the subtype extensionality construction).
- [Lean reference: Universes](https://lean-lang.org/doc/reference/latest/The-Type-System/Universes/),
  [axioms](https://lean-lang.org/doc/reference/latest/Axioms/) and
  [inductive types](https://lean-lang.org/doc/reference/latest/The-Type-System/Inductive-Types/).
- Gilbert, Cockx, Sozeau and Tabareau,
  [Definitional Proof-Irrelevance without K](https://jesper.sikanda.be/files/definitional-proof-irrelevance-without-K.pdf);
  [Agda's Prop reference](https://agda.readthedocs.io/en/stable/language/prop.html).
  These motivate a restricted fragment, not a proof of Lyren's combined calculus.
