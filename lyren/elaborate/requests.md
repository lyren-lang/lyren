# Requests to the settling filter

[The checker of the next dialect](README.md)

The settling filter reads a checked image, then the tree image, and answers the letter
in front of them:

| Request | Answer |
| --- | --- |
| `C` | `accepted`, or the verdict and its source offset |
| `W` | The line of `C` and, after a verdict, the [reason](README.md#reasons) for it. After `accepted` come the [arms that never start](effects.md#race-arms-that-never-start), as in `warned race@407 2`, and the [effects named in vain](effects.md#effects-named-in-vain), as in `warned effect@21 8` with the bit from [masks.lyr](masks.lyr) |
| `I` | The line of `C` and, after `accepted`, the [values of index parameters](indices.md#reading-the-index-of-a-use) |
| `J` | The same and the [equations from call arguments](indices.md#reading-the-argument-equations), if the image has marks. With `K` it also shows [which input solved a constraint](indices.md#which-argument-fixed-the-index) |
| `T` | The line of `C` and, after `accepted`, the type of the declaration `target`, as in `accepted : u8 -> u8 / fail u16` |
| `E` | What the later stages read, see below |

A type that holds a region, a type parameter that no binder in it makes, two effects
without an order or anything else without a faithful spelling, see
[spelling.lyr](spelling.lyr), leaves `accepted` alone, so a line never shows part of a
type.

## What the later stages read

Request `E` writes, for a unit that `C` accepts, what the reference evaluator reads
after the tree image and the generator after its table. After `LTR9` comes a count of
resolutions and a pair for each. The [image limit](tree.lyr) is 1,024
pairs in total. The checker keeps three words per row until it has selected
a name or lifetime end. Only the two node words travel to the readers.
First come [fields captured by futures and closures](owned_paths.md#fields-in-futures-and-closures),
each selection and its future call plus two, and [arrays lent as
slices](slices.md#what-is-missing), each place and four times its length plus three. Replay these in order before reading
marks or moves. Request `K` of the evaluator already includes the bindings.
A `default` call names its node and the nominal declaration whose unit entry it runs.
A [dictionary place](dictionaries.md) names its node and the name chosen for it.
An [unnamed owner](lasting.lyr) gives its node and the expression where it ends
plus one. Next come the node and type of each numeral
checked against a type or given one by its uses or by default. A local name in this list
reads the bound numeral at the indicated integer width, and the name of a declaration
that [varies](fractions.md#declarations-that-vary) its value at that type. A range
`xs[a..b]` and the name `vec.view` are here too, with the type of the elements that the
slice lends, which [decides how it shows](../interpret/arrays.md#how-they-show). A zero
ends the list. Next comes each product and each numeral that makes a value of the type
[expected](products.md#expected-records) and the name node of the declaration of that
type. Between these rows stands each name of a declared overload set, or of a type with
clauses, with the first clause of the group that the use chose. A zero ends them. Then
comes the argument of each conversion of an integer and the type that it has there, and
a zero. All of them are little-endian words. The type is its width, with 65,536 more for
a sign and 262,144 more for a floating one, and 262,166 for a `rational`. A numeral of a
`fin` or of a fast type has no row. From 16,777,216 on, the type is that of an input of
the function around the numeral, which [each call chooses](awaited.md#a-number-that-the-calls-fix).
The rest is the number of the node that names the input, counted from the first node.

The next list marks `xs[i]` with a nonliteral index, shifts with a nonliteral count and
divisions that needed proof. Each index or count is in bounds and each divisor is
nonzero. A marked natural difference is an infix node whose right operand
is at most its left. The mark belongs to the operation, separate from a
numeral's type on either operand. It also marks conversions checked at runtime, [`spawn`](tasks.lyr) when its task
may run on a copy of memory, each `p.x` that [moves out of p](rules.md) and each local
lent to a letter for reading or exclusively, as `x` in `id x` or `some x`. A scope is in
it if it lends the place that its body names while the tree [shows a
call](handlers.md), as `with h (p)` in `(with h (p)).size` after `let h := alloc r`. A
zero ends the list.

Then come fields and elements lent exclusively by type, as `p.y` in `| p -> p.y`
returning `mut {r} u32`, names that pass on a loan or are lent exclusively to a letter,
and a zero.

Then comes what each use of a declaration gave its inputs `{n : nat}`, four words each,
and a zero: where the name of the use starts and the name node of `n`, then the name
node of an input of the declaration around the use and how often it is taken. One row
for each such input comes first, and a row with a zero and the number to add ends each
index.

After the zero come the types that uses gave the type parameters which an [entry
names](handlers.md#entries-with-parameters), and a zero: where the name of the use
starts, the name node of the parameter and the type. An array literal whose elements are
options, results, sums, tuples or of a type with arguments has such a row for their type
under its own node. So has a `let` without a written type under the name that it binds,
if its value is of such a type and leaves a part open or ends in arms, and so has a
`comptime e` of such a type or of an array of them under its own node.
A cell in one of these types has the head `17, 0, 1` followed by its
element type. For example, `ok 5` needs the error type of
`result u32 (cell u32)` even though the value holds no cell.
A numeral whose uses settle a closed `fin n` has no number form. Its
standalone row names the number node under any sign and gives the words
`14, n, 0`. The [generator](../generate/told.lyr) reads the bound when
lowering the [numeral](../.x/tests/inference/numerals/bounded.lyr).
`write_type` in [answers.lyr](answers.lyr) lists the three words of each
part of a type.

Next come the attempts around [several failures](results.md#several-failures), each by
where it starts and the type of its error, and a zero.

The last list pairs a name node with its access. Codes 1 and 2 mark an
input bound without a written type as a shared or exclusive loan. Code 3
marks the use that moves a whole outer local into a closure or future.
A zero node ends the list. Any other unit makes `E` write nothing and trap.

The checker records that move once as a pending row of kind 33.
A [field move](field_moves.lyr) has a row of kind 25 on the selection.
The selection occurs twice if a loan or a destructor needs the remaining
fields to stay in place. Other nodes with kind 25 can record loans.
Direct Coda reads both kinds from `M` and marks the selection once.
The evaluator and generator receive the same uses through `E`, with
field moves in the list of places above. Each reader indexes by syntax
node, so a shadowing name gets no mark. Absence of a mark does not
establish a loan.

```text
$ printf I | cat - lyren/.x/tests/guards/log.lyr | parse > log.image
$ printf C | cat - log.image | elaborate > log.checked
$ printf C | cat - log.checked log.image | settle
rejected effect@407
```
