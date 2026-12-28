# Levels of types

`twice` calls a function two times. The function can work on numbers, on lists or on types. One definition of `twice` covers all of these cases, and it needs an input for the level of the type.

## The program {#program}

```lyren
let env.core.(
  num.(nat, u32),
  proof.(refl),
  universe.(level, type),
)

// Apply a function twice.
let twice : ∀ {u : level} {a : type u} -> (a -> a) -> a -> a :=
  | step x -> step (step x)

let five : twice (| (n : nat) -> n + 1) 3 = 5 := refl

// A function from one type to another.
let pair : type 0 -> type 0 :=
  | a -> (a, a)

let grid : twice pair u32 := ((1, 2), (3, 4))
```

```sh
lyr check --dependent twice.lyr
```

## Implicit inputs {#implicit}

The braces in `{a : type u}` make `a` an implicit input. A call leaves it out, and the checker finds it. In `five` the step goes from `nat` to `nat`, so `a` is `nat`. Two steps from 3 give 5, and `refl` proves it.

## The type of a type {#membership}

The type of `u32` is `type 0`, the type of ordinary types. The type of `type 0` is `type 1`, the type of `type 1` is `type 2`, and so on. The number is called the level, and the types of types are called universes.

In `grid` the step is `pair`, which goes from `type 0` to `type 0`. So `a` is `type 0` here, and `u` is 1. Two steps from `u32` lead to `((u32, u32), (u32, u32))`, and the value on the right has this type.

## `twice` without a level {#small}

This version of `twice` has no input `u`.

```lyren
// Apply a function twice.
let twice : ∀ {a : type 0} -> (a -> a) -> a -> a :=
  | step x -> step (step x)

let five : twice (| (n : nat) -> n + 1) 3 = 5 := refl

// A function from one type to another.
let pair : type 0 -> type 0 :=
  | a -> (a, a)

let grid : twice pair u32 := ((1, 2), (3, 4))
```

The checker accepts `five` and refuses `grid`.

```text
small.lyr:15:18  error[E37] Argument type mismatch. Expected type 0, found type 1.
  | let grid : twice pair u32 := ((1, 2), (3, 4))
  |                  ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

The mark is under `pair`. Here `a` must have the type `type 0`, and the type of `type 0` is `type 1`. Levels are exact. A type of level 0 is not also a type of level 1.

## A type that contains itself {#membership-all}

With a single `type` that contains itself, every statement has a proof, also `0 = 1`. The checker refuses such a type.

```lyren
let all : type 0 := type 0
```

```text
all.lyr:3:21  error[E38] Declared result mismatch. Expected type 0, found type 1.
  | let all : type 0 := type 0
  |                     ^
  = help: Check the body against its result type. The universe of type u is type (u + 1).
```

## The level of a function type {#maximum}

The type `nat -> nat` has the level 0, like both of its sides. The type of `pair` is `type 0 -> type 0`. Both sides have the level 1, and so does the whole type. If the sides have the levels `u` and `v`, the function type has the level `max u v`.

## Exercise: the level of a type {#exercise}

Which level does the type `type 0 -> nat` have? Can it be the `a` of `twice`?

:::answer Check your answer
The left side has the level 1, and `nat` has the level 0. The larger one is 1. `twice` takes a type of any level, so it can be `a`, and `u` is 1.
:::

## Sources {#sources}

:::sources
[twice.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/twice.lyr) ·
[Levels in the checker](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/polymorphism.md) ·
[More programs with levels](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/levels.lyr)
:::
