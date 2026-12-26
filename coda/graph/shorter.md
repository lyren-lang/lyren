# Shorter tests and sums

[Passes of Wire v1](README.md#optimize-a-module)

[shorter.lyr](shorter.lyr) knows tests and sums that need fewer instructions than the code
has for them. They change whenever a pass writes a function again, and `fold` writes
one also if it finds nothing else in it.

| Test | Becomes |
| --- | --- |
| A switch on `x = 0` or `x <> 0`, a word, with the one case 0 or 1 | A switch on x with the one case 0. The edges change sides where the comparison and the case say the opposite |
| `x + n < k` in 64 bits, for a word x and literals n and k that a word can hold, where n is at most k | `x < k - n` in 32 bits |
| `x / n < k` for words without a sign and literals n and k whose product is a word | `x < k * n` |

| Sum | Becomes |
| --- | --- |
| `x + y - (x and y)`, for words of either type | `x or y` |
| `x + y - (x and y) * 2` | `x xor y` |
| `x * (1 shl n)` for words of 32 bits | `x shl n` |
| `x / (1 shl n)` without a sign | `x shr_u n` |
| `(x + c) * k + d` with literals c, k and d | `x * k + (c * k + d)` |

C0 writes the first for a `match` on a `bool`, and the [lifter](../lift/README.md) the
second for the last byte of a word. The third asks whether so many frames still have
room. A comparison in front of a switch needs no
register then, and `ranges` learns something about x.

S0 has no operator on bits. Its programs write the [first four](../../lyren/generate/bits.lyr)
as sums and products, and the [lifter](../lift/README.md) knows the `and` and the
`1 shl n` in them. The last row is the place of an element in a table: with one number
behind the product, a load can [add it by itself](../arch/x64/README.md#distances).

A literal right behind a comparison changes places with it. Else the zero of the first
row would stay between the comparison and the switch wherever a later block uses it,
and no processor could use the flags of the comparison.
