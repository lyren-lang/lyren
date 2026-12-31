# Two replays of a proof

`lyr check` takes a proof of [Tono](../../../tono/README.md) only if a
[second replay](../../../lyren/audit/README.md) confirms it. Suite 73 checks that these
two guard each other. It makes one mistake at a time in the source of one of them,
builds [the pair](../../../lyren/audit/tests/pair.lyr) again and asks it about each
[session](sessions.lyr).

- No mistake may bring both replays to take a wrong proof. The suite calls that a `HOLE`.
- Somebody has to notice each mistake, or its line starts with `UNNOTICED`.

```
a product overwrites the factor of the sum around it: Tono takes 3 alone, ...
```

| Mistakes in | Number | Who notices |
| --- | --- | --- |
| What the search of Tono and the first replay share | 14 | The second replay refuses a proof that Tono takes. |
| The first replay alone | 12 | The same |
| The search alone | 3 | The search replays what it finds, so a proof is lost and nothing wrong is taken. |
| The second replay | 16 | Tono refuses a proof that the second replay takes. |

[faults.lyr](faults.lyr) lists them. The first one is the mistake of 25 December 2026.

For [rule 13](../../../tono/bounds.md#rule-13) the version 10 sessions
ask for `x < m or k <= a*x` on naturals. The first comparison gives
`E = m - x - 1` and the second gives `F = a*x - k`. The certificate
supplies `q`. Both coefficients of

```
F + q*(E + 1) = (a - q)*x + (q*m - k)
```

must be nonnegative. For `m = a = 2` and `k = 4`, only weight two works.
One makes the constant negative and three makes the slope negative.
Raising `k` to five makes the claim false at two. The faulty replay
that adds one too much to the constant accepts it. The
[512 search cases](../../experiments/README.md#searching-the-original-goal)
exercise the same boundary with the weight chosen by Tono.

Two other mistakes change the weight. Reading an explicit zero as the
default one accepts `x < 2 or 2 <= x` even though `F` alone has constant
`-2`. At the largest weight `M = 4294967295`, take `m = k = M` and
`a = M - 1`. The constant needs two words and the slope is `-1`.
Dropping the high bit of the weight makes both coefficients positive.
In both examples the claim is true but the supplied certificate fails.

Before introducing mistakes, the suite gives the unmodified pair another
320 certificates from [bounded.lyr](bounded.lyr). Command 12 replays each
one directly. The expected answer follows from the rule and the constants
`k` and `m`, each ranging from 0 through 7.

| Rule | When the certificate is valid | Refusal by the pair |
| --- | --- | --- |
| 1 | The assumption and its citation have the same identity, `k = m` | `41` |
| 2 and 11 separately | The constant comparison holds, `k <= m` | `51` |
| 13 | `x < m` or `k <= x` covers every natural, `k <= m` | `51` |
| 9 with 12 | Both arms may cite the same hypothesis, `k = m` | `81` |

Two schemas accept 8 pairs each and three accept 36 each, giving 124
acceptances and 196 refusals. A wrong refusal code or an unknown answer
fails the run. The suite keeps the last batch in `bounded-frames` and
`bounded-answers`. This checks [#3990](https://github.com/lyren-lang/lyren/issues/3990)
for these five schemas. Completeness for arbitrary proofs remains open.

At last the suite builds the [settling filter](../../../lyren/elaborate/README.md) of
`lyr check` as it is and once more with a Tono that reads `<` as `<=`. A program whose
guard allows one element too many has to be rejected by the one and has to get
`internal proof` from the other one. A program with a right guard is accepted by both.

Then [kernel.lyr](kernel.lyr) runs the settling filter with request `P` on twelve
next-dialect programs covering unsigned-word indexing, multiplicative grid bounds,
division, shifts, narrowing conversions, signed-as-natural differences, disjunction
case splits, erased proof claims, refinements, 64-bit loops, standalone lemmas and the
source trimmer.
Every confirmed frame goes through the dependent kernel adapter (`adapter`
from [suite 33](../solver/README.md)), which must accept every frame (`K`). A tampered
copy of a captured prover frame that tightens its goal constant without changing the
certificate must be rejected by the kernel.

## From a source input to a proof frame

Both replays [read the same translation](../../../lyren/audit/README.md#what-it-cannot-see).
[translation.lyr](translation.lyr) checks five more programs for
[#4070](https://github.com/lyren-lang/lyren/issues/4070), following the distinction
between reformulation and proof checking in [LeanCSP](https://arxiv.org/abs/2607.28459).
It takes the same frames that passed kernel replay. A missing or extra frame fails
the test. Without calling the prover, it evaluates the natural terms, assumptions
and goal on all 256 byte values or all 65,536 pairs of bytes.

| Program | What the suite checks |
| --- | --- |
| `reads` | The exact sum is below four in the first arm. The wrapped index is below four in the second. |
| `signed_read` | The signed input is nonnegative and below four. |
| `narrow` | The input and its successor fit in 16 bits. The successor fits in eight. |
| `pack` | The divisor is positive and the shift count is below eight. |
| [paired](../../experiments/paired.lyr) | Both uses of the exact sum as an index are below four. [Suite 75](../coda/next/README.md) distinguishes the bases. |

Every input reaching a check must satisfy all its premises. Extra inputs may
satisfy them too. For instance, the last frame of `reads` has a variable for
the result of the addition. Inputs 0, 1 and 2 would give small results too,
but took the first arm. Only 255 reaches the second read, at index zero.
The test also compares the goal alone with the expected arithmetic comparison
on all inputs, even those outside the guard. In both `reads` and `paired`,
the [visible guard](../../../lyren/prove/facts.lyr) `i < 3` establishes
that `i + 1` fits a byte. Each array access under this guard still needs
its own proof about the exact sum.

Three controls attach valid proofs to the wrong array checks. For `xs[i + 1]` under
`i < 4`, a premise of `i < 3` loses input 3 and a bound of 256 admits index 4.
Reusing the first arm's proof in the second loses input 255. A fourth
control wraps the sum in the first goal. At 255 this gives `0 < 4`
where the exact comparison is `256 < 4`.

In `pack`, the guard `s < d && d < 9` admits 36 pairs for `(div 255 d) >> s`.
The division frame declares `d` then `s`. The shift frame declares `s` then `d`.
The [source calculation](framing/inputs.lyr) supplies one or two inputs in
each frame's order. The evaluator consumes one per variable and rejects
missing or extra variables. Three more controls use these same proofs. At `d = 1, s = 0`,
using `s` as the divisor changes the goal and swapping the shift bindings
excludes a reachable input. Allowing a shift by eight changes the goal at
`d = 0, s = 8`, outside the guard. The test checks the preconditions without
executing the division or shift. It gives no general proof about the
[prover](../../../lyren/prove/README.md#machine-numbers-and-exact-ones).

Run the [native replay](../native/README.md#run-chosen-suites) with
`--only "73" 4`. Look for `9 goals on 256 inputs, 2 on 65536 pairs, 7 controls caught`.

## Add a mistake

Write a row with a name, the file, a text that stands there exactly once and what
replaces it. If a source changes, the suite says which text is gone. If the line of a
new mistake says `UNNOTICED`, the table has no session that shows it. Add one: its words
are those of a [frame](../../../tono/README.md#session-wire-format), with a search or a
replay at its end. A session that a false goal or a wrong certificate ends must not have
the answer `00`.
