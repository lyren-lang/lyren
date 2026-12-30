# An index with a proof of its bound

A list of three values has the indices 0, 1 and 2. In many languages reading index 3 is an error while the program runs, and in some it reads memory past the end of the list. The function on this page takes a proof that the index is below the length, so the checker refuses index 3 before the program runs.

## The program {#program}

```lyren
let env.core.(
  num.(nat, u32),
  proof.(elim, refl),
  universe.(type),
)

let vec :=
  | (a : type 0) : (nat -> type 0) -> (
    | nil : vec a 0
    | cons {k : nat} (a, vec a k) : vec a (k + 1)
  )

// The value at index i. The proof says that i is below the length.
let at : ∀ {a : type 0} {n : nat} -> vec a n -> ∀ (i : nat) -> i < n -> a :=
  | xs ->
    elim (
      | (n : nat) (xs : vec a n) -> ∀ (i : nat) -> i < n -> a
    ) (| (i : nat) (h : i < 0) -> elim (| (z : i < 0) -> a) h) (
      | {k : nat} (x : (a, vec a k)) (rest : ∀ (i : nat) -> i < k -> a) (i : nat) ->
        elim (| (i : nat) -> i < k + 1 -> a) (| (h : 0 < k + 1) -> x.0) (
          | (j : nat) (before : j < k + 1 -> a) (h : j + 1 < k + 1) -> rest j h
        ) i
    ) xs

let days : vec u32 3 := cons (31, cons (28, cons (31, nil)))

let february : at days 1 refl = 28 := refl

// The value behind the first one, for every list with two or more.
let second : ∀ {a : type 0} {n : nat} -> vec a (n + 2) -> a :=
  | xs -> at xs 1 refl
```

```sh
lyr check --dependent index.lyr
```

## The type of `at` {#type}

`at` takes a list of `n` values, an index `i`, and a proof of `i < n`. Its result is an `a`. It does not return an `option` and cannot fail.

In `at days 1 refl` the proof has to show `1 < 3`. Both numbers are known, so the checker computes whether this holds, and accepts `refl` as the proof.

## An index beyond the end {#beyond}

```lyren
let april : u32 := at days 3 refl
```

```text
beyond.lyr:27:30  error[E37] Argument type mismatch. Expected (4 ≤ 3), found (4 ≤ 4).
  | let april : u32 := at days 3 refl
  |                              ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

For natural numbers `3 < 3` means the same as `4 ≤ 3`, and the checker shows the second form. This claim is false, so it has no proof.

## A list of unknown length {#unknown}

`second` works for every list with at least two values. The value of `n` is unknown here, but `1 < n + 2` holds for every `n`, and the checker proves it with `refl`. The caller gives no proof, because the type of the list already says that it has at least two values.

This version takes a list of `n + 1` values, and index 1 is refused.

```lyren
let second : ∀ {a : type 0} {n : nat} -> vec a (n + 1) -> a :=
  | xs -> at xs 1 refl
```

```text
single.lyr:26:19  error[E37] Argument type mismatch. Expected (2 ≤ (n + 1)), found (2 ≤ 2).
  |   | xs -> at xs 1 refl
  |                   ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

If `n` is 0, the list has only one value.

## The body of `at` {#body}

The body goes through the list and the index together. For `nil` the proof says `i < 0`. No natural number is below 0, so this case never happens, and `elim` on such a proof gives a result of any type.

For `cons` there are two cases. Index 0 takes the first value. Index `j + 1` reads index `j` of the remaining list and passes the proof `h` on. The proof has the right type, because `j + 1 < k + 1` and `j < k` mean the same.

## Sources {#sources}

:::sources
[index.lyr](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/proofs/index.lyr) ·
[Orders in the checker](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/numbers.md)
:::
