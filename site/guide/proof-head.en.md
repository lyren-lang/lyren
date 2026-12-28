# The first value of a non-empty list

An empty list has no first value. In many languages a function for the first value returns an `option` or fails, and every caller has to handle that. If the type of a list contains its length, the function can accept only lists that have a value. The checker then refuses an empty list before the program runs.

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

let empty : type 0 := (
  | none
)

// The parts of a list of n values. An empty list has none, and a list of k + 1 values
// has its first value and a list of the other k.
let parts : type 0 -> nat -> type 0 :=
  | a n ->
    elim (| (n : nat) -> type 0) empty (| (k : nat) (before : type 0) -> (a, vec a k)) n

let open : ∀ {a : type 0} {n : nat} -> vec a n -> parts a n :=
  | xs ->
    elim (| (n : nat) (xs : vec a n) -> parts a n) none (
      | {k : nat} (x : (a, vec a k)) (before : parts a k) -> x
    ) xs

let head : ∀ {a : type 0} {n : nat} -> vec a (n + 1) -> a :=
  | xs -> (open xs).0

let tail : ∀ {a : type 0} {n : nat} -> vec a (n + 1) -> vec a n :=
  | xs -> (open xs).1

let days : vec u32 3 := cons (31, cons (28, cons (31, nil)))

let january : head days = 31 := refl

let february : head (tail days) = 28 := refl
```

```sh
lyr check --dependent head.lyr
```

## The type of head {#type}

`head` takes a `vec a (n + 1)`. `n + 1` is at least 1 for every `n`, so an empty list has the wrong type. The result is an `a` and no `option`. `tail` takes the same lists and returns a `vec a n`, which has one value less.

The checker accepts `head (tail days)`, because `days` has three values and `tail days` has two, and 2 is `1 + 1`.

## An empty list is refused {#empty}

```lyren
let nothing : vec u32 0 := nil

let first : u32 := head nothing
```

```text
nothing.lyr:35:25  error[E37] Argument type mismatch. Expected vec u32 (n + 1), found vec u32 0.
  | let first : u32 := head nothing
  |                         ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

`head` wants a length of the form `n + 1`, and the list has length 0. No number `n` makes the two equal.

## The case of nil in the body {#parts}

`elim` also needs a result for `nil`, and an empty list contains no `a` to return. So the result type depends on the length. `parts a n` is computed from `n`. For 0 it is `empty`, a type whose only value is `none`. For `k + 1` it is `(a, vec a k)`.

`open` returns `none` for `nil`. For `cons` it returns the first value and the remaining list. When `head` calls `open` with a `vec a (n + 1)`, the checker computes `parts a (n + 1)` and gets the pair, so `.0` is the first value.

## Two lists of the same length {#zip}

`zip` takes two lists of the same length `n` and returns a list of pairs. No value is left over, so the function needs no rule for that. Add these lines behind the definitions above.

```lyren
// Pair the values of two lists of the same length.
let zip :
  ∀ {a : type 0} {n : nat} -> vec a n -> ∀ {b : type 0} -> vec b n -> vec (a, b) n :=
  | xs ->
    elim (
      | (n : nat) (xs : vec a n) -> ∀ {b : type 0} -> vec b n -> vec (a, b) n
    ) (| {b : type 0} (ys : vec b 0) -> nil) (
      | {k : nat} (x : (a, vec a k)) (rest : ∀ {b : type 0} -> vec b k -> vec (a, b) k)
        {b : type 0} (ys : vec b (k + 1)) -> cons ((x.0, head ys), rest (tail ys))
    ) xs

let months : vec u32 2 := cons (1, cons (2, nil))

let days : vec u32 2 := cons (31, cons (28, nil))

let calendar : vec (u32, u32) 2 := zip months days

let as_expected : calendar = cons ((1, 31), cons ((2, 28), nil)) := refl
```

The checker refuses a list of two values with a list of one, and its message names both lengths.

```lyren
let months : vec u32 1 := cons (1, nil)

let days : vec u32 2 := cons (31, cons (28, nil))

let calendar : vec (u32, u32) 2 := zip days months
```

```text
uneven.lyr:48:45  error[E37] Argument type mismatch. Expected vec u32 2, found vec u32 1.
  | let calendar : vec (u32, u32) 2 := zip days months
  |                                             ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

The checker reads `days` first and finds that `n` is 2. The second list then has to have two values as well.

## Sources {#sources}

:::sources
[head.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/head.lyr) ·
[zip.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/zip.lyr) ·
[Implicit inputs](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/implicits.md)
:::
