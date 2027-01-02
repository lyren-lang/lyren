# Pattern coverage

[Contents](README.md) · [Clauses](04-typed-clauses.md) ·
[Guards and extractors](06-guards.md) · [Inference](42-inference.md#decision-procedure)

An ordinary `match` must cover every possible input. **Reject a whole
arm hidden by earlier arms**, even when no one of them hides it alone.
Overlap is useful when an arm still handles an input left over. A
well-typed arm whose own input type is empty may be written or omitted.

```lyren
let classify : (bool, bool) -> u32 :=
  | p -> match p with
    | (true, _)     -> 1
    | (false, true) -> 2
    | (_,     true) -> 3
    | _             -> 4
```

Reject the third arm at its bar. The first takes `(true, true)` and the
second takes `(false, true)`. Removing either one makes the third useful.
Adding a guard to the first also makes it useful. Adding a guard to the
third cannot make a new input reach it.

| Input | First matching pattern | With `when g` on the first arm and `g` false |
| --- | --- | --- |
| `(true, true)` | First | Third |
| `(true, false)` | First | Fourth |
| `(false, true)` | Second | Second |
| `(false, false)` | Fourth | Fourth |

The original column shows which pattern would win for each input.
The rejected definition produces no executable. The [cases](../tests/types/matches/usefulness.lyr) run
the repaired programs on all four inputs.

## One matrix per choice

Use the same judgment for a match, a function's clauses, a local
function and a clause value passed to another function. A row contains
the patterns for **all** inputs of that choice, its guard if present,
and its body. Keep their correlations. Two rows `(true, _)` and
`(_, true)` mention both columns and still miss `(false, false)`.
A destructuring binding must cover its input by itself.

For an [overload set](04-typed-clauses.md#one-lexical-overload-set),
form the groups first. Normalize transparent aliases, respect nominal
identity and check each group separately in source order. A coverage
error cannot cause a different grouping, overload or default. Generated
source clauses have the same obligations and retain their origins.
Administrative branches inserted for cleanup are outside the source
matrix. [Foreign target dispatch](35-abi.md#foreign-target-arms-and-callback-loans)
has its own disjointness and target requirements.

Check at the definition using the subject type and the refinements
available on entry. A literal subject, a unique caller, an inlined body
or a later specialization cannot shrink that domain. For example,
`match true with | true -> 1` lacks `false`. Checking a generic function
at its declared domain once permits calls with empty type arguments
without rechecking its arms under a smaller domain.

## Two questions about each arm

Work over typed structural cases. A case describes a family of inputs
by constructor, component and literal constraints. It may stand for
infinitely many values. Let D be the initial cases. Keep a remainder R,
initially D. For a row compute two sets within D.

- **Possible** P retains every structural test. Ignore the guard.
  At an extractor or a text pattern with holes allow any input of the
  appropriate type at that position. Keep surrounding constructors and
  other components. Never call code to construct P.
- **Definite** C is P for an unguarded, entirely structural row.
  If the row has a guard, an extractor or a text pattern with holes,
  C is empty. Even `when true`, an irrefutable capture or an extractor
  known to return `some` needs an independent fallback.

Apply these steps in source order.

1. If P is empty already in D, the row is intrinsically empty. It does
   not affect R. Check its patterns, bindings, guard and body as usual.
2. Otherwise, if P has empty intersection with R, reject the row as
   shadowed. Only earlier rows can have removed its inputs.
3. Otherwise the row is useful. Remove C from R. Partial overlap incurs
   no diagnostic and changes no priority.
4. After the last row require R empty. A remaining case is a gap.
   Adding one unguarded wildcard at the end would be useful exactly
   when there is a gap on a nonempty domain.

Usefulness here measures what the patterns establish. It makes no
prediction that a predicate will return true, an extractor will succeed
or a particular program will call the function. Two identical guarded
arms contribute no definite coverage. A linter may reason further
without changing acceptance.

## Structural cases

- A fresh name and `_` take all cases at their position. Resolve
  constructors by identity in the checked pattern. Distinct tags are
  disjoint. For one tag continue into its payload. A single-constructor
  wrapper still requires checking the payload.
- A product splits into simultaneous constraints on its components.
  Align labels with the declared fields. Unmentioned fields permitted by
  the pattern syntax are unconstrained. A loan exposes the same cases as
  its subject under the [pattern rules](26-destruction.md#patterns-through-a-loan).
  The split neither moves data nor makes a second copy of a subject.
- Partition an integer by the distinct, checked values mentioned and
  the complement within its range. Check representability first. `16`,
  `0x10` and `1.6e1` select one value at `u32`. Low words and hashes alone
  cannot establish equality. `0` and `1` exhaust `u1`. At `u8` the same
  rows need another arm. No finite list exhausts `nat` or `int`.
- Partition a floating input by the [numerals below](#floating-numerals)
  and the remaining values, including every NaN.
- For `fin n` use the same [checked bound](42-inference.md#closed-indices)
  as for values. The domain is `0 ≤ i < n`. Require each literal to be
  valid at the declared bound. At `fin 0` there are no cases. No
  implicit runtime test or narrowing of a generic bound is permitted.
- A character denotes its scalar value. A [literal text](14-data.md#text-patterns)
  without holes selects its decoded bytes. `"é"` and `"\u{e9}"` coincide.
  `"e\u{301}"` remains distinct. A finite list of text literals always
  leaves other texts. No implicit normalization, case folding or
  locale-sensitive equality enters coverage.

### Floating numerals

At a binary floating type, check each numeral as an expression of the
subject's type. Use the [format and profile](15-numeric.md#floating-semantics)
already selected by ordinary inference. A pattern cannot select a width
by trying which one keeps its arms distinct. Round the exact numeral once,
directly to that format, nearest with ties to even. Keep subnormals.
This applies to integer spellings and to `fast` inputs too.

The run-time test of `| 0.1 -> e` is the Boolean test in
`| x when ieee.equal x 0.1 -> e`. The pattern is structural, so unlike
the guard it gives definite coverage in an unguarded row. Compare
the rounded values, even inside another pattern. Two different
spellings may therefore hide an arm.

| Patterns in order | Input type | Result with a final wildcard |
| --- | --- | --- |
| `0.0`, `(-0.0)` | Any binary format | Reject the second arm. Both zeros reach the first. |
| `16777216`, `16777217` | `f32` | Reject the second arm. The tie rounds down. |
| `16777216`, `16777217` | `f64` | Both arms are useful. |
| `65520`, `1e9` | `float 16` | Both round to positive infinity. Reject the second arm. |

No numeral takes a NaN. Even a list naming every ordered value of the
format leaves a gap on the full type. A match preserves the subject's
bits and supplies no [path](10-elaboration.md#partial-and-full-equality)
between it and the numeral. For example, after matching `0.0` the
reciprocal can still be negative infinity. To distinguish the zeros use
a `bits.equal` guard or match on the integer bits.

### Empty and indexed inputs

Remove a constructor only with a checked reason. Examples include
an empty payload, a product with an empty component and a positive
length array of empty elements. The empty array still exists. Preserve
the [validity rules](24-layout.md#sums). Having no visible constructors
for an opaque type proves nothing about its inhabitants.

For `result u32 never`, `ok v` suffices. An explicit `err _` is
intrinsically empty in either order. In contrast, `_` after `ok v` is
shadowed. It could have taken an `ok` in the original domain. A bad
return type in an empty arm remains a type error. A guarded wildcard
on `never` leaves nothing uncovered.

Use the [constructor indices](04-typed-clauses.md#when-the-result-depends-on-the-pattern)
of each alternative in its own branch. At length `succ n` the zero
index of `nil` is contradictory. With an arbitrary length both list
constructors remain. Retain the [checked contradiction](10-elaboration.md#ownership-and-erasure)
for an omitted case. The empty-arm rule does not make an ill-typed
constructor application valid. Do not infer disjointness or injectivity
for arbitrary functions or paths.

Split only as far as the checked patterns require. Keep unresolved
constraints as possible cases. Neither failure to find an inhabitant
nor a solver timeout proves emptiness. If a required check exceeds a
resource limit, report the incomplete check. Never manufacture a
shadow, a concrete witness or a successful check from that limit.

## Evaluation and lowering

The matrix describes successful selections. Trying a row can have effects
before the row fails. Preserve [left-to-right attempts](06-guards.md#trying-an-arm),
the subject's single evaluation and the first successful selection.
For `(take n, true)` the extractor may run on a pair whose second
component is `false`. Testing that component first could lose a call.
On failure preserve observable effects, release provisional loans,
clean up temporary owners and leave the subject available to the next
arm. Commit moves only after the guard succeeds.

A decision tree may share structural tests, partition an integer range,
dispatch on tags or use a table. Justify each skipped or reordered
operation by the ordinary effect, usage and lifetime rules. No runtime
proof, coverage bitmap or second match is required. Keep the result
independent of machine layout, search order, cache state and optimization.

## Diagnostics and stage

A shadow is a hard `coverage` error at the later bar (`unreached_clause`).
Identify the earlier rows that together cover it. Keep their source order.
A gap is a `coverage` error at the match or the start of a clause group
(`missing_case`). Show a remaining pattern where available. Use a
symbolic remainder for unknown inputs. An example missing structural
coverage may still pass a guard. Do not claim an observed guard failure.
If both errors exist, either suffices to reject the definition. Retain
ordinary checking of guards, bodies and kernel evidence in unused code.

The [checker](../../elaborate/guards.md#coverage) uses a compact pass
for simple options, Booleans and numerals and splits structural cases
for products and sums. See [whole rows](../tests/types/matches/usefulness.lyr),
[boundaries](../tests/types/matches/boundaries.lyr) and
[empty alternatives](../tests/types/matches/results.lyr). The checker
uses the checked bound for `fin` and compares decoded text literals
within their [structural cases](../tests/types/matches/literals.lyr).
The [floating cases](../tests/types/matches/boundaries.lyr) run
each row of the table above beside an equivalent guard.
Diagnostics that list joint predecessors still require implementation
work. A stage limitation cannot serve as evidence for a rejection.

The dependent checker applies these rules to [clauses without
guards](12-kernel.md#clauses-with-patterns). The kernel sees a method for
each constructor, so it finds a gap that the checker overlooked. A clause
for an empty case that its types exclude is an error there at the pattern.
