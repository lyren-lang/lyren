# Inputs that nothing tells

An input without a type takes the one that a signature, the function around it or
[a polymorphic use](declarations.md#polymorphic-inputs) gives there. Where none does,
[its own clause may prove one](#what-the-clause-proves), as `| n -> n + a` does for
`a : u32`. Where the clause proves only a number, as in `let twice := | x -> x * 2`,
[the calls fix it](#a-number-that-the-calls-fix). Where neither tells the type, the
source has to write it, and the unit is `unsupported binder` at the first such input.
[awaited.lyr](awaited.lyr) finds out which type to write, so that the
[message](../lsp/README.md#an-input-without-a-type) can say it.

The clauses of a declaration of the unit without a signature are
[one function](../.x/spec/04-typed-clauses.md#one-lexical-overload-set) if their inputs
admit one common type. So `_` is a `nat` in `| (n : nat) when n = 0 -> true | _ -> false`,
and the parse filter writes that beside it. At each position some clause has to write a
type, and all that do the same one, or they are an overload set, where a name alone
belongs to no function. A type that names an input, as `array u8 n`, is not shared.
[TYP.CLAUSE.104–108](../.x/tests/types/clauses/shared.lyr) show the rule.

When an argument is a match, an arm that binds no name can supply its
result type. In `(| n -> n + 1) (match b with | true -> 1 | false -> u8 2)`
the second arm fixes the width even if the first one runs. If these arms
leave the width open, an arm that returns its payload directly can tell it
from the subject. In `some x -> x` the type comes from the option, even
when an outer `x` has another type. Likewise `ok`, `err`, `inl` and `inr`
give the corresponding side of a known result or sum. A loan, an open
payload or a body that uses the binder in a larger expression gives no
such hint. The match still checks all arms, guards and coverage in place.
See [the match arguments](../.x/tests/inference/application/matches.lyr).

A clause value passed to a function with type parameters can also take its input from
the last argument, see [declarations](declarations.md). That argument is checked first
unless locals stand on both sides, whose uses keep the order in which they run. Then a
last argument that is a local gives the type of its binding before the clause value is
checked, so `n` is a `u32` in `map (| n -> n + bonus) lengths` for `lengths : list u32`.
A field, an indexed element or a literal containing them can do the same.
In `apply (| n -> n + k) xs[1]`, the element type also sets the width of
the addition when `k` is a local numeral. The index is checked where the
argument stands. See [INF.APP.427–432](../.x/tests/inference/application/order.lyr).
A constructor applied to such locals, a tuple of them or a record written there tells
its type as well, so a pattern takes a rule apart in
`map (| (id := _, level := l) -> l + bonus) (cons (first, nil))`, and so do `some`,
`none`, `ok` and `err` of the prelude. Each argument after the first tells its type
that way, so `olds` tells the first input of `f` in `zip_with f olds news`, and
`u32 0` the accumulator of `fold f (u32 0) rules`, see
[INF.APP.114–126 and 138](../.x/tests/inference/application/constructions.lyr).

The same rule holds when the last argument was checked first. In
`apply_two (| x y -> (x, y)) false (u8 255)`, that argument tells only
the type of `y`. Before binding the callback, [meet_middle](applied_inputs.lyr)
reads the intervening argument types up to the one already checked.
Here `false` tells `x` its type. Only the ordinary check takes a value
or lends it. See [INF.APP.490–506](../.x/tests/inference/application/domains.lyr).

A call of a function whose check has ended gives its result from what its arguments tell, so for
`rules : list rule` the pattern takes a rule apart in
`map (| (id := _, level := l) -> l) (keep p rules)`, and so does a call of a local
function without type parameters of its own, as `pick rules` for `pick := keep p`. A
clause value among the arguments of such a call gives what its body makes by the name
of a record, as `| (id := i, level := l) -> scored (...)` gives a `scored`, and the
name of such a function has its type, as `to_scored` in `map to_scored rules`, see
[INF.APP.127–133 and 139–142](../.x/tests/inference/application/calls.lyr). A generic
one has unknowns of its own, and two unknowns tell each other nothing, so an argument
for a function input tells after the others: `same : a -> a` in `map same rules` meets
`rule -> b` once `rules` has told `a`. Such a name tells once more at the end, so in
`compose same rule_of` it meets `b -> c` once `rule_of` has told `b`, see
[INF.APP.143–147 and 157–158](../.x/tests/inference/application/functions.lyr). Only those
calls, constructors and type names need a lookup outside the clause.

A clause that returns an input can also tell its result type. In
`(| n -> n + 1) ((| p -> p.age) person)`, the field of `person` tells
the type of `n`. In `apply (| p -> p.age) person`, the other argument
has already given the callback its domain. Read the field from that domain.
A local named `p` outside the clause has no say. Only a single unguarded
clause with plain names can tell this way. All arguments of a direct
call must be present, including those in later groups. Each round
reads across the groups, so `(apply (| p -> p.age)) person` can tell
the same result. Reading the type of a field or
element does not check an index, run a call or move an owner. See
[returned inputs](told_returns.lyr) and
[the selection cases](../.x/tests/inference/application/selections.lyr).

A clause value whose body is a text with a hole gives a `string`, since only a hole
fixes a text to string. It tells that among the arguments of such a call, and where it
is checked against the function type that it fills, if its first input is a name or a
tuple of names. So
`line` is a `string` in `fold (| line name -> "${line} ${name}") "voters:" names` for
`fold : (b -> a -> b) -> b -> list a -> b`, though the literal `"voters:"` could be a
`str`, and `(u32 0)` in its place is a type error. A body whose sequence ends in such a
text tells the same, as `(let id := r.id; "${line} ${id}")` does, since the locals
before it name no type of the text. So does a match with an arm that ends in such a
text, as `match r.level with | 0 -> line | _ -> "${line} ${r.id}"` does, since every
arm gives the type of the match. That holds for the match that the parse filter makes
of clauses with patterns too, as of
`| line none -> line | line (some r) -> "${line} ${r.id}"`.
A `let _ := with attempt;` before the end hands the rest to its handler, so that
sequence gives a result and tells nothing, and a request of a handler takes no such
step, see [INF.APP.620–636](../.x/tests/inference/application/texts.lyr) and
[637–638](../.x/tests/inference/application/text_clauses.lyr).

An argument can be the first use of a later function. In
`(| n -> n + 1) (f 3)`, the checker visits the declaration of
`f : u8 -> u8` in its own scope before reading its result. A generic function
gives each use a fresh instance. The argument still runs after the head.
A recursive use cannot start a second check or tell a type that is still
open. See [the declaration orders](../.x/tests/inference/application/order.lyr).
No move and no loan goes back with it. If the input expects a declared sum,
an option or a result, a local with a different known head is already a type
error. For example, no choice of `a` makes a text fit `list a`, so the error
points to the text even while `n` has no type. See
[INF.APP.029–033 and 097–113](../.x/tests/inference/application/locals.lyr).

Parentheses around a partial call keep its arguments together for this check.
In `(apply pick) (u32 7)`, the last argument selects the `u32` input of
`pick`. Grouping the name alone, as in `((apply) pick) (u32 7)`, preserves
the choice. The group keeps its arguments and only its name is looked up,
see [INF.APP.283–286](../.x/tests/inference/application/nested.lyr).
A local alias `let ap := apply` has its own instance. In `(ap pick) (u32 7)`
the input of the callback shares an unknown with the next input of that
instance. See [INF.APP.290–294](../.x/tests/inference/application/functions.lyr).
A binding ends the choice. In `let bad := apply pick`, the input
is ambiguous even if every call of `bad` supplies a `u32`. An expected arrow
can supply that input at the binding, as
[INF.APP.011 and 012](../.x/tests/inference/application/constraints.lyr) show.
The [grouped calls](../.x/tests/inference/application/shapes.lyr) also check the
order of captures and moves across more than one pair of parentheses.
A call nested in a head or argument can still receive an input from outside. A clause
value that is the first argument of a call in front takes its input from a later
argument, as `| x -> x + 1` does in `apply_to (compose (| x -> x + 1) g) (u32 2)`: that
argument meets the input that the call fills, and the call meets its result with that
input before it checks its own arguments, see
[INF.APP.260–264](../.x/tests/inference/application/nested.lyr).
At the head, as in `(compose (| x -> x + 1) g) (u32 2)`, the domain of the
returned function shares a parameter with the callback. The outer argument can
tell even the last callback, as in `(keep (| x -> x + 1)) (u32 2)`. The two
calls still run separately. See
[INF.APP.265–278](../.x/tests/inference/application/nested.lyr). The same
domain selects an overload in `(id_fn pick) (u32 7)` and in
[`(f pick) (u32 7) true`](../../tests/compiler/inference/cases/prefix_trailing.lyr).
The trailing boolean supplies no information about the input of `pick`.
The generator lowers these calls without a written callback input as well, as in
[`(apply pick) (u32 7)`](../../tests/compiler/inference/cases/prefix_curried.lyr),
see [INF.APP.279–282](../.x/tests/inference/application/nested.lyr).
In the [nested call](../../tests/compiler/inference/cases/prefix_argument.lyr)
`run (apply pick) (u32 7)`,
the last argument fixes the domain that `run` expects of `apply pick`. That
domain selects the input of `pick` without comparing candidate results.
See [INF.APP.287–289](../.x/tests/inference/application/nested.lyr).

Before suggesting a type, the checker looks for a contradiction in the clause. A call
that passes the input to itself, as `x x`, is a type error at that call: all uses share
one type there, and the type of `x` would contain itself. A signature or a whole-function
use that states a polymorphic type for `x` lets the same call check, as
[TYP.TERM.015 and 016](../.x/tests/types/terms/steps.lyr) show. The checker reads such a
use only where the function is declared in the unit. If the clause passes `x` whole to a
local, to another input or to what a call gives, that function may state the type, so
nothing is proved and the input stays `unsupported binder`.

The other contradiction is in a tuple of direct calls to the sole bare input. Boolean literals and fixed-width
integer constructors applied to decimal words give definite argument types.
If they differ, [chapter 10](../.x/spec/10-elaboration.md#higher-rank-parameters)
requires a domain. Neither a later caller nor the order of calls can choose
one. A whole-function use in the clause can supply it before this check.
Other shapes and matching arguments give no such evidence.

The check goes on with an unknown type. While an input waits, every later verdict and
otherwise the end of the unit refuses that input, and what the later parts ask of it is
only a suggestion. So no unit is accepted because of one, and `elaborate_whole` makes
sure of that behind the last declaration. The checks that the settling filter would make
are dropped from the input on, since a type in them may be a suggestion too. Only the
end of a clause that [proves the type](#what-the-clause-proves) lets the input go.

A signature-free function of one clause whose inputs are names or products of
names takes any type where its body leaves the type open, and
[chapter 10](../.x/spec/10-elaboration.md#which-names-can-be-omitted) infers the type
from the body: `let same := | x -> x` is `a -> a`, `let swap := | x y -> (y, x)` is
`a -> b -> (b, a)` and `let apply := | f x -> f x` is
`(a -> b / e) -> a -> b / e`. So each
unknown of the type becomes a type parameter in [letters.lyr](letters.lyr), as a letter
of `| (x : a) : a -> x` does, and each use instantiates them:
`(same true, same (u32 3))` is `(true, 3)`. A parameter has the name of the input that it
is the type of, or else of the input that gives it in the end, as `f` gives what `apply`
gives, or else of the first input whose type holds it. So
`let compose := | f g x -> f (g x)` is `(g -> f) -> (x -> g) -> x -> f`.
In `let second := | (x, y) -> y` the two names give separate parameters, so the
[same stage](../.x/tests/inference/pipelines/inputs.lyr) can take a different pair
at each call. A product is still one input. An input that the body proves keeps its
type beside one that stays free: for `limit : u32`, `let left := | n m -> n + limit` is
`u32 -> m -> u32`, so `(left 1 true, left 2 "b")` is `(8, 9)`, and
`let app := | n f -> f (n + limit)` is `u32 -> (u32 -> f) -> f`, see
[INF.NAME.188–195](../.x/tests/inference/names/inferred.lyr). So does an input that the
body proves a number: in `let dbl := | n m -> n * 2` the letter of `m` stands beside a
number that the calls fix.

What the body asked of an unknown goes to its parameter: `| x -> (x, x)` copies, so by
[copied.lyr](copied.lyr) no use may put an owner there, and while the body is read
[calls.lyr](calls.lyr) counts an unknown as a parameter already. A local that a call
applies is a function before its use, so the clause value of
`later := | f -> (| (n : u32) -> f n)` captures `f` as a function, which copies, and
not as a loan of what might be any type. Where that call is the first use of the input
that waits, the calls of the input count from it, so `apply := | f x -> f x` takes a
function that runs once, as `(a -> b) -> a -> b` does. Where it calls the input twice,
as `twice := | f x -> f (f x)` does, a function that runs once is an ownership error
at the call, as for the written form: once the letters are given, each input has the
type found, as a written one has, see state_inputs in [sorts.lyr](sorts.lyr), and
[limits.lyr](limits.lyr) rejects the call.

For the single clause of `let apply := | f x -> f x`, the call
contributes the effects of `f`. The checker gives it the same row parameter as
in `(a -> b / e) -> a -> b / e` before checking the call. A bare pipeline stage
`x |> f` works the same way. Each use opens its own row and the caller must
allow its effects, see
[INF.NAME.080–081 and 229–232](../.x/tests/inference/names/functions.lyr).
A [local](local_types.lyr) that generalizes its inputs also generalizes this
row. Its parameters cannot escape into the surroundings, see
[INF.NAME.233–236](../.x/tests/inference/names/locals.lyr).
Chapter 10 generalizes only a binding that may be used again. A local that runs once,
as `mapped := | f -> map f xs` that gives `xs` to `map`, is one value, so it takes its
letters once at the binding, as one use would, and its uses share them. Then
`mapped (| x -> x + bonus)` fixes what `f` gives, and a second call uses a moved value,
as with `(f : u32 -> u32)` written, see
[INF.NAME.600–609](../.x/tests/inference/names/once_locals.lyr).
Repeated calls of the same input, as in `twice := | f x -> f (f x)`, share
one row in `(a -> a / e) -> a -> a / e`. Each call still counts, so a callback
that can run only once is rejected. See
[INF.NAME.082 and 237–238](../.x/tests/inference/names/functions.lyr) and
[INF.NAME.239–240](../.x/tests/inference/names/locals.lyr).
The first input can also take a computed argument, as in
`| f x -> f (x + (u32 1))`, or a fixed one, as in `| f -> f (u32 4)`.
The first step of a sequence can make this call and bind its result.
The check uses the actual head of the first call in the sole clause,
so an inner function or an unrelated name cannot supply the row.
See [INF.NAME.243–264](../.x/tests/inference/names/callbacks.lyr).

In `let via := | f x -> twice f x` the type of `f` can come from this use of
`twice`. When its effect row is still open, [call_name](rows.lyr) keeps the
same letter for the effects of the call. Each use of `via` then opens that
letter once, so a pure call and a logging call can occur in either order.
If a local holds the partial application `twice f`, [bound_here](effects.lyr)
keeps the row of the input rigid while the local is in use. See
[INF.NAME.265–286](../.x/tests/inference/names/forwarded.lyr), the
[local cases](../.x/tests/inference/names/callbacks.lyr), the
[partial application](../../tests/soundness/effects/forwarded_partial.lyr)
and the [alias](../../tests/soundness/effects/forwarded_alias.lyr).

Other inferred callbacks still need a written row to admit effects.

A local function takes
parameters of its own the same way, see [local_types.lyr](local_types.lyr), and each use
takes over what its value asks of them, as for a declaration, so a local
`twice := | x -> (x, x)` takes no owner, see INF.NAME.069 in
[inferred.lyr](../.x/tests/inference/names/inferred.lyr) and 183–187 in
[locals.lyr](../.x/tests/inference/names/locals.lyr). A first input that a call
borrows still needs a written type for now, see
[INF.NAME.053–072](../.x/tests/inference/names/inferred.lyr) and
[INF.NAME.073–086](../.x/tests/inference/names/functions.lyr).

| Use of the input | Suggested type |
| --- | --- |
| Under a function, an operator or a pattern whose type is known | The type that is known there |
| `x * 2`, or a number as a pattern | A number of a type that a later use may tell |
| `x / 2` and `ieee.equal x y` | `f64`, unless an earlier use tells another one |
| `p.age`, if one record of the unit alone has the field | That record |
| `f x` | A function from the type of `x` |
| `xs[i]` | A slice |
| A call of the function itself, or by a later declaration of the unit | The type of what the call passes |
| A hole of a text, or the operand of a conversion | None, since several types fit |
| None that asks anything | Any type, as `a` |

If each use only reads a field or lends the input, and its values do not copy, the
suggestion is a loan, as `ref person`.

A function that calls itself has no type before its first such call, see
[declarations](declarations.md). While an input waits, the call takes one without any
known part instead, and the end of the declaration compares the two.

## What the clause proves

Where no use states a polymorphic type,
[chapter 10](../.x/spec/10-elaboration.md#infer-from-a-whole-function-use) keeps
ordinary monomorphic inference. So at the end of a clause value,
[told_inputs.lyr](told_inputs.lyr) asks whether its uses proved the type of each input.
Then the input that waits has that type, as if the source wrote it, and the check goes
on as for the written one. The value of a declaration ends after the comparison with
its own calls. [TYP.TERM.036–047](../.x/tests/types/terms/inputs.lyr) show it:

| Clause | Its input |
| --- | --- |
| `\| n -> n + a` for `a : u32` | `u32`, so `inc true` is a type error at `true` |
| `\| n m -> (n + a, m + n)` | `u32` both |
| `\| r -> level_of r + bonus` for `level_of : rule -> u32` | `rule` |
| `\| n -> n + limit` of a declaration, for `limit : u32` | `u32` |

A use proves a type where no other one fits there: an operand beside one of a known
type, an argument of a function that takes a known type, and a pattern of
constructors. A numeral proves that the type is one of numbers, as `2` in `n * 2` and the
pattern `0` do, and so does a name beside an operand of an open type, as `b` in `a + b`
or `n` in `2 * n`, whose number has no digits that the end of the declaration would
check. So `| a b -> a + b + bonus` and `| n -> 2 * n + a` have their inputs, see
[TYP.TERM.046–047 and 068–071](../.x/tests/types/terms/inputs.lyr). A suggestion proves
nothing, so `p.age`, `xs[i]`, `x / 2`, `!x` and a call that lends the input leave it
waiting. So do a pattern in the place of a name, an overload set that waits for the
type, a hole of a text and a conversion. A number that stays open, as in `| n -> n * 2`,
is the type of its input, since every number is copied and lends nothing. In a
declaration [the calls fix it](#a-number-that-the-calls-fix). In a local a
later use fixes it as it fixes a numeral of the local: in `let twice := | n -> 2 * n`
the call `twice (u32 4)` makes `n` a `u32`, and the numerals are checked where the
declaration ends, see [TYP.TERM.072–076](../.x/tests/types/terms/inputs.lyr).
Each input waiting outside the clause, as `b` and `c` in
`| a -> (| b -> (| c -> a + b + c))`, needs such a type by then too. Nothing
would refuse it once the first took its type. If the clause asks nothing of one that it
gives back, as of `m` in `let keep := | n -> (| m -> n + 1)`, that one takes a letter
beside the number of `n`, as in `| n m -> n + 1`. The checker keeps up to five
such names and leaves the first waiting if it cannot check all of them, see
[TYP.TERM.082–090](../.x/tests/types/terms/returned.lyr) and
[TYP.TERM.099–113](../.x/tests/types/terms/returned_free.lyr).
A type that holds a function or a loan other than a text needs a written type.
The stages after this one read from it how often a function runs and whether an
input lends. So no input around it takes a letter either, wherever the two stand, as in
`| g -> (| m -> take g + take g)` and `| m g -> take g`, see awaits_input and
[untold_function_outside](../../tests/soundness/ownership/untold_function_outside.lyr).
The same holds of what an input gives, as `g` in
[`let g := h m; take g + take g`](../../tests/soundness/ownership/untold_result_twice.lyr),
since only the calls of `h` itself are counted, and of a loan or a function beside an open
part, as in [`(a, ref (box u32))`](../../tests/soundness/ownership/untold_loan_open.lyr).
See hides_use. Only the inputs in the span of the value count: a set that the parse filter
[joined](declarations.md) stands behind all other clauses of the unit.

Each later verdict still refuses an input that waits, so an error in the clause, as a
second move of the input, is `unsupported binder`, see
[told_owner_twice](../../tests/soundness/ownership/told_owner_twice.lyr). So is a
function that calls itself, whose recursion needs a signature as before.

A clause value in the value of a local, as each of `fs` in
`let fs := cons ((| n -> n + 1), cons ((| n -> n * 2), nil))`, takes its number from
the uses of the local the same way, where the type of the local holds that number, see
told_within in [told_inputs.lyr](told_inputs.lyr) and
[TYP.TERM.120–134](../.x/tests/types/terms/held.lyr). So does one in a field or in
`some`, and one that a partial call keeps, as in `map (| n -> n * 10)`. The local is not
general, so uses at two widths would be a type error in full Lyren, and they are
`unsupported generic` here. A clause whose number nothing in the type of the local
holds, as in `keep (| n -> n + 1)`, waits on, as before. The value of a declaration that
is no clause value, as a table `let ops := (inc := (| n -> n + 1), ...)`, does the same,
and its uses fix the number as calls fix that of a function, see
[TYP.TERM.190–194](../.x/tests/types/terms/tables.lyr).

The local may also hold the very arrow of a clause whose input is still
unknown. In `let fs := ((| s -> s), true); let (f, x) := fs; f x`, the call
tells us that `s` is a boolean. Before leaving the block, told_after_uses
tries the same proof again for the local that holds the arrow. Both the
input and the result must be complete, copyable and free of loans and
functions. A second waiting input or a suggestion prevents the retry.
The same check applies to `let (f, x) := ((| s -> s), true); f x`.
Here [open_local](openings.lyr) records the type on the whole subject
before taking it apart. The binding stays monomorphic. See
[TYP.TERM.131 and 135–152](../.x/tests/types/terms/held.lyr).

## A number that the calls fix

The number of `n` in `let dbl := | n m -> n * 2` stays open past the end of `dbl`, see
hold_numbers in [told_inputs.lyr](told_inputs.lyr). A call may stand before or behind the
declaration, and its argument or its result fixes the number. So does a number that only
the result has, as in `let one := | x -> 1`. No declaration gives such a number its
default, and a numeral that meets it, as `3` in `dbl 3 true`, stays open with it. Once
the unit was read, close_held checks the digits of every numeral against the type found.
See [INF.NAME.209–228](../.x/tests/inference/names/numbers.lyr).

| Uses of `dbl` | Verdict |
| --- | --- |
| `dbl (u32 3) true` and `dbl 4 "b"` | Accepted, with a letter for `m` at each call |
| `dbl true true` | A type error at the first `true` |
| None, or only `dbl 3 true` | `unsupported binder` at `n`, since nothing chooses a width, also [behind a free input](../../tests/next/untyped/behind.lyr) or [behind a let](../../tests/soundness/types/number_behind_let.lyr) |
| `dbl (u32 3) true` and `dbl (u16 4) true` | `unsupported generic`, also from two declarations |
| `dbl (u32 3) true` and `u8 300`, in any order | A type error at `300`, which has nothing to do with `dbl` |

Full Lyren generalizes the number, so the third and the fourth row are limits of this
checker and no type errors. All uses share one number here. The type found for it has a
record of its own, see stand_for in [numerals.lyr](numerals.lyr), and whatever takes its
type from there has that record. So where [such a type](../../tests/soundness/types/number_held_tied.lyr)
meets another width, a second use is never taken for a mistake, while numbers
[apart from it](../../tests/soundness/types/number_held_apart.lyr) are compared as ever.
The number of a local function has such a record as well, so in `let next := | n -> n + 1`
its uses [excuse no other numeral](../../tests/soundness/types/number_local_apart.lyr).
A numeral out of the range of the number found is `unsupported generic` for the same
reason, see [number_held_past_range](../../tests/soundness/types/number_held_past_range.lyr).
A computation with an open number asks for a fixed width, so no call makes it a `nat`,
whose product would allocate after the effects were read, see
[number_held_requests](../../tests/soundness/types/number_held_requests.lyr). A function
that calls itself, or whose uses only suggest the number, still needs the written type.

A numeral in a pattern also leaves its width to the calls of a declaration. In
`let wrap := | 0xff -> 0 | n -> n + 1`, calling `wrap (u8 254)` makes the input a byte.
[The cases](../.x/tests/types/clauses/numbers.lyr) also exercise a negative pattern,
a value above the range of `u32` and a guard before the first numeral. The width
is shared by all calls, as for a number in the body. A constructor alone still lets
each call choose the type of its payload.

A character pattern tells the input of a declaration its type, even in
a guard before that pattern. In a [match](guards.md), a character
pattern also fixes an unknown subject or payload to `char`. In
`| n 'λ' -> u32 1 + n` the literal tells the type of the second input,
while the addition tells the type of the first. In `| ok 'λ' -> none`
the success type is `char`. An error payload taken by another arm
can still have a different type at each call.

A [text pattern](guards.md#text-patterns)
takes its type from the comparison in the guard. The unannotated
`let red := | "red" -> true | _ -> false` takes a view (`str` at this
stage). Write `string -> bool` to take an owner. See the
[shared inputs](../.x/tests/types/clauses/shared.lyr).

## A clause applied where it stands

A call may apply a clause value where it stands, as `(| n -> n + 1) (u32 2)` does.
Then [applied_inputs.lyr](applied_inputs.lyr) gives each named input the whole type
that [told.lyr](told.lyr) finds for its argument, as for a callback. So `n` is a
`u32` there, `(| x -> x) true` gives `true`, and `(| n -> n + 1) true` is a type error
at `n + 1`. A [character literal](../.x/spec/14-data.md#text-representations)
gives its input the type `char`, so `(| c -> u32 c) 'λ'` gives 955. The argument
still has to name one scalar. See
[INF.APP.174–177](../.x/tests/inference/application/heads.lyr).
The [unit argument](../.x/tests/inference/application/heads.lyr) in `(| x -> x) ()`
gives the input its type too. Parentheses around it leave that type alone.
A [text with a hole](../.x/spec/14-data.md#literal-ownership) gives its input
the type `string`. The hole is checked at the argument. The clause may borrow
the owner but cannot move it twice (INF.APP.189–190). Without a hole the text
still waits for context to choose between `str` and `string`.

An open input can wait for another argument. In
`((| n m -> n + m) 255) (u8 1)`, the second group tells `m` its type.
The sum then proves that `n` is a byte too. The first argument still has to
fit. Both groups are part of
[one application](../.x/spec/42-inference.md#inference-across-an-application).
Only the input types travel back. The clause keeps its own effects,
and its arguments run in source order. A choice among clauses still
needs a matching head. See
[later domains](../.x/tests/inference/application/domains.lyr).

The same argument can tell an input of a returned clause. In
`((| n -> (| m -> n + m)) 255) (u8 1)`, the inner clause takes a byte.
Its body relates that byte to the captured input, so the sum wraps to zero.
The checker follows a single unguarded clause that returns another clause
directly. It reads the arguments in the caller's scope. It gives the
remaining input types to the returned clause, leaving its result and effects
open until the body is checked. See
[INF.APP.507–523](../.x/tests/inference/application/domains.lyr).

For fixed-width addition, subtraction and multiplication, the operand that
sets the width gives the input its type. In `(| n -> n + 1) (1 + u8 254)`
the right operand sets it to `u8`. The result wraps to zero. Two bare
numerals leave the width open. A field or array element can set the width
too, as in `1 + p.x`. Index checks still run at the argument. See
[INF.APP.206–210](../.x/tests/inference/application/constraints.lyr) and
[INF.APP.229–234](../.x/tests/inference/application/boundaries.lyr).
The same holds through a loan of a record or array and for elements of
a slice or vec. In `(| n -> n + 1) xs[0]` for `xs : ref (vec u8)`, the input
is a byte. Reading it can still fail with `bounds`. A range names a view
and cannot supply the element type this way. See
[INF.APP.356–372](../.x/tests/inference/application/loans.lyr).
A call through a field or an array element can tell its result type.
For `p.f : () -> u8`, the addition in `(| n -> n + 1) (p.f ())` wraps
at 256. The call still checks its arguments and runs once, before the
clause body. See [INF.APP.409–414](../.x/tests/inference/application/selections.lyr).
Bitwise `&`, `|` and `^` take the width in the same way. For `<<` and `>>` only
the left operand sets it. The shift count must still fit the width, see
[INF.APP.235–242](../.x/tests/inference/application/boundaries.lyr).
An ordering comparison, `∧` or `∨` tells `bool`. The operands still have to
fit and evaluation still short-circuits, see
[INF.APP.243–249](../.x/tests/inference/application/boundaries.lyr).
The complement `~` keeps its operand's width and sign, and `¬` tells
`bool`, see [INF.APP.252–256](../.x/tests/inference/application/boundaries.lyr).
An argument of a known call can supply the same information. In
`(| x -> x) (some (u8 3 + 1))` the sum tells `u8`, so the constructor
tells `option u8`. The sum still has to check where it stands, see
[INF.APP.303–310](../.x/tests/inference/application/arguments.lyr).
In `| n -> (| m -> m + n) a` with `a : u32`, `m` does not wait, so the
clause proves `n`. The arguments are still checked where they stand, after the head,
so no move goes back with a type, see
[applied_owner_twice](../../tests/soundness/ownership/applied_owner_twice.lyr). The
parse filter joins such a clause whose patterns choose into a match, as it does for an
argument (join_arguments in [arms.lyr](arms.lyr)), so `(| some n -> n | none -> 0) x`
covers both cases, `(| 0 -> 1 | n -> n) x` tests the number that `x` tells, and a
record pattern takes the record apart. A field of a record under a signature joins its
clauses the same way (join_fields in [parse.lyr](parse.lyr)), so the spec's
`(run := (| (ticket n) -> n),)` runs, see
[INF.DICT.063–066](../.x/tests/inference/evidence/selection.lyr).
A tuple of names chooses nothing, so it stays an input and takes the told type apart
as a written one, as `(a, b)` in
`(| (a, b) -> a + b) (u32 1, u32 2)` does. The parts tell their types as they
would on their own. In `(| (xs, n) -> xs[0] + n) ([u8 1], u8 2)` the first part
tells an array of one byte. See
[INF.APP.224–228](../.x/tests/inference/application/shapes.lyr). In
`(| p -> p.age + 1) (age := u8 7,)` the argument tells a product with the label
`age` and the type `u8`. The whole product needs a type for each field and
each label must be unique. See
[INF.APP.195–199](../.x/tests/inference/application/constraints.lyr).

A projection can tell just the selected type. In
`(| n -> n + 1) (age := u8 255, name := "A").age` the text can leave its
type open while the byte fixes the width of the sum. The argument still
checks and evaluates all fields in source order. See
[INF.APP.447–453](../.x/tests/inference/application/order.lyr).
Two records in an array may tell the element type together. One gives
the type of `age`, the other that of `ready`. A later age still has to fit
the first byte, see [INF.APP.454–455](../.x/tests/inference/application/arguments.lyr).

A loan of a whole type also tells, as
does a function between whole types that may run again. A function that a call
may consume still waits. See
[the applied clauses](../.x/tests/inference/application/heads.lyr). A local of such
clauses, as `let pick := | 0 -> 1 | n -> n`, is joined too, and its uses tell the input, see
join_local_set in parse.lyr and TYP.CLAUSE.150–154. A tuple that holds them applies
none of them where it stands, so they still need a name and a match, as
[nameless.lyr](../../tests/next/untyped/nameless.lyr) shows.

A clause value as the argument tells its input name only a shape: a function of as
many inputs as its first clause has, with an unknown for each input and for the
result, and an effect variable of this application for a full call. In
`(| f -> map f xs) (| x -> x + 1)` the body of the head makes `u32` of the input of
`f`. The argument, checked where it stands after the head, then takes `u32 -> _ / e`.
So `x` is a `u32`, the sum fixes the result and what the argument does solves `e`, as
for a callback of a generic function. While the head is checked, `e` is a letter of
`f`, so the body cannot solve it. The head counts its calls of `f` as for a written
input. An argument that gives a captured owner away fits a head that calls `f` once
and is an ownership error where it calls `f` twice. An argument that takes a loan
from the head still waits, and so do a head that only returns `f` and an inner
applied clause whose input waits for the outer argument. See
[INF.APP.642–654](../.x/tests/inference/application/applied_callbacks.lyr).

An overloaded call can also give the input type.
In `(| n -> n + 1) (pick (u8 254))`, the byte selects the clause of
`pick` and its result tells the type of `n`. With a bare numeral the
result is available only if exactly one candidate takes a number.
The ordinary call still checks its range. After the first argument selects
a clause, its remaining inputs and result work as for an ordinary call.
So `pick (u8 254) 1` and `(pick (u8 254)) 1` give the same type. A later
argument cannot resolve an ambiguous first argument. See
[INF.APP.421–426 and 433–436](../.x/tests/inference/application/order.lyr).

## A blocked choice

`apply pick 7`, where two clauses of `pick` take a number, is `rejected ambiguous` at
`pick`, as [chapter 42](../.x/spec/42-inference.md#inference-across-an-application) asks:
neither the range of a numeral nor the result chooses. The checker needs a proof that
nothing else could tell the type of the numeral. Without one the choice is unsupported.

[callbacks.lyr](callbacks.lyr) looks for an independent type before choosing a
clause or binding its input. In `first_of pick (u8 3) 7` the checker reads the last
argument first. The other argument of that same type gives `u8`, so both orders
select the same clause. The usual checks still visit each argument. Replacing
`7` with `300` gives a range error even if the function ignores that argument.

In a clause with one bare input, either operand of a sum, difference or product
can tell the type of the other. In `apply (| n -> (pick n, n + u8 1)) 7` the sum
therefore tells the input of `pick`. The search reads numeric locals and explicit
numeric literals through tuples, calls and operators without entering a new scope.
It neither moves a value nor takes a loan.

With only bare numerals, a set passed as an argument is ambiguous once neither
the remaining arguments nor the result can tell its input. In
`apply (| n -> pick n) 7` the checker continues as if `pick n` gave anything. If
the unit ends without another verdict and `n` is still no more than a numeral,
the choice is ambiguous. See [INF.APP.034–061](../.x/tests/inference/application/numerals.lyr).

## What the reason tells

The [reason](README.md#reasons) has one of these words, the type of the input and, where
the clause or the product around it was read, the type of that:

```text
unsupported binder@15 untold	number	number -> _ -> () / log
```

| Word | Meaning |
| --- | --- |
| `untold` | A part shown as `_` or `number` was still open where the check ended |
| `free` | The whole declaration was read, and each `_` fits any type |
| `lends` | The type is known, but it is or may be a loan, which an input has to write |
| `shape` | A pattern stands in the place of a name, and the type is that of the function |

Here the type of a function may take 150 bytes.
