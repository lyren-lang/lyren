# Proof by cases

A traffic light goes from red to green, to amber and back to red. So three steps lead from each light back to itself. There are only three lights, and this page proves the claim for each of them. The checker refuses the proof if a light is missing.

## The program {#program}

```lyren
let env.core.(proof.(elim, refl), universe.(type))

let light : type 0 := (
  | red
  | green
  | amber
)

// One result for each constructor, in the order of the type.
let next : light -> light :=
  | now -> elim (| (x : light) -> light) green amber red now

let start : next red = green := refl

// Three steps give the same light again. The checker computes each case.
let round : ∀ (x : light) -> next (next (next x)) = x :=
  | x -> elim (| (x : light) -> next (next (next x)) = x) refl refl refl x
```

```sh
lyr check --dependent cases.lyr
```

## A result for each constructor {#elim}

`elim` chooses a result by the constructor of a value. Its first input is the type of the result, here `| (x : light) -> light`. Then follow the results, one for each constructor in the order of the type. The last input is the light. In `next`, red gives green, green gives amber and amber gives red.

If one of the three results is missing, the call has the wrong type and the checker refuses it.

## A result type that contains the value {#motive}

In `round` the first part reads `| (x : light) -> next (next (next x)) = x`. The result is a proof, and which statement it proves depends on the light. For `red` it is `next (next (next red)) = red`. The checker computes the left side, gets `red`, and `refl` proves it. The same happens for `green` and `amber`.

`next` and `round` use `elim` in the same way. `next` returns a light, and `round` returns a proof.

## A function that does not return to the start {#stuck}

In this version amber gives amber. `next` still takes a light and returns a light, so the checker accepts it. It refuses `round`.

```lyren
// One result for each constructor, in the order of the type.
let next : light -> light :=
  | now -> elim (| (x : light) -> light) green amber amber now

let start : next red = green := refl

// Three steps give the same light again. The checker computes each case.
let round : ∀ (x : light) -> next (next (next x)) = x :=
  | x -> elim (| (x : light) -> next (next (next x)) = x) refl refl refl x
```

```text
stuck.lyr:18:59  error[E37] Argument type mismatch. Expected (amber = red), found (amber = amber).
  |   | x -> elim (| (x : light) -> next (next (next x)) = x) refl refl refl x
  |                                                           ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

The message points at the proof for `red`. Three steps from red now end at amber, and `amber = red` has no proof.

## Exercise: the light before {#exercise}

Write `before`, which gives the light that came before the given one, and prove that `next (before x)` is `x`.

:::answer Check your answer
Red comes after amber, green after red and amber after green.

```lyren
let before : light -> light :=
  | now -> elim (| (x : light) -> light) amber red green now

let undone : ∀ (x : light) -> next (before x) = x :=
  | x -> elim (| (x : light) -> next (before x) = x) refl refl refl x
```
:::

There are infinitely many natural numbers, so a proof cannot list them all. [Induction](/learn/proof-induction/) proves a claim for each number from the proof for the one before.

## Sources {#sources}

:::sources
[cases.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/cases.lyr) ·
[Sums in the checker](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/sums.md)
:::
