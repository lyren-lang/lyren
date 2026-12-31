# Fractions without a type

[Chapter 14](../.x/spec/14-data.md#literal-elaboration) gives a decimal that nothing asks a
type of the default `rational`, and lets a pure `1 / 3` be exact in one place and an `f64` in
another. [fractions.lyr](fractions.lyr) holds both rules, and
[rationals.lyr](../interpret/rationals.lyr) of the evaluator computes with the numbers.

## The type `rational`

A `rational` is exact and of any size. `+`, `-`, `*`, the comparisons and
`decide_bool (a = b)` take two of them, and so does `/`:

| Divisor of `/` | Result |
| --- | --- |
| A number that is known to be 0, as in `1 / 0` | A type error at the divisor |
| A numeral other than 0 | The quotient |
| Any other expression | The quotient, and the effect `fail zero_divisor` |

A division of floating numbers has no such condition, since IEEE gives it a result. The
evaluator prints a rational as `3/10` and a whole one as `2`.

At each sum, difference, product and quotient, check the
[bound on the intermediate digits](../.x/spec/15-numeric.md#decimal-and-storage).
A general `rational` input can require `alloc, fail oom` even when the
result simplifies to zero. A quotient of numerals has a known bound.
The divisor check still applies independently.

No conversion leads from a rational to another number type or back. `f64 x` for a rational
`x` is a type error, since a resolved rational needs an explicit approximation.
[std](../std/next/num/rational.lyr) has a record of its own for approximations.

## The default

An open numeral keeps in a byte of its type what it asks of the type that it meets:

| Byte | Set by | Meaning |
| --- | --- | --- |
| `fraction_first` | A numeral such as `0.1` | Its default is rational |
| `fraction_only` | A quotient of open numerals, a use of a declaration below | It has a quotient, so it is no integer type |
| `fraction_ieee` | A zero that divides at an open type | It holds this quotient, so it is a floating type |

Two open types that meet keep the stronger request. A zero keeps `fraction_ieee` to itself,
so that the message points at it. `2.0` still fits an integer type that something asks for
it, and `1 / 3` does not.

## Declarations that vary

A declaration varies if it has no signature and its value consists of numerals and the
operators `+`, `-`, `*` and `/`, with a decimal or a quotient among them. Each use of its
name is then typed like a numeral, so `let third := 1 / 3` serves as a `rational`, an `f64`
and an `f32` in one unit. The checker writes the type of the use behind the node of the name,
and `instance_of` in the evaluator computes the value at that type. So the quotient is
rounded once, to the format of the use. In a function whose calls
[choose the width](awaited.md#a-number-that-the-calls-fix), that is the format of the call.

For a single decimal literal the [generator](../generate/integers.lyr) reads the
same width at each use, including the width of a function input. It emits both
words of an `f64` before another use can change the width. Rounding an `f32`
directly from the decimal avoids a second rounding through `f64`. See
[INF.NAME.638–641](../.x/tests/inference/names/widths.lyr).

A declaration with a signature, one with a name in its value and one of whole numerals alone
keep the one type that they had before.

## What is missing

These stay unsupported and are never accepted with another meaning:

- `%`, `**`, `fma`, `ieee.equal` and the functions on bits at a rational
- A decimal pattern such as `| 0.5 ->`
- Uses of one local binding at two types, as in `let half := 0.5; (half * f64 2, half * f32 3)`
- Native code for a declaration that varies, where a use has another type than `rational`
  and the value is neither one numeral nor a quotient of two whole numerals with at most
  seven decimal digits, as in `let sum := 0.1 + 0.2`. An `f16` takes no quotient either.
  `lyr run` reports this as an `unsupported declaration` at its name. Use
  `lyr run --interpret` for it

## Fractions in text

A text hole leaves a decimal or quotient free to take its exact default.
The [evaluator](../interpret/ratio_text.lyr) writes a terminating fraction
in decimal and any other reduced fraction as numerator/denominator.
For example, `1 / 8` gives `0.125` and `2 / 6` gives `1/3`.
[Native holes](../coda/exact_holes.lyr) can copy a decimal literal's
normalized digits, including through a local name. For any other
[rational](../coda/ratios.lyr) the program [writes the text](../coda/ratio_text.lyr).
