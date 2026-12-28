# Universes and levels

A value has a type, and that type belongs to a universe. To read a polymorphic call in Lyren’s dependent checker, identify what the function receives, then count how many times you ask for its type.

## Universe membership and type u {#membership}

Start with `7 : u32`. The next two steps are `u32 : type 0` and `type 0 : type 1`. In general `type u` inhabits `type (u + 1)`. The [dependent checker](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/README.md) uses non-cumulative universes. A requirement for `type 1` does not automatically admit `u32` just because it lives one level lower.

In [reject/levels.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/reject/levels.lyr), `let all : type 0 := type 0` puts a universe in itself. E38 reports an expected `type 0` and an actual `type 1`. To keep the right side, raise the declared result one level. To keep the declaration at level zero, supply a small type such as `bool`.

## Level parameters and implicit arguments {#implicit}

[levels.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/levels.lyr) uses one operation twice, with the result of the first application becoming the input of the second. This explains why both sides of `step` must be `a`.

```lyren
let env.core.universe.(level, type)

let twice : ∀ {u : level} {a : type u} -> (a -> a) -> a -> a :=
  | step x -> step (step x)

let pair : type 0 -> type 0 :=
  | a -> (a, a)
```

Braces mark implicit inputs. In `twice pair u32`, the first explicit argument `pair` has type `type 0 -> type 0`. Matching that against `a -> a` gives `a` equal to `type 0`. That universe lives in `type 1`, so `u` is 1. The next argument `u32` now fits.

The [inference rules](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/polymorphism.md) require the next explicit argument to determine the preceding implicit inputs. An undetermined input gives E36. To pass a level positionally, declare it with parentheses as `(u : level)`.

## Type constructors and values {#square}

The first application of `pair` produces `(u32, u32)`. Applying it again produces `((u32, u32), (u32, u32))`. The example names this type `square`. Although `twice` used level 1, the resulting type still belongs to `type 0`.

```lyren
let swap : square -> square :=
  | x -> (x.1, x.0)

let grid : square := ((1, 2), (3, 4))
```

In `twice swap grid`, the argument `swap` fixes `a` to `square` and `u` to 0. One swap gives `((3, 4), (1, 2))`. It exchanges the rows as units. A second restores the grid, so `let same : twice swap grid = grid := refl` checks by computation.

## Function universes and max {#maximum}

For `a : type u` and `b : type v`, the function type `a -> b` belongs to `type (max u v)`. The same maximum rule applies when the result type depends on the argument. For `type 0 -> type 0`, each side lives at level 1. Taking the maximum gives 1 again.

A symbolic maximum drops a term only when another always bounds it. `max (u + 1) (max u 1)` reduces to `u + 1` because levels start at zero. Replacing `max u 1` by `u` alone fails at zero. Leading level parameters belong to a declaration. An ordinary function cannot receive a level as a runtime value.

## Higher rank and the scope of ∀ {#rank}

In [ranks.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/ranks.lyr) the caller supplies a choice and the body decides which types to use it at.

```lyren
let env.core.(
  bool.(bool),
  num.(u32),
  universe.(type),
)

let choice : type 1 := ∀ (a : type 0) -> a -> a -> a

let pick : choice -> (u32, bool) -> (u32, bool) -> (u32, bool) :=
  | choose x y -> (choose u32 x.0 y.0, choose bool x.1 y.1)
```

The quantifier sits inside the type of an input to `pick`. This is the higher rank. The level 1 of `choice` comes from the domain `type 0` of that quantifier. Its body `a -> a -> a` lives at level zero. The input can quantify over types here, but cannot quantify over levels.

## Exercise — trace both projections {#exercise}

Evaluate `pick second (7, true) (9, false)` on paper. Could a function that takes two words and returns zero replace `second` if the caller only wants the first projection?

The word call selects 9 and the boolean call selects `false`, giving `(9, false)`. Switching to `first` gives `(7, true)`. Both equalities in the example use `refl`. The [word-only function](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/reject/ranks.lyr) has no type argument and cannot handle the boolean call. It already fails at the argument to `pick` with E37. Projecting the result later cannot change that requirement.

The [transcript](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/transcript.txt) records silent success with status 0 for both positive files under `lyr check --dependent`. The pairs are checked in equality declarations, so there is no printed pair to look for.
