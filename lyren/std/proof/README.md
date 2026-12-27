# Proofs

Proofs that a program can pass on as values.

## Proofs about paths

[path.lyr](path.lyr) holds the first proofs for the
[dependent checker](../../compiler/dependent/paths.md). The package build
skips it. Each one is an ordinary function over `elim`, so the kernel has
no rule for it.

| Name | Input | Result |
| --- | --- | --- |
| `transport h x` | `h : a = b` between types, `x : a` | `b` |
| `symm h` | `h : x = y` | `y = x` |
| `trans h k` | `h : x = y`, `k : y = z` | `x = z` |
| `cong f h` | `h : x = y` | `f x = f y` |
| `start x` | a term `x` | `x = x`, the start of a chain |
| `to z k` | `k : y = z`, then `h : x = y` | `x = z`, one more stage |

`transport (cong f h) w` takes a value `w` of `f x` to `f y`, so a proof
about two numbers changes the type of a value that they index. The
[example](../../../tests/dependent/path/carry.lyr) reads a reply to one
version of a protocol as a reply to another. The fragment has no imports,
so put the library before the program:

```sh
cat lyren/std/proof/path.lyr tests/dependent/path/carry.lyr > unit.lyr
lyr check --dependent unit.lyr
```

Along `refl` each function reduces to its input. A path is used once and
stays at run time unless it reduces, so an `@ 0` path cannot be an input
of `transport` (E49). A bare `refl` gives no path type to an argument.
Name it first, as in `let same : bool = bool := refl`.

## Laws of numbers

[numbers.lyr](numbers.lyr) holds the laws of natural numbers that need induction. The
dependent checker [adds up orders](../../compiler/dependent/numbers.md) by itself.

| Name | What it gives |
| --- | --- |
| `compare x y` | `low` with `x ≤ y` or `high` with `y < x` |
| `otherwise x y no` | `x ≤ y`, if `no` turns `y < x` into `1 ≤ 0` |
| `same h k` | `x = y` from `x ≤ y` and `y ≤ x` |
| `at_most h`, `at_least h` | `x ≤ y` and `y ≤ x` from `x = y` |
| `minus x y`, `minus_law x y h` | A difference, and `minus x y + y = x` if `y ≤ x` |
| `quotient n k`, `remainder n k` | The two results of a division |
| `parts n k h` | `k * quotient n k + remainder n k = n` if `1 ≤ k` |
| `remainder_below n k h` | `remainder n k < k` if `1 ≤ k` |
| `quotient_most n k h`, `quotient_least n k h` | `k * quotient n k ≤ n` and `n < k * quotient n k + k` |
| `only_quotient`, `only_remainder` | There is no other quotient or remainder |
| `cuts n k q r` | A division of `n` by `k` found in any way, as a type that determines its four numbers |
| `cut n k h`, `quotient_is e`, `remainder_is e` | The division itself as such a value, and `quotient n k = q` and `remainder n k = r` from one |
| `cut_twice e f`, `cut_scaled e b some`, `cut_onto e y f` | A division by a product, one of both numbers times `b`, and one of a sum whose first number may drop turns |
| `back h`, `chained h k` | `y = x`, and `x = z` from `x = y` and `y = z`, for numbers |

## Laws of machine words

[words.lyr](words.lyr) describes the unsigned numbers of `w` bits. A number of 32 bits is
a natural number below `two 32`, and each operation wraps its result as the machine does.
There is no new rule in the kernel for them. The laws are proved from those above.

| Operation | Meaning | When it is exact |
| --- | --- | --- |
| `wrap w n` | `n` modulo `two w`, also a cast to fewer bits | `wrap_same`, `exact_wrap` |
| `add w x y`, `mul w x y` | The wrapped sum and product | `exact_add`, `exact_mul` |
| `sub w x y` | The wrapped difference | `exact_sub` |
| `shift_left w x s` | The wrapped product with `two s` | `exact_shift` |
| `shift_right x s` | The quotient by `two s` | `shift_most`, `shift_least` |
| `both w x y` | The bits that are in `x` and `y` | `both_first`, `both_second` |
| `any w x y` | The bits that are in `x` or `y` | `any_first`, `any_second`, `any_most`, `any_below` |
| `one w x y` | The bits that are in one of them only | `one_law`, `one_most` |

A result can come from other results. `means v m t` says that the number `v` is `m` less
`t`, where `m` and `t` have no width. `itself x` starts with a variable, and each law
called `exact` takes such statements for its inputs and gives one for its result.

This program computes the middle of a search by halves. The proof says that it is no
greater than `hi`, although `lo + hi` could be too large for 32 bits:

```lyren
let half : nat -> nat -> nat :=
  | lo hi -> shift_right (sub 32 hi lo) 1

let gap := opaque
  | (lo hi : nat) (h : lo ≤ hi) (small : hi < two 32) : sub 32 hi lo + lo = hi ->
    meaning (exact_sub 32 (itself hi) (itself lo) h small)

let within := opaque
  | (lo hi : nat) (h : lo ≤ hi) (small : hi < two 32) : lo + half lo hi ≤ hi ->
    at_most (gap lo hi h small) + shift_most (sub 32 hi lo) 1

let middle : ∀ (lo hi : nat) -> lo ≤ hi -> hi < two 32 -> add 32 lo (half lo hi) ≤ hi :=
  | lo hi h small ->
    at_most (
      wrap_same 32 (lo + half lo hi) (within lo hi h small + small)
    ) + within lo hi h small
```

The files have no imports, so put both libraries before a program:

```sh
cat lyren/std/proof/numbers.lyr lyren/std/proof/words.lyr \
  tests/dependent/words/middle.lyr > unit.lyr
lyr check --dependent unit.lyr
```

## Laws of bits

[bits.lyr](bits.lyr) comes after both and says more about `both`, `any` and `one`, for
words of any width. A law that two words share takes an induction over the width, and
those of `any` and `one` follow from it.

| Name | What it gives |
| --- | --- |
| `both_turned`, `any_turned`, `one_turned` | The order of the operands makes no difference |
| `both_none`, `any_none`, `one_none` | The result with 0 |
| `both_same`, `any_same`, `one_same` | The result of a word with itself |
| `ones k`, `ones_law k` | The number with the last `k` bits, and `ones k + 1 = two k` |
| `both_all`, `any_all` | The result with all bits of the width |
| `both_ones s k x` | The last `k` bits of `x` are its remainder by `two k` |
| `both_apart w x y s h`, `any_apart w x y s h` | `x` below `two s` shares no bit with `y * two s`, so `any` is their sum |
| `any_is`, `one_is`, `one_sum` | `any` and `one` from the sum of the words and the bits that both have |

[xor.lyr](xor.lyr) has one law more, `one_undone w x y h k`: `one` with the same word twice
changes nothing. Few programs need it, and its proof is almost half as long as bits.lyr.

## Laws of signed numbers

[signed.lyr](signed.lyr) comes after words.lyr and describes the signed numbers of `w + 1`
bits, so `w` is 31 for 32 bits. The machine adds, subtracts and multiplies them like
unsigned ones. So the operations are those above, and only the reading of a word differs:

| Statement | Meaning |
| --- | --- |
| `reads w v m t` | The word `v` of `w + 1` bits reads as the signed number `m` less `t` |
| `stands w v m t` | The word `v` of `w` bits is `m` less `t`, up to a multiple of `two w` |
| `ranged w m t` | `m` less `t` lies between `-two w` and `two w - 1` |

No operation loses what a word stands for, however often it wraps. So the laws called
`stands` have no condition on the range, and only the last result has to fit:

| Name | What it gives |
| --- | --- |
| `stands_itself`, `stands_add`, `stands_sub`, `stands_mul`, `stands_wrap` | What a result stands for |
| `one_word w a b h k` | Two words are equal if they stand for the same number |
| `stands_exact w a word low high` | `means v m t` for an unsigned result that fits |
| `reads_exact w a word fits` | `reads w v m t` for a signed result that fits |
| `signed_add`, `signed_sub`, `signed_mul`, `signed_shift` | What a signed result reads as, if it fits |
| `signed_negate w a more` | The negative of every number but the least one |
| `signed_plain w v h`, `signed_word w v h` | A reading of a number below `two w`, and one of any word |
| `reads_range a`, `reads_word a` | The range of a signed number and of its word |
| `biased w x`, `signed_less`, `signed_most` | With the bit of the sign changed, the unsigned order is the signed one |
| `both_bounds a n length h` | `0 ≤ x < n` from the unsigned `x < n` alone, if `n ≤ two w` |
| `narrow w s a fits`, `widen_law w s a` | A cast to `s` bits fewer or more keeps the number |
| `squares m t` | A square is not below zero |

This program finds the middle of two signed numbers. `hi - lo` can be too large for a
signed number, for example from -2^31 to 2^31 - 1. It still stands for the difference,
which fits as an unsigned number, and so does its half:

```lyren
let gap := opaque
  | {lo m t : nat} (a : reads 31 lo m t) {hi n u : nat} (b : reads 31 hi n u)
    (h : m + u ≤ n + t) : means (sub 32 hi lo) (n + t) (u + m) ->
      stands_exact 32 (
        stands_sub 32 (reads_stands b) (reads_stands a) (reads_word a)
      ) (
        wrap_below 32 (minus (hi + two 32) lo)
      ) h ((reads_range a).0 + (reads_range b).1)
```

[signed_middle](../../../tests/dependent/words/signed_middle.lyr) goes on to the middle and
shows that it is at most `hi`.

## Cost and programs

The four files take about a tenth of a second. A tool with many programs sends them once
to the [filter for requests](../../compiler/dependent/requests.md), each as a unit of its
own. The [rules of the optimizer](../../../coda/rules/README.md) are the largest user of
these laws. More [programs](../../../tests/dependent/words/) show an index, a chunk of a
set of bits, a cell of a table and masks, and four that lose something. Those whose names
start with `signed` show an index with one comparison, the next index, the middle and the
bits of a sign, and three that leave the range. The laws of a shift to the right with a sign
are among those [rules](../../../coda/rules/README.md#proved), and so is the only one of a
division with a sign.
