# Numbers and operators

A byte can hold 255. Adding one, writing 256 as a byte and converting a larger word to a byte have three different rules. Use the operand types to predict which rule applies.

## Integer widths and literals {#widths}

The [Lyren checker](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/README.md) recognizes unsigned `u8`, `u16`, `u32`, `u64` and `u128` and their signed counterparts beginning with `i`. At eight bits the ranges are 0 through 255 and −128 through 127. Write `i8 (-128)` with the minus against the digits. A separate `- 1` is an unsupported operation here.

A literal can take its type from the other operand. In `u8 255 + 1` both inputs fit. In `u8 255 + 256` the second input already fails. Even `i8 1 * u8 2` fails because the signs differ. Choose a common type explicitly. An open integer literal that reaches the end of a declaration normally defaults to `u32` in this checker.

## Widening and narrowing {#conversion}

`u16 x` preserves every possible `u8` value. For a `u32` input `n`, the guard `when n ≤ 255` proves that `u8 n` fits. After `when 255 < n` the same conversion is a type error. When neither conclusion follows, the runtime check needs `fail out_of_range` in the effects. See the [conversion rules](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/rules.md).

Masking changes the question. For 300, `u8 (n & 255)` keeps the low eight bits and gives 44. Use a guard to reject excessive lengths. A mask would quietly accept a different length.

## Wrapping, checked and saturating arithmetic {#overflow}

Fixed-width `+`, `-` and `*` wrap. Thus `u8 255 + 1` gives 0 and `i8 (-128) - 1` gives 127. Compare the [sum cases](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/numbers/sums.lyr) with the [evaluator rules](https://github.com/lyren-lang/lyren/blob/main/lyren/interpret/operators.md).

For the same byte inputs 255 and 1, `checked.add` gives `none`, `overflowing.add` gives the flag `true` alone and `saturating.add` gives 255. Replace 1 with 0 and the answers become `some 255`, `false` and 255. Saturation alone loses the distinction. The same three prefixes work with `sub` and `mul`. Supply both operands.

## Bit operations and shift counts {#shifts}

```lyren
let env.core.(
  array.(slice),
  mem.(ref),
  num.(u8, u16),
  option.(none, option, some),
)

let length : ref (slice u8) -> option u16 :=
  | xs when 2 ≤ slice.len xs -> some ((u16 xs[0] << 8) | u16 xs[1])
  | _                        -> none
```

In [frames.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/frames.lyr), the guard establishes that two bytes exist. Widening the first byte separately establishes room for the shift. A count must be nonnegative and strictly below the left operand's width. `u8 1 << 8` fails at the count. An unresolved count needs `fail invalid_shift`. Signed right shift is unsupported here.

`&` selects common bits, `|` combines bits, `^` selects differing bits and `~` inverts bits. Group the OR inside a clause so its bar cannot start another clause. For 1 and 44 the high part is 256 and the low part 44. The [transcript](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/transcript.txt) reports 300 bytes.

## Comparisons and equality {#comparison}

`<`, `>`, `≤` and `≥` compare operands of one type and produce `bool`. The same bit pattern of eight ones represents different numbers. `i8 (-1) < 1` holds and `u8 255 < 1` does not. Chained comparisons are unsupported here. Join two tests with `∧`. A guard can test `x = y` directly. To return a Boolean for integer equality use `decide_bool (x = y)`.

## Division and remainder {#division}

For integers use two arguments, as in `div (u32 7) 3`. Infix `/` and `%` are errors on integers. `div` rounds down and pairs with `mod`. `quot` rounds toward zero and pairs with `rem`. Both give quotient 2 and remainder 1 here. The minimum signed value divided by −1 wraps to itself with remainder zero.

A literal zero divisor is rejected. Handle zero in an unguarded first arm to exclude it in later arms. A divisor still in doubt requires `fail zero_divisor` under the [effect rules](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/effects.md).

## Exercise — choose a quotient {#exercise}

Divide 7 by −3 both ways. Check each answer by multiplying the quotient by the divisor and adding the remainder. Which pair leaves a positive remainder?

The [division cases](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/numbers/quotients.lyr) distinguish the two. Rounding down gives −3 and −2 because 9 minus 2 is 7. Truncating gives −2 and 1 because 6 plus 1 is 7. Choose `quot` and `rem` for the second pair. Mixing the first quotient with the second remainder would reconstruct 10.
