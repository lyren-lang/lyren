# Equality and paths

The dependent checker can compute two expressions to the same result. It can also accept a path supplied as evidence of equality. The distinction matters when a function must return a value whose type depends on one endpoint.

## Equality types and refl {#equality}

For `x` and `y` in a type `a`, write `x = y` or `path x y` for the type of paths from `x` to `y`. If `a : type u`, the path type also lives in `type u`. Equality binds more tightly than an arrow. It cannot be chained. To go from `x` through `y` to `z`, supply two proofs.

The [path rules](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/paths.md) give `refl` its starting point from the expected equality. It proves `x = x`. For a goal `x = y`, the endpoints must agree by computation for that proof to work. A hypothesis `h : x = y` alone does not change what the checker computes.

## Path induction with elim {#induction}

In [paths.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/paths.lyr), symmetry reverses a path. Read `elim` as taking a family of goals, a solution at `refl` and the path to use.

```lyren
let env.core.(proof.(elim, refl), universe.(level, type))

let symm : ∀ {u : level} {a : type u} {x y : a} -> x = y -> y = x :=
  | h -> elim (
    // For refl this says x = x.
    | (z : a) (q : x = z) -> z = x
  ) refl h
```

Keep `x` fixed and vary the other endpoint `z` together with `q : x = z`. This family of goals is called the motive. At the start, substitute `x` for `z` to obtain `x = x`. At the end, substitute `y` to obtain `y = x`. The motive must accept the path even though this particular result ignores `q`.

## Transitivity and congruence {#congruence}

Given `h : x = y` and `k : y = z`, `trans h k` performs induction on `k`. The goal at a moving endpoint `w` is `x = w`. The starting point of `k` is `y`, so the starting proof must be `h`. Using `refl` here would require `x` and `y` to agree by computation.

For `f : a -> b`, `cong f h` instead gives `f x = f y`. Its initial goal is `f x = f x`, so `refl` works. The output of `f` can itself be a type. This is how a protocol version determines which reply a caller can use.

## Transport between reply types {#transport}

```lyren
let env.core.(
  num.(nat),
  path.(transport),
  universe.(type),
)

let relay : ∀ (reply : nat -> type 0) (n m : nat) -> n = m -> reply n -> reply m :=
  | reply n m h x -> transport (cong reply h) x
```

First `cong reply h` gives `reply n = reply m`. Then `transport` takes a value from the left type to the right type. Its motive returns the current type itself. At the starting type the value `x` already fits. Since induction at `refl` returns its starting solution, `relay word 3 3 refl 7` computes to 7.

The [rejected relay](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/reject/paths.lyr) returns `x` directly. E38 expects `reply m` and finds `reply n`. The example family `word` always returns `u32`, but the definition must work for every family the caller can supply.

## Circle constructors and dimensions {#circle}

[circle.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/circle.lyr) declares a point and a path from that point back to itself. Defining a map out of the circle requires an image for each.

```lyren
let env.core.proof.(elim)

let reverse : circle -> circle := elim (
  | (x : circle) -> circle
) base (| i -> loop (¬i))
```

The point goes to `base`. The path runs backwards. For a path `p`, `p 0` and `p 1` give its endpoints. Negation exchanges them. The dimension `i` can also occur in expressions with `∧` and `∨`. An ordinary `nat` variable cannot stand in for a dimension.

The [constructor rules](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/sums.md) require endpoints built from inputs and earlier constructors. The method for a path must connect the images of its endpoints. Indexed sums do not yet support path constructors.

## Exercise — check a reversal twice {#exercise}

Compute `reverse (reverse (loop i))`. Then decide whether having the same endpoints lets `refl` prove that `loop` equals the path that stays at `base`.

One reversal gives `loop (¬i)`. Two give `loop i`. In `back_again`, the method `(| i j -> loop i)` holds that point fixed as the proof dimension `j` varies. At either end of `i` it stays at `base`, matching the point method.

The [constant path comparison](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/reject/circle.lyr) fails. Matching endpoints give both paths the same type. Their points at a variable `i` still compute to `loop i` and `base` respectively. The [transcript](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/transcript.txt) reports E38 for `let trivial : loop = still := refl`. This rules out that proof by computation alone. Both positive files pass `lyr check --dependent` silently.
