# Proof checking and assumptions

A proof can end in `true = false` without breaking consistency. Read the inputs first. Then follow an array bound through proof search, replay and the separate test that sends evidence to the dependent kernel.

## Find the missing input {#premise}

The [dependent checker example](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/kernel/order_never_holds_refuted.lyr) expects acceptance.

```lyren
let env.core.(
  bool.(false, true),
  num.(nat),
  proof.(elim),
)

let right : ∀ (n : nat) -> n < n -> true = false :=
  | n h -> elim (| (_h : n < n) -> true = false) h
```

The closed term here is a function. To get the advertised equality out of it, supply a natural number and evidence that it is less than itself. No natural meets that condition. Elimination of this impossible order allows the stated result. Replace both occurrences of `n < n` with `n ≤ 0`. Now 0 satisfies the premise. The [changed proof](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/kernel/order_that_holds_refuted.lyr) expects E37.

## Look behind an opaque law {#opaque}

A hypothesis comes from a binder. An [opaque definition](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/12-kernel.md#opaque-definitions) earns its type by having its body checked first. For the law `start` in the specification, `start 3` proves `3 = 3`, yet conversion cannot unfold it to `refl`. This saves later proofs from carrying the expanded body. The law cannot justify itself through a cycle.

## Recover the facts at an array access {#index}

In this [next-dialect example](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/prove/README.md), the guard supplies a fact only inside its arm.

```lyren
let env.core.(array.(array), num.(u8, u32))

let xs : array u8 4 := [10, 20, 30, 40]

let after : u32 -> u8 :=
  | i when i < 3 -> xs[i + 1]
  | _            -> 0
```

The largest possible `i` there is 2. Adding 1 fits in `u32`, so the exact natural sum describes the machine result. Its maximum is 3, below 4. The [translation to exact numbers](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/prove/README.md#machine-numbers-and-exact-ones) matters because unrestricted word addition can wrap. Weakening the guard to `i < 4` admits 3 and makes index 4 reachable.

## Ask who replayed the certificate {#replay}

Tono searches for a certificate, a sequence of steps supporting the goal under the session facts. It replays its answer. The [second replay](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/audit/README.md) reads the same session, goal and certificate with separate code. It works back from the conclusion and evaluates polynomials at selected points to recover coefficients.

Why duplicate the arithmetic? Search and the first replay once shared a mistake in expanding a product inside a sum. Both accepted `2 < 2 * (x * (x + 3) + 1)`. Substitute 0 to get `2 < 2`. Independent arithmetic can catch that error. Both readers can still agree on a session that translated the source incorrectly.

## Distinguish an open goal from a dispute {#verdict}

An exhausted search leaves the question open. A permitted failure effect can allow a runtime check. For a comparison, [refutation](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/prove/README.md#answers) requires a proof of the opposite, a complete account of the facts and values satisfying them. Contradictory facts would prove both directions.

Once Tono reports a proof, [confirmed_by_both](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/prove/search.lyr) requires `confirmed`. Either `refused` or `unknown` from the second replay marks a dispute. The unit ends with `internal proof` even if another search succeeds.

## Rebuild a term for the kernel {#adapter}

Ordinary next-dialect checking uses those two replays. The [separate adapter](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/solver/solver.lyr) reconstructs a term under explicit binders for the [dependent kernel](/learn/soundness-kernel/). For a grid, multiply `i + 1 ≤ h` by the natural width `w` and add `j + 1 ≤ w`. Cancel the common `w` to get `i * w + j + 1 ≤ h * w`. The [rule 11 reconstruction](https://github.com/ubugeeei-prod/lyren/blob/main/tono/kernel.md#naturals-in-the-kernel) adds the negated goal to derive the impossible `1 ≤ 0`.

`K` means the reconstructed judgment checked. An [integer certificate](https://github.com/ubugeeei-prod/lyren/blob/main/tono/kernel.md#what-the-kernel-lacks) gets `U6` before kernel checking. E39 can mean the checker ran out of records. Neither establishes falsity.

## Exercise — tighten the bound {#exercise}

[Suite 73](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/audit/kernel.lyr) captures confirmed frames with request `P` and requires `K` for each. In `linear_index`, take `lo = 3`, `i = 2`, `d = 5`. Does `lo + d ≤ 8` together with `i < d` justify an index below 4?

No. The index is 5. The suite changes 8 to 4 in the last captured frame while keeping the certificate and requires a kernel diagnostic. This checks a specific change of claim. [Certification](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/12-kernel.md#soundness-obligations) would also require a ledger of statements, semantic revisions, dependencies, checker builds and admitted axioms, with independent replay outside the candidate compiler.
