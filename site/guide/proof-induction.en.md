# Induction on natural numbers

The sum of the numbers from 0 to `n` is `n * (n + 1) / 2`. For 100 this is 5050. A test shows this for single numbers only. A proof by induction shows it for every number, and it has two parts, one for 0 and one for the step from `k` to `k + 1`.

## The program {#program}

```lyren
let env.core.(num.(nat), proof.(elim, refl))

// 0 + 1 + ... + n
let sum : nat -> nat :=
  | n -> elim (| (k : nat) -> nat) 0 (| (k before : nat) -> before + (k + 1)) n

let hundred : sum 100 = 5050 := refl

// If two numbers are equal, a function gives equal results for them.
let same : ∀ {x y : nat} -> x = y -> ∀ (f : nat -> nat) -> f x = f y :=
  | {x y : nat} (h : x = y) (f : nat -> nat) ->
    elim (| (z : nat) (q : x = z) -> f x = f z) refl h

let gauss : ∀ (n : nat) -> 2 * sum n = n * (n + 1) :=
  | n ->
    elim (| (k : nat) -> 2 * sum k = k * (k + 1)) refl (
      | (k : nat) (before : 2 * sum k = k * (k + 1)) ->
        same before (| (x : nat) -> x + 2 * (k + 1))
    ) n
```

```sh
lyr check --dependent induction.lyr
```

## A sum with `elim` {#sum}

On numbers `elim` takes the type of the result, the result for 0, and a function for the step. The function gets `k` and the result for `k`, called `before`, and returns the result for `k + 1`. In `sum` it adds `k + 1` to the sum so far. This is a loop from 0 to `n`.

The checker runs this loop when it checks `hundred`. If the number is wrong, the message shows the right one.

```lyren
let hundred : sum 100 = 5000 := refl
```

```text
guess.lyr:8:33  error[E38] Declared result mismatch. Expected (5050 = 5000), found (5050 = 5050).
  | let hundred : sum 100 = 5000 := refl
  |                                 ^
  = help: Check the body against its result type. The universe of type u is type (u + 1).
```

## The limits of `refl` {#stuck}

`refl` alone does not prove `gauss`. The checker refuses it with E38. To compute `sum n` it needs the value of `n`, and here `n` stands for any number. Its rules for `+` and `*` do not apply inside `sum`.

## The proof with `elim` {#gauss}

`gauss` calls `elim` in the same way as `sum`. The type of its result is a claim, `2 * sum k = k * (k + 1)`. The factor 2 on the left avoids a division.

For 0 both sides are 0, and `refl` proves the claim.

The step gets `before`, the proof for `k`, and returns the proof for `k + 1`. The sum grows by `k + 1`, so the left side grows by `2 * (k + 1)`. `same` adds this to both sides of `before`. The right side is then `k * (k + 1) + 2 * (k + 1)`, and the checker computes that this equals `(k + 1) * (k + 2)`.

`same` proves that a function gives equal results for equal numbers. If `x = y`, then `f x = f y` for every function `f`. It uses `elim` on the proof of `x = y`.

## Exercise: the sum of odd numbers {#exercise}

The sums 1, 1 + 3 and 1 + 3 + 5 are 1, 4 and 9. Prove that the first `n` odd numbers add up to `n * n`.

:::answer Check your answer
The step adds `2 * k + 1`, and `k * k + 2 * k + 1` is `(k + 1) * (k + 1)`. The function `same` is the one from above.

```lyren
let env.core.(num.(nat), proof.(elim, refl))

// 1 + 3 + ... + (2 * n - 1), the first n odd numbers
let odds : nat -> nat :=
  | n -> elim (| (k : nat) -> nat) 0 (| (k before : nat) -> before + (2 * k + 1)) n

// If two numbers are equal, a function gives equal results for them.
let same : ∀ {x y : nat} -> x = y -> ∀ (f : nat -> nat) -> f x = f y :=
  | {x y : nat} (h : x = y) (f : nat -> nat) ->
    elim (| (z : nat) (q : x = z) -> f x = f z) refl h

let squares : ∀ (n : nat) -> odds n = n * n :=
  | n ->
    elim (| (k : nat) -> odds k = k * k) refl (
      | (k : nat) (before : odds k = k * k) ->
        same before (| (x : nat) -> x + (2 * k + 1))
    ) n
```
:::

## Sources {#sources}

:::sources
[induction.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/induction.lyr) ·
[Numbers in the checker](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/numbers.md)
:::
