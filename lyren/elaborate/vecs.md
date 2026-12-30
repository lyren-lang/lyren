# Vecs in the next-dialect checker

What the [checker](README.md) asks of `vec t`, beside the [other
rules](rules.md). [vecs.lyr](vecs.lyr) checks the part of
[collection storage](../.x/spec/43-operations.md#collection-storage) that this
page names, and the [evaluator](../interpret/storage.md#vecs) runs it.

```lyren full
let env.core.(
  array.(vec),
  mem.(arena, mut),
  num.(u8),
)

let r := arena 9

let main :=
  | () -> (
    let xs : vec u8 := mut (vec.empty_in r ());
    vec.push 250 xs;
    xs[0] := 7;
    xs[0]
  )
```

- **Making one.** `vec.empty_in r ()` gives an empty vec, and the
  provider `r` will serve its slots. That requests nothing yet. The arena must
  outlive the vec, so `r` is a place. The one of
  `vec.empty_in (arena 3) ()` ends with the call, which is rejected for
  `region`. A provider that a call or a match gives may be any that these were
  given. The type of a vec records its region, as that of a box does, see
  [storage regions](regions.md).
- **Default provider.** `vec.empty ()` selects the provider of the active
  `alloc` handler or the heap outside a handler. It has the `alloc` effect
  because the result keeps that provider, even though construction requests
  no slots. The same [empty index and lifetime checks](../.x/tests/operations/storage/access.lyr)
  apply to both constructors.
- **Places.** `let xs := mut (e);` introduces a place that may change, by
  [chapter 2](../.x/spec/02-language.md#declarations-and-scope). A plain `let`
  does not, so a push into its vec is rejected for `ownership`. No chapter
  says whether an input that owns its vec, or a name of a pattern, may
  change, so a push into it is unsupported. So is `mut` before anything but a
  call that gives a vec.
- **Growing.** `vec.push e xs` takes `e` first and then lends `xs`
  exclusively. It adds the effect `alloc` and gives a
  `result () (t, alloc_error)`. A push that the provider refuses hands `e` back
  with the cause and raises nothing. The type of `xs` decides the type of `e`,
  so 250 is an octet above, and the first element decides it for a vec
  without a written type. For a [local vec of owners](owned_paths.md#vec-elements)
  a discarded result closes the refused element before the next statement.
- **Appending.** `vec.append part xs` takes a `slice t`, as `ys[0..3]`,
  `vec.view ys` or `str.bytes text`, and then lends `xs` exclusively. It puts a copy of
  each element behind those of `xs`, with one request for all slots, and gives a
  `result () alloc_error`. If the provider refuses, `xs` stays as it was. The slice only
  lends its elements, so an element type that moves is an error for `copy`, and a view of
  `xs` itself is one for `ownership`. An element with an array in it is unsupported. For a
  vec without a written type the slice decides the type.
- **Shrinking.** `vec.pop xs` lends `xs` exclusively and gives the last element as
  an `option t`, or `none`. The element belongs to the caller then, and may come from
  any arena that the vec's elements may. `vec.truncate n xs` lends `xs` the same way
  and drops the elements behind the first `n`, a `u32`. It gives `()`, and an element of
  any type may go. The element of a pop, or of a push that the provider refused, may hold
  a loan that lay in the vec, but none of the vec, since no type that anybody writes
  for an element can name that one. So `xs` is free again at once, see `end_call` in
  [passing](passing.lyr).
- **Moving.** `vec.turn from middle to xs` takes three `u32` and then lends `xs`
  exclusively. It gives `()`. `vec.pour n ys xs` takes a `u32`, lends `ys` and then
  `xs`, both exclusively, and gives a `result () alloc_error`. The two have elements of one
  type, and either tells it to the other. A vec takes the elements in as it takes one
  from a push, see [stores](stores.lyr) and [writes](writes.lyr). An element of any type
  may move.
- **Reading.** `vec.len xs` and `vec.capacity xs` are `u32`, which stands
  for the index type of the target. `xs[i]` gives an element by value where its
  type copies and lends it anywhere else. A loan of an element, or of a part of
  one, is a loan of `xs`, so a push or a write while it lives is an ownership
  error. A `match` or a `let` pattern on an element that does not copy, or on a
  part of one, reads it in place, see [elements.lyr](elements.lyr). Its names may
  stand for parts that copy. A name for any other part, `let p := xs[0]` and a call
  that takes `xs[0]` would move it out of the vec, an ownership error. Where a
  type parameter leaves that open they are unsupported.
- **Writing.** `xs[i] := e;` in a sequence replaces an element. It lends `xs`
  exclusively before the index runs, so `i` and `e` may read `xs` and not change
  it. Only an exchange of elements or of parts of them may stand in `e`, as in
  `xs[i] := mem.replace xs[j] e;`, since it moves no element. `i` and `j` may be equal.
- **In a field.** `p.xs[i]` and `p.xs[i] := e;` do the same for a vec that a field
  holds, also in `q.p.xs[i]` and through a `mut` input. The write lends `p.xs` alone, so
  `e` may write `p.n`, but not `p` or `p.xs`. A guard on `vec.len p.xs` proves an
  index, see [below](#proofs-about-a-length). Without one the index requests
  `fail bounds`.
  `f p.xs[0]` for a `mut` input, `mem.swap p.xs[0] p.xs[1]` and `p.ys[0].x := e;` work
  as without the field, but `p.rows[0][1] := e;` for a vec of arrays is unsupported.
- **Lending an element.** `f xs[i]` for a `mut` input lends the element where it lies,
  and `f xs[i].x` a field of it, as in an [array](updates.md). While the loan lives, a
  push, a pop, a move of `xs`, a call that takes `xs` and any index that may be `i` are
  errors of `ownership`, since [growth may move the
  slots](../.x/spec/26-destruction.md#storage-obligations). A loan that a function gives
  back lives until its last use. `f xs[0] xs[1]` takes two elements, `f xs[i] xs[j]`
  does not. The effects are those of `xs[i] := e;`. The element may own something, and
  what the callee puts there may not lie in an arena that ends before `xs`. Behind a
  `ref (vec t)` it is a type error. `xs[i].x := e;` is such a call, too, see
  [writes](updates.md), but behind a `ref` it is unsupported.
- **Views.** `vec.view xs` borrows `xs` and gives all its elements as a `slice t`,
  see [slices](slices.md). While something uses the slice, `xs` cannot change, move
  or end. A view of a vec that no name holds is unsupported. `xs[a..b]` borrows a
  part, and `mut xs[a..b]` lets it be written, which changes no length. So a function
  that takes the part leaves the proofs about `xs` as they are, where one that takes
  `xs` ends them.
- **Effects.** A push, a pop and a write change storage. Where a caller lent the vec
  they have the effect `state`, as `cell.set` has, since the caller observes the
  change by [chapter 21](../.x/spec/21-resources.md#effects-and-handlers). A
  function of type `mut (vec u8) -> () / alloc` therefore cannot push. The
  change of a vec that no one else sees adds nothing.
- **Bounds.** No type tells the length of a vec, so `xs[i]` adds the effect
  `fail` for the failure `bounds`, by
  [chapter 30](../.x/spec/30-execution.md#indexing). An index that a proof
  settles must not request it. So where the scope may tell the length, after a guard,
  in an arm, and in a `let` that was not lent exclusively before, the
  [prover](../prove/README.md) has to show `i < vec.len xs`. An access that it
  leaves open keeps its check where the row [lets it fail](effects.md#checks), and is
  unsupported or an effect error anywhere else. See [proofs](#proofs-about-a-length). An
  index that is no integer, or a negative one, is a type error, and so is `vec.len xs` or
  `vec.capacity xs` as an index of the same `xs`, since no element stands
  there. The same applies to every index of a local made by `vec.empty_in` or `fixed`
  while it is known to be empty. Check that fact before the access itself
  borrows the vec, including for a write or an exclusive loan. An earlier
  exclusive loan, a capture or a guard can end that knowledge. See
  [MEM.ALLOC.863–869](../.x/tests/ownership/allocation/vec_bounds.lyr).
  A call that returns a shared vec loan has no stable length to compare
  with another call, so an inferred row includes `fail bounds`. Indexing borrows
  the vec through the result. Its owner still drops it on success or failure.
  A numeral above the greatest `u32` is unsupported.
- **Elements.** An element stays in the vec past the call that put it there.
  The type of the vec has no place for the region of a loan, a future or a
  provider. An element that may hold one needs more evidence.
  Where the only loans that the type has room for are texts, a value that holds no
  loan of anybody goes in anyway: a text literal without holes, which lives as long as
  the program, a number, a local without room for a loan, a name of the top level, and
  a tuple, a record or a constructor of these, as in `vec.push (entry (key := 1, name
  := "a")) xs` or `xs[0] := "b";`. See [unowned.lyr](unowned.lyr).
  `vec.push` and `xs[i] := e;` also put a value that lends places, as `string.view
  text`, a part that `str.slice` cuts of it or a `str` input, into a vec that a local
  of the computation names. The vec takes on those loans as a local cell does, see
  [vec_loans.lyr](vec_loans.lyr): a vec bound before `text` would keep the view after
  `text` ends, a move of `text` while the vec is used later is an ownership error, and
  what `vec.pop`, an index or a view of the vec gives back keeps the loans, so none of
  them leaves the place that `text` ends with. `vec.pour n ys xs` gives `xs` what `ys`
  took on, where a local names each of them, so a vec of literals pours too. A use of a
  generic function of `vec a`, as `keep : a -> mut (vec a) -> ()` or `wrap : a -> vec a`,
  may let `a` be such a text: the caller's vec takes on the loans of the arguments, and
  what the function gives back keeps them by its type (`vec_known`). A vec behind an
  input or in a capture and a view of a temporary stay unsupported, and so does
  `mem.swap` of such a vec. See the
  [texts](../.x/tests/ownership/allocation/vec_texts.lyr), MEM.ALLOC.730–733 and
  750–766, and the [views that move](../.x/tests/ownership/allocation/vec_moved_views.lyr),
  767–778.
  A local vec also takes on the loan of a shared reference to a plain
  copyable value in `vec.push h xs`. A later use of the vec keeps the loan
  live, and a reference returned by `vec.pop` still borrows the original
  place. See [MEM.ALLOC.870–871](../.x/tests/ownership/allocation/vec_pops.lyr)
  and [MEM.ALLOC.872](../.x/tests/ownership/allocation/vecs.lyr).
- **Vecs of vecs.** A `vec (vec t)` owns the vecs in it, and so does one
  whose elements are records, options or sums with vecs. Each vec has the arena of
  its own provider, which must last as long as the vec that it goes into. `vec.push
  e xs[i]`, `xs[i][j] := e;` and `f xs[i]` for a `mut (vec t)` lend `xs` as above, so
  `xs` cannot grow meanwhile, and `vec.len xs[i]` and `xs[i][j]` read it. A guard on
  `vec.len xs` proves `xs[i]`. A numeral index can also identify a vec whose
  length proves the inner access, as described below. For a variable index,
  lend `xs[i]` to a function with its own guard. `xs[i][j][k] := e;` and a range
  such as `xs[i][1..2]` are unsupported. A fresh `vec.empty_in r ()` pushed
  into a local `vec (vec (ref u32))` carries no loans. This does not establish
  the lifetime of references in an arbitrary row.
- **Functions.** The type `u32 -> u32` does not tell what a function captured. So
  `vec.push f xs` takes a declared function or a clause without effects whose
  outer names are numbers and other values that copy and never change.
  A clause pushed directly into a local vec may also capture shared
  references to such values. The vec keeps their loans, as in
  [MEM.ALLOC.873–875](../.x/tests/ownership/allocation/vec_functions.lyr).
  A local that holds a function, a function with some of its arguments and
  `xs[i] := f;` are unsupported.
- **Generic functions.** A type parameter may be such an element, so
  `add : a -> mut (vec a) -> ()` may push its `a`. Each use of a function whose type
  names a `vec a`, or an `f a` where `f` may be `vec`, asks what `a` is once the
  declaration around it is checked. A loan is unsupported there, and a vec of
  elements that a vec may have is not. A sum or a record that has a `vec a` in it
  asks as well. A [pull source](../../tests/next/iter/nested_fill.lyr)
  repeats its cursor type in the input and result of each advance function.
  A walk that visits shared types once can rule out vecs in a function
  before the element check descends into both sides. A
  [callback that takes a vec](../../tests/next/vecs/storage/borrowed_callback.lyr)
  still needs the element check.

  `mem.swap xs[i] xs[j]` works on the `vec a` of a caller, as [updates](updates.md#replacing-and-swapping) say.

## Proofs about a length

```lyren full
let env.core.(
  array.(vec),
  effect.(diverge, state),
  mem.(mut),
  num.(u32),
)

let double : mut (vec u32) -> u32 -> () / state, diverge :=
  | xs i when i < vec.len xs -> (
    xs[i] := xs[i] * 2;
    double xs (i + 1)
  )
  | _ _ -> ()
```

No row of `double` names `fail`, since the guard proves both accesses. A vec behind
a `ref`, or one that nobody lends exclusively, has one length. That of any other holds
as long as its name stands only in `vec.len xs`, `xs[i]`, `xs[i] := e;` and
the shared arguments described below. A `ref xs` keeps it as well, since nobody changes
the vec behind it, and has that length itself. So a guard on `vec.len (ref xs)` proves
`xs[i]`, and so does one on [another name](../../tests/soundness/numbers/length_of_other_name_twin.lyr)
for the loan, as `ys` in `let ys := ref xs;`, until [the vec changes](../../tests/soundness/numbers/length_of_other_name.lyr).
A [function called `ref`](../../tests/soundness/numbers/length_behind_own_ref.lyr) lends nothing.
[sized.lyr](sized.lyr) forgets the length where the name stands anywhere else,
or in an arm before, and where a function begins or ends, since its body
may run again after the vec changed. A call that takes another vec or record, as
`cut ys`, keeps the length of `xs`: no two exclusive loans that are in use are of one
place. A length that an argument asked ends with a call that takes a vec or a record
in this way, since the callee runs behind the arguments. The input of a pipeline runs
before its stage, so what [it asks or changes](../../tests/soundness/numbers/length_behind_pipe.lyr)
counts for every argument of the stage. The index may be a name that
`some`, `ok` or `err` binds, as in `some i when i < vec.len xs -> xs[i]`: an option
and each side of a result hold some value of the type of the payload, see
`some_outcome` in [matched.lyr](matched.lyr). The
[guards](../.x/tests/evaluation/units/vec_guards.lyr) show what is proved, and the
attacks `index_*` and `length_*` of the [soundness tests](../../tests/soundness/README.md) what is not.

In a direct call to a declared function, the reader follows the checked
input types. A local name passed to a `ref` input keeps its length and the
lengths of its fields. For example, [`p.n := read_n p`](../../tests/soundness/numbers/field_length_in_call_twin.lyr)
keeps the bound on `p.xs` when `read_n` takes a `ref bag`. The same write
with [`cut p`](../../tests/soundness/numbers/field_length_in_call.lyr) can shorten
`p.xs` through a `mut bag`. The reader checks [each argument](../../tests/soundness/numbers/length_mixed_inputs_twin.lyr)
in order. When a name supplies a `mut` input, later arguments can still
[read a guarded element](../../tests/next/reserved.lyr) before that
loan activates. The call ends the bound before it returns, even
[inside another argument](../../tests/next/refusals/activated.lyr).
A shared argument cannot restore a bound lost earlier in the call.
At a braced argument or an unknown input the reader stops following the types.

For a direct `vec.push x xs` or `vec.append part xs`, the old elements
remain even [when allocation fails](../../tests/soundness/numbers/length_during_push_twin.lyr).
[The reader](growing.lyr) measures the old length after reading the first
argument, since [that argument can shrink the vec](../../tests/soundness/numbers/length_during_push.lyr).
On `ok`, a push increases the length and an append adds the length of the
slice. [An empty slice](../../tests/soundness/numbers/empty_append_twin.lyr)
adds [no element](../../tests/soundness/numbers/empty_append.lyr) even on
success. Discarding the result gives no guarantee of growth.

A declared helper can also establish a bound on return. Its single clause
must forward its two inputs to the prelude operation, match the result,
return `()` on `ok` and call `fail` on `err`. A normal return then adds
[one element](../../tests/soundness/numbers/length_after_add_twin.lyr) or
[the whole slice](../../tests/soundness/numbers/length_after_extend_twin.lyr).
The first pass marks possible calls so the reader can try the proof.
It still requires the checked bindings and the body. For instance,
[returning on both arms](../../tests/soundness/numbers/length_after_add.lyr)
leaves the check in place.

For a fresh `let xs := mut (vec.empty_in r ());`, [the reader](inserted.lyr)
also knows the next index. A push through the checked helper above puts
[a moved vec](../../tests/soundness/numbers/moved_inner_twin.lyr) at that
index. A later push [leaves the first vec alone](../../tests/soundness/numbers/inserted_inner.lyr).
The outer and inner indices still need separate proofs. A push that may
fail can preserve an earlier element but loses the next index.

[A builder](vec_builders.lyr) can supply a nonempty vec. Its single clause
must make a fresh vec, add one item with the checked helper and return that
same local. [Ignoring refusal](../../tests/soundness/numbers/built_inner.lyr)
does not suffice. For a nominal record inserted into the outer vec, only
the initializer of [the selected field](../../tests/soundness/numbers/member_inner.lyr)
can supply its bound.

At a literal index, [assignment](../../tests/soundness/numbers/changed_inner_twin.lyr),
[`mem.replace`](../../tests/soundness/numbers/replaced_inner_twin.lyr) and
[`mem.swap`](../../tests/soundness/numbers/traded_inner_twin.lyr) take
the incoming length when known. A possible write through an unknown index
drops the saved elements. The body of `with alloc` runs here, so keep the
incoming lengths and account for [writes inside it](../../tests/soundness/numbers/scoped_inner.lyr).
The eight rows for next indices and inserted values belong to the current
proof. A row made in a conditional arm cannot escape it. When the table fills,
later insertions have to establish their bounds another way.

[An exchange helper](vec_exchanges.lyr) can forward both arguments to
the prelude `mem.swap` in one unguarded clause. Both [`trade x y`](../../tests/soundness/numbers/forwarded_swap_twin.lyr)
and [`(trade x) y`](../../tests/soundness/numbers/grouped_swap_twin.lyr)
then exchange the known lengths. A second swap in the body
[breaks this rule](../../tests/soundness/numbers/forwarded_swap.lyr).

Suppose a function makes a fresh `ys`, adds one nonempty vec through
the checked helpers above and ends by swapping `xs[i]` with `ys[0]`.
The swap still checks the literal index `i` against the input `xs`.
On normal return, the caller knows that `xs[i]` exists and that
[its length is positive](../../tests/soundness/numbers/returned_swap_twin.lyr).
This says nothing about [a different slot](../../tests/soundness/numbers/returned_slot.lyr).
Only names other than `ys` and numeral arguments may go to the builder,
so none can insert an earlier element into `ys`.

A wrapper for [`mem.replace`](../../tests/soundness/numbers/forwarded_replace_twin.lyr)
may take the new value first or last. The inputs it forwards tell the
reader which place receives the value. For a literal slot, the
[returned vec](../../tests/soundness/numbers/replace_result_twin.lyr)
keeps the previous length when known and the new value is a name or
`vec.empty_in p ()` with a named provider. A more general argument
can [change that slot](../../tests/soundness/numbers/replace_result.lyr)
before the exchange. A [fresh mutable local](../../tests/soundness/numbers/mut_replace_result_twin.lyr)
starts with the length of the returned vec. The slot keeps the incoming
length. Later writes to the local, such as a [pop](../../tests/soundness/numbers/mut_replace_result.lyr),
can shorten it independently.

If a function binds the old value
from replacing a literal slot with a checked nonempty vec and returns
`()`, the [same two bounds](../../tests/soundness/numbers/returned_replace_twin.lyr)
hold on return. An [empty replacement](../../tests/soundness/numbers/returned_replace.lyr)
gives no positive length.

A helper that can only grow a vec or measure it
[keeps the old elements](vec_prefixes.lyr). For example, transferring
an element with `pop` and a checked push preserves the prefix of the
[destination](../../tests/soundness/numbers/shifted_prefix_twin.lyr).
The [source](../../tests/soundness/numbers/shifted_prefix.lyr) can shrink.
The reader checks every use of the mutable input in a single unguarded
clause with two inputs. It follows at most one further helper and gives
up if a clause exhausts its budget of 64 nodes. A possible growth loses
the next insertion index. A [shared input](../../tests/soundness/numbers/measured_prefix_twin.lyr)
keeps it under the ordinary shared loan rule.

For a direct `vec.pop xs` on a local with a known length, the reader relates
the fresh length to the old one. An empty vec stays empty and any other loses
one element. Thus `1 < vec.len xs` proves [`xs[0]` after one pop](../../tests/soundness/numbers/length_after_pop_twin.lyr).
The same guard leaves [`xs[1]`](../../tests/soundness/code/proved_numeral_then_pop.lyr)
and [`xs[0]` after two pops](../../tests/soundness/numbers/length_after_pop.lyr)
in need of a bounds check. Since each pop removes at most one element,
[`3 < vec.len xs`](../../tests/soundness/numbers/length_after_three_pops.lyr)
still proves `xs[0]` after three pops.

For a direct `vec.truncate n xs`, the new length is the smaller of the old
length and `n`. The reader needs the old length and either a numeral or an
immutable local whose value it already knows. To read `xs[1]` afterwards,
the guard must put [both lengths above one](../../tests/soundness/numbers/truncate_length_twin.lyr).
An upper limit greater than the old length cannot grow the vec.

All of this holds for a [loan written in place](../.x/tests/operations/storage/loans.lyr),
as in `vec.pop (mut xs)`, `vec.truncate n (mut xs)` and `vec.push x (mut xs)`.

A pop or truncate takes an exclusive loan of a mutable local. If the
signature omits the bounds effect, the reader can still prove a later
index using the new length, as for these
[two displaced vecs](../../tests/soundness/numbers/pop_displaced_twin.lyr).
[Truncating to zero](../../tests/soundness/numbers/pop_displaced.lyr)
leaves no proof for the first element. An inferred row keeps the effect.

Both rules also apply to a vec at a numeral index of a mutable local.
The reader checks the outer index each time and records the inner length
by local and index in [the field table](field_lengths.lyr). For example,
if `xs[0]` is nonempty, [truncating it to one](../../tests/soundness/numbers/truncate_inner_twin.lyr)
keeps its first element. Passing the whole vec or an element for a possible
write drops the recorded inner lengths before either rule supplies a new one.
After [truncating `xs[i]`](../../tests/soundness/numbers/truncate_alias.lyr),
`i` might be zero, so a read of `xs[0][0]` needs a new bound.

In a field, `i < vec.len p.xs` proves `p.xs[i]` in the same way, also in `q.p.xs`.
Behind a `ref`, or in a local that nobody lends exclusively, the length stays, whatever
`p` goes into. Any other `p` keeps it while it stands only in such lengths and elements,
in their writes, in shared arguments and in other fields that hold a number.
A direct write to another field also keeps it, and so does one inside an
element, as in `p.xs[i].y := e;`. For
example, after `i < vec.len p.a.x`, replacing `p.a.y` or `p.b.x` leaves `p.a.x[i]` in
bounds. [field_writes.lyr](field_writes.lyr) compares paths after the right side runs, so a pop from `p.a.x` there still ends
the proof. So do writes to `p.a.x`, `p.a` or `p`, a push and a call that takes
`p` exclusively. See [MEM.FACT](../.x/tests/ownership/evidence/lengths.lyr).
[field_lengths.lyr](field_lengths.lyr) has room for eight lengths of one declaration at a
time. It forgets the rest, whose accesses then need `fail bounds`.

## Fixed storage and tail guards

The [storage checker](vec_storage.lyr) reads direct calls of the names imported
from `env.std.vec` in [chapter 43](../.x/spec/43-operations.md#collection-storage).
`fixed` takes an element type, a literal extent up to 65535 and `()`. The
element may be an 8, 16, 32 or 64 bit integer, `bool`, `char`, `f32`, `f64`
or `unit` (also written `()`). The extent is part of the type. A fixed owner supports
`try_push`, `pop`, `view` and `spare`, and the
[members](../.x/tests/operations/storage/members.lyr) `vec.len`, `vec.capacity`,
`vec.view`, `vec.pop`, `vec.truncate` and `vec.turn`. Only a growable vec supports
`push`, `append` and `reserve`. These calls take a named owner whose
elements can copy without keeping a loan or another owner. The name may stand in
a [loan written in place](../.x/tests/operations/storage/loans.lyr), as in
`vec.len (ref xs)` or `vec.pop (mut xs)`, which means what the name alone does and ends
with the call. A call that changes the vec refuses `ref xs`.

`vec.pour n ys xs` [takes elements](../.x/tests/operations/storage/pours.lyr) out of a
fixed `ys` into a growable `xs`, which gets its element type from `ys` if nothing else
tells it. A fixed `xs` is a type error, also where the elements would fit. The pour
leaves the slots with `ys`, and it may shorten `ys`, so a guard from before proves
no index of either vec.

`xs[i]` reads, writes and lends an [element](../.x/tests/operations/storage/elements.lyr)
of a fixed owner by the rules of a growable one. A guard on `vec.len xs` proves the
index, and the length never passes the extent, so `xs[3]` with three slots is
a type error. A free slot below the extent holds no element. Without a proof the index
requests `fail bounds`, as [here](../../tests/next/vecs/storage/beyond.lyr).

`xs[a..b]` lends a [range](../.x/tests/operations/storage/ranges.lyr) of these
elements and `mut xs[a..b]` lets it be written, by the rules of [slices](slices.md).
With three slots `xs[0..4]` is a type error, while `xs[3..3]` is an empty range that
[runs its check](../../tests/next/vecs/storage/overrun.lyr) as `xs[0..3]` does. While
something uses the slice, no `try_push`, `pop` or `spare` may take the owner.

`spare` gives a guard that holds the exclusive loan until cleanup or
`finish`. A checked `write` can return the element. A `put` asks the
[settling filter](vec_room.lyr) to prove there is a free slot. It follows
the guard back to the owner and checks the steps leading up to the `put`.
A fresh fixed owner starts with its extent free. On a growable owner,
propagating `(reserve k xs)?` with a literal count guarantees at least
`k` free slots. So does the `ok` arm of a `match` on such a reservation, and what
follows the `match` where each other arm is a `fail`, see
[matched reservations](../.x/tests/operations/storage/granted.lyr). A smaller
reservation preserves the larger guarantee. Ignoring the result of `reserve`
establishes no new room.

Direct [moves](../.x/tests/operations/storage/moves.lyr) carry the loan and
the remaining slots. To move a mutable guard, write `let held := tail` and
then `let rest := mut held`. A direct `mut tail` would reborrow the mutable
place under [chapter 21](../.x/spec/21-resources.md).

Each possible insertion or private write spends one slot, even if its
result is ignored. A `pop`, `view` or `reserve`, an element and the members other than
`vec.push`, `vec.append` and `vec.pour` spend none. A pour spends those of the vec that
takes the elements. The other one keeps its bound but gains no slot, since the provider
may refuse, see [poured batches](../../tests/next/vecs/storage/pours.lyr). An input in
front of the owner runs first, so one that finishes the guard or uses the owner loses
the bound. A [loan in place](../../tests/next/vecs/storage/loans.lyr) spends what its
call does with the name alone. The input of a pipeline runs before a [`put` in its stage](../../tests/soundness/numbers/room_behind_pipe.lyr).
The guard starts with the owner's bound. Only `finish`
transfers the remaining bound back. An unfinished guard leaves the owner
unchanged. See [both exits](../../tests/next/vecs/storage/remaining.lyr).

Unrelated steps preserve [remaining room](../.x/tests/operations/storage/remaining.lyr).
Each arm of a plain `match` starts from the bound after the scrutinee.
After the match only the minimum across all arms is guaranteed. A guard
condition that touches the owner or tail can run even on the way to a
later arm, so it loses the bound. So does an unknown use of either binding.

A loop or clause can run the same write again. The guard must be fresh
on each turn. The fixed owner must also be fresh, since finishing the
guard publishes its writes. A reservation inside the loop can establish
new room for a growable owner. See
[straight-line uses](../.x/tests/operations/storage/room.lyr)
and [repeated uses](../.x/tests/operations/storage/guards.lyr).

## Not yet

`reserve` needs a known element layout in the
[evaluator](../interpret/storage.md#vecs) and the
[generator](../generate/vecs.md#fixed-storage-and-tail-guards).
The [collectors](../std/next/iter.md#collecting-into-a-vec) take slices
or explicit folds. A primitive member with fewer arguments or as a value
is unsupported. No
chapter lists the alternatives of `alloc_error` or says whether it copies, so
nothing but a name or `_` matches one, and a second use of it is unsupported.

Elements that own something are unsupported on a fixed owner. After a `try_push` or a
tail a guard from before proves no index and no range any more, on either owner. An owner that a larger
expression names, as `vec.len xs + 1` or the bound in `xs[0..vec.len xs]`, keeps no
free slot for a later `put`.

A loan of a loan, as `mut (mut xs)`, is unsupported. A function that calls itself has to
ask the name alone for its bound, as in `i < vec.len xs`. With `vec.len (ref xs)` there
nothing shows that the calls end.

Some indexes request `fail` although the scope refutes them. The length that a
`let` names, as in `let n := vec.len xs; xs[n]`, is not compared with that of
`xs`, nor is one behind a conversion or of another name for the same vec. And
an arm that pushes makes the length open in the arms after it too. All these
accesses raise `bounds` when they run.

[MEM.ALLOC](../.x/tests/ownership/allocation/vecs.lyr) shows each case from
101 on, and its cases of
[regions](../.x/tests/ownership/allocation/vec_regions.lyr) show what outlives
an arena. Those of [slices](../.x/tests/ownership/allocation/vec_appends.lyr) show
which one an append takes, those of
[lengths](../.x/tests/ownership/allocation/vec_truncates.lyr) what a `truncate` needs,
and those of [functions](../.x/tests/ownership/allocation/vec_functions.lyr)
which function may be an element. Those of
[vecs of vecs](../.x/tests/ownership/allocation/vec_inner.lyr) and the attacks
`inner_vec_*` show what happens to one in another. Those of
[bounds](../.x/tests/ownership/allocation/vec_bounds.lyr)
show which index is refuted, and those of
[loans](../.x/tests/ownership/allocation/vec_lent.lyr) which element may be lent.
Those of [fields](../.x/tests/ownership/allocation/vec_fields.lyr) show a write in an
element and a loan of one that owns something, and those of
[places](../.x/tests/ownership/allocation/vec_places.lyr) and
[their parts](../.x/tests/ownership/allocation/vec_field_parts.lyr) a vec in a field.
Those of its [guards](../.x/tests/ownership/allocation/vec_field_guards.lyr) and the
attacks `field_*` show which index of one is proved.
