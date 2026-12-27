# Changing the usage of an input

The kernel has a [rule](../../../lyren/.x/spec/12-kernel.md#usage-in-a-normal-form) for
the usage that an input states. A source with a wrong one never gets there, since the
checker counts first and reports E49. So the
[kernel probe](mutations.md) checks a program without usages and then writes one into the
input of its last function and into the stated type.

[cases.uses.lyr](../../../lyren/compiler/dependent/tests/cases.uses.lyr) has 26
programs with a letter each. A row has three characters:

- the letter of the program,
- the place of the input behind `(q : usage) (z @ 0 : nat)`,
- the new usage, which is 0, 1 or 2 for q.

The byte is the number of the row. The kernel accepts bytes 0 to 43, the rows of
`accepted`, and refuses bytes 44 to 137, those of `refused`, with E38@418. The last two
are about a sum, so their error stands at its name (E38@4). Four places have a meaning
of their own:

- `n` is the last input with a key that is younger than the call that holds it.
- `c` is no input of the function but that of a call which has already computed.
- `w` is an erased input that goes through two calls of a function, whose own input has
  the usage 2^16 or 10^9. No source has such a usage.
- `s` is the parameter of the sum t.

These rows give another answer if the kernel lacks a part of the rule:

| Part | Rows |
| --- | --- |
| A use at 1, and at q | a00, a11, n22 and n32 |
| Two uses are too many | m21, m41, n62, o01 |
| Sums and products count both sides, and a sum the part that has most | a00 to a40, m41, r01 |
| The inputs, results, carriers and ends of types that are values, at any multiplier | b00 to b61 |
| An inner input is in scope, with its usage | v00, on1 |
| The motive of a path induction, but the method and the path once | c20, c21, c31, c41 |
| Methods and element of an induction, many times | d00 to d21, e10 to e21, f10 to f31 |
| The motive of an induction only over a sum with paths | e00, e01 and x00 against f00, x10 and x11 |
| Paths and their points | g20, h30, s20 |
| A projection, only for an erased input | g30 and s30 against s31 |
| The line of a transport if it varies | h20, h30 and s20 against t31, t41, u41 and u51 |
| The element of a transport, the sides and base of a composition | h40, i10, i40, i50 |
| Nothing that moves, for any other input | h31, t31 |
| The map and proofs of a glued type, but not its two types | j20 to j60 against j00 and j10 |
| The same where they take an element of that type to its base | l20 to l60 against l00 and l10 |
| The base and points of a glued element, and taking one apart | k70, k80, k90, l90 |
| The usage of the input that takes an argument | m31, n31, n42 and q00 against n22, n32 and n51 |
| No proof of an order | p00, p10, p20, p21 |
| The parameters of a sum as arguments of a constructor, but not its payload | y00 and y01 against y10 and y11 |
| No reliance on the order of keys if byte 25 is set | on0 |
| The input of a call that has computed | wc1 |
| No numeral but 0 and 1 as a multiplier, since a product can wrap around to 0 | ow0, ow1 |
| No usage for the parameter of a sum, whose constructors can use it as a type | ys0, ys1 |
| One record at two multipliers | z01 |

Program r is `x * (y + 1) + w + w`, and its normal form `x * y + x + 2 * w`. So the
kernel has to accept r01, where computing has copied x. It accepts r21 too, although the
source has w twice.

The kernel keeps the count of each part in a cell, since records are shared. Without
cells the 40 levels of `shared_counts` in [shared.lyr](shared.lyr) run out of fuel. A cell
is for one term, scope and multiplier. If all cells share one slot of the table, these
rows also notice a missing comparison of any of the three.

Three parts have no row. The kernel skips a term that is older than the input, which only
saves time. It does not trust a slot of the table that names a record that is gone, which
no row reaches. It takes an argument at any multiplier if the head of the call has no
known type, which no evidence that passed the other checks has.

The rows have small programs. To look for a sound program that the kernel refuses, compare
it with a kernel without the rule on drawn programs, where each input gets the strictest
usage that the checker takes. Draw sums with parameters and indices, paths between types
and opaque functions too. The parameter in program y came from a
[row of the elaborator](erasure.lyr), not from the first programs drawn.
