# Integer products on AArch64

[Operations](README.md#operations) can fold a product into its only reader.

## Register operands

[Register products](operations.lyr) can use `madd` for either order of
addition and `msub` for accumulator minus product. The next instruction
must use the same width and a different accumulator. If it overwrites the
product, the register already tells us that the old value can go. For a
different destination, require adjacent operations in both SSA and the
emitted code. Check the [last use](../../machine/lasts.lyr) in this block
and its successors before redirecting the result. Keep the separate
instructions when the preceding operation feeds a factor, since a chain
through that operand can take longer with a fused multiply. A preceding
sum or difference can feed a factor if neither operand is itself a
product. This allows `seed + x * (y + z)` to use an add and a multiply-add
and avoids extending a chain of dependent multiply-adds in Horner's rule.
[Block entries and branch targets](branches.lyr) end the opportunity.
The [machine cases](../../../tests/compiler/coda/graph/modules/multiply_add.coda)
cover both destinations, products read on return or in a successor, both
subtraction orders and zero extension.

## Literal multipliers

[Literal products](forms.lyr) split the multiplier into its low bit and
the remaining even part. For `1 ± 2^k` add or subtract the shifted input
from itself. For `-2^k` subtract the shifted input from zero. Negate at the
operand width so an `i64` with low half `0xfffffffd` and high half zero
stays distinct from `-3`. Multiplication by three uses one shifted add.

For adjacent register sums, [scaled_products.lyr](scaled_products.lyr) writes
`z + x × (2^k - 1)` as `(z - x) + (x << k)`. For two set bits above bit zero,
add both shifted terms. Subtraction reverses both signs. Keep a product
with another reader, a width change or an intervening instruction.
See the [low mask](../../../tests/compiler/coda/graph/modules/low_ones_products.coda)
and [two shifts](../../../tests/compiler/coda/graph/modules/paired_shifts.coda) tests.

A single-use negative power product in the same block can also reverse
the [register add or subtract](scales.lyr) consuming it. Subtraction
requires the product on the right. Both operations need the same width.
Classify the multiplier at that width. After [zeros.lyr](zeros.lyr)
removes a zero extension, an i32 literal such as `-2` in an i64 product
means `4294967294`. See the
[extended products](../../../tests/compiler/coda/graph/modules/shift_products.coda).

For `0 < i < j < width`, rewrite `z - x × (2^i + 2^j)` as
`(z - (x << i)) - (x << j)`. Both subtractions wrap at the original
width, including when `j` is the sign bit. The first result occupies
the old product's place. Count the extra read of `x` before looking for
another fold. If the multiplier has other readers, keep it available
for a single `madd` or `msub`. When subtracting, also keep a multiplier
defined above the block. In a loop computing decimal digits that leaves
`z - quotient × divisor` eligible for `msub` with a hoisted divisor.
