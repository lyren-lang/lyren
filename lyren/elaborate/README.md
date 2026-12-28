# Next-dialect checking

This library checks a complete next-dialect tree from the
[syntax library](../syntax/) without running it. It covers the fragment
that [pure guards](../.x/spec/06-guards.md) need: typed clauses, nominal
types, options, shared and exclusive loans, effects and ownership. S0,
C0 and the [dependent checker](../compiler/dependent/) keep their own
rules.

[lyr check](../build/next.md) runs
the filters below on a file or on several that it joins.

The parse filter builds a tree image for the checker. The files in
[parse.files](parse.files) give the source order. The filter reads
[notation and typed macros](notation.md), links [modules](modules.md),
joins [clauses by pattern](declarations.md) and resolves scopes,
`comptime`, [operations](host.md) and [handlers](handlers.md).
It also moves [text patterns](guards.md#text-patterns) into guards, writes
[templates](templates.md), [extractors](guards.md#extractors), chains of comparisons,
[spreads](products.md#spreads), [derived functions](derivations.md),
[lazy inputs](calls.md#lazy-inputs) and [typed quotations](quotes.md) out and opens the
scopes of
[destructors for locals and inputs](declarations.md#destructors).
[lyr expand](expansions.md) shows what it writes for a file, and
[rereading.lyr](rereading.lyr) which declarations an edit
[leaves alone](../syntax/reread.md).

The checker comes in two units, since one does not fit the wide
compiler's limits with room for more rules. The first checks scopes,
types, effects and ownership and writes a *checked image*. The second,
the settling filter, reads that image with the tree image, makes the
checks that need only finished types and prints the verdict.

A written function type gives a leading field path its receiver. For example,
`let side : mut (left : u32, right : u32) -> mut u32 := .right` checks as
`| p -> p.right`. A chain such as `.user.name` keeps the loan through both
fields. See the [projection cases](../.x/tests/ownership/projections/places.lyr).
In a pipeline such as `person |> apply .age`, the stage takes the same
clause as `person |> apply (| p -> p.age)`. The [piped input](../.x/tests/inference/pipelines/inputs.lyr)
can give the clause its receiver type through the signature of `apply`.

The list [check.files](check.files) names the files of the first and
[settle.files](settle.files) those of the second, see [Add a file](#add-a-file). Both
start with `lyren/syntax/arena.lyr`, [tree.lyr](tree.lyr) and the first six of these.

1. [arena.lyr](arena.lyr) holds the registers, tables and limits that the
   [group filter](#recursive-groups) shares, and the checks that the settling filter
   makes, as the sum `unsettled`. [refusals.lyr](refusals.lyr) holds the verdicts, and
   [allowance.lyr](allowance.lyr) counts the steps, the depth and the native stack that
   a walk may still take.
2. [words.lyr](words.lyr) names the codes of the prelude words and compares
   names. The [reference evaluator](../interpret/) shares it. The words
   are spelled once, as the table `install_prelude` of
   [leaves.lyr](leaves.lyr), so a new prelude word is one more entry, and its
   code is its place in the table.
   [members.lyr](members.lyr) reads `str.len`, and [exits.lyr](exits.lyr) a status.
3. [print.lyr](print.lyr) writes text, decimals and words. The evaluator
   and the guard replay share it.
4. [types.lyr](types.lyr) builds and reads type records.
   [families.lyr](families.lyr) reads the types with parameters, and
   [record_families.lyr](record_families.lyr) the records among them.
   [contents.lyr](contents.lyr) tells what a type contains, also inside a declared one:
   a cell, a mutex, a lock, a guard, a duty or a function. A rule that has to know asks
   it, while `holds_kind` of types.lyr reads only the arguments of a declared type and
   answers for unknowns, type parameters and the forms that a declaration may have.
   [copies.lyr](copies.lyr) tells which values copy, and [copied.lyr](copied.lyr)
   which type parameters a function copies. [loanless.lyr](loanless.lyr) tells
   which ones hold no loan, and [sent.lyr](sent.lyr) which ones go to a handler.
   [decided.lyr](decided.lyr) holds the type of a decision and of the name of a proof.
   [lengths.lyr](lengths.lyr) reads the index of an array or a `fin`: a number,
   or an input `n` of a declaration, and [carriers.lyr](carriers.lyr) the type that a
   refinement selects from. [tags.lyr](tags.lyr) counts the states of a sum, and
   [code_types.lyr](code_types.lyr) tells the type of [code](quotes.md).
5. [nodes.lyr](nodes.lyr) reads numerals, patterns and records in a tree,
   which needs no type. [bindings.lyr](bindings.lyr) tells the metadata of an export
   from a constant.
6. [masks.lyr](masks.lyr) holds effect sets and what the other files read and
   make them with. [marks.lyr](marks.lyr) notes the type and the meaning of
   each node for the filters behind the checker, which read them with
   [marked.lyr](marked.lyr). The settling filter goes without.
   [rows.lyr](rows.lyr) compares and joins sets that name variables, regions and
   payloads, and solves the variables of one. [captures.lyr](captures.lyr) makes the
   sum of several failures.
7. [unify.lyr](unify.lyr) copies and unifies types, in the [walks](walks.lyr) that meet
   a shared part once. [function_regions.lyr](function_regions.lyr) tells whether a
   function lends what the type that it meets says. [region_calls.lyr](region_calls.lyr)
   gives the result of a call the region of what it was passed, or of what a function
   with some of its arguments holds, and takes from a clause without a written result the
   regions that it cannot promise. [inner_regions.lyr](inner_regions.lyr) reads the region
   of a loan inside an argument, [letter_regions.lyr](letter_regions.lyr) lets a function
   tell its region through a type letter, and [region_names.lyr](region_names.lyr) finds
   the names.
8. [numerals.lyr](numerals.lyr) and [open_texts.lyr](open_texts.lyr) solve the type of a
   literal from what uses it, and give it the default last.
9. [candidates.lyr](candidates.lyr) selects a candidate of an overload set
   by the head of its input.
10. [literals.lyr](literals.lyr) decides which numerals a scalar type holds, and
    [char_types.lyr](char_types.lyr) types a [character](characters.md).
11. [scope.lyr](scope.lyr) keeps the stack of locals and finds locals and
    declarations by the rows of [spellings.lyr](spellings.lyr). The parse filter tells
    with [names_alike.lyr](names_alike.lyr) which [spellings](names.md) are one name.
12. [flow.lyr](flow.lyr) joins what became of each name where the paths of
    match arms, `∧`, `∨` and failures meet.
13. [loan_types.lyr](loan_types.lyr) reads from the type of a callee which
    loans its result may keep.
14. [loans.lyr](loans.lyr) keeps the [loans](loans.md) that values hold past
    a call and marks the names whose loans the owner ended.
15. [uses.lyr](uses.lyr) tells which loans a use of a place ends, and which a
    body that runs later captures. [usages.lyr](usages.lyr) and
    [erasure.lyr](erasure.lyr) count `x @ 0`, `x @ 1`, `x @ q` and erased inputs.
    [claims.lyr](claims.lyr) reads what an input asks to be [proved](propositions.md),
    [function_claims.lyr](function_claims.lyr) compares function types there and
    [lemmas.lyr](lemmas.lyr) checks the functions that prove it.
16. [parts.lyr](parts.lyr) tells which part of a value holds a loan.
17. [passing.lyr](passing.lyr) moves the loans of the arguments into a call's result.
    [stores.lyr](stores.lyr) tells which the call may store, [payloads.lyr](payloads.lyr)
    which a failure carries, [caught_loans.lyr](caught_loans.lyr) which an attempt keeps.
18. [ownership.lyr](ownership.lyr) decides how a use treats a place, walks the
    arguments of a call, whose places it lends to the call, and orders those
    of a pipeline. [callbacks.lyr](callbacks.lyr) tells when the last comes first,
    or only its type.
19. [effects.lyr](effects.lyr) solves effect variables per call and checks
    handler scopes. [allowed.lyr](allowed.lyr) tells whether the row around a place
    lets it [fail](effects.md#checks).
20. [expressions.lyr](expressions.lyr) checks names, applications, groups,
    sequences and their local bindings and clause values. A call checked
    against a type meets it before its arguments.
21. [operators.lyr](operators.lyr) checks the infix operators on integers
    and truth values and `¬`, and [conditions.lyr](conditions.lyr) what a guard
    or `decide_bool` [states](guards.md#guards). [decisions.lyr](decisions.lyr) checks
    [`decide`](propositions.md#decisions) and its patterns `yes` and `no`.
22. [exact.lyr](exact.lyr) checks what `nat` and `int` take less than a type
    of a fixed width, gives numerals alone their default, as
    [fractions.lyr](fractions.lyr) does for [decimals](fractions.md), and tells which
    exact numbers may request storage.
23. [bits.lyr](bits.lyr) checks the shifts, `~` and what `&`, `|` and `^` ask
    beyond the rule of a sum.
24. [division.lyr](division.lyr) checks `div`, `mod`, `quot` and `rem`, and
    [fused.lyr](fused.lyr) `fma`.
25. [lane_words.lyr](lane_words.lyr) and [lanes.lyr](lanes.lyr) check
    [vectors and masks](lanes.md).
26. [conversions.lyr](conversions.lyr) reads guards for integer conversions and
    [guarded_indices.lyr](guarded_indices.lyr) for `fin` inputs.
    [refinements.lyr](refinements.lyr) checks [refinements](refinements.md) and
    [stepped.lyr](stepped.lyr) their [transitions](transitions.md).
27. [arrays.lyr](arrays.lyr) checks the type of an array, its literal, the
    element `xs[i]` and `stack.array t n`. [places.lyr](places.lyr) tells which places
    may change and [elements.lyr](elements.lyr) what a pattern reads in place.
28. [slices.lyr](slices.lyr) checks the type of a slice and the range `xs[a..b]`.
    [part_ranges.lyr](part_ranges.lyr) does the range of a part, as `p.xs[a..b]`.
    [views.lyr](views.lyr) keeps a call that needs an array
    [as a slice](slices.md#what-is-missing) until its loans have met.
29. [guards.lyr](guards.lyr) checks arms, and [joins.lyr](joins.lyr) joins types.
30. [forms.lyr](forms.lyr) reads the type that a tree denotes, and
    [holes.lyr](holes.lyr) refuses a lone `_` in the place of a value.
31. [calls.lyr](calls.lyr) and [limits.lyr](limits.lyr) tell
    [how often a function may run](calls.md).
32. [kinds.lyr](kinds.lyr) binds the type parameters that braces name, and
    [polymorphic.lyr](polymorphic.lyr) reads the types of
    [polymorphic inputs](declarations.md#polymorphic-inputs), from which
    [patterns.lyr](patterns.lyr) finds the constructors they name.
    [local_types.lyr](local_types.lyr) gives a
    [local function](declarations.md#local-functions) parameters of its own.
33. [arguments.lyr](arguments.lyr) reads the type arguments that braces write.
    [forwarding.lyr](forwarding.lyr) tells which letters may stand for a linear value.
34. [binders.lyr](binders.lyr) binds the inputs of a clause, and
    [awaited.lyr](awaited.lyr) one [whose type nothing tells](awaited.md), which
    may become a type parameter. [letters.lyr](letters.lyr) gives a signature-free
    function the parameters for what its body leaves open.
35. [declarations.lyr](declarations.lyr) checks declarations, from `elaborate_unit` on,
    and [callees.lyr](callees.lyr) once more in
    [another order](limits.md#a-second-reading) if they nest too deep.
36. [records.lyr](records.lyr) checks record declarations with field
    initializers, records by label, projections and what `default` runs.
    [record_literals.lyr](record_literals.lyr) constructs one from
    `(x := 1, y := 2)` where its type is [expected](products.md#expected-records),
    [field_moves.lyr](field_moves.lyr) follows which fields left a local and
    [demands.lyr](demands.lyr) lends one where a loan is needed. [taken.lyr](taken.lyr)
    keeps one behind a loan. [foreign.lyr](foreign.lyr) types a function whose body is
    [foreign](bindings.md#foreign-functions).
37. [sums.lyr](sums.lyr) checks declared sums and their constructors.
    [sum_inputs.lyr](sum_inputs.lyr) tells whether a function in a payload takes its sum.
38. [variants.lyr](variants.lyr) checks the patterns on a sum.
39. [results.lyr](results.lyr) checks the type `result t e`, its constructors
    `ok` and `err` and the patterns on them, and so `(a | b)` with `inl` and `inr`.
40. [products.lyr](products.lyr) checks products, their types and the
    patterns that take one apart.
41. [futures.lyr](futures.lyr) checks `join` and `race` over a product of
    futures.
42. [tasks.lyr](tasks.lyr) checks `with scope (e)`, `fork f` in it and `drop x`.
    [crossing.lyr](crossing.lyr) tells what may cross to such a task.
    [duties.lyr](duties.lyr) behind them follows the values of `linear x`, and
    [destructors.lyr](destructors.lyr) finds the [destructors](declarations.md#destructors).
43. [atomics.lyr](atomics.lyr) checks atomic cells and the orders of operations.
    [pointers.lyr](pointers.lyr) types the operations on [raw pointers](pointers.md).
    [mutexes.lyr](mutexes.lyr) checks [mutexes](mutexes.md) and their guards.
    [Sharing](sharing.md) covers counted owners, worker transfer and guards across waits.
44. [vecs.lyr](vecs.lyr) checks the operations on a
    [vec](vecs.md) and what an element may hold. [general.lyr](general.lyr) checks
    the [general `len`](slices.md#general-length) and [features.lyr](features.lyr) the
    [features of the processor](features.md). [cells.lyr](cells.lyr) checks `cell.get` and `cell.replace`,
    [exchanges.lyr](exchanges.lyr) [`mem.replace` and `mem.swap`](updates.md#replacing-and-swapping), and
    [updates.lyr](updates.lyr) the [writes](updates.md) `x := e;` and
    `p.y := e;`, into which the parse filter splits `(x, y) := e;` in
    [together.lyr](together.lyr), and [empty_places.lyr](empty_places.lyr) the places
    [without a first value](updates.md#places-without-a-first-value). It writes `(..p, y := e)` out too, see
    [spreads](products.md#spreads). [spans.lyr](spans.lyr) tells the parts of a place
    apart, for these and for loans of a field.
45. [regions.lyr](regions.lyr), [storage.lyr](storage.lyr),
    [writes.lyr](writes.lyr), [arenas.lyr](arenas.lyr), [owners.lyr](owners.lyr),
    [product_regions.lyr](product_regions.lyr)
    and [raises.lyr](raises.lyr), in this order, reject a box or a vec that
    outlives its [arena](regions.md). The last one also checks `.await`.
46. [constants.lyr](constants.lyr) checks `comptime e` and `splice c`, and
    [indices.lyr](indices.lyr) computes the index of a type, binds
    `{n : nat}` and finds it from the arguments. [endpoints.lyr](endpoints.lyr)
    unfolds the calls in the [ends of a path](indices.md#endpoints-of-a-path).
47. [host_words.lyr](host_words.lyr) lists the [operations of the host](host.md), and
    [host.lyr](host.lyr) holds their types. [requests.lyr](requests.lyr) holds those of
    the unit, [scoped.lyr](scoped.lyr) checks their [handlers](handlers.md), and
    [settled.lyr](settled.lyr) the work that follows the rest in a clause.
    [exposed.lyr](exposed.lyr) reads what a public binding shows.
48. [main.lyr](main.lyr) is the filter. It checks the `default` calls and
    writes the checked image.

The settling filter begins with [reading.lyr](reading.lyr), which imports the
[prover](../prove/README.md) and tells it what a unit computes and compares. All other
files of the filter are in one module with it. [asking.lyr](asking.lyr) asks for the
proofs of a unit and gives it the verdict `internal` if they are in doubt.
[declared.lyr](declared.lyr) reads the name of a constant for it.
[measured.lyr](measured.lyr) follows the lengths of slices, vecs and texts,
[sized.lyr](sized.lyr) that of a vec which may change,
[field_lengths.lyr](field_lengths.lyr) those that a field holds and
[field_writes.lyr](field_writes.lyr) which of them a write can change,
[predicates.lyr](predicates.lyr) what a refinement tells of a value,
[cases.lyr](cases.lyr) what its clauses say of a state with a payload,
[current.lyr](current.lyr) what is in a place now,
[place_paths.lyr](place_paths.lyr) which place is a part of another one and
[starts.lyr](starts.lyr) what a new record puts there. After masks.lyr come these.

1. [scope.lyr](scope.lyr) and spellings.lyr, the eleventh of the list above, find the
   declaration that a name in a layout query refers to.
2. [report.lyr](report.lyr) prints a verdict.
3. [residues.lyr](residues.lyr) decides whether two numerals have one value.
4. [escapes.lyr](escapes.lyr) reads what a text literal denotes or, when it
   is quoted, spells.
5. [coverage.lyr](coverage.lyr) checks that the arms of a match cover their
   subject and that each is reachable.
6. [external.lyr](external.lyr) checks an external binding's metadata
   record, [defined_bits.lyr](defined_bits.lyr) how much of its result a routine
   writes, and [pairs.lyr](pairs.lyr) the import against the export of a symbol.
   [target_arms.lyr](target_arms.lyr) checks a foreign function with an
   [arm for each target](bindings.md#arms-for-targets).
7. [bounds.lyr](bounds.lyr) checks what an array may hold and that an index is
   below the length, by its type or by a proof. It decides what becomes of a place
   without a proof.
8. [spelling.lyr](spelling.lyr) spells the type of the declaration `target`, with
   [spelled_sums.lyr](spelled_sums.lyr) for `(a | b)` and a decision, and
   [code_spelling.lyr](code_spelling.lyr) for the type of code.
9. [extents.lyr](../compiler/layout/extents.lyr) does the arithmetic of
   layouts, and [layouts.lyr](layouts.lyr) walks the types that a source
   writes with it. The evaluator and the generator join both files too.
   [packed.lyr](packed.lyr) says which fields a packed record may have.
10. [answers.lyr](answers.lyr) writes what request `E` gives the evaluator and
    the generator.
11. [settle.lyr](settle.lyr) is the filter. It loads both images and makes
    the checks in the order in which the checker left them.

A rule belongs in the settling filter when it only reads types that the
checker has finished and no later check depends on what it finds. Add a
constructor to `unsettled` with what the check needs, call `defer` where
the checker meets the form and match it in `settle_check`. The first
check that fails gives the verdict, also over a verdict that the checker
reached later, so the split does not change which error a unit reports.

Join each unit with [join.sh](../../.x/join.sh), as the workspace builder does,
and compile it with the [wide compiler](../bootstrap/c0/core/README.md#units-with-more-tokens),
which reads 1,835,007 bytes and 327,678 tokens. Joined, the checker takes
1,367,200 bytes and 261,100 tokens, the settling filter with the prover 733,300 bytes
and 153,400 tokens, and the parse filter 384,000 bytes and 76,200 tokens.
The [group filter](#recursive-groups) checks recursive groups before
any type, in a unit of its own.
Each filter reads a request byte first. Request `I` of the parse filter
writes the image of its source, and request `C` of the checker the checked
image `LTC1`, which [settle.lyr](settle.lyr) describes. Request `M` writes the
same image under the name `LTM1` and behind it the [marks](marks.lyr): for each
node its type and what a name denotes, so a filter that comes later computes no
type again. A unit with a verdict has no marks, and `M` gives it the image of `C`.
Where an index is no numeral or a value enters a refinement, both requests write the marks, since the prover reads
them, also beside a verdict.

### Index trace format

Checker request `K` adds an [index trace](index_trace.lyr) to the image of `M`
on success. After the marks come as many role bytes as there are four-byte
marks, in node order. A zero byte means no role was recorded. On failure
`K` gives the same image as `M`.

With only those roles the image starts with `LTK1`. With
[result or inner dimensions](indices.md#matrix-dimensions) it starts with
`LTK2`. After the roles comes a little-endian word counting the extra rows.
Each row has twelve bytes, in order.

| Bytes | Meaning |
| --- | --- |
| 0–1 | One-based syntax node number of the call head or argument |
| 2 | Dimension from the outside in, starting at 1 |
| 3 | Role, as for the outer length |
| 4–7 | Index from the instantiated function type before solving |
| 8–11 | Index from the context or argument |

The node number and both index words are little-endian. The checker
keeps up to 4,096 extra rows per unit and follows up to 64 dimensions.
Beyond either bound it continues checking without further detail there.
The settling filter reads both versions.

### Settling requests

The settling filter reads a checked image, then the tree image. Its request `C` prints
`accepted` or the verdict and its source offset. Its request `W` prints the same line
and, after a verdict, the [reason](#reasons) for it. Its request `I` prints
the line of `C` and, after `accepted`, the
[values of index parameters](indices.md#reading-the-index-of-a-use).
Request `J` adds the [equations from call arguments](indices.md#reading-the-argument-equations)
when the image has marks. With `K` it also shows
[which input solved a constraint](indices.md#which-argument-fixed-the-index).
Request `T` prints the line of `C` and, after
`accepted`, the type of the declaration `target`, as
in `accepted : u8 -> u8 / fail u16`. A type that holds a region, a type
parameter that no binder in it makes, two effects without an order or
anything else without a faithful spelling, see [spelling.lyr](spelling.lyr),
leaves `accepted` alone, so a line never shows part of a type. Its request `E`
writes, for a unit that `C` accepts, what the reference evaluator reads after the
tree image and the generator after its table: `LTR9`, the number of `default`
calls, then each call's node and the name node of the nominal declaration whose
unit entry it runs, then the node and the type of each numeral that was checked
against a type or got one from its uses or by default. A local name in this list
reads the bound numeral at the indicated integer width, and the name of a declaration
that [varies](fractions.md#declarations-that-vary) its value at that type. A zero ends
the list. Next comes each product and each numeral
that makes a value of the type [expected](products.md#expected-records) and the name
node of the declaration of that type, and a zero, then the
argument of each conversion of an integer and the type that it has there, and a
zero, all as little-endian words. The type is its width, with
65,536 more for a sign and 262,144 more for a floating one, and 262,166 for a
`rational`. A numeral of a `fin`
or of a fast type has no row. The next list marks `xs[i]` with a nonliteral index,
shifts with a nonliteral count and divisions that needed proof. Each index or count
is in bounds and each divisor is nonzero. It also marks conversions checked at runtime,
[`fork`](tasks.lyr) when its task may run on a copy of memory, each `p.x` that
[moves out of p](rules.md) and each local lent to a letter for reading or exclusively,
as `x` in `id x` or `some x`. A zero ends the list. Then come fields and elements lent
exclusively by type, as `p.y` in `| p -> p.y` returning `mut {r} u32`, names that pass
on a loan or are lent exclusively to a letter, and a zero.
Then comes what each use of a declaration gave its inputs `{n : nat}`, four words each,
and a zero: where the name of the use starts and the name node of `n`, then the name
node of an input of the declaration around the use and how often it is taken. One row
for each such input comes first, and a row with a zero and the number to add ends each
index. After the zero come the types that uses gave the type parameters which an [entry
names](handlers.md#entries-with-parameters), and a zero: where the name of the use
starts, the name node of the parameter and the type. An array literal whose elements are
options, results, sums, tuples or of a type with arguments has such a row for their type
under its own node. So has a `let` without a written type under the name that it binds,
if its value is of such a type and leaves a part open or ends in arms, and so has a
`comptime e` of such a type or of an array of them under its own node. `write_type` in
[answers.lyr](answers.lyr) lists the three words of each part of a type. Last come the
attempts around [several failures](results.md#several-failures), each by where it starts
and the type of its error, and a zero. Any other unit makes `E` write nothing and trap.

```text
$ printf I | cat - lyren/.x/tests/guards/log.lyr | parse > log.image
$ printf C | cat - log.image | elaborate > log.checked
$ printf C | cat - log.checked log.image | settle
rejected effect@407
```

The parse filter writes an [image](images.md) of the tree, and the page on the
[fragment](fragment.md) lists what the checker reads.

### Run the filters by hand

A boot builds every filter of this library and of the
[reference evaluator](../interpret/) and puts them in `workspace-tools`
beside `lyr`. For one source, from the repository root:

```bash
t=$(dirname "$(cat .work/boot-path)")/workspace-tools
printf I | cat - lyren/.x/tests/guards/fallback.lyr | "$t/lsp_parse" > image
printf G | cat - image | "$t/next_groups"
printf C | cat - image | "$t/lsp_check" > checked
printf C | cat - checked image | "$t/lsp_settle"
printf I | cat - checked image | "$t/lsp_settle"
printf M | cat - image | "$t/lsp_check" > marked
printf J | cat - marked image | "$t/lsp_settle"
printf K | cat - image | "$t/lsp_check" > traced
printf J | cat - traced image | "$t/lsp_settle"
printf E | cat - checked image | "$t/lsp_settle" > solved
printf L | cat - image solved | "$t/next_run" | "$t/next_observe"
```

To try a change without a boot, join the list of the changed filter, as in
`bash .x/join.sh lyren/elaborate/check.files`, compile it with the wide
compiler, lower it and link it.

### Add a file

A list `*.files` beside the sources names the files of each filter, one path a line in
the order of the unit. [join.sh](../../.x/join.sh) reads it for the boot, for the suites
and for a command by hand, so a new file is one new line in one list:

| Lists | Filters |
| --- | --- |
| [parse](parse.files), [groups](groups.files), [check](check.files), [settle](settle.files) | `lsp_parse`, `next_groups`, `lsp_check`, `lsp_settle` |
| [run](../interpret/run.files), [observe](../interpret/observe.files) | `next_run`, `next_observe` |
| [collect](../generate/collect.files), [generate](../generate/generate.files), [program](../generate/program.files) | `next_collect`, `next_generate` and what a generated program follows |
| [module](../modules/module.files) | `next_module` |
| [syntax](../lsp/syntax.files), [hover](../lsp/hover.files), [occurrences](../lsp/occurrences.files), [pattern_types](../lsp/pattern_types.files), [next](../fmt/next.files) | `lsp_syntax`, `lsp_hover`, `lsp_names`, `lsp_types`, `fmt_next` |

A line may name another list. `shared.files` in a directory holds what several of its
filters start with, and [parser.files](../syntax/parser.files) is the parser. A line
`--` opens the last module, and a line that starts with `//` is a comment. The replay
in the job `check` refuses a source of these directories that no list names.

## Rules

[rules.md](rules.md) states what the checker asks of a unit, rule by rule,
and [declarations.md](declarations.md) what it asks of signatures, clauses,
type parameters, sums, records and overload sets. [Results](results.md),
[products](products.md), [arrays](arrays.md), [slices](slices.md),
[indexes](indices.md), [written usages](usages.md), [proofs as inputs](propositions.md),
[characters](characters.md), [vecs](vecs.md), [arenas](regions.md),
[atomic cells](atomics.md), [mutexes](mutexes.md), [raw pointers](pointers.md),
[named operators](operators.md), [values at build time](stages.md) and
[typed quotations](quotes.md) have rules of their own.

### Bytes

`bytes "..."` is a value of the type `bytes`, which by
[chapter 14](../.x/spec/14-data.md#text-representations) may hold any octet.
It borrows the octets of the literal without an allocation. `\xHH` names one
octet, `\u{H}` the UTF-8 of a scalar, and `bytes raw "..."` keeps each byte.
`bytes` and `str` are different types, so neither passes for the other. A
local or declaration named `bytes` hides the word.

`bytes` is the type `slice u8`. So it copies as a loan does, a part
`xs[1..4]` of an `array u8 5` passes for it, and [slices](slices.md) say how a
program reads its length, an octet and a part. As the type of a result it may
hold a loan, like `str`: see [kept loans](loans.md).

Text cannot supply `bytes` or a loan of `bytes`. Write `bytes "abc"` for
literal octets or `str.bytes s` to borrow them. Interpolation in a `bytes`
literal, equality and patterns on `bytes` remain unsupported.
[TYP.BYTES](../.x/tests/types/text/bytes.lyr) and
[TYP.SLICE](../.x/tests/types/slice/lengths.lyr) show each decided case.

## Verdicts

The first verdict wins and carries the source offset where it arose.
A rejection names the violated rule. A recovered tree, a missing feature
or an exhausted limit is never a rejection, and neither is an internal error.
The one exception is a tree that stopped at [a rule of operators](notation.md#what-the-errors-say)
that no valid unit breaks.

| Verdict | Detail |
| --- | --- |
| `rejected` | `effect`, `ownership`, `type`, `scope`, `coverage`, `positivity`, `literal`, `termination`, `ambiguous`, `productivity`, `region`, `decision`, `operator`, `stage`, `usage`, `storage` or `evidence` |
| `unsupported` | `tree`, `binder`, `recursion`, `clauses`, `pattern`, `expression`, `type`, `effects`, `sync`, `import`, `generic`, `visibility` or `region` |
| `limit` | `declarations`, `bindings`, `types`, `steps`, `depth`, `snapshots`, `nesting`, `solutions`, `resolutions`, `references`, `calls`, `candidates`, `checks` or `loans` |
| `internal` | `proof`: the two [replays](../audit/README.md) of a proof disagree, which is a bug in Lyren |

### Reasons

A verdict names a rule and a place, which is enough for a tool and too little for a
person. So the checker also notes why it came to the verdict: one of the reasons in
[refusals.lyr](refusals.lyr) and up to two types. `reject_because` takes the reason with
the rule, and a check that calls another one first, as `meets_expected` in
[unify.lyr](unify.lyr) does, notes it with `note_reason`. The first verdict keeps its
note, and a note about two types that disagree counts for the type rule alone.

The note travels in the checked image as one more row behind the checks, and the
settling filter notes its own reasons in the same way. Its request `W` prints the word
of the reason behind the line of `C`, then each type after a TAB:

```text
rejected type@39 expects	u32	string
```

For a call that exceeds a written row, `unlisted` gives one missing effect, the name
at the call and the [whole row](whole_rows.lyr) of the body, as in
`unlisted	diverge	between	 / log, diverge`. An operation with type arguments stands
with them, as in `ask u32`. The place is still the signature. [The call](writes.lyr)
records the effect after substitution. [Nested computations](effects.lyr) save and
restore that call with their row. A handler can therefore answer a request without its
argument being blamed for an effect that escapes elsewhere. The checker falls back to
`row` when it has no such call, for instance for a failure with a payload. A type
argument without a complete spelling leaves the effect and the row out.

No row is advised, and `-` stands for it, where the name would not mean the operation:
the row would hold two operations of one name, the unit declares another of that name,
or the operation is private to another module. The imports of a module are gone when
the reason is written, so another operation counts even where none imports it.

No row is suggested where `main` leaves an operation of the program open, since the host
does not know it. `open` gives the operation and, if one is known, the name at the call,
as in `open	ask u32	ask`. [host.lyr](host.lyr) decides what `main` may name, for the
verdict and for the reason.

Where a value would go to another worker and may not, `kept` gives its type, the part of
it that stays if that is not the whole, and the name that the task captures. Each may be
missing, and `?` stands for a type too long to show. `kept_arc` and `kept_weak` say
that an arc or a weak arc in the place of that part would cross. They are asked for
behind the verdict, by walks that leave no trace on it, see [stays.lyr](stays.lyr).

For an order that an atomic operation may not have, `order` gives what takes it, the
success order of a failed comparison and the orders that fit. These are asked of the
rules in [atomics.lyr](atomics.lyr) themselves, so the text cannot part from them.

In a clause of a handler, `resumed` is at the second use of the rest.
`dropped` is at a path that never calls the rest, `hole_rest` at a `_` written for it
and `lost_rest` at a name for the rest of an operation that never comes back.
[handlers.lyr](handlers.lyr) tells them apart by the detail of the word that it leaves.
`spends` gives the type and the name of what a clause uses up from outside, though each
request runs it again.
`leaves` gives the failures of a clause, or else the operation that never comes back,
and `lacks` what a clause answers and the computation of the handler does not name,
with `*` behind a request to the host, which the row behind the result may have to
name too, and `+` behind an operation whose entry takes types that are not known there.
No clause may fail, so `leaves` advises to handle it there and names no row.
`letter_has` gives a request or a failure that a letter would hold although a row of the
function names it beside that letter, and `letter_may` the same where the effects only
have a letter that may stand for it. The marks behind them are those of
`lacks`. The letter pairs keep an operation without its types, so with `+` the message
asks for them without spelling them.

Two loans whose regions differ are spelled alike, so their types would say nothing.
`apart` gives the names of the region that is wanted and of the one that was found, and
`apart_bare` the first alone, where no region can be named for the other: a loan of a
local value, one of an input or a field without a region, or one that arguments of
different regions joined into. `apart_held` gives the region of a loan that a function
holds. `apart_between` gives two names where two types are compared in both directions,
or two function types, and nothing tells which is wanted. `apart_functions` has no name.
`apart_place` is for a place that is lent to an input of a named region, and
`apart_ungiven` for a region that the result of the declaration names, that none of its
inputs does and that no name in scope holds a loan of. The names are read where the
comparison fails, while the signature's are in scope, see [apart.lyr](apart.lyr). They
are told where two types differ in regions alone, see [alike.lyr](alike.lyr), so none of
it decides a verdict. No message advises to give two loans one region, since a caller
may have two. `packed_place` is for a lent field of a packed record. [why.lyr](why.lyr)
has `escaping`, `coinciding`, `outsider` and `unraised` and [shown.lyr](shown.lyr)
`not_a_proof` and `proof_short`. [homes.lyr](homes.lyr) parts types that read alike.

A type without a spelling, or with one of more than 64 bytes, leaves its place empty.
For an index `xs[i]` that nothing proves these are the types of `xs` and `i`, and behind
`stated` it is the source of an equality. Where a type lacks a field, the names of those
that it has follow it with a space between them, as in `part	box	width depth`. When they
take more than 120 bytes, a number counts those left out. A field that the checker does
not read yet is not among them, since it is no rejection: see `hidden_part` in
[parts.lyr](parts.lyr). [reasons.lyr](reasons.lyr) writes the line and [the editor
filter](../lsp/reasons.lyr) puts it into words. The line of `C` stays as it is, so
nothing that compares verdicts depends on a reason. Without a note the message only
names the rule. To add a reason, give it a number and a word, in the order of the
numbers, and its sentence in the editor filter. The sentence has to be true wherever the
reason is noted: replay the rejected programs of the corpora and read it for each. In
[barred.lyr](barred.lyr), `waits_*` and `relock_*` name lock holders, `*_copy` types
copied by `get`, and `lost_text`/`lost_loan` locals lent past their end.

For [regions](regions.md), `unclear_region` records which lifetime the checker cannot
establish. For instance `unsupported region@33 local_arena` tells the [editor and
CLI](../lsp/verdicts.lyr) that a result may depend on a local arena. Only a proven escape
gives `rejected region@33 arena`. A field of an owned local cannot supply a borrow for a
region named by another input. [demands.lyr](demands.lyr) reports `local_field` at that
selection and leaves an uncertain origin unsupported.

## Limits and cost

[limits.md](limits.md) lists the limits of the checker and what a check costs.

## Recursive groups

The group filter checks what
[recursive groups and productivity](../.x/spec/08-recursion.md) asks
of a unit after name resolution and before any type: it finds the
recursive groups, checks that each group of types is strictly positive
and decides whether each group of functions terminates or, when it
returns a stream, is productive. It checks the
[binding scopes](#binding-scopes) first, and a unit goes on to the
checker only once the filter accepts it. [recursion.md](recursion.md)
describes its files, rules, verdicts and limits.

### Binding scopes

Every module binding has a scope, `self` when it has none, as [binding
visibility](../.x/spec/18-interfaces.md#binding-visibility) describes. It says which
other [modules](modules.md#scopes) of the unit may import the name. Within a module a
scope changes no lookup, but the interface of a binding must be valid throughout its
audience: a name there that part of the audience cannot see is rejected for `scope`
at that name, as one without `{pub}` for a public binding and one with `{super}` for a
binding with `{package}`. A constructor is as visible as its sum. A body may call private helpers, and
no filter reads it for that. A public set whose input names a private head, which
[exported overloads](../.x/spec/42-inference.md#interface-and-editing) rejects, is one
such error.

| Public binding | Its interface |
| --- | --- |
| `let {pub} f : t := ...` | The written type `t`. |
| `let {pub} f := \| (x : a) : r -> ...` | Each clause's input types and result annotation. |
| `let {pub} distance := meters` | A transparent alias is the type it names, all of it. |
| `let {pub} f := g`, `\| (x : a) -> ...` or `: r -> ...` without a row | What the source leaves out is inferred. |

The group filter reads what the source writes. [Public
inference](../.x/spec/42-inference.md#producer-owned-public-inference) lets a binding
leave out its type or a part of it, so [exposed.lyr](exposed.lyr) reads the inferred
types once the unit is checked. A private type there, a private failure or a private
operation in a row is rejected for `scope` at the name of the binding. A function may
catch a private failure and fail with a public type.

Scope words are contextual, so a declaration named `pub` leaves `{pub}` the public
scope. Each of these stops as unsupported `visibility`, never as a rejection:

- a scope that chapter 18 does not have, and any scope but `{self}` before anything but a
  name or the import of a list;
- an inferred type with a private refinement, which may stand for its carrier and
  its predicate, or with a part that nothing fixes, as in `let {pub} v := none`;
- a binder inside a type, as `(n : u32) -> array u8 n`, whose name may
  shadow a declaration for the rest of the type;
- a private name inside a public sum, record or nominal type, or in what `layout` and
  `refine` make a type of, which may seal what it holds.

The [inference replay](../../tests/compiler/inference/README.md) shows each case.

## Modules

A unit can join modules, which headers close and imports open to each other.
[modules.md](modules.md) says which names an import gives and how the parse filter links
them.

## Not yet

Effect rows of several variables, recursion without [written
types](recursion.md#without-a-signature), sums and
records over a [constructor](declarations.md#higher-kinds), type parameters of
several clauses without a pattern, of clause values and of values other than
functions, copy and drop obligations on a parameter, the group filter's
certificates in the checker, `cell.get` and `cell.replace` of contents that may
hold a loan or a function, the obligation `sync`, written future types, a kept `attempt` of several failure types, `attempt e` as
a value, a task in any value but a product, the regions of providers,
randomness, usage annotations, linear values in parts, captures and awaits,
[destructors](declarations.md#destructors) beyond locals and direct unary calls,
[extractors](guards.md#extractors) in the last arm, inside another pattern and from
another module, updates of [products with labels](products.md) that no
record declares, positional record arguments, spreads of a value whose
[labels the source does not show](products.md#spreads), leading-dot projections
as standalone stages or inferred from ordinary calls, labeled or `lazy` payloads,
functions with [lazy inputs](calls.md#lazy-inputs) as values, a record with parameters that holds one of its
own type, a loan or a cell by its declaration, selections inside an import list,
a selected name in a pattern that is no constructor, scopes beyond one module
and on local bindings, abstract types with default evidence, a constructor set
used as a value, candidates that split after their first input, clauses by
pattern that neither a signature nor a call types, numeral patterns of a `fin`, a
floating type or a loan, an index that a build computes and joining effects
inside a group's result are missing, although the parser reads several of them.
The checker supports some exact results and uses of local numerals at different
widths. See [open numerals](rules.md) for the limits. Nor do arms
join their types: after an arm of a pure function one that logs is rejected
where full Lyren would give the match the type that may log. The loans that
values keep are followed inside one clause. Each is a loan of a whole name, or
of some of its elements, and not of a field in it, and a call's result keeps
loans by its type alone, see [kept loans](loans.md), which lists the uses that
are unsupported. [Refinements](refinements.md) of anything but integers and
[sums](transitions.md) are missing too. A clause value that owns a future and never runs still ends
that future's loan unchecked. The checker never runs a program. The [reference
evaluator](../interpret/), which runs what the checker accepted, cannot run
every pointer operation. The [guard
replay](../../tests/compiler/guards/README.md), the [construction
replay](../../tests/compiler/defaults/README.md), the [judgment
replay](../../tests/compiler/judgments/README.md) and the [destruction
replay](../../tests/compiler/destruction/README.md) use both. The [inference
replay](../../tests/compiler/inference/README.md) checks overload sets and
binding scopes with the group filter and the checker and runs two of its cases.
