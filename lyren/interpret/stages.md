# Values at build time

How the [reference evaluator](README.md) gives the `comptime` expressions of
a unit their values. [Its rules](../elaborate/stages.md) are those of the
filters before it, and [stages.lyr](stages.lyr) holds the code.

Every request that runs a unit first evaluates its `comptime` expressions,
in the order of the tree, an inner one before the one around it, also in
code that `main` never reaches. Each is evaluated once, and every use reads
that value from the table of resolutions, which holds 1,024 records. Past
them a use evaluates its expression again, to the same value.

Request `S` stops there and prints `accepted`, for a check that runs no program. Request
`K` writes the tree image again with each value as a literal in the place of its
expression, for the [generator](../generate/), which knows nothing of `comptime`. It
writes the literals once every expression has its value, since an outer expression reads
the scalar of an inner one. [built.lyr](built.lyr) writes `true`, `false`, a text, an
integer of any width, a `char` as `'\u{0000e9}'`, an `f32` or an `f64`, and an array or
a tuple of these. It writes a floating number as its bits,
`bits.f64 4602678819172646912` for 0.5, which also spells an infinity and each NaN. For
a `float 16`, a `float 128` and a fast type, whose bits no program can state, it writes the
significand and a power of two, as in `0x600p-10`. No rounding changes that number. An
infinity is one beyond every format, and the checker tells the type.
[composed_literals.lyr](composed_literals.lyr) writes `()`, options, results, sums,
records and functions of the unit, as a program would: `some 3`, `circle 2` or
`point (x := 1, y := 2)`. A processor feature is its name, `avx2`. Bytes are `bytes "a\xff"`, a
function with some of its arguments is `add (40)`. For clauses, request `K` writes a
leaf that refers to the original clause list by its node number. If they name locals of
the function that made them, [captured_literals.lyr](captured_literals.lyr) puts a `let`
for each of those in front, with its written type and its value. The generator then
resolves the names of the clauses without the locals around `comptime`. An integer of
another type than `u32` stands after the name of its type, as in `u8 7` or `nat 7`, and
in an array the first element alone does, as in `[u8 7, 9]`. Under the written type of a
`let` a number needs no name, and neither does one in a record or a sum without type
parameters, whose declaration tells its type.

A `none`, an `err "no"` or a constructor does not tell the whole type of the value. The
checker does, in the [answers](../elaborate/README.md) that the generator reads after
the table, and `tell_stages` in [told.lyr](../generate/told.lyr) marks the literal with
it. So it does with a `fin n` and a width without a word, such as `u5` or `i24`, whose
literals are the digits alone, and with a text that is a `str`. A type that holds a loan
or a type parameter has no mark, so a `none` there is an `option u32`.

Any other value is unsupported there: a NaN of the three types without bits, a `rat`,
and clauses with cleanup marks. If neither the source nor the value tells the type of a
capture, the literal is written and its detail says so. The generator refuses that one,
see [functions as values at build time](../generate/stored.md#from-the-build). The
checker refuses a declared `comptime [1, 2]` whose use would tell the type, as it does
without `comptime`. A unit that declares `bits`, `f32` or `f64` itself, or binds one
with a `let` or as an input with a type, has no literal for a floating number. A value
that owns a resource, a loan or a future is unsupported for every request, since the
program may use it many times. A function value can still keep a view of a resource that
the build dropped. Resources get their numbers once for the build and `main`, so a call
of it is `invalid 5`, as it is at run time.

A function that asks `cpu.find` for a [feature](../elaborate/features.md) has no value here:
the build would keep the answer of its own processor. It is `comptime unsupported 2`.

An expression without a value stops the build and `main` does not run:
[chapter 16](../.x/spec/16-division.md) and
[chapter 30](../.x/spec/30-execution.md) say that an unhandled failure
at comptime gives no value. The line names the phase, as in
`comptime failed "zero"@174` or `comptime limit 6@252`. What the failure
owns is dropped then, as what a failure of `main` owns is. If it holds a
number that [no type has rounded](floats.md#literals), the build ends as a
run does, `comptime unsupported 1`. A value may hold one, which takes its
type where the program uses it.

`lyr` shows [the row of a run](README.md#reports-for-lyr) there, also for
a unit without `main`. A limit comes without the advice to compile the
program, since `lyr build` takes these values from the evaluator.

All of a unit's values together may take 1,000,000 of the 2,000,000 steps.
This leaves `main` as many again and keeps the whole run within the native
fuel. Other limits are shared, so a build that fills the value records
leaves `main` fewer. [Chapter 52](../.x/spec/52-comptime.md#logical-work)
requires an independent meter per outer demand, charging the same ordered
work on a hit or a miss. The [trace model](../.x/tests/models.md#build-work-model)
exercises this rule separately. The tree walk above also visits nested
markers in branches that a build computation would skip.

## Code in its place

Request `X` is for a build of a unit with [typed quotations](../elaborate/quotes.md). It
takes the marks of the checker, which are the answer to its request `M`, in front of the
tree and the solved types. Its answer starts with one of these:

| Answer | Meaning |
| --- | --- |
| `LTI7` | The tree, with the code of each splice where the splice was |
| `accepted` | No splice of the program has code to put in place |
| `R` | The trace of an evaluation that came to no end, for the message |

[expanded.lyr](expanded.lyr) finds the splices that stand in no quotation and evaluates
their arguments. The locals around such a splice have no value then, and none is needed:
the [group filter](../elaborate/phases.lyr) has checked that no code depends on one. What comes
out is a clause of a quotation with its captures. [code_copies.lyr](code_copies.lyr) copies its
body to the end of the tree and goes on with the splices in it, and
[code_values.lyr](code_values.lyr) writes what the build knows. At the end
[code_order.lyr](code_order.lyr) moves each copy right in front of the splice whose place
it has, since the checker reads some things by the order of the records. It leaves out the
argument of that splice, and so a `comptime` in it asks for no value any more.

Most of a copy is as the source has it, also its spans, so a message about it shows the
quotation. What differs is what the new place could change:

| In the source | In the copy | Since |
| --- | --- | --- |
| A name `n` that the code binds | `n@7`, which no source can spell | It could take a name of the code that comes there |
| A name `n` that has the value 5 in the build | `u32 5` | The program has no such name, or another local with it |
| A name of a declaration | A link to the declaration | A local around the splice can have that name |
| `3` in `expr u8` | `u8 3` | The type of the code had told that of the number |
| A place `n` that something may lend | `(let n@8 := n; n@8)` | A call of the code gives the value and not the place |

Numbers around the splice name their scalars too, since a use in the quotation may have
told them. What a name denotes and what type a number has come from the
[marks](../elaborate/marks.lyr), see [code_marks.lyr](code_marks.lyr).

The filter shows neither that the copy has its type nor that an owner goes one way. The
checks that follow do. It only keeps what they cannot know, and leaves a splice alone if
it cannot do so.

A unit can make code without an end. So a build has these limits, and the message names
the splice of the program that reached one:

| Limit | Count |
| --- | --- |
| Splices inside one another, for one splice of the program | 64 |
| Nodes of the tree that one splice puts in place | 32,768 |
| Steps for the code of all splices | 1,000,000 |
| Nodes and height of the whole tree | Those of any [source](../elaborate/limits.md) |

```text
code_nested.lyr:12:5  warning[N36] Not completed: the evaluator's limit on the code of a splice was reached
  |     splice (power 100 (quote y))
  |     ^
```

[The programs for these rules](../../tests/next/rules/types/transcript.txt) run in both ways
where the evaluator has the steps for it: [names](../../tests/next/rules/types/code_names.lyr),
[values](../../tests/next/rules/types/code_values.lyr),
[numbers](../../tests/next/rules/types/code_numbers.lyr),
[places and owners](../../tests/next/rules/types/code_moved.lyr) and
[effects](../../tests/next/rules/types/code_ordered.lyr). The evaluator keeps the calls, so it
is an independent answer.

## Owners that live on

A program says nowhere where the file of `size (view (open 1))` ends. The checker finds
the [expression](../elaborate/loans.md#owners-without-a-name) at whose end it goes, and
the answers to request `E` have a row for it. [lasting.lyr](lasting.lyr) then changes the
tree as if the program had a name for the file:

```text
let n := size (view (open 1));
let n := (let t := open 1; size (view t));
```

The evaluator runs this tree, and request `K` writes it for the generator. So the scopes
and the failures that both know do the rest. The name keeps the node of `open 1` and
is spelled as the source from there to the end of the expression, so it hides no name of
the program. A value that runs before the owner gets such a name too, in front of it.

[next_coda](../coda/README.md) reads the tree as it was. It keeps what is made for a loan
to the end of the scope and compiles no value whose drop prints.
