# Proofs of rules

[Coda](../README.md) · [Rule](../optimizations/rule.md) · [Passes](../graph/README.md#optimize-a-module)

A pass may replace an operation only by one with the same result for every input. The
[suite](../../tests/compiler/coda/graph/README.md#passes) runs each rule on all words of 8
bits. Here the rules on values have a proof for words of `w` bits, for every `w`, so also
for 32 and 64, but some are still [open](#not-yet). The
[dependent checker](../../lyren/compiler/dependent/README.md) reads the proofs, and its
kernel accepts them. No build runs these files, and no pass reads them.

A proof is about the numbers that [words.lyr](words.lyr) gives to an operation. That
these are the ones of [Coda](../graph/README.md#instructions) is for a reader to
compare, against [number.lyr](../graph/number.lyr) for example. Whether a pass finds the
operands and asks for every condition is the work of its tests.

## Check them

The laws of [machine words](../../lyren/std/proof/README.md#laws-of-machine-words) come
first, then words.lyr, one file of rules and what uses them:

```sh
cat lyren/std/proof/{numbers,words,bits,signed}.lyr \
  coda/rules/{words,shifts,signed_shifts,signed_numbers}.lyr |
  sed 's/^ *//; /^\/\//d; s/ *\([(),|+*]\) */\1/g' > unit.lyr
lyr check --dependent unit.lyr
```

A source has room for 64 KiB, so `sed` takes out the comments and the spaces that keep no two
words apart. [fold.lyr](fold.lyr), [shorter.lyr](shorter.lyr), [division.lyr](division.lyr),
[remainders.lyr](remainders.lyr) and [sums.lyr](sums.lyr) need words.lyr alone. The others
need [shifts.lyr](shifts.lyr) behind it and then:

| File | Also needs |
| --- | --- |
| [halves.lyr](halves.lyr), [signed_shifts.lyr](signed_shifts.lyr) | Nothing |
| [half_shifts.lyr](half_shifts.lyr) | halves.lyr |
| [signed_numbers.lyr](signed_numbers.lyr), [signed_halves.lyr](signed_halves.lyr) | signed_shifts.lyr |
| [turned_sign.lyr](turned_sign.lyr) | [xor.lyr](../../lyren/std/proof/README.md#laws-of-bits) before words.lyr, and signed_shifts.lyr |
| [wide_shifts.lyr](wide_shifts.lyr) | xor.lyr in the place of signed.lyr, for which one source has no room, then signed_shifts.lyr and signed_halves.lyr |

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
| `shr_s`, `extend_s` | `shr_s w x n` for a word of `w + 1` bits, and `widen w s x` for `s` bits more |
| `div_u`, `rem_u`, `lt_u` | `quotient`, `remainder`, `lt_u` |
| `div_s`, `rem_s` | `div_s`, `rem_s` of [remainders.lyr](remainders.lyr) |

## Proved

| Rule | In | Theorem |
| --- | --- | --- |
| `x + 0`, `x - 0`, `x * 0`, `x and 0`, `x or 0`, `x xor 0`, `0 / k`, `0 shl n`, `0 shr_u n`, `x < 0` | [fold](../graph/fold.lyr) | `add_zero` to `below_zero` |
| `0 shr_s n` | fold | `shr_s_of_zero` |
| `x * 1`, `x / 1`, `x rem 1`, and `and` and `or` with all bits | fold | `mul_one`, `div_one`, `rem_one`, `and_ones`, `or_ones` |
| A shift by a multiple of the width | fold | `shl_around`, `shr_around`, `shr_s_around` |
| `x - x`, `x xor x`, `x and x`, `x or x`, `x < x` | fold | `sub_itself` to `below_itself` |
| `(x + y) - y` and `(x - y) + y`, also if the first one wraps | fold | `sum_undone`, `gap_undone` |
| `(p / 4) * 4` when the low two bits of p are zero | fold | `word_address` |
| `(p / k) * k` for a positive k dividing the unsigned word p | ranges | `aligned_address` |
| `(p shr_u a) shl b` for equal effective counts and zero bits shifted out | ranges | `aligned_shifts` |
| `(x * k) / k` for a positive k when the unsigned product fits | ranges | `scaled_index` |
| Quotient and remainder of `i * k + r` by k when r < k and the sum fits | ranges | `record_parts` |
| A low field joined to an aligned word with addition, OR or XOR | ranges | `low_field`, `field_of_or`, `field_of_xor` |
| The index above a low field when the product fits | ranges | `index_of_or`, `index_of_xor` |
| A mask keeping all of one input and none of the other | ranges | `separates`, `mask_of_sum`, `mask_of_or`, `mask_of_xor` |
| Low bits after wrapping, adding and scaling by a multiple of 2^t | [bit facts](../graph/bit_facts.lyr) | [`keep_low`, `low_sum`, `low_scale`](fold.lyr) |
| Low bits of a product with both factors variable | [product masks](../graph/bounds.md#bits-of-a-word) | [`low_product`](fold.lyr) |
| Low bits when both factors are affine in the same value | [affine products](../graph/bounds.md#products-of-affine-forms) | [`low_quadratic`](fold.lyr) |
| Low bits of the squares of an arithmetic progression | [squares](../graph/bounds.md#squares) | [`low_square`](fold.lyr) |
| `x + n < k` in the wider type | [shorter](../graph/shorter.md) | `test_moved`, if `n ≤ k` |
| `x / n < k` | shorter | `test_scaled` |
| `x + y - (x and y)` and `x + y - (x and y) * 2` | shorter | `or_of_sum`, `xor_of_sum` |
| `x * (1 shl n)`, `x / (1 shl n)` | shorter | `mul_by_power`, `div_by_power` |
| `(x + c) * k + d` | shorter | `spread_sum` |
| `s ± x*y ± x*z` | [common factors](../graph/shorter.md#common-factors-in-sums) | [`collect_added`, `collect_subtracted`, `collect_add_sub`, `collect_sub_add`](shorter.lyr) |
| `(m*x + p) - (k*x + q)` when `m - k` wraps to one | [regroup](../graph/shorter.md#recovering-a-base) | [`scaled_gap`, `recovered_base`](shorter.lyr) |
| The halves of a word, together and apart | [halves of a word](../graph/shorter.md#halves-of-a-word) | `halves_give`, `lower_of_halves`, `upper_of_halves`, `wrap_short`, `shift_drops` |
| A shift of a word on its halves | the last two rows there | `right_of_halves`, `left_of_halves` |
| `x shr_s n` on halves, without a branch | [words of 32 bits](../graph/halves.md#the-operations) | `right_signed`, with an equation for each line of [wide.lyr](../graph/wide.lyr) |
| `extend_s` as two halves | the same table | `widen_halves` |
| The range of `x shr_s n` | [bounds](../graph/bounds.lyr) | `shr_s_plain`, `shr_s_least` and `shr_s_most` for x without the sign, `shr_s_rises` and `shr_s_word` for x with it |
| `(x shl s) shr_s s` for a short number with a sign | [integers of Lyren](../../lyren/coda/README.md#supported-fragment) | `sign_extends` |
| `x shr_s n` from `shr_u`, `xor` and `sub` | [lanes of 64 bits](../arch/x64/README.md#floats-and-vectors) | `shr_s_by_shr_u` |
| `x - (x / y) * y` for a remainder | [quotient and remainder](../graph/reduction.md#quotient-and-remainder) | `rem_u_left`, and `rem_s_left` with a sign, also for the least number by -1 |
| `x rem 2^k` as a mask | [x86-64](../arch/x64/forms.lyr) | `rem_by_power` |
| The triangular sum | [triangular sum](../graph/reduction.md#triangular-sum) | `sum_closes`, for every count that a word holds |
| A division by a literal as a product | [x86-64](../arch/x64/README.md#registers) | `brief_factor`, and `long_factor` if the factor has one more bit than a word |

`right_by` and `left_by` in [shifts.lyr](shifts.lyr) take a shift below the width to a
quotient or a product, so the row about shifts of a word on its halves covers both forms. In
[sums.lyr](sums.lyr) a word has at least two bits, since the count 1 is 0 modulo 1.

[number.lyr](../graph/number.lyr) shifts a word with its sign set the other way round and
turns the result back, and so does `shr_s`. The proofs use that this is the quotient of a
longer word, with more [copies of the sign](signed_shifts.lyr) above x. `shr_s_floor` says
what the result means: the quotient of the signed number by `two n`, rounded down. A
division rounds to zero, so it is not such a shift for a number below zero.

## Instruction selection

[Ten AArch64 forms](aarch64.md) include the unsigned comparison with a negative
immediate. Its carry condition is `negative_carry` in [shorter.lyr](shorter.lyr).

## Not yet

- The [ranges](../graph/bounds.md) (S7, S12) of the operations other than `shr_s`.
- The other operations of [wide.lyr](../graph/wide.lyr) and those of
  [helpers.lyr](../graph/helpers.lyr).
- More rules on division. [Fourteen families of laws](https://arxiv.org/abs/2612.09449) for
  all four roundings are a list to compare with.
- The [four bytes per turn](../graph/reduction.md#four-bytes-per-turn), which need a
  memory.
- Rules on control flow and checks (C, K). They need a meaning for a
  [graph of blocks](../graph/README.md) in the checker.
- A link from a theorem to the lines of the pass. Whoever changes a condition of a rule
  has to change its theorem too. For AArch64 a [solver](../../.x/bench/selection/README.md)
  can check the words that come out.

## Add a rule

State it with `w` as an input, not for 32 bits. [bits.lyr](../../lyren/std/proof/README.md#laws-of-bits)
has the laws for `and`, `or` and `xor`. If operations wrap on the way, let both sides
stand for one number and end with
[`one_word`](../../lyren/std/proof/README.md#laws-of-signed-numbers), as `spread_sum`
does. Then leave out a condition or change a number in a copy, put that into
tests/dependent/rules and see that the checker refuses it.
