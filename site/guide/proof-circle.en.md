# The circle as a higher inductive type

All proofs of an equality between two numbers are equal. Other types can have several different paths between the same two points. The type `circle` on this page has a path from a point to itself that is not constant, and `reverse` is a function that maps this path to its inverse.

## The program {#program}

```lyren
let env.core.(proof.(elim, refl), universe.(type))

// A type with one point and a path from this point to itself.
let circle : type 0 := (
  | base
  | loop : base = base
)

// The same path in the other direction.
let reverse : circle -> circle := elim (
  | (x : circle) -> circle
) base (| i -> loop (¬i))

let still : ∀ {a : type 0} (x : a) -> x = x :=
  | x i -> x

let back_again : ∀ (x : circle) -> reverse (reverse x) = x := elim (
  | (x : circle) -> reverse (reverse x) = x
) (still base) (| i j -> loop i)
```

```sh
lyr check --dependent circle.lyr
```

## A path constructor {#constructors}

`circle` has two constructors. `base` is a point. `loop` is a path that begins and ends at `base`. A type with constructors for points and for paths is called a higher inductive type.

## A function on the circle {#elim}

`elim` takes one result for each constructor, as for [any other sum](/learn/proof-cases/). For a path constructor the result is a path. `reverse` maps `base` to `base` and `loop` to the same path in the other direction. While the point `i` goes from 0 to 1, `¬i` goes from 1 to 0.

## `reverse` applied twice {#back}

`back_again` proves that `reverse (reverse x)` is `x` for every `x` of the circle. For `base` the proof is `still base`, the constant path. For a point of `loop`, `loop (¬(¬i))` is `loop i`, so the proof is constant in its own point `j`.

## `loop` and the constant path {#trivial}

`loop` and `still base` have the same two ends. `refl` does not prove that they are equal.

```lyren
let trivial : loop = still base := refl
```

```text
trivial.lyr:18:36  error[E38] Declared result mismatch. Expected (loop = | i -> base), found (loop = loop).
  | let trivial : loop = still base := refl
  |                                    ^
  = help: Check the body against its result type. The universe of type u is type (u + 1).
```

On the right, `| i -> base` is the constant path. `loop` has other values between its ends. The message only says that `refl` is no proof. That no other proof exists is a theorem of homotopy type theory.

## Exercise: the inverse of the inverse {#exercise}

Which point is `reverse (loop (¬i))`? Write the path through these points for all `i`, and prove which path it is.

:::answer Check your answer
It is `loop i`, so the path is `loop`.

```lyren
let once : base = base :=
  | i -> loop i

let undone : base = base :=
  | i -> reverse (loop (¬i))

let there : undone = once := refl
```
:::

## Sources {#sources}

:::sources
[circle.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/circle.lyr) ·
[Sums in the checker](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/sums.md) ·
[More about the circle](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/circle.lyr)
:::
