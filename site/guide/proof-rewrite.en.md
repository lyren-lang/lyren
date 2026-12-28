# Rewriting with an equality

A list has `m` values, and a function takes a list of `n` values. The program also has a proof of `m = n`, for example from a comparison of the two lengths. The checker does not apply such a proof by itself. The program says where the equality applies. This is called rewriting.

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

// A list of m values is one of n values if m = n.
let resized : ∀ {m n : nat} -> m = n -> ∀ {a : type 0} -> vec a m -> vec a n :=
  | h xs -> elim (| (k : nat) (q : m = k) -> vec a k) xs h

let flipped : ∀ {x y : nat} -> x = y -> y = x :=
  | {x y : nat} (h : x = y) -> elim (| (z : nat) (q : x = z) -> z = x) refl h

let chained : ∀ {x y z : nat} -> x = y -> y = z -> x = z :=
  | {x y z : nat} (h : x = y) (g : y = z) -> elim (| (k : nat) (q : y = k) -> x = k) h g

// The proof says m = n, and this function needs n = m.
let back : ∀ {m n : nat} -> m = n -> ∀ {a : type 0} -> vec a n -> vec a m :=
  | h xs -> resized (flipped h) xs
```

```sh
lyr check --dependent rewrite.lyr
```

## The error without rewriting {#direct}

The checker compares the types `vec a m` and `vec a n` by computing both. `m` and `n` are two different inputs, so the types differ. The comparison of types does not use the proof `h`.

```lyren
let resized : ∀ {m n : nat} -> m = n -> ∀ {a : type 0} -> vec a m -> vec a n :=
  | h xs -> xs
```

```text
direct.lyr:12:13  error[E38] Declared result mismatch. Expected vec a n, found vec a m.
  |   | h xs -> xs
  |             ^
  = help: Check the body against its result type. The universe of type u is type (u + 1).
```

## Rewriting with `elim` {#elim}

`elim` works on an equality too. It has only one case, since `refl` is the only way to make an equality.

- The first part says what depends on the number, here `| (k : nat) (q : m = k) -> vec a k`.
- The second is the value for the case that `k` is `m` itself. Here it is the list `xs` with the type `vec a m`.
- The last is the proof `h : m = n`. The result has the type for `k = n`, which is `vec a n`.

The values of the list stay the same. Only the type changes.

## Symmetry and transitivity {#flip}

The same rule exchanges the two sides of an equality. In `flipped` the statement is `z = x`. When `z` is `x`, this reads `x = x`, and `refl` proves it. Rewriting with `h` replaces `z` by `y`, and the result is `y = x`. `chained` starts with a proof of `x = y` and uses `g` to replace `y` by `z`.

## The direction of an equality {#against}

`h : m = n` rewrites `m` to `n`. The list in `back` has `n` values and needs the other direction, so `back` uses `flipped` first. Without it, the checker expects a list of `m` values.

```lyren
// The proof says m = n, and this function needs n = m.
let back : ∀ {m n : nat} -> m = n -> ∀ {a : type 0} -> vec a n -> vec a m :=
  | h xs -> resized h xs
```

```text
against.lyr:23:23  error[E37] Argument type mismatch. Expected vec a m, found vec a n.
  |   | h xs -> resized h xs
  |                       ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

## Proofs from a comparison {#compare}

On this page `h` is an input. A function that compares two numbers can return such a proof in the case where they are equal. `compare` on the page about [sorted lists](/learn/proof-sorted/) does this for orders. The laws of `+` and `*` need no rewriting, since the checker computes with them. It accepts a list of `m + n` values as one of `n + m` values.

## Sources {#sources}

:::sources
[rewrite.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/rewrite.lyr) ·
[path.lyr in std](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/std/proof/path.lyr) ·
[Paths in the checker](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/paths.md)
:::
