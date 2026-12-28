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
  for an element can name that one. So `xs` is free again at once, see `end_vec_loan`.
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
  there. A call that returns a shared vec loan has no stable length to compare
  with another call, so an inferred row includes `fail bounds`. Indexing borrows
  the vec through the result. Its owner still drops it on success or failure.
  A numeral above the greatest `u32` is unsupported.
- **Elements.** An element stays in the vec past the call that put it there.
  One that may hold a loan, a future or a provider, also in a record, a sum or a
  cell, is unsupported, since the type of the vec has no place for its region.
- **Vecs of vecs.** A `vec (vec t)` owns the vecs in it, and so does one
  whose elements are records, options or sums with vecs. Each vec has the arena of
  its own provider, which must last as long as the vec that it goes into. `vec.push
  e xs[i]`, `xs[i][j] := e;` and `f xs[i]` for a `mut (vec t)` lend `xs` as above, so
  `xs` cannot grow meanwhile, and `vec.len xs[i]` and `xs[i][j]` read it. A guard on
  `vec.len xs` proves `xs[i]`. None proves the `j` of `xs[i][j]`, which requests `fail
  bounds`. Lend `xs[i]` to a function whose own guard does. `xs[i][j][k] := e;` and a
  range such as `xs[i][1..2]` are unsupported.
- **Functions.** The type `u32 -> u32` does not tell what a function captured. So
  `vec.push f xs` takes a function only where the program shows that it holds
  nothing of the kind: `f` is a declared function, or a clause without effects whose
  outer names are numbers and other values that copy and never change. A local that
  holds a function, a function with some of its arguments and `xs[i] := f;` are
  unsupported.
- **Generic functions.** A type parameter may be such an element, so
  `add : a -> mut (vec a) -> ()` may push its `a`. Each use of a function whose type
  names a `vec a`, or an `f a` where `f` may be `vec`, asks what `a` is once the
  declaration around it is checked. A loan is unsupported there, and a vec of
  elements that a vec may have is not. A sum or a record that has a `vec a` in it
  asks as well. `mem.swap xs[i] xs[j]` works on the `vec a` of a caller, as [updates](updates.md#replacing-and-swapping) say.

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
as long as its name stands only in `vec.len xs`, `xs[i]` and `xs[i] := e;`.
[sized.lyr](sized.lyr) forgets it where the name stands anywhere else, as in
`vec.pop xs`, or in an arm before, and where a function begins or ends, since its body
may run again after the vec changed. A call that takes another vec or record, as
`cut ys`, keeps the length of `xs`: no two exclusive loans that are in use are of one
place. A length that an argument asked ends with a call that takes a vec or a record
in this way, since the callee runs behind the arguments. The index may be a name that
`some` binds, as in `some i when i < vec.len xs -> xs[i]`: an option of integers holds
some number of their type, see `some_option` in [matched.lyr](matched.lyr). The
[guards](../.x/tests/evaluation/units/vec_guards.lyr) show what is proved, and the
attacks `index_*` and `length_*` of the [soundness tests](../../tests/soundness/README.md) what is not.

In a field, `i < vec.len p.xs` proves `p.xs[i]` in the same way, also in `q.p.xs`.
Behind a `ref`, or in a local that nobody lends exclusively, the length stays, whatever
`p` goes into. Any other `p` keeps it while it stands only in such lengths and elements,
in their writes and in other fields that hold a number. A direct write to another
field also keeps it, and so does one inside an element, as in `p.xs[i].y := e;`. For
example, after `i < vec.len p.a.x`, replacing `p.a.y` or `p.b.x` leaves `p.a.x[i]` in
bounds. [field_writes.lyr](field_writes.lyr) compares paths after the right side runs, so a pop from `p.a.x` there still ends
the proof. So do writes to `p.a.x`, `p.a` or `p`, a push and a call that takes
`p`. See [MEM.FACT](../.x/tests/ownership/evidence/lengths.lyr).
[field_lengths.lyr](field_lengths.lyr) has room for eight lengths of one declaration at a
time. It forgets the rest, whose accesses then need `fail bounds`.

A place of `let xs := mut (e);` that a push changed requests `fail` also behind a guard.

## Not yet

`reserve`, `try_push`, `fixed`, `spare`, `write`, `put`,
`finish`, `collect_in`, `empty` with the default provider, a member with fewer
arguments or as a value and an import from `env.std.vec` are unsupported. No
chapter lists the alternatives of `alloc_error` or says whether it copies, so
nothing but a name or `_` matches one, and a second use of it is unsupported.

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
