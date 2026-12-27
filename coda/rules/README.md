# Proofs of rules

[Coda](../README.md) · [Rule](../optimizations/rule.md) · [Passes](../graph/README.md#optimize-a-module)

A pass may replace an operation only by one with the same result for every input. The
[suite](../../tests/compiler/coda/graph/README.md#passes) runs each rule on all words of 8
bits. Here the rules on values have a proof for words of `w` bits, for every `w`, so also
for 32 and 64, but some are still [open](#not-yet). The
[dependent checker](../../lyren/compiler/dependent/README.md) reads the proofs, and its
kernel accepts them. No build runs these files, and no pass reads them.

A proof is about the numbers that [words.lyr](words.lyr) gives to an operation. That
these are the ones of [Wire v1](../graph/README.md#instructions) is for a reader to
compare, against [number.lyr](../graph/number.lyr) for example. Whether a pass finds the
operands and asks for every condition is the work of its tests.

## Check them

The laws of [machine words](../../lyren/std/proof/README.md#laws-of-machine-words) come
first, then words.lyr, one file of rules and what uses them:

```sh
cat lyren/std/proof/{numbers,words,bits,signed}.lyr coda/rules/words.lyr \
  coda/rules/halves.lyr > unit.lyr
lyr check --dependent unit.lyr
```

[Suite 66](../../tests/compiler/requests/README.md) checks all of them and
[wrong rewrites](../../tests/dependent/rules/), which it must refuse.

## What a word is

A word `x` of `w` bits is a natural number with `x < two w`. `lt_u` gives 1 or 0. A
shift takes its count modulo the width. A division has the condition that the divisor is
not zero, since the program stops there otherwise.

| Operation | Here |
| --- | --- |
| `add`, `sub`, `mul`, `wrap`, `extend_u` | `add w`, `sub w`, `mul w`, `wrap w`, nothing |
| `and`, `or`, `xor` | `both w`, `any w`, `one w` |
| `shl`, `shr_u` | `shl w x n`, `shr_u x w n` |
| `div_u`, `rem_u`, `lt_u` | `quotient`, `remainder`, `lt_u` |
| `div_s`, `rem_s` | `div_s`, `rem_s` of [remainders.lyr](remainders.lyr) |

## Proved

| Rule | In | Theorem |
| --- | --- | --- |
| `x + 0`, `x - 0`, `x * 0`, `x and 0`, `x or 0`, `x xor 0`, `0 / k`, `0 shl n`, `0 shr_u n`, `x < 0` | [fold](../graph/fold.lyr) | `add_zero` to `below_zero` |
| `x * 1`, `x / 1`, `x rem 1`, and `and` and `or` with all bits | fold | `mul_one`, `div_one`, `rem_one`, `and_ones`, `or_ones` |
| A shift by a multiple of the width | fold | `shl_around`, `shr_around` |
| `x - x`, `x xor x`, `x and x`, `x or x`, `x < x` | fold | `sub_itself` to `below_itself` |
| `(x + y) - y` and `(x - y) + y`, also if the first one wraps | fold | `sum_undone`, `gap_undone` |
| `x + n < k` in the wider type | [shorter](../graph/shorter.md) | `test_moved`, if `n ≤ k` |
| `x / n < k` | shorter | `test_scaled` |
| `x + y - (x and y)` and `x + y - (x and y) * 2` | shorter | `or_of_sum`, `xor_of_sum` |
| `x * (1 shl n)`, `x / (1 shl n)` | shorter | `mul_by_power`, `div_by_power` |
| `(x + c) * k + d` | shorter | `spread_sum` |
| The halves of a word, together and apart | [halves of a word](../graph/shorter.md#halves-of-a-word) | `halves_give`, `lower_of_halves`, `upper_of_halves`, `wrap_short`, `shift_drops` |
| A shift of a word on its halves | the last two rows there | `right_of_halves`, `left_of_halves` |
| `x - (x / y) * y` for a remainder | [quotient and remainder](../graph/reduction.md#quotient-and-remainder) | `rem_u_left`, and `rem_s_left` with a sign, also for the least number by -1 |
| `x rem 2^k` as a mask | [x86-64](../arch/x64/forms.lyr) | `rem_by_power` |
| The triangular sum | [triangular sum](../graph/reduction.md#triangular-sum) | `sum_closes`, for every count that a word holds |
| A division by a literal as a product | [x86-64](../arch/x64/README.md#registers) | `brief_factor`, and `long_factor` if the factor has one more bit than a word |

`right_by` and `left_by` in [halves.lyr](halves.lyr) take a shift below the width to a
quotient or a product, so the two rows about shifts of halves cover both forms. In
[sums.lyr](sums.lyr) a word has at least two bits, since the count 1 is 0 modulo 1.

## Not yet

- Rules with `shr_s`, and those of [ranges](../graph/bounds.md) (S7, S12).
- The [four bytes per turn](../graph/reduction.md#four-bytes-per-turn), which need a
  memory.
- Rules on control flow and checks (C, K). They need a meaning for a
  [graph of blocks](../graph/README.md) in the checker.
- A link from a theorem to the lines of the pass. Whoever changes a condition of a rule
  has to change its theorem too.

## Add a rule

State it with `w` as an input, not for 32 bits. [bits.lyr](../../lyren/std/proof/README.md#laws-of-bits)
has the laws for `and`, `or` and `xor`. If operations wrap on the way, let both sides
stand for one number and end with
[`one_word`](../../lyren/std/proof/README.md#laws-of-signed-numbers), as `spread_sum`
does. Then leave out a condition or change a number in a copy, put that into
tests/dependent/rules and see that the checker refuses it.
