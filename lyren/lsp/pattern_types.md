# Types that a pattern leaves out

[lsp_types](pattern_types.lyr) shows the type the checker inferred for an
unannotated name. The [hint rules](../.x/spec/32-toolchain.md#inferred-input-hints)
cover clause inputs, arms of a `match` and a `let` that takes a value apart, including
products, labels and constructor arguments. Annotated names and `_` get no hint.

* In `| (x : u8, y) -> x`, a client that requests inlay hints shows `: u32` after `y`.
* Hover shows `y : u32`. If the type can be written there, the text goes on with how, and
  what of the pattern has to stay, as `Insert y : u32 here. Keep one positional product
  input.` [pattern_advice.lyr](pattern_advice.lyr) has the words.
* A code action of the kind `refactor.rewrite` writes the type. A part of a product and a
  name in a group of its own get ` : u32` behind them, any other name parentheses, so
  `b := y` becomes `b := (y : u32)`. Only text in front of the name and behind it is added.

The checker and the settling filter must accept the current unit before it shows
types. A length hidden by another binder cannot name the type of a pattern.
A callback can still bind a length of its own.

The server checks a copy of the unit with the edit. The [comparison](pattern_summary.lyr)
uses pattern shape and usage, resolved binders and declarations, types, exclusive
loans and numeral instantiations. An unprintable type, a proof trace or a nonempty
table of other [evaluator answers](../elaborate/answers.lyr) leaves the hint read-only.
Here are other examples of types shown without an edit.

| Pattern | Shown | Why nothing offers to write it |
| --- | --- | --- |
| `_ xs` below the same type | `xs : array u8 _` | The length has no name here |
| `a` below `a -> a`, for the input `a` | `a : a` | The type would name the input itself |

A document that [imports](README.md#imports) is checked as one unit with its files, which
`lyr lsp joined` gives. A unit over 96 KiB goes without its comments, so its places are
not those of the document, and it shows no types. Neither does a document that the
checker rejects, since the checker leaves no types then.
