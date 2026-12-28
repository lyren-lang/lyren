# Glued types

[Contents](README.md) · [Checking](12-kernel.md) · [Universes](11-levels.md) · [Formal judgments](41-semantics.md)

These rules make a path between two types out of an equivalence. They use the paths,
faces and compositions of [chapter 12](12-kernel.md#paths-by-points).

## Types and paths

A glued type is a type b with an equivalence from another type on each of some faces.
Where such a face holds, it is that other type. No program writes one. It comes from
the prelude name `ua`, which takes an equivalence to a path between its types. This is
the stage contract of the
[dependent checker](../../compiler/dependent/paths.md#equal-types):

```text
ua f g s c d : a = b    for a, b : type u, f : a -> b and
  g : b -> a
  s : ∀ (y : b) -> y = f (g y)
  c : ∀ (y : b) (x : a) (q : y = f x) -> g y = x
  d : ∀ (y : b) (x : a) (q : y = f x) -> path {| i -> y = f (c y x q i)} (s y) q

ua f g s c d = | i -> glue b [i = 0 -> (a, f, g, s, c, d), i = 1 -> (b, same)]

glue b [r -> (t, e), ..] : type u    for b : type u, with t : type u and e an
                                     equivalence from t to b where r holds
glue b [r -> (t, e), ..] = t         where r holds
```

- **Equivalence.** For each y the pair of g y and s y is one x with a path from y to
  f x, and c and d lead from it to each other one. So the fibers of f are contractible,
  as section 6 of [CCHM](https://arxiv.org/abs/1611.02108v1) asks. The parts are
  inputs of their own, which needs no pairs. `same` is the equivalence of b with
  itself.
- **Two inverses.** A map with an inverse on both sides is not enough. It is if the two
  proofs [fit together](../../compiler/examples/dependent/equivalence.lyr), and then c
  and d follow by induction along q.
- **Ends.** `ua f g s c d` is a at 0 and b at 1 by conversion. At another place it is
  neither, also if a and b are one type and f is the identity. An element of a or b is
  no element of it (E38). A [glued element](#glued-elements) is.
- **Domains.** The map has a plain function type `a -> b`, without a usage and without a
  result that depends on the input. Both types live in one universe. Everything else is
  rejected (E37). `ua` without a map has no type (E36).
- **Usage.** A value can move along the path by the map, so `ua` uses f and the four
  proofs, and none of them can be erased (E49). It does not use a and b.
- **Conversion.** Two glued types convert if the types b do and if they have the same
  faces in the same order with equal types, maps and proofs. So the paths of two maps
  differ, and so do those of two proofs about one map.
- **The equivalence of a type with itself.** `same` converts to itself alone. It does
  not convert to the same equivalence written out, with the map that gives back its input
  and with its proofs. A [transport](#transport-along-glued-types) computes another term
  with each of them. If they converted, two equal lines would move one element to two
  results that do not convert.
- **What computes.** A value moves [along the path](#transport-along-glued-types) by the
  map, unless an [erased input](#erased-inputs-and-paths-between-types) would say how.
- **Kernel.** It checks each equivalence on each cell of its face, with the endpoints of
  the cell in place of the dimensions in the equivalence, in b and in the types of all
  variables in scope. It states the types of the four proofs itself. Two sides must have
  the same equivalence on each cell that both have.

## Glued elements

An element of a glued type has a base in b and a point of each t on its face, which the
map there takes to the base. No program writes one. The prelude names `glue` and
`unglue` lead between the paths over a line of glued types and those between the bases
of their ends:

```text
glue q   : path {| i -> ua f g s c d i} x y    for q : f x = y
unglue h : f x = y                             for h : path {| i -> ua f g s c d i} x y

glue q   = | i -> elem [i = 0 -> x, i = 1 -> y] (q i)
unglue h = | i -> base (h i)

elem [r -> x, ..] z : glue b [r -> (t, e), ..]    for z : b, with x : t and e x = z
                                                  where r holds
elem [r -> x, ..] z = x                           where r holds
base w : b                                        for w : glue b [r -> (t, e), ..]
base w = e w                                      where r holds
base (elem [r -> x, ..] z) = z
w = elem [r -> w, ..] (base w)
```

A composition in a glued type is an element again. Its point on a side is the
composition in t, and its base follows the images of that one. These are the rules of
CCHM, section 6:

```text
comp (glue b [r -> (t, e), ..]) [f -> u] w
  = elem [r -> comp t [f -> u] w, ..]
      (comp b [f -> base u, r -> e (to i), ..] (base w))
to i = comp t [f -> u at (i ∧ k), i = 0 -> w] w
```

- **Inputs.** `glue` takes the type of its result from outside. It has to be a path over
  a line of glued types where each face is one end of that line (E38). `unglue` takes a
  path over such a line (E37). A bare `glue` or `unglue` has no type (E36).
- **Ends.** The path q leads from the base of x to that of y (E37). Along `ua f g s c d`
  these are f x and y itself.
- **Conversion.** An element and another term of its type convert if their bases do and
  if they have equal points on each cell of each side. So one base with two points on a
  side is two elements.
- **Usage.** `glue q` uses q, x and y. `unglue h` uses h and all maps and proofs of the
  line. None of them can be erased (E49).
- **Kernel.** It asks for a base in b and one point for each side, on the same faces. On
  each cell the point has to be of the type t there, and its map has to take it to the
  base. Two points must agree on each cell that both have. For a base it checks the
  glued type and that the element has it.

## Transport along glued types

A value moves along a line of glued types by its base. This is the operation of CCHM,
section 6.2:

```text
tr {| i -> glue (b i) [r i -> (t i, e i), ..]} [h] x
  = elem [r 1 -> x', ..] (comp (b 1) [r 1 -> p, .., h -> base x] y)

y  = tr {| i -> b i} [h] (base x)
x' = comp (t 1) [known -> c y z q] (g y)                 for e 1 = (f, g, s, c, d)
p  = comp (b 1) [known -> d y z q, start -> y, end -> f x'] (s y)
x' = y, and p = y                                        for e 1 = same
```

- **Known points.** The face known has the cells of r i that hold at every place i. There
  z is x moved in t, and q leads from y to its image. The proofs c and d take g y and s y
  to them, so x' is z there. Where h holds the line is constant, so each of its sides
  holds at every place, and x' is x. A side with `same` needs no box, since x is its own
  base there.
- **Along ua.** `transport (ua f g s c d) x` is f x, moved along the constant line b. For
  numbers and for a sum without parameters or indices that move changes nothing, and
  `refl` proves the equation. For a type b that is assumed the move stays. An
  [induction](../../compiler/examples/dependent/carry.lyr) proves it for every map.
- **Functions, pairs and paths.** They move by their [parts](12-kernel.md#transport).
- **Laws.** So far a law about a function moves over an equivalence only through an
  [opaque](12-kernel.md#opaque-definitions) lemma, which states it for every path. The
  same proof written for this path directly ends with E39, and so does the lemma
  without `opaque`, since the checker then needs more records than it has.
  [The example](../../compiler/examples/dependent/carry.lyr) has the lemma.
- **Kernel.** The checker and the kernel compute the result with the same code, as for
  each transport. The kernel derives a type for the parts that stay.

## Boxes of types

Two paths between types can be [joined](../../compiler/examples/dependent/joined.lyr) like
all others. That closes a box in a universe, and such a box is a glued type. It has a side
for each side of the box, whose line of types gives the equivalence:

```text
comp (type u) [f -> a i, ..] b = glue b [f -> (a 1, back {| i -> a i}), ..]

back {| i -> a i} is the equivalence (m, g, s, c, d) from a 1 to a 0. For x : a 1 and
y : a 0 let x i and y i be their places in a i, so x 1 = x and y 0 = y. Then

  m x     = x 0
  g y     = y 1
  s y     = | j -> box {| i -> a (¬i)} [j = 0 -> y (¬i), j = 1 -> (g y) (¬i)] (g y)
  c y x q = | j -> box {| i -> a i} [j = 0 -> y i, j = 1 -> x i] (q j)
  d y x q = | j k -> box {| i -> a (¬i)} [j = 0 -> S, k = 0 -> y (¬i),
              j = 1 -> C, k = 1 -> (c y x q j) (¬i)] (c y x q (j ∧ k))
  S and C : the insides of the boxes of s y at k and of c y x q at k
```

- **Values move.** Along two joined paths of `ua` a value moves by the first map and then
  by the second one. A function takes its input back by both inverses.
- **Not its base.** The box is a type of its own between its ends, also if it has no side
  or if its sides do not change. So a path joined to `| i -> a` is not that path by
  `refl`, although both move each value alike.
- **Conversion.** `back` keeps its line, and two of them convert if their lines do. It
  converts neither to `same` nor to the five parts written out.
- **Usage.** The paths say how a value moves, so none of them can be erased (E49). The
  types at their ends can.
- **Last proof.** Here d ends in the points of q, `| k -> q k`. That is not q by
  conversion, but there is a path between them by induction along q.
- **Kernel.** The line has to be a path of types by its points, from b to `a 1`. The
  kernel does not check the five parts at each box. They are the same for every line, and
  the [changed evidence](../../../tests/compiler/evidence/glued.md#lines-of-types) has
  them written out for a line about which nothing is known. The kernel accepts them there.

## Erased inputs and paths between types

**An erased input must not choose between two paths.** Two paths between the same types
can move one value to two results. So whatever says along which path a value moves is
used by the program. The rule has three parts:

1. **A type uses what it names.** This holds for a type that is a value: what a function
   to types gives, a line of types, the motive of a path induction and of an induction
   over a sum with paths, and the parameters of a declared sum. Each input that such a
   type names is used without a limit. An input with `@ 0` or `@ 1` cannot stand there
   (E49). The types that a signature or a clause states for its inputs and its result,
   and orders, still use nothing.
2. **The value stays.** The type behind an input of a function or of a constructor can
   name that input and change along the line. If the input has a usage of its own, or
   the checker found that it is erased, the transport or composition is neutral. No
   equation holds by `refl` (E38), and no code comes from it (E47).
3. **One dimension, one path.** `refl` joins an erased n to itself, so a path `p : n = n`
   says nothing about n. In `| k -> f (p k)` it does not have to, since with `refl` for p
   that path rests, whatever n is. But if k moves something else too, n says how. So a
   point `p r` uses the ends of p without a limit, unless p is all that each dimension of
   r moves in its clause (E49).

```lyren
let env.core.(proof.(elim), universe.(type))

let light : type 0 := (
  | on
  | off
)

let moved :
  ∀ (p : light -> type 0 -> type 0) (k : light) ->
    light = light -> p k light -> p k light :=
  | p k h x -> elim (| (z : type 0) (r : light = z) -> p k z) x h
```

With `k @ 0` the first part rejects `moved`. For the second part take a path h between
two families over `k @ 0 : light`. It moves a function `∀ (k @ 0 : light) -> n k` along
the path `h k`, and that term stays. The third part is about programs such as this one:

```lyren
let env.core.(proof.(elim), universe.(type))

let pick : light -> type 0 -> type 0 := elim (
  | (x : light) -> type 0 -> type 0
) (| (t : type 0) -> t) (| (t : type 0) -> light)

let both : ∀ (n : light) -> n = n -> light = light -> pick n light = pick n light :=
  | n p q -> (| k -> pick (p k) (q k))
```

With `refl` for p a light moves along q if n is `on`, and stays as it is if n is `off`. So
n cannot have `@ 0` here. For the third part these rules say what else a dimension moves:

- Another path, also one that starts at the point, as in `| i -> e (p i) i`.
- A face, unless p is all else that moves in the box or glued type with this face.
- The same path at two places, as in `a (p i) (p (¬i))`, is one path.
- Each side of a composition is a clause of its own.
- A dimension from outside of the function with the input always moves something else.
- A type that a glued type joins uses what it names if it changes with a dimension.

All parts are the stricter choice, so a later rule can only accept more programs. The
second one also refuses a function whose result takes the input as an erased one, where
the choice would do no harm. The third one refuses a pair `(p i, q i)` with erased ends.
The pair itself chooses nothing, but a function for any type takes it as one path:

```lyren
let env.core.universe.(type)

let along : ∀ {a : type 1} (f : a -> type 0) (x @ 0 : a) (p : x = x) -> f x = f x :=
  | f x p i -> f (p i)
```

With `| r -> pick r.0 r.1` for f and that pair for p, the result is `both`. The body of
`along` cannot see the pair, so the pair has to use the ends. `ua` itself does not use the
types a and b, since only the map and its proofs say how a value moves.
