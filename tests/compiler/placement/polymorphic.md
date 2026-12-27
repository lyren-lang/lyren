# Programs of polymorphic inputs

The [value programs](values.md) of inputs that stay
[polymorphic](../../../lyren/generate/polymorphic.md).

| Program | Shows | Observed |
| --- | --- | --- |
| polymorphic_uses | One input at two types, handed on, and one with two parameters in one binder. | `value ((7, true), (7, true), (true, 3))` |
| polymorphic_lent | The function reads a box that main keeps. | `heap+7 heap-7`, then `value 4` |
| polymorphic_owner | The same function takes a box and a word. | `heap+4 heap-4`, then `value 7` |
| polymorphic_effect | Each call logs. | `log seen` twice, then `value 3` |
| polymorphic_again | A recursive function hands its input to itself. | `value 5` |
| polymorphic_wrong | A function on `u32` alone. | unsupported instance at `inc` |
| polymorphic_outer | The input's result is a parameter of the function around it. | unsupported instance at the function |
| polymorphic_named | A name for the type of the input. | `value (7, true)` |
| generic_wide | 301 instances of generic functions, past 192 and 255. | `value 1188` |
| higher_container | `both`, `via`, `keeps`, `fuses` and `moves` over `option`, `result` and a recursive `list`. | `heap 12`, then `value ((ok 2, err 9), ...)` |
| higher_nested | Composed `option (option _)`, multi-parameter `either _ str`, untyped clause callback, `lift` and `{f := option}`. | `heap 0`, then `value ((some (some 14), ...)` |
| higher_owners | Owned `string` records (`admit`-style) and `option (box _)` through `via`, `keeps` and `both` in an arena. | `r+10 r+10 r-10 r-10`, `heap 0`, then `value ((ok ("Ada", 30), err "too young"), (some 10, some 10))` |

The checker rejects polymorphic_wrong as a type error at `inc` and accepts the others.
The evaluator gives the same values and drops for those that pass and `(3, 3)` for
polymorphic_outer.
