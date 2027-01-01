# Invariants of a loop, by hand or by search

[The prover](README.md) · [Proofs as inputs](../elaborate/propositions.md)

A round of a loop knows only [the type of its state](README.md#steps). Flux
([arXiv 2207.04034](https://arxiv.org/abs/2207.04034)) infers what every round keeps.
This note asks whether Lyren should do that, for
[#8277](https://github.com/ubugeeei-prod/lyren/issues/8277).

The answer is no, for now. A program can already ask for the invariant as a proof input,
and the prover shows both the entry and the step. The statement may name
[the length of a slice](../elaborate/propositions.md#what-a-proposition-says), since
[#10340](https://github.com/ubugeeei-prod/lyren/issues/10340).

## What Flux does

It gives each loop an unknown predicate over the numbers in scope and looks for the
strongest conjunction of templates that the entry and every step keep. The templates have
no quantifier, so it finds `i ≤ n` and cannot find that a slice is sorted. Its benchmarks
need no written invariant, where Prusti needs 88 lines for 921 lines of code.

Flux trusts an SMT solver. Here an inferred invariant would only be a candidate: each
question goes to [Tono](../../tono/README.md), whose certificate is checked as any other.
So a bad search could miss an invariant and could not let a wrong one through.

## What is there to gain

The standard library and `.x/bench` have 1,955 functions that call themselves. 469 of
them hold an index, a `get` or a division. A check that is left at run time is rare: an
index that nobody proves is an error unless the row says `fail bounds`. So what
stays in a loop is the guard that somebody wrote to get the proof. A script read the
1,221 conditions of these guards, and Z3 answered whether the next round keeps each one:

| Guard conditions | Count |
| --- | --- |
| End the loop or may become false | 668 |
| Kept by every round | 171 |
| Speak of a value made inside of the round | 163 |
| No comparison of sums | 116 |
| Stand in a clause without a next round | 67 |
| The script could not read the next round | 36 |

An invariant can only replace one of the 171, and only if it holds at the entry too. By
reading the callers, that is so for **69**, 6 % of all. 67 are in the standard library and
2 in the benchmarks. 44 of the 69 name a length, as `limit ≤ slice.len buf` does. The
other 102 fail at some caller, need a fact about its caller, or choose between two
ways, as `n < i` does in `vec.kept`.

The script reads text and not the checked program, so the numbers show the size and are
no proof. Each of the 69 is one comparison that is always true.

## Five loops by hand

Each loop takes its invariant as erased inputs and has no guard for it. The programs are
in [tests/soundness/numbers](../../tests/soundness/numbers). Next to each stands one with
a wrong entry or step, and the checker refuses all five.

| Loop | Invariant |
| --- | --- |
| [Binary search](../../tests/soundness/numbers/loop_search_twin.lyr) | `lo ≤ hi`, `hi ≤ n` |
| [Is it rising](../../tests/soundness/numbers/loop_rising_twin.lyr), reads `xs[i - 1]` | `0 < i` |
| [Keep some items](../../tests/soundness/numbers/loop_kept_twin.lyr), writes `xs[n]` | `n ≤ i` |
| [A common end](../../tests/soundness/numbers/loop_suffix_twin.lyr) | `at ≤ a`, `at ≤ b`, `a ≤ n`, `b ≤ m` |
| [Write pairs of bytes](../../tests/soundness/numbers/loop_units_twin.lyr) | `2 ≤ limit`, `limit ≤ 8` |

No lemma is missing: every entry, every step and every index is proved, the
midpoint and the wrap of `i + 1` among them. `n` and `m` are the lengths of arrays, and
the last loop writes to an array of 8 bytes, since a statement could not name the length
of a slice when they were written. Now it can: `fill_u16_le` in
[utf16.lyr](../std/next/encoding/utf16.lyr) asks for `limit ≤ slice.len buf` once, and no
round tests it.

## What a search would cost

For two numbers or lengths `x` and `y` of a loop the templates were `x ≤ y` and `x < y`,
and `c ≤ x` for each constant `c` in its guards. The search starts with those that hold at
all calls from outside and drops what a step may break, until nothing changes.

| | Sum | Median | Largest |
| --- | --- | --- | --- |
| Templates of a loop | 7,671 | 15 | 105 |
| Questions | 9,237 | 16 | 144 |
| Passes over the steps | 377 | 1 | 4 |
| Templates that are left | 303 | 0 | 6 |

This is for the 421 loops with a call from outside in their own file. The script knew
nothing of the caller and read only the guards at the head of a clause. So it finds
`0 < i` and `n ≤ i` above and misses the binary search. Better facts let more
templates live and ask more. A question of this kind takes Tono
[0.2 to 0.6 ms](../../tono/goals.md), so all of them take some seconds. The cost is
no obstacle.

## Where it would belong

- **Not in the checker.** It would accept a loop because of who calls it. A new caller
  could then turn an index in another function into an error, and the message would speak
  of a template that nobody wrote. A proof input says the same in the signature.
- **In the optimizer, if at all.** There it only removes guards and changes no verdict.
  For 69 comparisons that pays too little. [#10110](https://github.com/ubugeeei-prod/lyren/issues/10110)
  plans to carry proofs into Coda, and a search can come behind it.
- **By hand first.** Proof inputs can name lengths, so the 44 guards that name one can
  move to the signature, as those of `fill_u16_le` did.
