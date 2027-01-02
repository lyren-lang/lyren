# Lists with their length in the type

The type of a list can say how many values the list holds. The checker then knows the length of two joined lists before the program runs. It also refuses a function that drops a value by mistake.

## The program {#program}

```lyren
let env.core.(
  num.(nat, u32),
  proof.(elim, refl),
  universe.(type),
)

// vec a n holds exactly n values of the type a.
let vec :=
  | (a : type 0) : (nat -> type 0) -> (
    | nil : vec a 0
    | cons {k : nat} (a, vec a k) : vec a (k + 1)
  )

// A list of m values in front of a list of n values.
let append :
  ∀ {a : type 0} {m : nat} -> vec a m -> ∀ {n : nat} -> vec a n -> vec a (m + n) :=
  | xs ys ->
    elim (| (k : nat) (x : vec a k) -> vec a (k + n)) ys (
      | {k : nat} (x : (a, vec a k)) (rest : vec a (k + n)) -> cons (x.0, rest)
    ) xs

let morning : vec u32 2 := cons (9, cons (11, nil))

let evening : vec u32 1 := cons (20, nil)

let day : vec u32 3 := append morning evening

let in_order : day = cons (9, cons (11, cons (20, nil))) := refl
```

```sh
lyr check --dependent length.lyr
```

There is no output, because the checker accepts the file.

## A type for each length {#family}

`vec` takes a type `a` and gives a type for every number. `vec u32 2` and `vec u32 3` are two different types. `nil` has length 0. `cons` takes a value and a list of `k` values and returns a list of `k + 1` values. Every list is built with these two, so the number in its type is the number of its values.

`append` returns a `vec a (m + n)`. A caller leaves out the inputs in braces. The checker finds `a`, `m` and `n` in the types of the two lists.

The body uses `elim`, which goes through a list from its end. It takes three inputs before the list.

- The type of the result for a list of `k` values, here `vec a (k + n)`.
- The result for `nil`, here `ys`.
- The result for `cons`. `x` holds the first value and the remaining list, and `rest` is the result already made for that remaining list.

## A wrong length {#short}

The morning has two appointments and the evening has one, so the day has three. This line says four.

```lyren
let day : vec u32 4 := append morning evening
```

```text
short.lyr:26:24  error[E38] Declared result mismatch. Expected vec u32 4, found vec u32 3.
  | let day : vec u32 4 := append morning evening
  |                        ^
  = help: Check the body against its result type. The universe of type u is type (u + 1).
```

The checker computed `2 + 1` from the types. It did not need the values in the lists.

## A function that drops values {#lost}

This version of `append` returns `rest` for `cons` and does not put `x.0` in front of it.

```lyren
let append :
  ∀ {a : type 0} {m : nat} -> vec a m -> ∀ {n : nat} -> vec a n -> vec a (m + n) :=
  | xs ys ->
    elim (| (k : nat) (x : vec a k) -> vec a (k + n)) ys (
      | {k : nat} (x : (a, vec a k)) (rest : vec a (k + n)) -> rest
    ) xs
```

```text
lost.lyr:18:58  error[E37] Argument type mismatch. Expected ∀ {k : nat} -> (a, vec a k) -> vec a (k + n) -> vec a (k + n + 1), found ∀ {k : nat} -> ∀ (x : (a, vec a k)) -> ∀ (rest : vec a (k + n)) -> vec a (k + n).
  |     elim (| (k : nat) (x : vec a k) -> vec a (k + n)) ys (
  |                                                          ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

The two types differ at the end. For `cons` the result has to be a `vec a (k + n + 1)`, and this function returns a `vec a (k + n)`. A test with an empty first list does not find the mistake, since both versions return `ys` for it.

## The order of the values {#order}

The length says nothing about the order of the values. An `append` that swaps two values has the same type, and the checker accepts it. The last line of the program checks the order. `in_order` states that the result equals the expected list. Both sides compute to the same list, so `refl` proves it.

## Exercise: add a value at the end {#exercise}

Write `add`, which puts one value at the end of a list. Say in its type how long the result is.

:::answer Check your answer
The result has one more value, and `append` joins the lists. The function `one` makes a list of one value. It is needed because `cons (x, nil)` alone does not say what type the list has.

```lyren
let one : ∀ {a : type 0} -> a -> vec a 1 :=
  | x -> cons (x, nil)

let add : ∀ {a : type 0} {n : nat} -> vec a n -> a -> vec a (n + 1) :=
  | xs x -> append xs (one x)

let morning : vec u32 2 := cons (9, cons (11, nil))

let longer : add morning 15 = cons (9, cons (11, cons (15, nil))) := refl
```
:::

## Sources {#sources}

:::sources
[length.lyr](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/proofs/length.lyr) ·
[Sums with an index](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/sums.md) ·
[Numbers in the checker](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/numbers.md)
:::
