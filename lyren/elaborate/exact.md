# Storage for exact numbers

A number of `nat` or `int` whose range is known when the program is built lies inline,
and any other one may need
[storage for its digits](../.x/spec/15-numeric.md#exact-numbers-at-run-time). So the
[checker](exact.lyr) lets `+`, `-` and `*` request `alloc, fail oom` unless both operands
have a known range:

- a numeral,
- a numeral bound by a pattern through `some`, `ok`, `err`, `inl` or `inr`,
- a number of a fixed width under `nat` or `int`, as `nat x` for a `u8`,
- what these operators make of such numbers,
- a `match` whose arms all give one,
- a name that a `let` without `mut` or a declaration gives to one, also as a part, as in
  `let (n, k) := (nat b, b)`.

An operator also reads a name whose range a [guard](conversions.lyr) around it shows on
every open side, as `n < 100` does for a `nat`. The sum is a new number, so `n + 1` has a
known range then. The name itself may still own digits and does not copy.

[`div`, `mod`, `quot` and `rem`](division.lyr) follow the same rule, also for a divisor
that is a power of two. What `mod` and `rem` leave for a numeral under 2^32 is known
whatever the dividend is: it is below the divisor, and a place for one digit computes it.

An order or an equality builds no number. An operator that waits for its second operand,
as `(_ + _) x`, requests on the arrow that takes it.

`let twice : nat -> nat := | n -> n + n` is an effect error at `n + n`, and the row
`/ alloc, fail oom` repairs it. [TYP.ARITH](../.x/tests/types/arithmetic/storage.lyr) has
more of both kinds.

## A second owner

By [chapter 15](../.x/spec/15-numeric.md#ownership-of-digits) the digits of a `nat`, an
`int` or a `rational` have one owner. So does each value that holds such a number.
[copies.lyr](copies.lyr) says that these types do not copy, and [digits.lyr](digits.lyr)
adds what belongs to the use:

- An operator, an order, a hole, a conversion, an index and a `match` whose patterns
  bind nothing read the digits and leave the owner in its name, also behind a loan.
- A name or a constant with a known range, by the list above, copies.
- A second use of any other name is an error if the number comes from an input, from the
  result of a call or from a part of one of these. No guard and no arm changes this. It is
  unsupported `effects` where the range is unread.
- A function that copies its argument leaves a [note](copied.lyr) on the type. The range
  of the argument has to answer it. Where the type stands inside of another one, as in
  `list.map dup xs`, the call is unsupported `generic`.
- Erased uses and types need no owner.

A closure that only reads an outer number borrows it, so it cannot leave the block of
that number. A closure over a number of known range takes a copy.

`nat.copy` and `int.copy` borrow a number and give a second one, under the row
`alloc, fail oom`. The rule stands with those of `string.copy` in
[text_operations.lyr](text_operations.lyr), and a program may pass the bare name as a
function. The evaluator and the generator let both owners share what lies inline, as
their sums ask for no storage either. [Coda](../coda/exact_convert.lyr) asks the
provider in place for a block if the digits have one.

A function whose clause leaves the width of its input open, as `| n -> (n, n + 1)` may,
still copies it. [Coda](../coda/exact_uses.lyr) refuses such a program with a `nat`.

## Natural subtraction

[Chapter 15](../.x/spec/15-numeric.md#natural-subtraction) fixes the
result at `nat`. The checker leaves `y ≤ x` for the same
[proof pass](reading.lyr) as shifts and conversions. It reads both
operands before asking about the order. An [open difference](unsettled.lyr)
waits for its operand type. The check is activated only for `nat`, so
the same syntax can still use the default `int`, wrap at a fixed width
or generalize over the supported widths. Compare [the cases](../.x/tests/evaluation/numbers/natural_difference.lyr).

For resolved naturals the [scope](allowed.lyr) records whether a
dynamic check is permitted. The proof may use guards, including a
[direct predicate](predicates.lyr), and the current values of immutable
names. Two literal magnitudes can be ordered past one word by their bit
counts or by comparing digits of the same radix. An unknown order needs
`fail out_of_range`. This check is independent of the digit request
above. The [evaluator](../interpret/operators.md#wide-numbers) compares
the operands. The [generator](../generate/exact.md#exact-numbers) can
omit the check and bounds the result by the left operand.

The stage still reports unsupported input for some partial applications
and [pipelines](../../tests/compiler/judgments/cases/exact_piped.lyr),
an unresolved comparison of two wide literals in different radices with
equal bit counts, or an open obligation whose failure row cannot yet be
inferred. Use a direct subtraction with explicit inputs and an explicit
row where needed. The [closed index check](indices.md#what-is-refused)
never emits a dynamic comparison.

## Not yet

- Under a row without the request a sum is unsupported `effects` where the range of an
  operand is unread, as that of the result of a call or of an input that a guard compares
  with anything but a numeral. A proof could still bound it, so this is no rejection.
- Where a provider in scope serves the digits, as in `with (alloc r) (n + n)`, the sum is
  unsupported `region`, and so is a call there that may request storage and gives an
  exact number. The type of a number has no region that could tell where its digits end.
  The same holds for a [`string.copy`](../.x/spec/14-data.md#literal-ownership) there and
  for a call that gives a `string`, unless a `let` names the text and each use of the name
  [only lends it or ends
  it](scoped_texts.lyr). [regions.md](regions.md) lists the other ways out.
- `comptime twice 4` is unsupported `effects`, as for any request at build time, although
  nothing is requested when the program runs.
- Text with a `nat` in a hole asks for no storage of its own, as no such text does.
