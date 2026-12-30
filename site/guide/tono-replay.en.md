# Tono proof replay

A proof of `i < n` depends on what we knew about `i` and `n`. Replay checks each step of a saved proof against the question we are asking now.

## Keep the question with the certificate {#session}

Take the natural number example from [Tono solver](/learn/tono/). In the [sample session](https://github.com/lyren-lang/lyren/blob/main/tono/README.md#calling-tono-from-a-checker) the client declares `i` first and `n` second, gives the fact `i + 1 < n` identity 7 and asks for term 5, `i < n`.

After a successful solve, read the length and copy that many certificate words from the payload. Start a fresh session with the same signature, version, declarations, facts and goal term. Replace the solve command with the replay command. Here `L` stands for the number of certificate words.

```text
11 5 14 4096 0
12 5 L ...certificate words...
```

These lines are alternatives. The [session reader](https://github.com/lyren-lang/lyren/blob/main/tono/session.lyr) expects a goal and a length after 12. Passing the cost as the length would cut the proof short in this example. Look for the replay record `12 0` inside the response. The initial word of the whole response counts its words.

## Check two nodes on paper {#nodes}

The [certificate format](https://github.com/lyren-lang/lyren/blob/main/tono/README.md#certificates) starts with a format version, signature identifier, signature version and node count. Read the two nodes of this proof in order. Here is their meaning in ordinary notation.

```text
0   rule 1   fact 7             i + 1 < n
1   rule 2   node 0, weight 1   i < n
```

Rule 1 looks up identity 7 in scope and checks the proposition word for word. Rule 2 compares arithmetic rows. For naturals, `x < y` means that `y - x - 1` is nonnegative. Write the premise and the goal this way, using signed coefficients on paper.

```text
premise   n - i - 2
goal      n - i - 1
residue   (n - i - 1) - 1 * (n - i - 2) = 1
```

The [linear rule](https://github.com/lyren-lang/lyren/blob/main/tono/problem/bounds.lyr) subtracts the weighted premises from the goal. Here the variables cancel and the residue is positive. Whenever the premise row is nonnegative, the goal row is too. Reversing the inference would leave minus one.

## Change one thing at a time {#refusals}

The [scenario client](https://github.com/lyren-lang/lyren/blob/main/tests/solver/phases.lyr) can keep the certificate and change the session, or keep the session and edit a node. Compare the resulting lines in the [report](https://github.com/lyren-lang/lyren/blob/main/tests/solver/report.txt).

```text
wrong_goal invalid 6 pass
escaped invalid 4 pass
cycle invalid 2 pass
forged invalid 3 pass
```

In `wrong_goal` both nodes still check, but the client now asks for `n < i`. The [final comparison](https://github.com/lyren-lang/lyren/blob/main/tono/replay/replay.lyr) rejects the mismatch with verdict 6. In `escaped` the client has popped the scope containing the fact. Replay stops at the assumption with verdict 4.

Point node 1 at itself and verdict 2 tells you a premise was not earlier. Replace its rule by an unknown number and you get 3. These numbers are refusal reasons. Each refusal passes its test. Replay never launches another search to repair a bad proof.

## Try replay with search disabled {#try}

From the repository root, inspect the inputs and expected results side by side using these two commands in Bash. No binaries are needed.

```text
sed -n '11,15p' tests/elaboration/solver.jsonl
sed -n '11,15p' tests/solver/report.txt
```

The first row is `explicit checked 0 pass`. Phase A obtains a certificate. In phase B the client requests a solve with both the rule mask and the budget set to zero, then supplies the saved certificate for replay. The [test judge](https://github.com/lyren-lang/lyren/blob/main/tests/solver/judge.lyr) requires search to stay unknown and replay to succeed. Zero here is the replay verdict.

To run the scenarios with an existing `.work/client` and `.work/solver`, use the [second client's commands](https://github.com/lyren-lang/lyren/blob/main/tests/solver/README.md#phases). Keep the binary outputs of A and B in that order for phase R. The [native suite](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/solver/README.md) also appends `adjacent.jsonl` to the input for every phase. Include it when comparing the entire report.

## Follow a proof through two cases {#cases}

Find `join` in [adjacent.jsonl](https://github.com/lyren-lang/lyren/blob/main/tests/solver/adjacent.jsonl). We know `m <= a or m <= b`, `a < n` and `b < n`. We want `m < n`.

On the left, temporarily assume `m <= a` and combine it with `a < n`. On the right, assume `m <= b` and use `b < n`. Rule 9 introduces each temporary hypothesis. Rule 12 takes the disjunction and the two proofs of the same goal. It discharges the left hypothesis only in the left proof and the right hypothesis only in the right proof.

In `join_crossed` the client swaps the two proofs. Both still end in `m < n`, but each relies on the other side's hypothesis. The report says `join_crossed invalid 8 pass`. Checking only the last line would miss the open hypotheses.

## Know which checker answered {#limits}

Tono checks proofs before returning them. Replaying in a fresh session catches a changed context, but Tono's search and replay share arithmetic code. The [independent Lyren audit](https://github.com/lyren-lang/lyren/blob/main/lyren/audit/README.md) describes a past error that fooled both. Substitute zero for `x` in `2 < 2 * (x * (x + 3) + 1)`. Both sides become 2.

The [full dialect's prover](https://github.com/lyren-lang/lyren/blob/main/lyren/prove/search.lyr) also requires the independent audit to return `confirmed`. It uses its own numbers and term reader. Neither replay can tell whether the caller translated the original program correctly.

The [kernel adapter](https://github.com/lyren-lang/lyren/blob/main/tono/kernel.md) takes another route. It rebuilds a proof term and asks the dependent checker to check it against the goal. In the [kernel results](https://github.com/lyren-lang/lyren/blob/main/tests/solver/kernel.txt), `K` means acceptance and `U` marks a refusal before the kernel ran. The adapter can reconstruct natural bounds but lacks a term for integer sort 7.

## Exercise — remove one bound {#exercise}

Keep the disjunction and `a < n` in [the case proof](#cases), but remove `b < n`. Which branch loses its argument? Find a counterexample using just zero and one. Predict whether `join_gap` should read `open` or `invalid`.

## Solution — let the right side reach the end {#solution}

Set `a = 0` and `m = b = n = 1`. The left side of the disjunction fails, but the right side holds because `1 <= 1`. The remaining bound reads `0 < 1`. The goal reads `1 < 1` and fails.

The client asked for a new proof with fewer facts. It reports `join_gap open 40 pass`. In `join_crossed` the facts suffice and the client submitted a faulty derivation. That is why the latter result is `invalid`.
