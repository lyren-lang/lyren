# Paths and equal functions

The functions `counted` and `direct` compute the double of a number in two ways. This page proves that they give the same result for each input, and then that the two functions are equal. Every statement about one of them then holds for the other. The proof uses that an equality in Lyren is a path.

## The program {#program}

```lyren
let env.core.(num.(nat), proof.(elim, refl))

// Doubles a number by counting.
let counted : nat -> nat :=
  | n -> elim (| (k : nat) -> nat) 0 (| (k before : nat) -> before + 2) n

let direct : nat -> nat :=
  | n -> 2 * n

// Add 2 at every point of the path.
let grow : ∀ {m n : nat} -> m = n -> m + 2 = n + 2 :=
  | h i -> h i + 2

let agree : ∀ (n : nat) -> counted n = direct n :=
  | n ->
    elim (| (k : nat) -> counted k = direct k) refl (
      | (k : nat) (before : counted k = direct k) -> grow before
    ) n

// A path for every number gives a path between the functions.
let same : counted = direct :=
  | i n -> agree n i
```

```sh
lyr check --dependent same.lyr
```

## Two functions with the same results {#two}

`counted` adds 2 as often as `n` says, and `direct` multiplies. For a literal such as 3 both compute to the same number. For an input `n` they do not, so `refl` does not prove that the functions are equal. `agree` proves it for each number by [induction](/learn/proof-induction/).

## Equalities as paths {#path}

A proof of `x = y` can be called like a function. Its input is a point between the ends 0 and 1. The result is `x` at 0 and `y` at 1. A program cannot inspect the points in between, but it can compute with them.

`grow` does this. `h` is a path from `m` to `n`, and `h i` is its value at the point `i`. Adding 2 to this value gives a path from `m + 2` to `n + 2`.

The checker compares both ends with the statement. If `grow` adds 1 instead of 2, they differ.

```lyren
// Add 2 at every point of the path.
let grow : ∀ {m n : nat} -> m = n -> m + 2 = n + 2 :=
  | h i -> h i + 1
```

```text
ends.lyr:13:7  error[E38] Declared result mismatch. Expected ((m + 2) = (n + 2)), found ((m + 1) = (n + 1)).
  |   | h i -> h i + 1
  |       ^
  = help: Check the body against its result type. The universe of type u is type (u + 1).
```

## Equality of the two functions {#functions}

`agree n` is a path from `counted n` to `direct n`, one for each `n`. `same` has to be a path between functions, so at the point `i` it has to give a function. This function takes `n` and returns `agree n i`. At 0 it is `counted`, and at 1 it is `direct`.

The proof only exchanges the order of the inputs `n` and `i`. Some other languages have no proof of this rule and add it as an axiom.

## Exercise: a statement about the other function {#exercise}

Write a function that takes a `p` and a value of `p counted` and returns a value of `p direct`. It turns each proof about `counted` into one about `direct`.

:::answer Check your answer
[Rewriting](/learn/proof-rewrite/) works for functions as it does for numbers.

```lyren
let moved : ∀ (p : (nat -> nat) -> type 0) -> p counted -> p direct :=
  | p x -> elim (| (f : nat -> nat) (q : counted = f) -> p f) x same
```
:::

## Sources {#sources}

:::sources
[same.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/same.lyr) ·
[Paths in the checker](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/paths.md) ·
[More programs with paths](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/paths.lyr)
:::
