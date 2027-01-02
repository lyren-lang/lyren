# Independent proof solver

[12 · Checking, computation and evidence](12-kernel.md) · [Contents](README.md) · [14 · Numbers and text](14-data.md)

**Accepted design, pre-alpha.** The default elaborator invokes an in-house solver for omitted proof arguments (smaller theory subsets are internal milestones). Tracked by [acceptance cases](../../../tests/elaboration/README.md#independent-solver) and [solver tests](../../../tests/solver/).

## Component boundary

Standalone monorepo library usable by another language to submit typed problems and replay certificates without importing Lyren syntax, compiler, kernel, or backend — zero external solvers, processes, network, libc, or global allocator (caller-owned storage, bounded exhaustion failures, static linking, Lyren implementation with checked algorithm correctness).

Inputs: versioned theory signature, typed term graph, scoped assumptions with stable IDs, goal, permitted rules, and step budget. Sessions support push/rollback snapshots removing local facts and consequences; one-shot and incremental calls on identical logical inputs must agree.
- **Host:** Elaborates names, fixes overloads, tracks metas/levels/usage/branch scope, translates supported constraints, and checks substitutions for scope/occurs/typing. Solver outputs never select overloads or assign arbitrary types.
- **Solver:** Returns evidence (nodes naming rule, premises, conclusion), a candidate countermodel, or `unknown` with reason. Reject malformed graphs, cycles, foreign assumptions, and unknown rules.
- **Adapter & kernel:** Reconstruct proof terms in the original context and recheck exact goals independently in the kernel. Solver verdicts, models, or failures never prove negation; invalid evidence fails the declaration; `unknown` leaves goals open; explicit proofs check with search disabled.
- For [natural index recovery](42-inference.md#recovering-natural-indices), check witness and uniqueness certificates independently of optional proof-search budgets (models never choose implicit arguments).

## Automatic search

For omitted proofs (e.g., array bounds), try local evidence and conversion first, then applicable built-in theories and combinations without extra keywords (e.g., deriving `i < n` from `i + 1 < n` and `i < i + 1` against the same `n, i`). Never insert runtime checks or trusted assertions: ordinary proof params require checked evidence, while declared [operation preconditions](30-execution.md#operation-preconditions) may fall back to their typed failure path (which supplies no unconditional proof). Allow explicitly scoped lemmas (unrelated imports never extend rules). Erasure alone never triggers search on data; apply [usage checks](10-elaboration.md#ownership-and-erasure) to reconstructed terms; never use search to decide conversion.

Target theories (selected by typed operators): propositional logic, congruence, linear integer/rational arithmetic, fixed-width bit vectors, polynomial identities, and inductive constructors — preserving overflow, signedness, and rounding (natural bounds never apply to wrapping ops without a bridge; float equality stays distinct from `Path`). Respect constructive logic: classical steps need decidability; refuting `¬P` gives only `¬¬P`; path reasoning needs congruence/transport; never assume proof uniqueness, reflect paths into conversion, or unfold opaque bodies.

## Linear arithmetic

Specifies multi-fact proofs, rounding, contradictions, cases, signed integers, and products — implemented in [Tono](../../../tono/README.md#search) under signature version 9 (see [proved program goals](../../../tono/goals.md) and [open items](../../../tono/goals.md#what-stays-open)).

### Rows and their combination

A comparison is a nonnegative row of a constant plus coefficients for variables and variable pairs: `x <= y` is `y - x`, `x < y` is `y - x - 1`, falsity is `-1`. A bounds node concludes `E` from premises using a list of `(w, f, g)` terms (`w : nat`; factors `f, g` in `{1, nat var, premise row, negated conclusion -E - 1}`). The checker computes:

```text
R := -1 - (w1 f1 g1 + ... + wn fn gn)
```

and accepts iff in `R`: constant `>= 0`; every `nat` var and `nat*nat` product coeff `>= 0`; every `int` var and distinct `int*int` product coeff `= 0`; every `int` square coeff `>= 0`. Soundness is constructive (comparisons are decidable): if premises hold and `E` fails, every factor is `>= 0` so the sum is `>= 0`, contradicting `R >= 0` (sum `<= -1`). With `g = 1`, `R = k*E + (k - 1) - sum(wi*Pi)`: `k = 1` sums bounds, `k > 1` divides/floors (`4*i < 4*n` with `k = 4` gives `i < n`; `k = 5` is rejected), and `k = 0` derives anything from contradicting premises. Non-unit `g` multiplies bounds (e.g., `(h - i - 1)*w` + `j < w` proves `i*w + j < h*w`). All row arithmetic is exact (overflow is refused, never wrapped).

### Search

Try 0 facts, 1 fact, and 2 facts first (preserving certificates and costs across later steps), then **differences**, then **bounds**, before countermodel enumeration:

- **Differences:** For goals `a + c <= b + d` (at most one `+1` and one `-1` coeff), relax difference-constraint facts plus `0 <= v` (for each `nat` var `v`) in scope then slot order (1 step/visit; strictly smaller updates win, breaking ties by first route; start from `0` at every point for falsity). Stop when goal follows or a pass makes no change (change on pass `v + 1` proves contradiction, leaving bounds to prove any goal). At 16 vars and 64 facts, this takes `<= 1,360` steps (`<= 2,081` prior candidates -> fits default `4,096` budget). Certificates halve paths recursively (`<= 2` premises/node, log depth), weakening right then left halves if needed. On failure, running the same passes with `-E - 1` (up to `1,377` more steps) yields a candidate countermodel checked against all facts.
- **Bounds (exact rational simplex):** Build slack tableau over `-E - 1`, facts in scope order, and [products](#products) (all slacks and `nat` monomials `>= 0`; first pivot unrestricted `int` vars and distinct `int*int` products out of the basis and freeze their rows). Repeatedly pivot the least-labeled negative-constant row with its least-labeled positive-coefficient column (Bland's rule: prevents cycling and fixes deterministic budget cutoffs). A negative-constant row with no positive column gives slack weights for a bounds node (weight of `-E - 1` is divisor `k`; `k = 0` = contradiction). If all constants are `>= 0`, test floored and ceiled values against all facts/goal for countermodels. Computed with exact integers and per-row divisors (overflow/full tables are inconclusive, not contradictions). Incomplete for integer cutting planes (e.g., `2*x <= 2*y + 1` and `2*y + 1 <= 2*x` need an intermediate `x <= y` node).

### Contradictory facts

Goal `1 <= 0` proves dead code (countermodels show reachability). Rejecting an [operation precondition](30-execution.md#operation-preconditions) requires **both** a checked proof of the opposite comparison (e.g., `n <= i`) and a host-verified satisfying assignment of all facts (contradictory facts prove everything; exception: [definitionally zero divisors](16-division.md#failure-and-evidence) fail even in dead arms). If the host omitted facts or abstracted compound terms without defining equations, keep the declared runtime check.

### Cases

A case node takes a disjunction fact plus two proofs (opening left/right hypotheses like [induction](#laws-and-induction) and closing each inside its own proof). A premise-free disjunction node `E or F` is valid iff `F + q*(E + 1)` is nonnegative in the same sense as `R` (constructive; `q` defaults to `1`; from signature v10, natural disjunctions may supply an unsigned word `q`, e.g., splitting `a <= 0 or 1 <= a` to prove `a <= a * a`). From v10 with rule 13 enabled, natural disjunction goals try `q = 1` (1 step) then least feasible `q < 2^28` on linear rows (1 step, using no facts).

Search splits only disjunction **facts** (first in scope order, left branch first, sharing one budget, replacing the fact so nested disjunctions split next):
- A case proof ignoring its hypothesis proves the goal directly (skipping the right case).
- Any branch countermodel refutes the goal immediately.
- If the left branch stays open, search the right branch only for a countermodel (stopping immediately if the left hit an un-splittable/un-evaluable fact).
- Each branch tests only combinations using its new side; contradicting sides close via `k = 0` bounds nodes. Hosts split conjunctions and send `i != n` as `i < n or n < i`.

### Integers and wide bounds

Integer variables have coefficient `0` in `R` (`i < n` does not imply `i < 2*n` for ints, e.g., `-2, -1`). Naturals inside integer terms keep `0 <= v` (sent as a fact if single-sorted); signed word ranges arrive as explicit facts (e.g., `-128 <= x`, `x <= 127`). Constants cover exact `u64`/`i64` ranges with headroom for weights/sums (bounds speak of naturals: host proves `n + 1 <= 4294967295` from `n < 4294967295` before treating `u32` `n + 1` as natural).

### Products

Variable products act as distinct monomials (`nat` when all factors are `nat`). Search multiplies `-E - 1` and facts (when product-free) in order by product-occurring `nat` vars (slot order) and by self/later rows (never `-E - 1` by itself; 1 step/product even if skipped): pass 1 keeps products using only existing monomials; if simplex finds a non-countermodel solution, pass 2 iteratively adds products sharing a quadratic monomial with earlier rows (proving `a * k <= d * k` from `a <= b <= c <= d`).

### What the host sends

The solver has no subtraction, division, bit-ops, or wrapping arithmetic; the host names results and sends proved defining facts (falling back to unconstrained type bounds when prerequisites lack proofs):

| Operation (`nat` / unsigned) | Sent facts | Prerequisite |
| --- | --- | --- |
| `d := len - at` / `d := x - y` (`w`-bit) | `d + at = len` / `d + y = x` (as `<=` pairs) | `at <= len` / `y <= x` |
| `q := n / k`, `r := n % k` (`k > 0` const) | `k * q + r = n` (`<=` pair), `r < k` | None |
| `r := x & c` / `x \| c` / `x ^ c` | `r <= x, r <= c` / `x <= r, c <= r, r <= x + c` / `r <= x + c` | None |
| `s := x + y` / `p := x * y` (`w`-bit) | `s = x + y` / `p = x * y` (as `<=` pairs) | `x + y < 2^w` / `x * y < 2^w` |

For [natural subtraction](15-numeric.md#natural-subtraction) prove the order
before exposing either defining inequality. A successful dynamic check
justifies both on its success edge. A fixed-width difference can wrap
and supplies neither inequality without an independent no-wrap proof.

The host also versions mutable places per read, maintains validity across [mutation](26-destruction.md#evidence-across-mutation), supplies loop invariants (solver checks preservation, never guesses), and merges subterms only when conversion equates them.

## Paths and functions

Typed problems declare carriers, curried arrows, and function variables (proofs inhabit no carrier). Path certificates use `refl`, `sym`, `trans`, and binary `cong` (path on functions + path on inputs -> path on applications; 4-form replay matching one kernel `elim`). On failure, congruence classes may form a finite model (valid iff congruent, all facts hold, goal sides differ; never proves two proofs of one path distinct).

## Laws and induction

A law is a universally quantified path fact used only by instantiation (stating a law does not assert sort inhabitation; goals are never laws). Hosts list exhaustive carrier constructors (inputs are the carrier itself or earlier sorts — strictly positive by construction; solver cannot verify exhaustiveness). An induction node names a claim variable with one premise per constructor (applying fresh variables and opening induction hypotheses for recursive args). Replay tracks open hypotheses and free variables: only induction closes case vars/hypotheses and only [case nodes](#cases) close branch hypotheses; the root must have zero open hypotheses and no free vars outside problem vars (law-bound vars count only if used outside their laws). Kernel checks proofs parameterized by the carrier's induction principle (incomplete constructor lists fail there). Search is shallow/bounded (stop = inconclusive); congruence classes are not valid models when laws or constructors are in scope.

## Reproducibility

Version theory rules, schedules, and step costs; charge all attempts deterministically; `0` steps allows no attempts; never depend on wall-clock time or worker arrival; cancellation/exhaustion are inconclusive. Cache by signature, goal, facts, rules, semantics, versions, budget, host transparency, and dependencies — always replaying cached evidence and charging its logical cost (warm cache never bypasses smaller budgets). Parallelize independent goals with deterministic output order; keep evidence sharing separate from runtime representation.

## Implementation order

1. Standalone submission, rollback, and replay on natural bounds with a Lyren-independent client.
2. Lyren proof reconstruction, corrupted-evidence kernel tests, and cold vs incremental parity.
3. Expand theories with independent checkers, negative cases, and time/memory/certificate budgets behind replaceable internals.

### Steps of linear arithmetic

Each step changing rules, order, or costs bumps the signature version:

| Step (Tono version) | Adds | Trusted-checker change |
| --- | --- | --- |
| 1 (v6) | Multi-fact differences | None |
| 2 (v9), 3 (v9) | General bounds with divisor; contradictions | Read divisor; allow falsity conclusion & explosion |
| 4 (v8) | Cases | Comparison hypotheses; close hypotheses at case node |
| 5 (v9), 6 (v9) | Integers & wide bounds; products | Signed/multi-word constants, 0 int coeffs, wider math; multiply rows |
| 7 (v10) | Natural disjunctions | Weight negated first comparison |

One [bounds-node check](#rows-and-their-combination) covers steps 2, 3, 5, and 6 (replay since v7; integers since v9). Two limits remain open:
- **Kernel:** Replay is not a kernel proof. The adapter reconstructs natural steps via kernel [order proofs](12-kernel.md#proofs-of-orders), but lacks integer terms ([what the kernel lacks](../../../tono/kernel.md#what-the-kernel-lacks)), leaving integer obligations open.
- **Host:** Lyren checker queries the solver on [array indices, divisors, shift counts, and narrowing conversions](30-execution.md#operation-preconditions) via its `nat`-only [prover](../../prove/README.md). Until kernel checking lands, proofs require confirmation by an independent [second replay](../../audit/README.md) (disagreement yields verdict `internal`, rejecting the unit; ranges keep their own rule).

Suite 33 and `lyr build` compile Tono with the [wide compiler](../../bootstrap/c0/core/README.md#units-with-more-tokens), leaving [room for another theory](../../../tono/README.md#limits).
