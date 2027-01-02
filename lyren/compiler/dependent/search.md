# Proofs by `omega` and `simp`

[The checker](README.md) finds two kinds of proofs itself. [omega](omega.lyr) proves
facts about natural numbers, and [simp](simp.lyr) rewrites a goal by equalities that the
program names. [The specification](../../.x/spec/12-kernel.md#search-by-omega-and-simp)
has the rules. [An example](../examples/dependent/search.lyr) proves laws of lists with
both, and the cases [PRF.OMEGA](../../.x/tests/evidence/search/omega.lyr) and
[PRF.SIMP](../../.x/tests/evidence/search/simp.lyr) show what each one proves and refuses.

```lyren
let env.core.(num.(nat), proof.(omega, simp))

let index : ∀ (i n : nat) -> 2 * i + 1 < 2 * n -> i < n := omega

let same :
  ∀ (f g : nat -> nat) ->
    (∀ (x : nat) -> f x = g x) -> ∀ (x : nat) -> f (f x) = g (g x) :=
  | f g h x -> simp (h)
```

Both stand where a proof is expected, so the goal must be known there (`E36` otherwise).
They write a term of the core language, and the kernel checks it like a written one. So
neither is part of what one has to [trust](trusted.md), and an error in them can only
refuse a true goal. Lean has tactics with the same names. These here are smaller, and the
sections below say what they lack.

## Numbers

`omega` reads the facts in scope and in its argument, as in `omega (p, q)`:

- orders `x ≤ y` and `x < y`, and equalities of `nat` in both directions,
- both parts of a pair of facts,
- a refuted order, as `x ≤ y -> 1 ≤ 0`, which gives `y < x`.

The goal can be an order, an equality of numbers, a pair of goals or a function to one,
whose inputs become facts. For any other goal it looks for a contradiction among the
facts. It reads no other types, and a product of two unknown factors counts as one
unknown number, as `x * y` or `f (x + 1)`.

1. Each fact is a row `low ≤ high` with sums of multiples. Terms on both sides cancel.
   The opposite of the goal joins them, and the search has to find a contradiction.
2. Choose an unknown number. Add up each row that bounds it from below and each one that
   bounds it from above, with factors that cancel it. Drop the rows that hold it, and go
   on with the next one (Fourier and Motzkin).
3. If a number g divides all coefficients of a row, then it divides the row, and the
   constant rounds to the stronger side. `2 * x ≤ 2 * y + 1` gives `x ≤ y`.
4. A row such as `3 ≤ 0` ends the search. Only then do the rows on its way get a proof.
   If no row does, and some were rounded, the search starts again with these as well.

[number_lemmas.lyr](number_lemmas.lyr) has the two laws behind this that the kernel does
not count by itself: two orders make an equality, and an order follows if its opposite is
false. Both are proofs by induction and [opaque](README.md#opaque-definitions). Sums of
rows are [sums of proofs](numbers.md), which the kernel knows.

Rounding makes the search stronger than one over fractions, but it stays incomplete for
whole numbers: it has no cases for numbers between two bounds (Pugh's dark and grey
shadows), which Lean's `omega` lacks too. Against Z3 on 5,000 random problems with up to
four numbers it proved no false goal and left one true goal open. A proof of an equality
computes with both numbers, so neither can be an input with `@ 0` (`E49`). A proof of an
order computes with nothing.

## Rewriting

`simp (p, q)` uses its arguments and nothing else. No import and no declaration adds a
rule, so the same line proves the same goal in each module.

- An argument `∀ (x : a) -> l = r` is a rule from l to r. The name of a lemma is enough,
  and its implicit inputs follow from each place. To use one from right to left, pass a
  proof of `r = l`.
- Any other argument, as a proof v of `p x`, is an element that can close the goal. The
  rules rewrite its type too.
- A hypothesis in scope closes a goal of its own type and serves `omega`. It is no rule
  unless the program names it. Alone, `simp` proves what conversion, such a hypothesis
  or `omega` proves.

One pass goes through the goal from the inside and puts a [point](paths.md#points-of-a-path)
`p i` of a rule `p : l = r` where l stands. The result is a path from the old goal to the
new one, also below the input of a function, where no step by congruence could name it.
The passes go on until no rule applies. Then `refl`, an argument, a hypothesis or `omega`
has to prove what remains. In an equality and an order both sides are rewritten alone,
and for any other goal the proof moves back along the passes ([transport](paths.md#transport)).

A rule with premises applies if `simp` proves them, up to four deep. [The
matcher](patterns.lyr) compares forms and assigns the inputs of a rule. Conversion then
decides whether the instance is the term. In a sum, `x + 1` and `f x + g x` also match a
part, and what is left stays. In `f (x + y)` the input x takes the first term of a sum and
y the others, so a rule whose premise needs another split does not apply.

These places keep their value, since types depend on them: an argument whose function
has a result type that names it, the first part of such a pair, and the types of inputs,
motives and constructors. Two kinds of equalities are no rules: those with two sides that
are [equal by counting](numbers.md), as `x + y = y + x`, which the checker needs no rule
for, and those whose left side is an input, as `∀ (x : nat) -> x = f x`.

## Limits

Each search counts its steps and never the time, so it ends the same way on each machine.
The numbers are part of the checker, and no program can change them yet.

| Search | Limit | Counts |
| --- | --- | --- |
| `omega` | 2,048 | Rows that the elimination makes |
| `simp` | 20,000 | Terms that the passes visit, with those for premises |
| `simp` | 256 | Passes over one term |

At a limit the goal fails, for `simp` even if what it has by then would do. So a rule
that applies to its own result, as `f x = f (f x)`, always fails. `E71` (omega) and `E72`
(simp) show the goal that remains, for `simp` after the last rule, and say whether a
limit ended the search:

```text
error[E72] simp cannot prove this goal. The goal that remains is (g (g x) = x).
```

A fact that `omega` gets and cannot read has a name there. Bare numerals are numbers of
`u32`, so `1 = 3` says nothing about `nat`. With `let one : nat := 1` the fact `one = 3`
does:

```text
error[E71] omega cannot prove this goal. The goal that remains is (1 ≤ 0). The fact (1 = 3) is about u32 and not about nat.
```

Neither reads integers, words (`u32`), subtraction, division or "or", and there is no
set of rules that a library can offer for `simp`. [Tono](../../../tono/README.md) has
integers and cases, but its certificates are not proofs of the kernel yet
([open](../../.x/spec/13-solver.md#steps-of-linear-arithmetic)), and it does not round
sums of facts. These searches run in the arena of the checker and add no unit to it.
