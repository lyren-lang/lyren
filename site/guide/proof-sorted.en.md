# Sorted lists

Binary search and merging need a sorted list. If the caller forgets to sort it, they give a wrong answer and no error. The type on this page contains the order. A list of this type can only be built with a proof that its values are sorted.

## The program {#program}

```lyren
let env.core.(
  num.(nat),
  proof.(elim, refl),
  universe.(type),
)

// A sorted list whose values are all at least low.
let sorted : nat -> type 0 := (
  | nil  {low : nat} : sorted low
  | cons {low : nat} (x : nat, low ≤ x, sorted x) : sorted low
)

let times : sorted 0 := cons (9, refl, cons (12, refl, cons (12, refl, nil)))
```

```sh
lyr check --dependent sorted.lyr
```

## The type of sorted lists {#type}

`sorted low` is the type of lists whose values are all at least `low`. An empty list has this type for every `low`. `cons` takes a value `x`, a proof of `low ≤ x`, and a list of the type `sorted x`. All values behind `x` are therefore at least `x`, so the whole list is sorted.

In `times` the three proofs are `0 ≤ 9`, `9 ≤ 12` and `12 ≤ 12`. The numbers are known, so `refl` proves each of them.

## Values in the wrong order {#unsorted}

```lyren
let times : sorted 0 := cons (12, refl, cons (9, refl, nil))
```

```text
unsorted.lyr:11:50  error[E37] Argument type mismatch. Expected (12 ≤ 9), found (12 ≤ 12).
  | let times : sorted 0 := cons (12, refl, cons (9, refl, nil))
  |                                                  ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

Behind 12 every value has to be at least 12, and 9 is less.

## Insert a value {#insert}

`insert` puts a value into a sorted list and returns a sorted list. To find the place it compares values, and it needs proofs of the results. So `compare` returns a proof of `x ≤ y` or a proof of `y ≤ x`, and not just true or false.

```lyren
// The answer of a comparison is a proof.
let order :=
  | (x y : nat) : type 0 -> (
    | before (x ≤ y)
    | after  (y ≤ x)
  )

let raised : ∀ {x y : nat} -> order x y -> order (x + 1) (y + 1) :=
  | e ->
    elim (
      | (e : order x y) -> order (x + 1) (y + 1)
    ) (| (h : x ≤ y) -> before h) (| (h : y ≤ x) -> after h) e

let compare : ∀ (x y : nat) -> order x y :=
  | x y ->
    elim (| (y : nat) -> ∀ (x : nat) -> order x y) (| (x : nat) -> after refl) (
      | (y : nat) (all : ∀ (x : nat) -> order x y) (x : nat) ->
        elim (| (x : nat) -> order x (y + 1)) (before refl) (
          | (x : nat) (r : order x (y + 1)) -> raised (all x)
        ) x
    ) y x

let insert : ∀ {low : nat} -> sorted low -> ∀ (x : nat) -> low ≤ x -> sorted low :=
  | xs x ->
    elim (
      | (low : nat) (xs : sorted low) -> low ≤ x -> sorted low
    ) (| {low : nat} (h : low ≤ x) -> cons (x, h, nil)) (
      | {low : nat} (y : (x : nat, low ≤ x, sorted x)) (rest : y.0 ≤ x -> sorted y.0)
        (h : low ≤ x) ->
          elim (| (e : order x y.0) -> sorted low) (
            | (a : x ≤ y.0) -> cons (x, h, cons (y.0, a, y.1.1))
          ) (| (b : y.0 ≤ x) -> cons (y.0, y.1.0, rest b)) (compare x y.0)
    ) xs

let times : sorted 0 := cons (2, refl, cons (5, refl, nil))

let more :
  insert times 3 refl = cons (2, refl, cons (3, refl, cons (5, refl, nil))) := refl
```

`insert` compares the new value `x` with each value of the list, which is called `y.0`. If `x ≤ y.0`, it puts `x` in front, and uses the proof `a` to put the old list behind `x`. Otherwise it keeps `y.0` in front, and uses the proof `b` to insert `x` into the rest.

## The two cases swapped {#swapped}

This version keeps `y.0` in front although `x ≤ y.0`.

```lyren
let insert : ∀ {low : nat} -> sorted low -> ∀ (x : nat) -> low ≤ x -> sorted low :=
  | xs x ->
    elim (
      | (low : nat) (xs : sorted low) -> low ≤ x -> sorted low
    ) (| {low : nat} (h : low ≤ x) -> cons (x, h, nil)) (
      | {low : nat} (y : (x : nat, low ≤ x, sorted x)) (rest : y.0 ≤ x -> sorted y.0)
        (h : low ≤ x) ->
          elim (| (e : order x y.0) -> sorted low) (
            | (a : x ≤ y.0) -> cons (y.0, y.1.0, rest a)
          ) (| (b : y.0 ≤ x) -> cons (y.0, y.1.0, rest b)) (compare x y.0)
    ) xs
```

```text
swapped.lyr:40:55  error[E37] Argument type mismatch. Expected (y.0 ≤ x), found (x ≤ y.0).
  |             | (a : x ≤ y.0) -> cons (y.0, y.1.0, rest a)
  |                                                       ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

All values in the rest of the list are at least `y.0`, so inserting `x` there needs a proof of `y.0 ≤ x`. The function has a proof of `x ≤ y.0`.

## The limits of this type {#open}

An `insert` that drops the new value and returns the old list also has this type, because the old list is sorted too. To exclude it, put the length into the type as well, as on the page about [lists with their length in the type](/learn/proof-length/). The larger example [insert.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/insert.lyr) does both.

## Sources {#sources}

:::sources
[sorted.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/sorted.lyr) ·
[insert.lyr of this page](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/insert.lyr) ·
[Sums with an index](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/sums.md)
:::
