# Line width

The layout of lyren/syntax never breaks a line for its width. Between
deciding that layout and writing it, the filter visits the tree outside
in and breaks each line that passes 88 columns where the tree offers a
break. It counts columns as the [alignment](README.md#alignment) after it does, two
for a wide character such as kana or Han, as in
[columns.in](../../tests/compiler/fmt/columns.in). A trailing comment
does not count, as in the [width rule](../../.x/lint/core/code_width.lyr). A
line ends wherever the layout writes a break, also before a string that
follows the name `raw`, which the layout keeps on a line of its own. A
[program in a raw text](README.md#programs-in-raw-texts) and a block of a page that
stands further in have as many columns less as stand in front of their lines. `lyr fmt`
says so with a byte 253 and the number of columns in front of the source.

- The type of a declaration leaves the line of the name once the line
  passes the limit up to the `:=`, or up to a value of one token. It
  starts the next line one level in.
- A type that does not fit there either breaks after its arrows, one level
  further in. Each quantifier starts a line and ends it with its arrow,
  unless all that follows fits on the line, and the other steps fill
  lines. The binders of a quantifier that is too long fill lines one more
  level in. A type inside parentheses, alone or as a component of a product,
  follows these arrow rules once the group opens, before a binder can break
  across lines. Inside parentheses the lexer may open a block for recovery
  after the first arrow. Indent each continuation one more level so it
  stays in the same step. A quantifier already signals a type.
- A value starts the line after its `:=` once the line passes the limit
  before a group opens that could break. A function type as a value breaks
  like the type of a declaration.
  A handler also starts that line if the type in front of it has to
  break, so its steps stand further in than the lines of the type.
- A clause header that passes the limit fills its line pattern by
  pattern, then with the result type and the guard. The item that would
  end past the limit starts a continuation line one level past the bar,
  unless it is the first after the bar. A group that would not fit there either breaks
  like a value where it stands, and the header goes on behind its closing delimiter. The
  binders of a quantifier break in the same way. The last line keeps the arrow,
  and the opening delimiter of a body that is a group. The lines inside
  the body move one level in, below the line that now introduces them.
- A [constructor](../../tests/compiler/fmt/constructors.in) with implicit
  inputs and a result keeps its inputs and payload on the line of the
  name through the colon if they fit. Otherwise they fill lines as in a
  clause header. If the result does not fit on the last line, it starts
  one level past the bar on the next line.
- A clause whose arrow's line still passes the limit moves its body to
  the next line, one level past that line, and the lines inside the body
  move one level in with it. A body that is a group stays on the arrow's
  line and breaks like any other group. A type as a body follows the arrow rules
  of a declared type, one level past the line that it starts.
- A group that stays on its line breaks once that line passes the limit.
  Its content, or each component of a product, starts a line one level
  past the line that opened it, and the closing delimiter starts a line
  at that line's level. Inner groups break in turn while their lines
  still pass the limit. Only the [names of an import](README.md#names-of-an-import) and the
  components of a group of numbers alone share lines.
- Operators break before a group next to them, if they join a value, a body or the
  content of a group whose line passes the limit. Each operator of the loosest
  power starts a line, one level in, and a tighter one stays with its operands, as in
  [operators.in](../../tests/compiler/fmt/operators.in). A single operator stays
  if one of its two operands would not fit on a line, and `|` always does.
- In a body, a value starts the line after its `:=` only if none of its own breaks
  makes the line fit.
- The value behind a `:=` breaks before a group in front of it. A pattern
  such as `(first, second)` and a type such as `(list route, list name)` stay
  whole unless the line passes the limit without them. The scope of a
  declaration, such as `{pub}`, never breaks.
- A multiline string breaks no line of its own. The line that opens one
  ends at its first line break and the line that closes one starts after
  its last, where its [closing quotes](README.md#multiline-strings) will be, and
  each passes the limit on its own, as in
  [strings.in](../../tests/compiler/fmt/strings.in).
- The arguments of an application share its lines while they fit. Where a line of them
  passes the limit, the widest group that opens on it breaks first, or the last one of
  several, and what follows continues behind its closing delimiter. A number in
  parentheses, as in `(-1)`, never breaks.
- A call that still passes the limit after all other breaks leaves the function on its
  line. The arguments fill lines one level in, as in
  [overlong.in](../../tests/compiler/fmt/overlong.in). An operand keeps its line, unless
  it stands alone behind an operator that starts one.
- A result type or a guard that passes the limit on a line of its own, up to the arrow or
  the delimiter that opens the body, breaks like a value. The body follows the last of its
  lines.
- The function type of an input or a field, as in `(g : a -> b)`, leaves a line that it
  starts and that passes the limit. It breaks after its arrows like the type of a
  declaration, one level in, as in [arguments.in](../../tests/compiler/fmt/arguments.in).

For example, [wide.in](../../tests/compiler/fmt/wide.in) holds

```text
let hangs := | (value : u32) -> combine value (value + 1) (value + 2) (value + 3) (value + 4) value1
let record := | () -> (port := 8080, retries := default_retry_count, timeout := default_timeout_in_milliseconds,)
let boundary := | (count : u32) (format : integer) (x y : u32) (expected : (u32, u32, u32, u32)) : u32 -> match check_divisor y with | zero_divisor -> mismatch format x y | nonzero evidence -> count + 1
let euclidean : ∀ (v u : level) (a : type v) (r : a -> a -> type u) -> symmetric v u a r -> transitive v u a r -> ∀ (x y z : a) -> r x y -> r x z -> r y z := | v u a r s t x y z p q -> t y x z (s x y p) q
let ill_typed_branch : infer (choose (bit true, number 2, bit false)) = no_result := refl
let combined := combine first_value second_value third_value fourth_value fifth_value sixth_value sum
```

among other declarations, and `lyr fmt` prints them as

```text
let hangs :=
  | (value : u32) ->
    combine value (value + 1) (value + 2) (value + 3) (value + 4) value1

let record :=
  | () -> (
    port    := 8080,
    retries := default_retry_count,
    timeout := default_timeout_in_milliseconds,
  )

let boundary :=
  | (count : u32) (format : integer) (x y : u32) (expected : (u32, u32, u32, u32))
    : u32 -> match check_divisor y with
      | zero_divisor     -> mismatch format x y
      | nonzero evidence -> count + 1

let euclidean :
  ∀ (v u : level) (a : type v) (r : a -> a -> type u) ->
    symmetric v u a r -> transitive v u a r ->
    ∀ (x y z : a) -> r x y -> r x z -> r y z :=
  | v u a r s t x y z p q -> t y x z (s x y p) q

let ill_typed_branch :
  infer (choose (bit true, number 2, bit false)) = no_result := refl

let combined :=
  combine first_value second_value third_value fourth_value fifth_value sixth_value sum
```

A single word longer than the limit keeps its line.

The pass reads at most 131,072 token steps per source, or four for each token of a
source with more than 32,768 of them. Each line it
measures, each header it fills and each body it moves pays for the
tokens it read, and once the steps run out the remaining lines keep the
layout's breaks. A source of 58 KB from the syntax library takes fewer
than a quarter of them, while 5,000 groups of `(a)` on one line used to make
each break measure most of the line again until the filter ran out of
fuel and printed nothing.

The steps count tokens, not what each costs in fuel. So
[rows.lyr](rows.lyr) finds once per source whether a comment or the name
`raw` makes a token start a line, and it looks for the last line that the
layout itself starts no further back than it did before: in an expression
with a comment on each line that line can be thousands of tokens back. The
fuel grows with the length of a source, and one near the limits takes less
than half of the 35 billion units that the filter has. Wide characters cost
the most: 5,300 functions with such a name and a comment each, 262 KB, take
16 billion.

The decisions read only the tree, the tokens and the comments, never
the whitespace of the source, so the result is still a fixed point and
a line break inside a step still never changes it. The signs that a
[block](../syntax/README.md#blocks) leaves out take no column, as in
[blocks.in](../../tests/compiler/fmt/blocks.in).
