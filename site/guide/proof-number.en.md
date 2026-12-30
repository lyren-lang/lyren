# A number with a proof

Some functions work only for even numbers. Such a function can test its input, and then it also needs code for an odd one. In Lyren it can take a proof that the number is even instead. The checker verifies the proof before the program runs, so the function has no failure to handle.

## The program {#program}

```lyren
let env.core.(
  num.(nat),
  proof.(refl),
  universe.(type),
)

// A number, its half, and a proof that the number is twice the half.
let even : type 0 := (n : nat, (half : nat, n = 2 * half))

let six : even := (6, (3, refl))

// Twice a number is even. The function returns the number with the proof.
let double : nat -> even :=
  | n -> (2 * n, (n, refl))

// One proof for every number.
let twice_is_sum : ∀ (n : nat) -> 2 * n = n + n :=
  | n -> refl
```

Save it as `number.lyr` and check it.

```sh
lyr check --dependent number.lyr
```

The command prints nothing, because the checker accepts the file.

## The type of even numbers {#type}

A value of type `even` has three parts: a number `n`, a number `half` and a proof of `n = 2 * half`. The type of the third part contains the first two values. A type that contains a value is called a *dependent type*.

For `six` the checker puts 6 and 3 into the third type and gets `6 = 2 * 3`. It computes the right side and gets `6 = 6`. `refl` is the proof that a value equals itself, so it proves this claim.

## An odd number is refused {#odd}

Replace `six` with this line and save the file as `seven.lyr`.

```lyren
let seven : even := (7, (3, refl))
```

```text
seven.lyr:10:29  error[E37] Argument type mismatch. Expected (7 = 6), found (7 = 7).
  | let seven : even := (7, (3, refl))
  |                             ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

The type asks for a proof of `7 = 2 * 3`. The checker computes the right side and shows `7 = 6`. `refl` proves `7 = 7`, which is a different claim. With 4 as the half the message says `7 = 8`. No half fits, so no value of type `even` starts with 7.

## A function that returns a proof {#double}

`double` takes any number and returns an even one. The half is its input, so the third part has to prove `2 * n = 2 * n`. The value of `n` is unknown here, but both sides are the same expression, and `refl` proves the claim.

The caller of `double` gets the proof with the number and does not need to test it. `twice_is_sum` proves a claim about every number in the same way. The checker sorts the terms of sums and products of unknown numbers, so it turns `2 * n` and `n + n` into the same expression. This does not prove the formula for `0 + 1 + … + n`. That proof needs induction.

## Exercise: odd numbers {#exercise}

Write a type for the odd numbers, and a function that makes an odd number from any `n`.

:::answer Check your answer
Only the claim in the third part changes.

```lyren
let env.core.(
  num.(nat),
  proof.(refl),
  universe.(type),
)

let odd : type 0 := (n : nat, (half : nat, n = 2 * half + 1))

let seven : odd := (7, (3, refl))

let next : nat -> odd :=
  | n -> (2 * n + 1, (n, refl))
```
:::

## Sources {#sources}

:::sources
[number.lyr](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/proofs/number.lyr) ·
[Dependent checker](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/README.md) ·
[How it compares numbers](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/numbers.md)
:::
