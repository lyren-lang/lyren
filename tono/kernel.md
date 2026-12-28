# Tono and the Lyren kernel

The [kernel adapter](../lyren/compiler/dependent/solver/solver.lyr) reads the
same frames. For each replay command it states the original goal under
its variables and facts in the dependent checker's language, rebuilds
the certificate as a term and runs the existing checker, whose recheck
is the kernel. The adapter itself is not trusted. A wrong term is no proof of the goal
that the kernel sees.

It prints `K` only after kernel acceptance, the checker diagnostic on a
rejection, or `U` and a reason before the kernel runs:

| Reason | Meaning |
| --- | --- |
| 1 | Malformed |
| 2 | A premise that is not earlier |
| 3 | An unknown rule |
| 4 | A shape without a reconstruction |
| 5 | A wrong number of premises or parameters |
| 6 | A sort outside of the goal's theory, such as wrapping words |
| 8 | No room for the text of the term |

A refusal while declaring holds for the rest of the frame. Rule 1 becomes
a hypothesis. The goal picks one prelude. Each definition in it is a term that the
kernel checks with every obligation.

## Naturals in the kernel

Naturals, their sums and products and their order are the checker's
[own](../lyren/.x/spec/12-kernel.md#numbers). So a goal reads as the client sent it, and a
constant can be any word. The proofs of orders have
[rules](../lyren/.x/spec/12-kernel.md#proofs-of-orders) in the kernel too:

- Rule 2 is the sum of its premises, each times its weight. It has no premise if the
  goal holds by counting, and then `refl` proves it.
- [Rule 11](bounds.md#rule-11) assumes that the goal fails and adds its terms, which are
  products of a weight, variables and proofs. The sum proves `1 <= 0`. A term of numbers
  alone is left out. The sum has the same sign without it.

The bound of an index into a grid, `i * w + j < h * w`, has this proof. n2 is the
negated goal, h1 says that `i < h`, and h2 that `j < w`:

```lyren
other (i * w + j + 1) (h * w) (| n2 -> 1 * n2 + 1 * w * h1 + 1 * h2)
```

The prelude defines `other` by a split. `decide y x` is a program by induction over both
numbers, and the refutation of `1 ≤ 0` closes the arm of the negated goal:

```lyren
let env.core.num.(nat)
let env.core.proof.(elim)
let env.core.universe.(type)

let either : nat -> nat -> type 0 :=
  | x y -> (
    | low  (x ≤ y)
    | high (y < x)
  )

let other := opaque
  | (x y : nat) (no : y < x -> 1 ≤ 0) : x ≤ y ->
    elim (| (e : either x y) -> x ≤ y) (| (h : x ≤ y) -> h) (
      | (h : y < x) -> elim (| (q : 1 ≤ 0) -> x ≤ y) (no h)
    ) (decide y x)
```

A disjunction is a declared sum of the prelude, `or a b`, with the constructors `left`
and `right`:

- Rule 12 is its elimination with one function for each side. Rule 9 names the input of
  the function around it that has the same form.
- [Rule 13](bounds.md#rule-13) is `one_of x y b (| n -> n)`, which starts from the same
  split as `other`. The second comparison b follows from the negation of the first one by
  counting.

So the six nodes for [`a <= a * a`](bounds.md#rule-13) become this proof:

```lyren full
elim (| (e : or (a ≤ 0) (1 ≤ a)) -> a ≤ a * a) (
  | c5 -> other a (a * a) (| n2 -> 1 * n2 + 1 * c5)
) (
  | c5 -> other a (a * a) (| n4 -> 1 * n4 + 1 * c5 * c5 + 1 * c5)
) (one_of a 0 (1 ≤ a) (| n -> n))
```

For naturals the adapter computes no row and compares no weight. If the numbers do not
add up, the kernel refuses the sum (E37 or E38).

## Integers in the kernel

The checker has no integers either. The prelude makes them from two naturals, what counts
for a number and what counts against it. The [second replay](../lyren/audit/README.md)
counts in the same way:

```lyren
let env.core.num.(nat)
let env.core.universe.(type)

let int : type 0 := (nat, nat)

let whole : nat -> int :=
  | n -> (n, 0)

let below : nat -> int :=
  | n -> (0, n)

let add : int -> int -> int :=
  | x y -> (x.0 + y.0, x.1 + y.1)

let mul : int -> int -> int :=
  | x y -> (x.0 * y.0 + x.1 * y.1, x.0 * y.1 + x.1 * y.0)

let most : int -> int -> type 0 :=
  | x y -> x.0 + y.1 ≤ y.0 + x.1

let less : int -> int -> type 0 :=
  | x y -> x.0 + y.1 < y.0 + x.1
```

So the constant -5 is `below 5`, and a number has many pairs, such as `(0, 5)` and
`(1, 6)`. A comparison is true for all of them or for none, and a goal compares numbers.
Nothing says that two pairs are equal.

A comparison of integers is one of naturals. So a proof by rule 11 is the same sum of
products as [above](#naturals-in-the-kernel), with `other_int` in place of `other`. The
definition of `other_int` only applies `other` to both sums. In the same way
rule 13 becomes `one_of_int`. Rule 2 never concludes a comparison of integers.

What rule 11 leaves over is a sum of [squares](bounds.md#rule-11), and counting does not
show that one is at least zero. For a pair `(p, m)` it says `2 * p * m ≤ p * p + m * m`. The
prelude proves it by a split. If `p ≤ m` holds, the product of this proof with itself
is the claim, and otherwise `m < p` gives it:

```lyren
let env.core.num.(int)
let env.core.proof.(elim)

let square := opaque
  | (x : int) : most (whole 0) (mul x x) ->
    elim (
      | (e : either x.0 x.1) -> most (whole 0) (mul x x)
    ) (
      | (h : x.0 ≤ x.1) -> h * h
    ) (| (h : x.1 < x.0) -> h * h + 2 * h) (decide x.1 x.0)
```

The proof names each square that is left over. So `0 <= x * x` becomes this one, where n0
says that `x * x` is less than zero:

```lyren
let env.core.num.(int)
let env.core.proof.(refl)

let zero_most_square : ∀ (x : int) -> most (whole 0) (mul x x) :=
  | x ->
    other_int (whole 0) (mul x x) (| n0 -> 1 * n0 + given (0 ≤ 1) refl * square x)
```

The certificate does not say how many squares are left, so here the adapter does count. It
multiplies the terms out as rule 11 says, with the polynomials that the checker has for
naturals. A wrong number is no danger, since the kernel adds up the proof.

A goal with integers may have naturals beside them. Their variables stay naturals, and
their comparisons keep the order of the checker.

## Paths in the kernel

A path is the checker's own `x = y`. Every carrier is a
`type 0` binder and a function a variable of its arrow type. A path
between elements of such a carrier lives in `type 0` too, so proofs of
proofs at any depth need nothing more. `same`, `symm`, `trans` and `ap`
are ordinary terms built from path induction, and nothing identifies two
proofs of one path. Rules 4 to 7 become these four, applied to the terms of their
premises. [Laws and induction](#induction-in-the-kernel) need no
declared type.

## Induction in the kernel

A goal with laws or constructors is stated for every type that has them.
The constructors of a carrier come with its induction principle, one more
binder with a case for each of them. For `0 + n = n` the statement is

```lyren full
∀ (c0 : type 0) (v0 : c0) (v1 : c0 -> c0) (v2 : c0 -> c0 -> c0) (v3 : c0) (
  i16 :
    ∀ (x : c0) (p : c0 -> type 0) (m0 : p v0)
        (m1 : ∀ (a0 : c0) (r0 : p a0) -> p (v1 a0)) ->
      p x
) (h1 : ∀ (v6 : c0) -> v2 v6 v0 = v6) (
  h2 : ∀ (v6 v7 : c0) -> v2 v6 (v1 v7) = v1 (v2 v6 v7)
) -> v2 v0 v3 = v3
```

Rule 8 applies a law to its elements. Rule 9 names the claim about an input
of a case, as `r0` does above. Rule 10 applies the principle to the
variable, the claim as a function of it and one proof per constructor. The
principle is no axiom. The host supplies it with `elim` when it uses the
proof for its own type, so it cannot use a proof that leaves out one of its
constructors:

```lyren full
let env.core.(proof.(elim, refl), universe.(type))

let num : type 0 := (
  | zero
  | succ num
)

let plus : num -> num -> num :=
  | m n -> elim (| (x : num) -> num) m (| (x r : num) -> succ r) n

let by_cases :
  ∀ (x : num) (p : num -> type 0) ->
    p zero -> (∀ (a0 : num) (r0 : p a0) -> p (succ a0)) -> p x :=
  | x p m0 m1 -> elim p m0 m1 x

let zero_plus : ∀ (n : num) -> plus zero n = n :=
  | n ->
    goal_proof num zero (| (x : num) -> succ x) plus n by_cases (
      | (m : num) : plus m zero = m -> refl
    ) (| (m k : num) : plus m (succ k) = succ (plus m k) -> refl)
```

The statement binds a variable only when the constructors, the goal or a
fact use it, because every binder counts towards the depth of 200.

## What the kernel lacks

Tono accepts these certificates in a replay, but the kernel does not check them:

| Certificate | Refusal | Cause |
| --- | --- | --- |
| Eight-bit cases | U6 | A finite type with an eliminator, or a computation the kernel can run. One case split has up to 65,536 assignments. |
| Another connective than `or` | U6 | Terms for falsity, `not`, `and` and `->`. |
| A sum that exhausts the arena | E39 | Each partial sum needs room for its normal form in the [checker](../lyren/compiler/dependent/README.md). |

The cost depends on the shape of the goal and the checker revision. A chain of
15 facts about 16 variables fits. For the sum of distinct variables each bounded
by 1, the adapter at `17dec0c9f` checked 13 facts and ran out of space at 14.
The adapter at `de25aab52` checks 13, 14 and 16 on the same inputs. Both check
16 uses of one fact. The [experiments](../tests/experiments/README.md) 4076 and `history`
compare them.

A premise that several nodes share is written once per use, so a proof can become longer
than its certificate. Each run checks one selected frame, so one obligation never uses
the fuel of another. The costliest frame of the scenarios takes 2.6 of the 20 billion
fuel units of the adapter, which is less than 0.1 s on Apple silicon.

The [induction rows](../tests/solver/README.md) nest 29 to 39 of the 200 levels that the
checker has. A long proof by induction, or one with many laws, stops at that depth or at
the end of the arena with E39.
