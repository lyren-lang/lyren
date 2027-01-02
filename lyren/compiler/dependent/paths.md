# Path types, refl, points and elim

In the [dependent checker](README.md) `x = y`, or `path x y`, is the type of paths
from `x` to `y`, as in
[chapter 10](../../.x/spec/10-elaboration.md#binding-update-and-equality).
A path is `refl` or is given by [its points](#points-of-a-path), and
[`elim`](#path-induction) uses it. Conversion alone decides whether
[`refl`](../../.x/spec/09-types.md#propositions-and-equality) inhabits a path type.

```lyren
let env.core.num.(nat)
let env.core.proof.(refl)

let id : nat -> nat :=
  | n -> n

let id_path : ∀ (n : nat) -> id n = n :=
  | n -> refl
```

- **Names.** Like `nat`, `path`, `refl` and `elim` are prelude names after every
  lexical and global name, so a unit can define its own.
- **Notation.** `=` binds more tightly than an arrow and forms no chain
  (E31), so a nested path type needs parentheses. A numeral on its left
  takes the type of the right endpoint, as in `3 = n`. Of two numerals, one
  that does not fit `u32` gives `nat`, as in `4294967296 = 4294967296`.
  Messages and hover print a path type as `(x = y)`. The same numerals
  or pair values can live in different carriers. On a mismatch the
  [printer](facts.lyr) can name both carriers, for example `(nat, nat)`
  and `(left : nat, right : nat)`. The values omit those labels. Even
  with matching labels, a [fixed bound](../../../tests/dependent/library/fixed_path.lyr)
  can mention an outer index where the other bound uses the first field.

  The search visits function inputs, results and pair components within
  one preview budget. It compares saved endpoints to depth four and looks
  to depth three for different pair labels, numeral types or order
  bounds. It does not retry conversion after a rejection.
- **Formation.** The left endpoint gives the carrier `a`, and `path x` is
  a function on `a`, so it can stand where `a -> type u` is expected. The
  right endpoint must inhabit `a` (E37). A path in `a : type u` lives in
  `type u` too, as [spec 11](../../.x/spec/11-levels.md#inference) states,
  so `path nat u32` lives in `type 1`. A bare `path` has no carrier (E36).
- **Ends in a sum declaration.** A [path constructor](sums.md#sums-with-paths)
  can use an earlier point with a [nested input](sums.md#nested-types), as in
  `loop {xs : list tree} : node xs = leaf`. With a motive for the list,
  the path method starts at the method for `node` applied to `xs` and its
  hypothesis. See [PRF.HIGHER.030–039](../../.x/tests/evidence/sums/payload_paths.lyr).
  In `twig (node xs)` the method for `twig` gets `node xs` and the result of
  that first application. This also works in a pair or an implicit argument.
  See [PRF.SUM.102–109](../../.x/tests/evidence/sums/composed_ends.lyr).
  At `node nil` the method uses the result for `nil`. At `node (cons (x, nil))`
  it uses the result for `cons` on the pair, the hypothesis for `x` and that
  result for `nil`. See [PRF.SUM.110–120](../../.x/tests/evidence/sums/fresh_ends.lyr).
  For an unindexed `tree a`, both `node nil = leaf` and `path leaf (node nil)`
  infer `a` even while the sum is being declared. An input named `leaf` still
  denotes that input. See [PRF.HIGHER.040–049](../../.x/tests/evidence/sums/implicit_ends.lyr).
  At `node (cons (node xs, xs))` the method for `cons` gets the result for
  `node xs` and the hypothesis for `xs`. The same hypothesis supplies the
  method for the inner `node`. See [PRF.SUM.121–130](../../.x/tests/evidence/sums/tail_ends.lyr).
  A reference to the path itself or a later constructor gets E32 with a
  declaration order hint. A misspelling gets E32 with a spelling hint. See
  [PRF.HIGHER.019–024](../../.x/tests/evidence/sums/higher.lyr).
- **Introduction.** `refl` takes the left endpoint of the expected path
  type, and its own type `x = x` must convert to that type (E38, or E37
  as an argument). Any other expected type, or none, gives it no type (E38).
- **Conversion.** Path types compare carrier and endpoints. A path between `x`
  and `y` makes neither convertible to the other, and two proofs of one
  path stay apart.
- **Implicit inputs.** An argument of type `x = y` fixes the implicit
  inputs that its domain names as carrier or endpoints, as in
  `| {u : level} {a : type u} {x y : a} (h : x = y) : x = y -> h`.
- **Usage.** `refl` demands no runtime value, even of an `@ 0` input. Whoever reads an
  end [uses it](#usage-of-an-end). In the type that a signature or a clause states, a
  path type uses nothing. As a value it uses its ends and their type, like
  [every type](../../.x/spec/47-glued-types.md#erased-inputs-and-paths-between-types).
  A proof is an ordinary value: an `@ 0` proof cannot be returned.

The [kernel](kernel_paths.lyr) derives `type u` for a path type from its carrier's
universe and checks every endpoint against the carrier. `refl` keeps its point x
alone. The kernel derives `x = x` for it at the type of x, so a checker that gave
`refl` its expected type would still be caught.

## Reading a long equality error

At the preview limit, the [renderer](display.lyr) shows `a*b+c` as
`(a * b + ...)` if only the first term fits. It omits a final zero.
For `s = (x+y+z)*(x+y+z)*(x+y+z)*(x+y+z)`, the goal `s = s + 1` and
the type of `refl` both end with `= ...`. The renderer compares the sides
of the goal and adds “The constant term is 0 on the left and 1 on the right.”

When the constants agree, the renderer follows matching product records
in both [normal forms](numbers.md). For `s + 2*x = s + 3*x` it can name
the coefficient of x. In `s + 2*x*y + z = s + z + 3*y*x` both terms
and factors have moved. The renderer finds the same product x*y on
both sides and reports the counts 2 and 3. For `s + 2*x = s + 3*y`
it says that only the left side has the term 2*x.

An individual number can lose leading digits even when the whole
expression fits. The printer shows up to 12 groups of nine low digits
and a final group if it fits in one limb. Two 145-digit numbers such
as 1 and 2 followed by 144 zeros both print as `...` and 108 zeros.
When the previews coincide, the printer names the first differing
digit from the right, counting from one. Higher places beyond the
shorter number count as zeros. This works for constants, coefficients
and [closed universe levels](../../../tests/compiler/levels/README.md).

For a supplied equality, the renderer compares the left endpoint of
the goal with the left endpoint of the proof. If their numerals differ
only in hidden digits, it gives the position and the expected and
actual digits. It does the same on the right when the proof has
distinct endpoints. For example, using a proof of `x = y` where
`x = x` is required can reveal a difference at digit 145 even though
the goal itself has equal sides. A reflexive proof that matches the
left endpoint keeps the comparison of the two sides of the goal.

The renderer compares aligned terms of the saved goal in order.
It reports a difference if the goal ran out of preview space or the
differing digits were omitted. At the first change of order
it keeps the start of each remaining sum. For example, in
`s + x + y + z = s + y + z + x + 2*x*y`, looking for the left y must
include the right y that the walk has already passed. The extra term
on the right is `2*x*y`.

At most four pairs out of order get a lookup on each side. A later
difference can still go unreported. Each query takes at most four fresh
variables, counting repeats. A search stops at an unknown factor such as
`f x` and makes no claim of absence. This calls no solver and builds no
second normal form.

If these lookups give no explanation, inspect at most four remaining
terms per side. Look for a single call on each side, allowing variables
and natural recursors alongside it. Compare
the final arguments only when they are numerals and both calls share
the same function record. For example, in
`count n + row n 1 = row n 2 + count n`, the expansion of the recursors
can hide both arguments. The printer adds “The last argument is 1 on
the left and 2 on the right.”

If the arguments are equal, the printer compares the coefficients of
those calls. For example, in `s + 2*f 1 + z = s + z + 3*f 1` the
coefficient of `f 1` is 2 on the left and 3 on the right. A bare call
counts once. The printer reads the counts from the saved terms without
retrying conversion. When the expression fits, it only reports a
difference in hidden digits of the arguments or coefficients. The
[CLI tests](../../../tests/compiler/evidence/proofs.lyr) also cover
visible digits, distinct functions and ambiguous matches.

When a supplied equality uses two different endpoints, a long left
side can hide the right side of both types. On an actual elision,
the printer compares the saved right endpoints through projections
and applications, with one 32-node budget for the walk. When it
finds a difference, each right endpoint gets its own bounded preview.
A function `| q -> f q` against another form counts as `f`, and a pair against another
form is no difference that this walk can name.
For example, [the library test](../../../tests/compiler/evidence/library.lyr)
shows “On the right, expected (g n).0, found (g 1).0.” The printer
leaves an exact fit alone.

An equality between paths can hide the point where they differ too.
When the witness repeats the left path and the preview runs out, the
[printer](display_rows.lyr) can add “The left path uses p i and the right
uses q i.” It can also show a change from `p i` to `p (¬i)`. See the
[examples](../../../tests/compiler/evidence/rows.lyr).

The printer checks only paths without a face restriction. On each side,
it follows the argument of at most 32 applications, so it visits just one
copy of v in `f v v`. It compares points at the same depth on the bound
dimension or its reversal. If names or shapes do not establish a difference,
it leaves the previews alone. It never retries conversion after a rejection.

## Points of a path

A path has a point at each place between its ends. A clause gives a path by its
points, with a dimension `i` for the place. [Chapter 12](../../.x/spec/12-kernel.md#paths-by-points)
has the contract.

```lyren
let env.core.path.(path)
let env.core.universe.(type)

let fun_ext :
  ∀ {a : type 0} ->
    ∀ {b : a -> type 0} ->
    ∀ {f g : ∀ (x : a) -> b x} -> (∀ (x : a) -> f x = g x) -> f = g :=
  | h i x -> h x i

let back : ∀ {a : type 0} -> ∀ {x y : a} -> x = y -> y = x :=
  | p i -> p (¬i)

let along :
  ∀ {a : type 0} ->
    ∀ {b : a -> type 0} ->
    ∀ (f : ∀ (x : a) -> b x) ->
    ∀ {x y : a} -> ∀ (p : x = y) -> path {| i -> b (p i)} (f x) (f y) :=
  | f p i -> f (p i)
```

- **Clause.** Where a path is expected, the next name of a clause is a dimension.
  In `| h i x -> h x i` the name `h` is an input, `i` a dimension and `x` an input of
  the functions f and g. At 0 the clause gives `| x -> f x` and at 1 `| x -> g x`.
  These must convert to the ends of the path type, or E38 names `i`.
- **Point.** `p r` is the point of the path p at r. `p 0` and `p 1` are its ends by
  conversion, whatever p is.
- **Dimensions.** r is `0`, `1`, a dimension or made of others with `¬`, `∧` and `∨`,
  which can also be written `!`, `&&` and `||`. They bind as in the
  [Lyren](../../syntax/README.md#grammar).
  A dimension is no value, so `| x i -> i` is rejected, and so is `p n` for a nat n
  (E37).
- **Line.** `path {| i -> a} x y` goes from `x : a` at 0 to `y : a` at 1, and the type
  a can differ in between. `refl` and `elim` take a path in one type. They reject a
  line that varies, even if its ends agree.
- **Conversion.** Two clauses are equal if their points are. A path p that is a
  variable is not equal to `| i -> p i`, and `refl` not to `| i -> x`.
- **Implicit inputs.** An argument of a path type over a line fixes both ends and the
  type at 0, but not the line.
- **Usage.** A dimension has no usage. A clause is one value, so it uses `x @ 1` once
  in `| i -> x`. `p 0` uses p and also [the end](#usage-of-an-end) that it gives.
- **Code.** The point of `refl` or of a clause is computed. An induction along a clause
  is a [transport](#transport). It has no code (E47) if that stays.

A clause converts to a function by [its values](../../.x/spec/12-kernel.md#eta-for-functions),
so the ends of `fun_ext` are f and g. Without that rule they would be `| x -> f x`
and `| x -> g x`.

The kernel's rules are in [kernel_paths.lyr](kernel_paths.lyr). A clause is a record
with the key of its dimension and the point, and a dimension term is a list as in
[faces.md](faces.md#terms-and-faces). The cases for
[points](../../.x/tests/evidence/paths/points.lyr) and
[lines](../../.x/tests/evidence/paths/lines.lyr) pin what the checker accepts. The
[damaged evidence](../../../tests/compiler/evidence/mutations.md)
breaks each premise of the kernel once.

## Path induction

[Chapter 12](../../.x/spec/12-kernel.md#path-induction) gives the contract.
`elim p` takes a motive `p : ∀ (z : a) -> x = z -> type v` and is
the function `| (d : p x refl) {z : a} (h : x = z) : p z h`.

```lyren
let env.core.num.(nat)
let env.core.proof.(elim)
let env.core.universe.(type)

let carry : ∀ (f : nat -> type 0) (x y : nat) -> x = y -> f x -> f y :=
  | f x y h w ->
    elim (| (z : nat) (q : x = z) -> f z) w h
```

- **Motive.** Its own type fixes the carrier, the start `x` and the level.
  A motive that returns no type, takes no path or lets the start move is
  rejected (E37). A bare `elim` has no motive (E36).
- **Method and path.** They are ordinary arguments. A method that does not
  inhabit `p x refl` and a path from elsewhere are rejected (E37). The end
  is read off the path. A bare `refl` gives no path type, so name a proof
  before passing it here.
- **Computation.** `elim p d refl` is `d`. Along a clause such as `fun_ext h` it is
  a [transport](#transport) of `d`. Along an assumed path the term stays, so `refl`
  cannot prove that it equals `d`, even for a constant motive.
- **Usage.** Both the method and the path are used once. An `@ 0` input can
  be neither, except in a type. The motive says how the method moves, so all that it
  names is used without a limit (E49).
- **Code.** The [specializer](specialize.md) emits only terms without paths.
  The inputs of `main` are words and operations on words, so every proof
  there has reduced to `refl` and every induction to its method. An
  induction or a transport that stays is rejected (E47).

[lyren/std/proof/path.lyr](../../std/proof/README.md#proofs-about-paths) builds transport,
symmetry, transitivity and congruence on `elim`. In a standalone unit, the
prelude also elaborates `transport p` to path induction when the type of `p`
gives both endpoints in one universe. The result takes a value of the first
type to the second. As in the library signature, both explicit arguments
are unrestricted. An erased path may occur in a type, but a call returning
a runtime value needs the path. A local or declared `transport` shadows
the prelude.

The kernel's rule has three premises: the path has a path type, the motive
has the type above for that carrier and start, and the method inhabits
`p x refl`. Every use passes through a transparent call, so the kernel also
checks an induction that has already reduced, with its path still a
variable. The [mutations](../../../tests/compiler/evidence/mutations.md)
93 to 106 break each premise. The [cases](../../.x/tests/evidence/paths/induction.lyr)
pin what the checker accepts.

## Transport

An induction along a path by its points moves its method along a line of types. At
each point of the path the motive gives one type of that line.
[Chapter 12](../../.x/spec/12-kernel.md#transport) has the rules.

```lyren
let env.core.num.(nat)
let env.core.proof.(elim)

let fun_ext : ∀ (f g : nat -> nat) -> (∀ (n : nat) -> f n = g n) -> f = g :=
  | f g h -> (| i n -> h n i)

let carry : ∀ (f g : nat -> nat) -> (∀ (n : nat) -> f n = g n) -> f 2 = 5 -> g 2 = 5 :=
  | f g h r ->
    elim (| (k : nat -> nat) (q : f = k) -> k 2 = 5) r (fun_ext f g h)
```

- **By the type.** A number, a `bool` and a type stay what they are. A function takes
  its input back to the start of the line, and its result moves to the end. A pair moves
  component by component, and a constructor of a sum with parameters input by input.
  A path moves point by point, and there it is a [composition](#composition).
- **What stays.** `carry` is accepted, but its proof stays, because r is assumed. So
  does a value of an assumed type, an element of a family with an index and an element
  of a sum with parameters that is no constructor. Such a term prints as
  `(transport {| i -> a} x)`, which no program can write.
- **Constant lines.** A line that is one assumed type at every point still keeps the
  transport. Only `refl` is known to be constant. So `| i -> x` and `refl` are two paths
  for conversion. [A program](../examples/dependent/constant.lyr) proves that they are
  equal.
- **Implementation.** [transport.lyr](transport.lyr) computes for the checker and the
  kernel. A transport keeps the line, the face where it is known to be constant and x.
  The kernel derives the type at the end of the line. For that the line must be one of
  types, x must have the type at the start, and on each cell of the face the line must
  not change. The cases for [transport](../../.x/tests/evidence/paths/transport.lyr) and
  the [damaged evidence](../../../tests/compiler/evidence/mutations.md) test this.

## Usage of an end

`refl` is a path from n to n also for an `@ 0` input n. So the end of a path can give a
value that nobody was allowed to use, and the count has to come where the end is read:

```lyren
let env.core.num.(nat)
let env.core.proof.(refl)

let same : ∀ (n @ 0 : nat) -> n = n :=
  | (n @ 0 : nat) -> refl

let read : nat -> nat :=
  | n -> same n 0
```

- **An end.** For `p : x = y`, `p 0` uses p and all that x uses, `p 1` p and all that y
  uses. With `n @ 0` in `read` it is rejected (E49). In a type that an input states and
  in an argument for an `@ 0` input it uses nothing, as everything there.
- **Another place.** `p i` uses only p if p is all that i moves. It belongs to a clause
  around it, which is a path with ends of its own. If i also moves another path, as in
  `| i -> f (p i) (q i)`, it uses the ends of both. Chapter 47 has
  [the reason](../../.x/spec/47-glued-types.md#erased-inputs-and-paths-between-types).
- **A transport.** One that stays uses its element and all that its line names.
- **Normal forms.** The checker counts in the normal form of the end. So `m * 0` does not
  use m, while `m * (n + k)` uses it twice and is rejected for `m @ 1`. Two
  [joined paths](#composition) hold their ends, so they use them.

[The count](uses.lyr) knows this. The kernel asks again in the
[normal form](../../.x/spec/12-kernel.md#usage-in-a-normal-form) of the body.

## Composition

A path has ends, so its points alone do not say how it moves. The ends move as well,
and they close a box with the point as its base. That gives one path after the other,
[with its points](../examples/dependent/compose.lyr).

```lyren
let env.core.proof.(elim)
let env.core.universe.(type)

let along : ∀ {a : type 0} {x y : a} -> x = y -> x = y :=
  | p -> (| i -> p i)

let join : ∀ {a : type 0} {x y : a} -> x = y -> ∀ {z : a} -> y = z -> x = z :=
  | p q -> elim (| (w : a) (r : y = w) -> x = w) (along p) (along q)
```

- **Points.** An assumed path has no points that the checker knows, so its transport
  stays. `along p` has them, and `join p q` is a path by its points then.
- **By the type.** Chapter 12 has [the rules](../../.x/spec/12-kernel.md#composition).
  Functions, pairs, constructors and paths are composed part by part, and numbers do not
  change.
- **On a face.** Substitution opens the tube first. If a side now holds
  everywhere, its end gives the result. The type and the base need no
  substitution in that case. [The kernel](kernel_paths.lyr) still checks
  the type, the base, every side and their overlaps.
- **Enumerations.** For `light` with just `on` and `off`, a box without sides gives its
  base even at a variable `x : light`. Substituting either constructor gives the same
  answer as composing its zero inputs. The
  [joined paths](../../.x/tests/evidence/paths/joined.lyr) exercise both
  substitutions. An alternative `pack (type 0)` would break this argument.
  At `pack a`, composing the input in the universe gives `glue {} a`, which need not
  convert to `a`. At a variable the rule requires the side list to be empty.
- **What stays.** Over an assumed type and in a
  [sum with paths](sums.md#sums-with-paths) the box prints as
  `(compose {| i -> f -> u, g -> v} x)`, with x as the base and the sides u and v on the
  faces f and g. No program can write that either. So `join p (| i -> y)` is not p by
  conversion, and [the kernel says so](../examples/dependent/reject/compose.lyr).
- **Size.** A pair whose second type names the first component moves over the places of
  that one. Where such pairs hold paths between paths again, the normal form multiplies
  with each level and can end in E39.
- **Implementation.** [composition.lyr](composition.lyr) computes for the checker and the
  kernel, next to transport.lyr. The [cases](../../.x/tests/evidence/paths/composition.lyr)
  and the [damaged evidence](../../../tests/compiler/evidence/mutations.md) test each rule
  and each premise of the kernel.

## Equal types

`ua` takes an equivalence between two types to a path from one to the other. An
equivalence is a map f with an inverse g and three proofs. They say that each y comes
from one x alone, which is g y.

```lyren full
let env.core.(
  path.(path, ua),
  proof.(elim, refl),
  universe.(type),
)

let itself : ∀ (a : type 0) -> a = a :=
  | a -> (
    ua (| (x : a) -> x) (| (x : a) -> x) (| (y : a) -> refl) (
      | (y x : a) (q : y = x) -> q
    ) (
      | (y x : a) (q : y = x) ->
        elim (| (z : a) (r : y = z) -> path {| i -> y = r i} refl r) refl q
    )
  )

let start : ∀ (a : type 0) -> itself a 0 = a :=
  | a -> refl
```

- **The proofs.** [Chapter 47](../../.x/spec/47-glued-types.md) has their types.
  [An example](../examples/dependent/equivalence.lyr) makes the last two from the usual
  laws `y = f (g y)` and `g (f x) = x`, if these fit together.
- **Between the ends.** `itself a` starts and ends at a, but between them it is a type
  of its own. So it is not `refl` by conversion. A glued type prints as
  `(glue {i -> (t, f)} a)`, with the map f from t to a on the face i. No program can
  write that.
- **Paths over it.** For `q : f x = y`, `glue q` is a path over `ua f g s c d` from x to
  y, and `unglue` takes such a path back. [An example](../examples/dependent/elements.lyr)
  leads from `on` to `off` over the path of a switch. The points between the ends print
  as `(glue {i -> x} z)`, with the point x on the face i and the base z, and the base of
  an unknown point h as `(unglue h)`.
- **What computes.** `ua f g s c d` is a at 0 and b at 1. `unglue (glue q)` is q at every
  place, and `glue (unglue h)` is h. A path that joins two others in a glued type has an
  element at each place.
- **Values move.** `transport (ua f g s c d) x` is f x. [An
  example](../examples/dependent/carry.lyr) takes a light to a flag, a flag back and a
  function on lights to one on flags. Chapter 47 has
  [the rule](../../.x/spec/47-glued-types.md#transport-along-glued-types). The example
  also moves the proof that switching twice returns the input. It leaves
  `law_moves` transparent. When comparing two paths with matching faces,
  [conversion](substitution.lyr) first tries to [pair their bound
  dimensions](composition.lyr) and compare the shared parts in place. For
  example, in `f v v` both arguments can name the same application. Its two
  spare words can remember a successful match with the same right application
  under the same pairing and in the same kernel round. Reusing scratch starts
  a new round. If the walk cannot establish equality, conversion still opens
  the paths at a fresh dimension. See the [counts and controls](../../../.x/bench/conversion.md).
- **Faces of a transport.** Before moving the base, [glue.lyr](glue.lyr)
  checks its line with the same cell comparison as
  [kernel_paths.lyr](kernel_paths.lyr). A side can hide a changing base.
  In [this box](../../../tests/dependent/path/glued_face.lyr), the path
  `box j` carries a face that `plain (box j)` leaves out. Both transports
  have the right ends. Only the first one must stay for the changing base.
- **Joined paths.** A path joined to another one between types is a box of types. A value
  moves along it by both maps, as [an example](../examples/dependent/joined.lyr) shows for
  lights and flags. Such a box prints as a glued type too. Its sides have a line of types
  after the comma, `(glue {i -> (t, | j -> a)} b)`.
- **Erased inputs.** They cannot say along which path a value moves. Chapter 47 has [all
  parts](../../.x/spec/47-glued-types.md#erased-inputs-and-paths-between-types) of that
  rule, E49 in [uses.lyr](uses.lyr) and a term that stays in transport.lyr.
- **Size.** The kernel checks an equivalence again at each glued type that it meets.
  Boxes and glued types name the same parts many times. So each keeps what the last
  substitution gave for it, and a part is copied once. A glued type inside of a glued one
  can still end in E39.
- **Implementation.** [glue.lyr](glue.lyr) makes a glued type for the checker and the
  kernel, [univalence.lyr](univalence.lyr) has the types of `ua`, `glue` and `unglue`
  and [kernel_glue.lyr](kernel_glue.lyr) the rules of the kernel. The cases about
  [types](../../.x/tests/evidence/paths/glue.lyr),
  [elements](../../.x/tests/evidence/paths/elements.lyr),
  [moved values](../../.x/tests/evidence/paths/moves.lyr) and
  [joined paths](../../.x/tests/evidence/paths/joined.lyr), the
  [attacks](../../../tests/soundness/README.md) and the
  [damaged evidence](../../../tests/compiler/evidence/glued.md) test each premise.

## Limits

These programs are rejected, although their paths are well formed:

- `path` reads its left endpoint first, and a numeral there is a `u32`. So
  `path 3 n` rejects a nat `n`, while `3 = n` and `path n 3` check.
- A clause that binds the level of its signature,
  `∀ (u : level) -> ...`, loses the expected type below that binder,
  so `refl` there needs a written result.
- A transparent call fails the kernel (E38 at the declaration) under a level
  inserted for an unbound name, be it of a function, `elim`, `p.0` or `path`.
  So `| {a : type u} (x : a) : path x x -> refl` fails, while the same clause
  with `x = x` checks. Write `{u : level}` first.
