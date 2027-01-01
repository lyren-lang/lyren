# Plan for quotients and univalence

The [checker](README.md) has dimensions, [paths by points](paths.md#points-of-a-path),
[transport](paths.md#transport), [composition](paths.md#composition) and
[sums with paths](sums.md#sums-with-paths), which were the first steps of this plan, and
[paths between types](paths.md#equal-types) that move values. This page says which
rules come next, in which order and what the kernel has to check.
Each step moves its part into [chapter 12](../../.x/spec/12-kernel.md#cubical-core)
and [paths.md](paths.md). The rules are those of
[CCHM](https://arxiv.org/abs/1611.02108v1) and of
[Coquand et al.](https://arxiv.org/abs/1802.01170v2)

## De Morgan, not cartesian

- Chapter 12 asks for the rules of CCHM, a free De Morgan algebra of dimensions
  and faces made of endpoints. Cartesian rules need faces such as `i = j`, which
  the lattice of [suite 56](../../../tests/compiler/faces/README.md) does not have.
- Induction along a path p needs the path from the start to `p i`. With `∧` it is
  `| j -> p (i ∧ j)`, so an induction is one transport. Cartesian rules have to
  build it by composition.
- [Chapter 27](../../.x/spec/27-transport.md) wants an inverse for each path and
  checks both ends of it. With `¬` that is `| i -> p (¬i)`, whose ends are those
  of p by conversion, and no composition is involved.
- The price is a normal form for terms, since `i ∧ ¬i` is not 0. It is
  [that of a face](faces.md#terms-and-faces), but a cell may hold both endpoints
  of a dimension. The face `r = 1` is r without such cells.

## Faces of paths

`x = y` stays the only path type. Its elements are those of the identity types in
section 9.1 of CCHM: a path together with a face where it is known to be constant.
`refl` is the constant path, so its face is true. The face of a clause `| i -> t` that
a program writes is false.

- No program writes a face. A transport or a [square](#quotients) can supply one. Where it
  becomes true the path is `refl`. That can happen in a substitution, which knows no
  type. So `refl` keeps its point alone.
- [Chapter 27](../../.x/spec/27-transport.md) wants the identity at a constant path.
  That is `refl` here, and `| i -> x`
  [does not convert to it](../../.x/spec/12-kernel.md#paths-by-points). `elim` alone
  [proves that both are equal](../examples/dependent/constant.lyr).

## What computes today

Transport and composition are two operations, as in section 3.4 of Coquand et al. The
composition along a line of types is a term made of both, as in their lemma 5.
[Chapter 12](../../.x/spec/12-kernel.md#transport) has the rules for each type. These
stay until a later step or for good:

- An element of a family with an index does not move or compose, because an input that
  moves can change the index of its constructor.
- A box over an assumed type stays for good, and so does one without a side. Only the
  numbers have a rule for sides that do not change, because each path in them is
  constant.

[Suite 56](../../../tests/compiler/faces/README.md) has a library for systems of values.
The checker does not use it, since a side of a term is compared by conversion on each
cell and not by its record.

## What the kernel checks

It derives the type of each record from its parts, as it does now. For paths, transports
and boxes chapter 12 says which premises it asks.

- **Cells.** To check something on a cell, the kernel puts the endpoints of the
  cell in place of its dimensions, in the term, its type and the scope. The null
  face has no cell, so it needs no check.
- **Calls.** `elim` erases its path when it reduces, as `p r` does with p. It leaves
  the evidence that a call leaves today, so the kernel checks what the result no
  longer shows.
- **Shared code.** Reductions and conversion stay in `substitution.lyr`, which
  the kernel shares with the checker.

The kernel has 1,580 lines of its own and shares 3,140 with the checker.
[The trusted base](trusted.md) says what a fault there proves. Transport added 60 lines
to the kernel and 145 to the shared ones, composition 70 and 290, sums with paths
120 to the shared ones, glued types 80 and 20, their elements 40 and 150, transport
along them 150 to the shared ones, and boxes of types 10 and 110. Quotients, the step that
is left, should add 40 and 30.

Glue is in files of its own, so that a reader can see which laws depend on it.
Univalence is then a program and not a rule.

No proof of normalization covers this exact calculus. The limits on depth and
records (E39) stop a conversion that does not end.

## The erased program

Paths, dimensions and faces leave no data. A closed transport over the formers
above is computed before code is made. One that stays, along a variable or a
changing index, is refused (E47) like an induction that stays today. Higher sums
exist only while the checker computes, as all declared sums do. The fragment has
no owned values, so chapter 27's rules for them are not touched.

An erased input can decide a path. A function `∀ (k @ 0 : a) -> p (z k)` can move along
a path between two functions, `| i k -> h k i`, and then its body holds `h k`. The same
[written by hand](../../../tests/soundness/kernel/proof_uses_an_erased_input.lyr) is
rejected (E49). It would let an erased input choose a value, since a path between types can move one value
to another. Four things prevent that:

- No rule takes an erased input for irrelevant. `f 1 = f 2` has no proof by `refl`,
  also for `f : ∀ (k @ 0 : nat) -> nat`.
- A type is a value that uses what it names. So a motive or a function to types cannot
  name an erased input (E49).
- A function or a constructor stays if one of its inputs with a usage says how the rest
  moves. This also refuses a result that takes the input as an erased one.
- A point uses the ends of its path if the dimension moves something else too. So `refl`
  for an erased end cannot hide that the end says how the rest moves.

[Chapter 47](../../.x/spec/47-glued-types.md#erased-inputs-and-paths-between-types) has
the last three as rules.
[What erasure has to keep](erasure.md) states the theorem that they serve and compares
them with two papers.

## Glued types

The [types are in](paths.md#equal-types), with their equations at the faces. The rules
of CCHM section 6 leave these choices:

- **Any faces.** A glued type has a list of sides on any faces, as in CCHM. A type
  for `ua` alone, as in cartesian systems, would be smaller. But a box in a universe is
  a glued type with a side for each of its own, and it would need the general one again.
- **Parts instead of a pair.** An equivalence is a map and four proofs, and no element
  of a declared type. So the rule of the kernel names all it asks for, and no program
  can give the checker an equivalence that means something else.
- **Three names.** Only `ua` gives a glued type, because no program writes a face. What
  it takes is checked like the arguments of a function. In the same way `glue` and
  `unglue` work on whole paths, and no program writes a single element.
- **Boxes with the element.** The base of a box follows the image of the box in t, which
  starts at the element itself, as in CCHM. On the face that is its point. Two boxes
  compare their sides everywhere, so there the point would not do.
- **Equivalence of a type with itself.** `ua` needs it at its end. Its record names the
  type alone, since each substitution would copy its ten functions. The kernel writes it
  out and checks it like any other one. A transport closes no box for it, but it does for
  the written form, so the two do not convert.
- **Transport.** Its known points are those where a side holds at each place of the line.
  CCHM also names the face where the line is constant. There each side holds at each
  place, so that face adds nothing.

- **Boxes of types.** CCHM get the equivalence of a side by moving the identity back
  along the line. Its five parts are functions and pairs of paths, so one such side filled
  the memory of the checker. Here each part is a box of its own, over the places of its
  inputs. A side keeps its line, and a part is made when a rule asks for it.
- **No identity for a line that rests.** A side that does not change could have the
  equivalence of the type with itself. But a substitution can make such a line out of any
  other one, and then both orders have to give one type.

## Quotients

[Sums with paths](sums.md#sums-with-paths) include the circle, suspensions, pushouts,
truncations to propositions and [set quotients](sums.md#set-quotients).
The [quotient example](../examples/dependent/quotient.lyr) uses a square whose
inputs are paths in the sum:

```text
let quotient :=
  | (a : type u) (r : a -> a -> type u) : type u -> (
    | class a
    | related {x y : a} (r x y) : class x = class y
    | flat {x y : quotient a r} {c d : x = y} : c = d
  )

elim p f g h : ∀ (x : quotient a r) -> p x
f            : ∀ (x : a) -> p (class x)
g            : ∀ {x y : a} -> ∀ (w : r x y) ->
               path {| i -> p (related w i)} (f x) (f y)
h            : ... -> path {| j -> path {| i -> p (flat j i)} k l} m n
```

The circle also gives a library construction. In
[quotient.lyr](../../../tests/dependent/theorems/quotient.lyr) each map of the circle into
the quotient has a hub, and a path leads there from every point of the map. This makes it a
set, and a map out of it computes on a class. So `hub` and `spoke` stand where `flat` is
above, and `elim` takes a method for each. The [proof library](../../std/proof/README.md#set-quotients)
offers this construction at every level.

The rules for `flat` are these:

- In h, k and l are the hypotheses for x and y. Those for c and d are
  `m : path {| i -> p (c i)} k l` and `n : path {| i -> p (d i)} k l`. So a path
  between elements of the sum becomes a place where the sum may stand.
- `flat 0` is c by the end in its type, as `p 0` is x for a variable p. It is not
  `| i -> flat 0 i`. That is `| i -> c i`, whose face is false, while c can be
  `refl`. So `flat j` is an element of its own and not a path that unfolds.
- The face of `flat j` is `(j = 0 ∧ f) ∨ (j = 1 ∧ g)`, where f is the face of c and
  g that of d. A variable has no known face. So `elim` along `flat j` stays until
  neither c nor d is one.
- A point of a path stays when the parameters of its sum move. The rule of Coquand et
  al. moves the inputs and closes a box with the ends, which is needed for a line of
  pushouts.

## Steps

| Step | Accepted | Rejected |
| --- | --- | --- |
| 4. Quotient | Maps into a set that take related elements to one | A map that tells two related elements apart |

[PRF.SQUARE](../../.x/tests/evidence/sums/squares.lyr) checks this step.
Both dimensions use ordinary path points (65) with their own ends (66).
The kernel's [mutations](../../../tests/compiler/evidence/mutations.md)
reverse the paths in the constructor and in the method independently.
For each new record, change every field in the generator of damaged
evidence for [#12](https://github.com/lyren-lang/lyren/issues/12) in
the same pull request. Each premise should have a mutation that prints
K once that premise is removed.
