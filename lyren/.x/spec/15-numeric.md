# Numeric profile 1

[14 · Numbers and text](14-data.md) · [Contents](README.md) · [16 · Integer division](16-division.md)

Width is a checked natural index. Admit fixed signed and unsigned widths
1 through 65535 inclusive. Zero is not a storage type. Use unit for no
payload. A generic fixed width carries a proof of both bounds. Exact int,
nat and rational have no fixed mathematical ceiling. Use arbitrary
precision for literal checking before range conversion. Failure to fit a
compiler budget is inconclusive, never silent wrapping. Store fixed
integers in the least whole number of bytes, little-endian on the initial
targets. Unused high bits are zero on serialization. Interpret signed
values by two's complement at the declared width. No portable C ABI for
odd widths. See [integer layout](24-layout.md#fixed-integer-storage) for
alignment and stride, and [division](16-division.md) for exceptional cases.

## Floating semantics

Use binary16, binary32, binary64 and binary128 with exponent/fraction
widths 5/10, 8/23, 11/52 and 15/112. No host extended precision.
A target may supply software operations with the same observations.
Reject a requested format when the target cannot realize its reachable
operations within the chosen profile. BF16 and target-specific tensor
formats require an explicit library contract and no implicit conversions.

Parse the source as an exact signed rational including a separate sign
for literal zero. Convert directly once to the expected destination.
Use nearest with ties to even by default. Explicit rounding operations
also offer nearest ties away, toward zero, toward negative infinity and
toward positive infinity. Each operation takes its mode explicitly.
No ambient rounding state. Integer conversions reject nonfinite values
and check bounds after explicit rounding. Fallible dynamic conversions
return an error. Exact finite float-to-rational conversion loses the zero
sign by design. Preserve the original bits for representation queries.

A number and its bits are two values that `bits` joins. `bits.u64 x` is the
word that holds the `f64` `x`, and `bits.f64 n` the number that the word `n`
holds. `bits.u32` and `bits.f32` do the same with 32 bits. Both directions are
total and pure, and they invert each other, for a NaN too.

Retain subnormals. Round overflow to infinity or maximal finite according
to direction and sign. Strict arithmetic producing NaN returns positive
quiet NaN with only the high fraction bit set. Raw loads, stores, bit
copies and reinterpretation preserve all payloads and signs. A bitwise
sign operation changes only its specified bits. Numeric comparison is
unordered on NaN. Keep path equality separate. No ambient exception flags
or traps. Explicit checked operations report invalid, division by zero,
overflow, underflow and inexact as applicable, testing tininess after
rounding, with underflow only for tiny inexact results.

Strict mode forbids reassociation and implicit contraction. Explicit fma
rounds once. The fast profile permits only contraction of a single-use
multiply into its immediately consuming add of the same binary format,
with no observed intermediate, checked flags or effect boundary. No
reordering, reciprocal substitution, flushing or assumption of finite
inputs. Proofs about fast results must cover both permitted outcomes.
Record contraction decisions for reproducibility.

### Square root

`env.core.arith.sqrt` is a [declared operation](17-library.md#declared-words)
with two pure signatures, `f32 -> f32` and `f64 -> f64`. `env.std.math.sqrt`
re-exports it with the same identity. Resolve the format before lowering.
An integer value requires an explicit conversion. Evaluate the argument
once. The operation itself allocates nothing and cannot fail.

| Input | Result in the input format |
| --- | --- |
| Positive finite, including subnormal | The exact square root rounded once to nearest, ties to even |
| Either zero or positive infinity | The same bits |
| Negative nonzero, including negative infinity, or any NaN | The canonical quiet NaN above, `0x7fc00000` or `0x7ff8000000000000` |

Require identical bits in the evaluator, at `comptime`, in generated code
and in each [SIMD lane](35-abi.md#lane-operations) of the same format.
In particular, `simd.lane 0 (simd.sqrt (simd.splat 1 x))` gives the same
bits as `sqrt x`. The [current library](../../std/next/math.lyr) uses this
form at `f64`. The [bit cases](../tests/types/arithmetic/roots.lyr)
distinguish that path from support for the scalar name.

One source operation can lower to [Coda's square root](../../../coda/.x/spec/instructions.md#3-floats),
including any required NaN correction, or to equivalent software. No
instruction count is promised. Recognize a primitive by resolved identity
through aliases. A matching spelling, module path or signature alone grants
no rewrite. Replacing ordinary code requires equivalence for all reachable
inputs, including evaluation order, effects, failures and result bits.
For example, `math.floor` and `math.truncate` return floats and preserve
NaN payloads. [Integer conversions](#shifts-and-numeric-conversions) with
`T.floor` and `T.trunc` must instead check finiteness and range.
For `simd.min` and `simd.max`, ties and unordered comparisons select the
first operand with its original bits, even for opposite zeros or a NaN.

## Decimal and storage

Use exact rational defaults for fractional syntax. The fixed decimal
library form decimal p s represents a signed coefficient c times 10^(-s),
1 <= p <= 38, 0 <= s <= p and abs(c) < 10^p. No NaN or signed zero.
Use an exact intermediate and one explicit rounding at the requested
scale. Reject implicit loss of precision. Check coefficient overflow
after rounding. Do not identify fixed decimal with IEEE decimal floating
point. The latter is outside this profile.

In no_alloc admit fixed storage, compile-time materialization or a proven
bound on all scratch and result sizes. Reject possible dynamic growth,
including intermediate growth before rational normalization. Explicit
bounded operations on caller storage can return capacity failure without
allocating. No transparent heap fallback or wrapping exact arithmetic.

## One module for each type

All that a type of numbers can do stands in the module with its name under env.std.num,
as `u32.gcd` and `f64.scale`. An operation of several types has a
[general name](18-interfaces.md#one-operation-one-name) as well. Beside the
[integer operations](43-operations.md#integers) T has these, where T is one of the eight
integer types and f64, unless the table says less:

| Path | Inputs | Result | Types |
| --- | --- | --- | --- |
| num.T.count_ones | T | u32 | without a sign |
| num.T.width | T | u32, the bits that the number needs | without a sign |
| num.T.leading_zeros, trailing_zeros | T | u32, the width of T for zero | without a sign |
| num.T.rotate_left, rotate_right | u32, T | T | without a sign |
| num.T.reverse_bits, reverse_bytes | T | T | without a sign |
| num.T.parse | str | result T problem | all |
| num.T.bytes_le, bytes_be | T | array of its octets | all |
| num.T.of_bytes_le, of_bytes_be | array of its octets | T | all |
| num.T.bits | T | the word of its width with the same bits | with a sign |
| num.T.of_bits | the word of its width | T with the same bits | with a sign |

`u32.leading_zeros 40` is 26 and `u64.leading_zeros 40` is 58. `f64.parse` gives the
nearest number, and the even one of two. `f64.bytes_le 1.5` is
`[0, 0, 0, 0, 0, 0, 248, 63]`. `i8.bits (-1)` is 255 and `i8.of_bits 128` is -128. For the digits in `"${n}"` see [numbers in text](#numbers-in-text).

## Numbers in text

An ordinary [hole](14-data.md#rendering-a-value) renders the resolved
value. Source spelling has no effect on the digits. Use ASCII digits,
`-` for negatives and `.` for a decimal point. Do not group digits,
consult a locale or round to a display precision.
This is the same byte sequence at compile time, in an owned text and
when a writer uses the default rendering. Each operation retains its
own storage and failure contract.

| Value | Text |
| --- | --- |
| Fixed integer, `int` or `nat` | Decimal magnitude without leading zeros. Zero is `0`. Take the magnitude of a signed minimum without negating it in the signed type. |
| `decimal p s` | The exact coefficient at scale s, with exactly s digits after the point. Omit the point when s is zero. Include at least one digit before it. |
| `rational` | Reduce to a numerator and positive denominator. Write an integer for denominator one. For a terminating fraction write its exact decimal without trailing fractional zeros. Otherwise write `numerator/denominator`. |
| Binary float | The [shortest significand](#shortest-significand) in the value's own format. |

A reduced rational terminates exactly when its denominator has no
prime factors other than 2 and 5. For denominator 2^a · 5^b the scale is
max(a, b). Hence `"${1.50}"`, `"${3 / 2}"` and `"${f64 1.5}"` all
write `1.5`. The first two use [exact defaults](14-data.md#literal-elaboration).
The same value at scale two writes `1.50`. A third writes `1/3`.
For `"${0.1 + 0.2}"` the exact result gives `0.3`. When the inputs
and the addition are `f64` the result gives `0.30000000000000004`.
An evaluator's [display of a rational](../../elaborate/fractions.md)
and the [stage ratio record](../../std/next/exact.md#ratios) have their
own conventions. No conversion to floating point is implied.

### Shortest significand

Render either zero as `0` or `-0` according to its sign bit. Use `inf`
and `-inf` for infinities. Every NaN writes `nan`. To preserve NaN bits
use [bit conversion](#floating-semantics). For any other value x apply
these steps to its magnitude, then restore its sign.

1. Consider positive decimals c × 10^q with c an integer not divisible by
   ten and q an integer. Keep exactly those that round directly to |x|
   in its own format, nearest with ties to even. This includes subnormals
   and the finite end points. Keep the original rounding interval even
   when calculating in a wider format.
2. Minimize the number d of digits in c. Among those choices minimize
   the exact distance to |x|. At a tie choose even c.
3. Let e = q + d − 1. For −6 ≤ e < 21 use fixed notation, inserting the
   point and required zeros. Otherwise write one digit, the point and
   remaining digits if any, then `e`, a mandatory `+` or `-` and the
   exponent magnitude without padding. Omit an empty fractional part.

Minimize the significant digits before laying out the text. For
instance, as an `f64`, `1e20` writes
a one and twenty zeros. `1e21` writes `1e+21`. At the other end `1e-6`
writes `0.000001` and `1e-7` writes `1e-7`. The `f64` words
`0x4300000000000002` and `0x4300000000000006` give `562949953421312.2`
and `562949953421312.8`. The last digit settles a tie in each direction.
The `f32` nearest one tenth gives `0.1` even though the same value
widened exactly to `f64` gives `0.10000000149011612`.

Binary16 gives a small exhaustive check. Its largest finite value,
65504, writes `65500`. The shorter significand 655 with exponent 2
still rounds to the same word. For 1/128 both `0.007812` and
`0.007813` are equally near. Choose `0.007812`. See the
[interval check](../tests/operations/README.md#checking-binary16).

For finite nonzero `f64` values compare the base-ten algorithm and the
closest-candidate rule in [ECMA-262, Number::toString](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html#sec-numeric-types-number-tostring).
Lyren preserves the sign of zero and chooses its own nonfinite words.

### Reading the digits

For each finite binary float, reading its text in the same format must recover
its bits, including the sign of zero. Parse an optional ASCII sign,
one or more digits, an optional point followed by one or more digits,
and an optional `e` or `E` followed by an optional sign and one or more
digits. Use only ASCII digits `0` through `9`. Require the whole view.
Round the exact signed decimal once, including at overflow and
underflow. A finite spelling can round to
infinity. The words `nan`, `inf` and `-inf` are display forms outside
that grammar. The [parser](../../std/next/parse.md#the-numbers-of-a-type)
reports the first stray byte relative to the view or `unfinished` if
an obligatory digit is missing at its end. Neither normalization nor
trimming precedes this test. For example `"1２"` fails at byte 1.

For a fixed numeric format, measure and write directly into the
destination with scratch bounded by the format. An
implementation may measure and then emit, but cannot evaluate a hole
twice. Borrow [dynamic digits](#ownership-of-digits) and account for
any necessary scratch by the [storage rules](#decimal-and-storage).
Separate any scratch request during hole evaluation from the single
result request. A refusal at a hole stops evaluation there. Never
truncate or change notation in response to storage pressure.

See [library laws](46-library-laws.md#numbers-as-short-texts),
[executable controls](../tests/operations/unicode/rendering.lyr)
and [direct interpolation](../tests/types/text/rendering.lyr).

## Shifts and numeric conversions

After the [count check](30-execution.md#operation-preconditions), right
shift fills with the sign bit for signed widths and zero otherwise.
Thus -3 shifted right by one is -2. For logical shift reinterpret the
bits at the same unsigned width first. Left shift discards high bits and
fills with zeros at either signedness. Count zero is identity even at
width one. Never mask an invalid count.

Use the destination's module under `env.std.num`. A bare conversion from
a typed integer to a float requires exact coverage of the source type
including exponent range. For p significant bits this permits unsigned
widths through p and signed widths through p + 1 when the extremes fit.
A literal is checked directly. Floating widening is direct, preserving
signed zero and infinities. Numeric NaNs follow the arithmetic rule.
Use `T.round x` for a possibly inexact integer-to-float or float-to-float
conversion, nearest with ties to even, once at T, with overflow to the
signed infinity. No intermediate f64 step.

For an integer destination use `T.trunc`, `T.floor`, `T.ceil` or
`T.nearest` (ties to even). Round first, then require finiteness and
range, with `fail out_of_range` on an unresolved check. Both zeros give
zero. No implicit truncation. A constant known to violate a precondition
uses the same static rejection as other checked operations.

## Natural subtraction

Once the operands of `x - y` have type `nat`, the result type is `nat`.
It denotes the unique natural `d` satisfying `d + y = x`. Such a value
exists exactly when `y ≤ x`. This is an [operation precondition](30-execution.md#operation-preconditions).
Resolve the [input types](42-inference.md) before testing it. The
expected result, available proofs and surrounding handlers cannot
select a different subtraction.

| Evidence at the operation | Required behavior |
| --- | --- |
| `y < x` | Return the positive difference without a range check. |
| `x = y`, including two zeros | Return zero without a range check. |
| `y ≤ x`, equality undecided | Return the exact difference without a range check. |
| `x < y` | Reject the negative natural difference, even within `attempt`. |
| Neither direction established | Compare once at runtime. If `x < y` request `fail out_of_range` before constructing the result. |

In the last row infer the failure or discharge it with a handler. If
the row excludes it, report the missing order at the right operand
and suggest proving `y ≤ x` or admitting the failure. For a refuted
order report the negative difference instead. Adding an effect cannot
repair it. A specialized call cannot retroactively invalidate an
accepted function body.

```lyren
let env.core.(
  effect.(attempt, fail),
  failure.(oom, out_of_range),
  mem.(alloc),
  num.(nat),
)

let amount : nat -> nat -> nat / alloc, fail oom :=
  | x y when y ≤ x -> x - y
  | _ _            -> 0

let difference : nat -> nat -> nat / alloc, fail oom, fail out_of_range :=
  | x y -> x - y

let main :=
  | () -> (amount 2 3, with (attempt out_of_range) (difference 2 3))
```

The result is `(0, err out_of_range)`. The first function chooses a
floor of zero in its fallback clause. The second exposes an open
precondition. The caller handles just the range failure. To return
an option, use `some (x - y)` in the guarded clause and `none` in the
other. Both choices leave any storage effects visible. Reserve
`checked.sub`, `overflowing.sub` and `saturating.sub` for fixed widths.

For a signed difference use `int` operands from the start. An
unconstrained `2 - 3` defaults to `int` and gives `-1`. The fixed-width
`u8 2 - 3` gives `255`. At `nat`, `2 - 3` is rejected, even inside
`(2 - 3) * 0`. Giving the calculation [a local name](54-refactoring.md#naming-a-calculation)
preserves these distinctions. Applying `(_ - _)` to both operands
uses the same order obligation. In `y |> (_ - _) x` evaluate `y`
first, then `x`, and subtract `y` from `x`.

Evaluate each operand once. Use the identities of those values in
the comparison, including evidence from [extracted predicates](54-refactoring.md#a-condition-across-a-call).
A new read after a possible write needs fresh evidence. Only on the
success path may the [solver](13-solver.md#what-the-host-sends) use
`d + y = x`. The result cannot supply its own prerequisite.

On success `0 ≤ d ≤ x`. A proven bound on `x` suffices for the result
digits. Check intermediate values and scratch storage separately
under [the storage rules](#exact-numbers-at-run-time). A guard that
orders two unbounded operands alone does not bound the size of the
difference. The failed check allocates no result. Operand effects and
cleanup still occur.

In a [natural index](42-inference.md#closed-indices), establish every
order statically. For example, `array u8 (3 - 2)` has length one,
while `array u8 ((2 - 3) + 2)` is ill-formed. No runtime handler can
supply a type index. See the [arithmetic cases](../tests/evaluation/numbers/natural_difference.lyr)
and [index cases](../tests/types/indices/closed.lyr).

## Exact numbers at run time

Keep `nat` and unbounded `int` exact on every backend. Represent a bounded
value inline when its range supplies a fixed layout. Check every intermediate
and every live copy, including a result that outlives an input. A small
final answer alone proves no storage bound.

At runtime infer `alloc, fail oom` wherever construction, arithmetic or
materialization may request dynamic digits. Use the active provider,
clean up partial results on failure and never wrap or silently switch
providers. In a no-allocation context require a proved request-free
path, including scratch space. Reject a written pure signature if a
request remains possible. A generic contract cannot be narrowed from
one small call. Erased arithmetic and mathematical conversion have no
runtime storage effect. A compiler budget limit establishes no equation.

### Ownership of digits

[Reading a number](26-destruction.md#numbers-behind-a-loan) borrows its
digits. In `(n + n, n)` both operands read the same digits. Only building
the sum can request storage. The last field takes the original owner.
An erased use in a type or proof consumes no runtime value.

Apply the ordinary [copy rule](21-resources.md#copying) before optional
optimization. An exact integer copies when checked bounds give each copy
a fixed inline representation with no storage request or release duty.
At a join, require that evidence on every incoming path. A range proof
can bound a new result but cannot erase an existing release duty.
Without the evidence the value moves. A small value seen at run time,
a spare slot in an arena or a wider effect row grants no right to copy.
Never insert a shared count, a heap copy or a test of the digit count to
decide whether a program is well typed.

For example, `let dup : a -> (a, a) := | x -> (x, x)` requires a copyable
argument. With `b : u8`, `dup (nat b)` has room for both values. Reject
`dup n` for an unconstrained `n : nat`, even inside a caller that permits
`alloc, fail oom`. The requirement belongs to the generic interface.
An imported bound can discharge it. Inlining the producer cannot.

For a second owner use the operations of [the numeric modules](#one-module-for-each-type).

| Operation | Signature |
| --- | --- |
| `nat.copy` | `ref nat -> nat / alloc, fail oom` |
| `int.copy` | `ref int -> int / alloc, fail oom` |

Each borrows its source once and returns the same mathematical value
with independent storage. Use the [active provider](25-placement.md#scope-and-evaluation).
Check capacity before publishing the new owner. On refusal release any
partial result under the provider's contract and raise `fail oom` with
the source intact. Never retry on another provider. In `(nat.copy n, n)`
the move into the second field happens only after the copy succeeds.
`(n, nat.copy n)` instead tries to borrow a moved owner when `n` has no
bound. See the [digit cases](../tests/types/arithmetic/digits.lyr).
