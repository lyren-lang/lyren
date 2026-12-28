# Proof experiments

From the root on Apple silicon or Linux x86-64 run `./x boot`, then

```sh
"$(cat .work/boot-path)" exec --native tests/experiments/run/main.lyr
```

Issue numbers behind `--` select experiments, as in `-- 4072 4076`. Expect a `PASS` line
for each and exit status zero. CI runs all of them.
[long.lyr](run/long.lyr) in the same directory runs those that take longer: `tags`,
`history` and `sharing`. It takes their names in the same way.

Each experiment writes a report to `.work/experiments/report.txt`, which has to equal
the file of its name in [reports](reports/). On failure compare the two and inspect the
inputs beside the report, which the next experiment removes. After a change that is
meant, copy the report. The experiments change no compiler policy or library
implementation.

## [3988](https://github.com/ubugeeei-prod/lyren/issues/3988) · Growth failures

Run the short experiments with `-- 3988`. [grow.lyr](grow.lyr) starts with zero
or one item in a fresh arena of seven slots. Capacities 1, 2 and 4 exhaust it.
The fifth push would fail, but `make` runs first and may itself fail at the
zero-based index `stop`. Both failures give `oom`.

The model predicts the status from the inputs. On success the length is fixed.
On failure the weak rule allows any length from the initial length through
the length just before the failed step. Intersect this interval with the
applicable guarantee. A [refused push](../../lyren/.x/spec/46-library-laws.md#items-in-place)
removes the new items. A [failed callback](../../lyren/std/next/vec.md)
leaves all earlier items in place.

In the [report](reports/3988.txt), five inputs have an `uncovered` outcome.
For example, growing by four behind one item permits `oom` with length 1
under the weak rule even when `make` fails at index 4 and must leave four
items. Adding rollback on **every** `oom` as a control gives three empty
intersections (`conflict`). Failure on the first call has no such conflict.
A `violation` means the observed status or length falls outside the required
outcomes. The evaluator and native code agreed on all eight inputs with
zero violations. The model covers only status and length for these inputs.
Item contents, drops and other allocation policies remain unchecked.

## [4071](https://github.com/ubugeeei-prod/lyren/issues/4071) · Search contracts

[search.lyr](search.lyr) compares the first match from `vec.search`
with a backwards scan. Counts of each key give the independent range
of matches and the gap. Over the 35 sorted rows of length 0 to 4 on
0, 1 and 2, each queried for all three keys, both pass the weaker law.
The backwards scan violates the [first-match law](../../lyren/.x/spec/46-library-laws.md#items-in-place)
30 times. The first witness is key 0 in [0, 0], with indices 0 and 1.
The evaluator and native run must agree on every line.

### When keys hide an error

Run `tags`. [tags.lyr](tags.lyr) encodes
item i as `3 * i + key`. The operations inspect just the key. Independent
scans of the original row select each bucket in turn, the first item
of each run or all even keys. The native run and evaluator batches
must agree on each line. The evaluator needs smaller batches to stay
within its step budget.

The sweep covers all 364 rows of length 0 through 5 over keys 0, 1, 2.
Another 32 cases use four patterns at lengths 12, 13, 19, 20, 21, 39,
40 and 41 to cross the sort implementations' partition and merge
thresholds. All four library operations passed. The table counts the
rows on which each deliberate change produced an incorrect result.

| Change | Visible from keys alone | Extra rows caught by tags | Total |
| --- | ---: | ---: | ---: |
| Reverse input before stable sort | 0 | 380 | 380 |
| Keep the last item of each run | 0 | 286 | 286 |
| Reverse the retained items | 201 | 159 | 360 |

The output columns give length, input code, sort, unstable sort, dedup
and retain. The code of a short row gives successive keys in base three,
least significant first. The row with length 2 and code 0 exposes all
three changes. The unstable sort also reordered ties on 21 inputs here.
Only the key sequence and exact permutation matter for that operation.
The count of reordered ties is deliberately left free.

The [vec regression](../next/vecs/edges.lyr) uses the tens digit
as the key. The [first-in-run rule](../../lyren/std/next/vec.md)
requires 10, 20, 12 for 10, 11, 20, 21, 12, 13. Reversing the vec
before and after dedup instead gives 11, 21, 13. Before adding this row
the same mutation left both the edges and walks transcripts unchanged.

## [4072](https://github.com/ubugeeei-prod/lyren/issues/4072) · Window validation

[window.lyr](window.lyr) emits a five-block graph and the proposed replacement
of `x + 3 < n` by 1. Remove each required true edge in turn and search for a
path to the use. In G both tests dominate. M branches on a flag instead of
`3 < n`. In J the flag can bypass that test and join the other path.
Separately, over all byte pairs, `x < n - 3` admits 759 counterexamples to
the replacement without the guard and zero with it.

The actual 32-bit `ranges` output must match the proposed graph in G and
the input in M and J byte for byte. Verify all nine modules. Compare eight
executions per graph, including wrap boundaries. At `x = n = 0` and flag 1, both bad
proposals change 0 to 1. An inconclusive run stops the experiment.
The byte sweep alone cannot establish a theorem for 32 bits.
[Suite 52](../compiler/coda/graph/README.md#passes) uses the same generator
in CI and checks the expected results of all eight runs in both wire formats.

## [4073](https://github.com/ubugeeei-prod/lyren/issues/4073) · Mutation of library laws

Run the short experiments with `-- 4073`. For each law take the
prefix of [numbers.lyr](../../lyren/std/proof/numbers.lyr) through its proof. Check
the original, change one part of the declaration and check the new type
alone before replaying the unchanged proof. This excludes later callers.
Of 14 changes, three partial applications fail as types (E37). Seven
of the 11 well-formed statements pass with the original proof.

[law_witnesses.lyr](law_witnesses.lyr) compares the outputs each statement
allows, including answers the implementation never gives. Each predicate
models a declaration by hand. Search 0 through 8 for each input and proposed
output, starting divisors at 1. Test each division bound in isolation,
without the division equation. The evaluator and native executable must
agree on the first difference in either direction and every newly allowed
answer.

| Original law | Weaker statement accepted by the proof | Newly allowed answer |
| --- | --- | --- |
| `minus_law` | Require `d + y = x` only if `y < x` | `x = y = 0, d = 1` |
| `remainder_below` | `r ≤ k` | `n = 0, k = 1, r = 1` |
| `remainder_below` | `r < k + quotient n 8` | `n = 8, k = 1, r = 1` |
| `quotient_most` | `k * q ≤ n + k` | `n = 0, k = 1, q = 1` |

The third row stays unresolved for `n` from 0 to 7. Extending the range
by one exposes the difference. For the three equivalent changes the
dependent checker proves both directions of `r < k` versus `r + 1 ≤ k`
and `a ≤ b` versus `a < b + 1`. The latter covers the subtraction premise
and the quotient bound. A bounded search alone cannot prove equivalence.

The proof fails on all three stronger statements. Widening the subtraction
premise to `y ≤ x + 1` fails at the use of the premise (E37). Requiring
`r + 1 < k` or `k * q < n` fails at the result (E38). Rejection alone
does not establish strength. Dropping the factor `k` also fails (E38),
yet `q ≤ n` admits `n = 1, k = 2, q = 1`. A separate proof checks
`q ≤ k * q ≤ n` using `1 ≤ k` and the original bound.

[The runner](run/witnesses.lyr) retains a newly allowed answer only when
both the changed type and the unchanged proof pass. It compares
`.work/experiments/law_cases.txt` with [the saved cases](reports/law_cases.txt)
byte for byte. Each row gives the law, change, two inputs and proposed
output. In table order the four changes contribute 72, 72, 8 and 71 rows.
The eight cases for the third change also occur under the second, leaving
215 distinct observations across 223 rows. Keeping both tags lets us
replay each change separately.

## [4074](https://github.com/ubugeeei-prod/lyren/issues/4074) · Timing of corrective feedback

[phases.lyr](phases.lyr) tests involutions on all eight bit triples against
an independent reversal table. Each of four proposals gets eight checks
and eight replays. Store the output and both verdicts before responding.
Each witness line gives candidate, input and observed output. A failure
of involution or a replay mismatch stops the run.

The discovery stream is identity (0), swap the first two bits (1), swap
the last two (2). Correction spends a slot trying the outer swap (3).
Immediate feedback produces 0313 and ten distinct witnesses. Deferring
correction to the last slot produces 0123 and sixteen, including the
same ten. Both finish with zero misses. The difference comes from
spending fewer slots repeating a known repair. This scheduling example
says nothing about the success rate of a learned repair strategy.

Run `-- 4073 4074` to compare discovery with replay. Running `-- 4074`
alone reads the same saved cases. Before testing repairs, check each row
independently by solving for the extra outputs. For example, the relaxed
quotient bound admits exactly one extra integer, `floor(n / k) + 1`,
when that integer fits the search range.

Changing `r ≤ k` to `r < k + quotient n 8` rejects the first bad answer,
`n = 0, k = 1, r = 1`. Replaying all 72 cases for the inclusive bound
finds eight that still pass, one per divisor at `n = 8`. The three
equivalent successor formulations reject all 223 saved answers.

## [4075](https://github.com/ubugeeei-prod/lyren/issues/4075) · Reuse a checked rotation

[rotation.lyr](rotation.lyr) proves the one-place rotation of a triple.
[The search](run/rotations.lyr) extends that proof through two, three,
four and five turns. The goal at each stage is the permutation given
by the turn count modulo three. Try one turn too few, get E38, then
retry with all the turns. Each proof uses the preceding lemma with
the arguments shifted by one place.

Both strategies have a budget of 19 dependent checker calls and make
four retries. After a failure, restarting rebuilds the successful
choices from the seed, checking each prefix again. Resuming keeps
the checked source. This saves 1 + 2 + 3 + 4 calls, taking 9 instead
of 19. The runner compares the final files byte for byte. Each call
still checks a whole file, including the prefix. The experiment
measures calls, without caching kernel state or measuring elapsed time.

[turns.lyr](turns.lyr) emits the same composition in both dialects.
[split.lyr](split.lyr) compares each executable and `vec.rotate 2`
independently against [chapter 46](../../lyren/.x/spec/46-library-laws.md#items-in-place).
On the eight bit triples and (2, 5, 7), one and four turns each miss
seven cases. Two and five turns each match all nine. The library
always receives the split index 2, never an out-of-range index 5.
The evaluator and native run agree. The proof
covers the pure triple model, with execution tests for the correspondence
between the two dialects and the library.

## [4076](https://github.com/ubugeeei-prod/lyren/issues/4076) · Costs of a sum of facts

[facts.lyr](facts.lyr) encodes a rule 2 sum of n assumptions `xᵢ ≤ 1`
with unit weights. Both replays accept 13, 14 and 16 distinct inputs.
For the [documented boundary](../../tono/kernel.md#what-the-kernel-lacks)
`history` builds the adapter from 17dec0c9f with today's C0, translating
only the visibility keyword. That adapter checks 13 and exhausts capacity
(E39) at 14 and 16. The current adapter checks all three. A shallow
checkout lacks that commit.
With one node cited 16 times both adapters check the sum. Lowering the
bound to 15 fails both replays (51) and reconstruction (E37).

[terms.lyr](terms.lyr) compares three dependent proofs of
`n * x ≤ k` given `x ≤ 1`. The first adds h repeatedly. The second
passes each partial proof once to a checked doubling lemma. The third
uses [reflection](reflect.lyr) for just the scalar test `n ≤ k`.
Make the library's comparison transparent, compute the evidence type,
then eliminate the comparison to prove soundness and add the scaled
premise. Every lemma and the final application go through the kernel.
No native evaluation or replay verdict supplies evidence.

| Method | n = 8 | n = 16 | n = 32 | k = n / k = n − 1 |
| --- | --- | --- | --- | --- |
| Explicit | 29 / 89 | 61 / 123 | 125 / 187 | K / E38 |
| Double | 40 / 188 | 53 / 203 | 67 / 217 | K / E38 |
| Reflect | 20 / 2030 | 22 / 2034 | 22 / 2034 | K / E37 at 8, E39 / E39 above |

Sizes are UTF-8 bytes of the proof body / complete source, including
helpers and comments in the second number. The [wide checker](../../lyren/compiler/dependent/README.md)
has room for up to 191,557 records and 200 nested levels. E39 leaves
the claim undecided. A shorter body need not save space during conversion.
These are source sizes, not measurements of peak arena usage.

### When sharing changes the verdict

Run `sharing`. The
runner builds two temporary copies of the adapter. Both print the number
of source bytes written, including the prelude. One also uses
[weights.lyr](weights.lyr) to combine consecutive references to the same
rule 2 premise by adding their weights. Stop a group before unsigned
overflow. The original adapter checks the boundary cases again without
the counter. No change to the kernel or either replay is required.

Start with x ≤ 1. At depth d, prove 2ᵈx ≤ 2ᵈ by citing the previous step
twice. Each row below uses the same certificate in both builds.
Only 00 from the two replays together with K from the kernel counts.

| Depth | Replays | Original bytes and result | Grouped bytes and result |
| --- | --- | --- | --- |
| 6 | 00 | 3649 K | 1364 K |
| 7 | 00 | 6165 fuel | 1400 K |
| 9 | 00 | 21249 fuel | 1468 K |
| 10 | 00 | 24000 U8 | 1506 K |
| 11 | 00 | 24000 U8 | 1542 K |
| 12 | 01 | 24000 U8 | 1578 K |
| 13 | 01 | 24000 U8 | 1614 fuel |

Fuel means the process spent its 20 billion steps. U8 here means the
adapter filled its source buffer. At depth 12, the
[second replay](../../lyren/audit/nodes.lyr) would need 8191 visits
to traverse the expanded tree. It refuses at
visit 4096. Grouping during printing leaves this traversal unchanged.
At every depth from 1 to 13, lowering the bound by one or changing the
first weight from 1 to 2 fails both replays and the grouped kernel check.
The overflowing pair and 16 distinct facts produce unchanged output.

For this family the producer can instead cite the initial fact once with
weight 2ᵈ. At depth 12 this takes 1221 bytes and passes both replays
and the kernel. All 31 powers from 2 to 2³¹ check, and all 31 lowered
bounds fail. For depths 1 to 13 the runner compares the session through
the goal byte for byte before checking the alternative certificates.

Across 146 existing [solver scenarios](../solver/README.md), all 88
phase B adapter results had identical sizes and verdicts in both builds.
Prefer a direct weight when generating this family. The corpus gives no
reason yet to add grouping to the production printer.

## [4077](https://github.com/ubugeeei-prod/lyren/issues/4077) · Reuse under changes of contract

[reuse.lyr](reuse.lyr) compares six guarantees for total functions from
{0, 1, 2} to itself. In matrix order they are identity, identity after
adding one to both sides, output at most input, output at least input,
identity on {0, 1} only and no restriction. A plus means the old row
implies the new column. The first two are equivalent. The two bounds
are incomparable. Restricting the domain preserves identity, while
extending it requires a fresh check.

Run the short experiments with `-- 4077`. Try all 32 withdrawals from
the [two proof routes](../../lyren/.x/runner/artifacts/withdrawals.lyr).
The incremental check intersects the observations that the surviving proofs
allow and checks inclusion in the target. A fresh check rebuilds both
dependency lists and searches the 27 functions for one that meets the
surviving guarantees and violates the target. At least one proof must
survive. Subject and observation mismatches miss even for the weakest
target. An unknown trace stays unresolved.

First give both routes the same guarantee. Twenty of 36 implications hold
and five masks per implication keep a route, for 100 reuses in 1,152
decisions. Then choose the arithmetic guarantee, kernel guarantee and
target independently. Both checks agree on all 6 × 6 × 6 × 32 decisions.

| Surviving proofs | Masks | Reuses per mask |
| --- | ---: | ---: |
| Both | 1 | 172 |
| Arithmetic alone | 1 | 120 |
| Kernel alone | 3 | 120 |
| Neither | 27 | 0 |

Of the 652 valid reuses, 10 require both proofs. For example, `y ≤ x` and
`x ≤ y` together imply identity. Withdraw the kernel proof of `x ≤ y` and
the constant zero function refutes identity at `x = 1`. Keeping the initial
guarantee while either route survives would allow 172 × 5 = 860 reuses,
including 208 without sufficient evidence. Losing translation or operand
evidence invalidates both routes. These counts describe only this finite
model. The production cache is unchanged.

[Suite 59](../compiler/models/README.md) runs the same [implication and
witness checks](contracts.lyr) with the [cache model](../../lyren/.x/tests/models.md#cache-model).
Run the [native replay](../compiler/native/README.md#run-chosen-suites)
with `--only "59" 1` on Linux x86-64. The [listing](../compiler/models/artifacts.txt)
records six leases in 64 queries. Dropping the second arithmetic check
from the key wrongly preserves the arithmetic proof at masks 4 and 12.
At mask 4 the kernel proof still survives, so counting only masks with
at least one lease would hide that error.

## [4078](https://github.com/ubugeeei-prod/lyren/issues/4078) · What a certificate proves

After `./x boot`, run the short experiments with `-- 4078`. The runner checks
the lemmas and changes one premise or conclusion at a time. It also sends
[handwritten frames](facts.lyr) to [Tono](../../tono/README.md#certificates),
the [second replay](../../lyren/audit/) and the [kernel adapter](../../tono/kernel.md).
In [the report](reports/4078.txt) the two digits give the replay verdicts
in that order, with 0 for acceptance. The last column gives the result of
checking the reconstructed proof against the goal.

### Assumptions and weighted sums

[rules.lyr](rules.lyr) models a context by two natural-valued functions
of the stable key. Rule 1 transports a proof between equal keys.
For rule 2, `combine` adds two inequalities with arbitrary natural weights,
including zero. From `x ≤ u` and `y ≤ v`, `surplus` proves `a*x + b*y ≤ t`
when `a ≤ m`, `b ≤ n` and `m*u + n*v ≤ t`. These conditions account for
the coefficients of x, y and the constant left after subtracting the
premise rows with weights m and n.

In `Wnkw` the facts are `x ≤ 1` and `y ≤ 1`, the weights are 2 and w,
and the goal is `2*x + n*y ≤ k`.

| Case | Proposed step | Replays | Kernel |
| --- | --- | --- | --- |
| A12 | Cite key 1 for its fact 1 ≤ 2 | 00 | K |
| A22 | Cite the same fact under key 2 | 41 | E32 |
| A13 | Cite key 1 for 1 ≤ 3 | 41 | K |
| W131 | Conclude 2x + y ≤ 3 | 00 | K |
| W020 | Give y weight zero and conclude 2x + 0y ≤ 2 | 00 | K |
| W121 | Lower the first sum's bound to 2 | 51 | E37 |
| W130 | Use zero for y but keep the first sum as goal | 51 | E37 |
| W031, W141 | Leave y or 1 respectively in the difference | 00 | K |
| W241 | Leave 1 − y in the difference | 51 | E37 |
| W242 | Keep the goal and raise the weight of y to 2 | 00 | K |

A13 fails the exact citation check. The kernel can still derive the
weaker bound from the actual fact by [counting](../../lyren/.x/spec/12-kernel.md#proofs-of-orders).
In W241 a positive constant cannot compensate for a negative coefficient.

### When two comparisons cover the naturals

`Cwkm` uses [rule 13](../../tono/bounds.md#rule-13) with no premises to
claim `x < m` or `k ≤ w*x`. The sum of the two rows plus one is
`(m − k) + (w − 1)*x`. This step requires `k ≤ m` and `1 ≤ w`.

[coverage.lyr](coverage.lyr) uses `compare` from
[numbers.lyr](../../lyren/std/proof/numbers.lyr) to prove that the claim
holds for every natural x **exactly when** `k ≤ w*m`. Taking `x = m` proves
necessity. Conversely, if the first arm fails, multiply `m ≤ x` by w
and use the bound. For `w = 1` this recovers the
[original coverage test](../compiler/audit/README.md).

For example, C232 claims `x < 2` or `3 ≤ 2*x`. Both replays refuse the
step and the reconstructed proof fails. The separate proof `beyond`
succeeds since `3 ≤ 4`. Raising 3 to 4 still works. Raising it to 5
leaves a gap at 2.

Batch B sends all 512 triples from 0 through 7 to both replays.
[The runner](run/replays.lyr) checks each pair of verdicts against the
two coefficient conditions before counting. Both accept 252 steps and
refuse 260 with `51`. Of those refused, 114 claims hold by the lemma and
146 fail at `x = m`. For each refusal the runner writes a declaration in
`decisions.lyr`. A proof applies `sufficient` to the closed inequality.
A refutation applies `necessary` to a hypothetical proof to derive
`1 ≤ 0`. The dependent checker accepts all 260 together. Changing the
proof for C242 to C252 fails E37. Changing the refutation for C252 to
C242 fails E38.

Only the individual examples go to the adapter. The generated proofs
use the comparison lemma separately and leave both replays unchanged.
The lemmas cover these natural comparisons. Parser correctness, scope
handling and completeness for arbitrary certificates remain open.
