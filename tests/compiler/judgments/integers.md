# Adjacent cases of the exact integers

The [judgment replay](README.md) checks these programs with its other adjacent
cases. They show what `nat` and `int` lack beside a type of a fixed width, how
numbers convert to them and back, that no number is a function, and that a sum of
numerals without a width never wraps. The
[rules](../../../lyren/elaborate/rules.md) say why.

| Case | Next to | Shows |
| --- | --- | --- |
| [exact_difference](cases/exact_difference.lyr) | plus_numerals | For two `nat` inputs the inferred row of `x - y` includes `fail out_of_range`. Subtracting 3 from 5, 3 and 2 gives `ok 2`, `ok 0` and `err out_of_range` under the handler. |
| [exact_piped](cases/exact_piped.lyr) | exact_difference | The partial application in `n \|> (_ - _) 3` still lacks the order check. Keep it unsupported until 5 can raise `out_of_range` here. An earlier implementation returned −2. |
| [exact_bits](cases/exact_bits.lyr) | plus_numerals | `x & 1` of an `int`, which has no width, is unsupported. |
| [exact_masked](cases/exact_masked.lyr) | exact_bits | So is `(_ & _)` where its type is `int -> int -> int`. |
| [exact_checked](cases/exact_checked.lyr) | plus_numerals | `checked.add` of a `nat`, which has no end to pass, is unsupported. |
| [exact_fraction](cases/exact_fraction.lyr) | plus_numerals | `1.5 < 2` compares rational numbers: `true`. |
| [exact_successor](cases/exact_successor.lyr) | plus_numerals | `succ n` belongs to `nat`: unsupported, never an unknown name. |
| [exact_width](cases/exact_width.lyr) | plus_numerals | `int 8` names a fixed width, so it is `i8`. |
| [exact_named](cases/exact_named.lyr) | exact_width | By [chapter 2](../../../lyren/.x/spec/02-language.md) `int n` is a type of that width for a `nat`, so it is no conversion here. |
| [exact_widened](cases/exact_widened.lyr) | exact_difference | A `nat` holds every octet, so `nat x` converts it: 255 + 1 is 256. |
| [exact_half](cases/exact_half.lyr) | convert_dynamic | `n < 256` lets every number below zero through, and `u8 n` of an `int` needs both ends. Before: it ran, and -5 became an octet. |
| [exact_guarded](cases/exact_guarded.lyr) | exact_half | `(0 ≤ n) ∧ (n < 256)` proves both ends: -1 and 256 give 7, and 200 is an octet. |
| [exact_alias](cases/exact_alias.lyr) | exact_half | `count n` for `let count := nat` is that conversion too. An `int` may be below zero, so the row of `counted` has `fail out_of_range`, and -5 fails. |
| [exact_applied](cases/exact_applied.lyr) | applied_parameter | An integer is no function, so `n 1` is a type error at the argument. Before: the checker ended without a verdict. |
| [exact_callee](cases/exact_callee.lyr) | parameter_piped | `a \|> b` for two `nat` is unsupported, as every stage whose type is no function. Before: no verdict either. |
| [exact_unread](cases/exact_unread.lyr) | exact_widened | Nothing bounds `same n`, and a proof could, so `same n + 1` under a pure row is unsupported and no rejection. |
| [exact_served](cases/exact_served.lyr) | exact_unread | `with (alloc r) (twice 3)` would give a `nat` whose digits end with `r`, which its type cannot say. |
| [exact_built](cases/exact_built.lyr) | exact_unread | `comptime twice 4` gives 8, though `twice` asks for `alloc, fail oom`: [chapter 52](../../../lyren/.x/spec/52-comptime.md#effects-and-private-storage) permits private digit storage. |
| [default_sum](cases/default_sum.lyr) | plus_numerals | `greatest () + 1` for a function that gives the numeral 4294967295 is an exact sum, which this fragment lacks. Before: it ran and wrapped to 0. |
| [default_word](cases/default_word.lyr) | default_sum | `greatest () + u32 1` wraps at the width of its right operand. |
| [default_constant](cases/default_constant.lyr) | default_sum | The declaration `let greatest := 4294967295` has no width either. The exact sum is 4294967296, so `greatest + 1 < 5` is false. |
