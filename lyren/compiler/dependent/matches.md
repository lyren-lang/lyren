# Clauses with patterns, `match` and recursion

[The checker](README.md) reads a function by clauses with patterns, a `match` and a function
that calls itself as inductions. [The specification](../../.x/spec/12-kernel.md#clauses-with-patterns)
has the rules. [An example](../examples/dependent/clauses.lyr) proves laws of lists and of
vectors, and the cases [PRF.CASE](../../.x/tests/evidence/clauses/patterns.lyr),
[PRF.REC](../../.x/tests/evidence/clauses/recursion.lyr) and
[PRF.INDEX](../../.x/tests/evidence/clauses/indices.lyr) show what passes and what does not.

```lyren
let env.core.(
  num.(nat),
  proof.(refl, simp),
  universe.(type),
)

let list : (a : type 0) -> type 0 :=
  | a -> (
    | nil
    | cons (a, list a)
  )

let append : ∀ {a : type 0} -> list a -> list a -> list a :=
  | nil ys            -> ys
  | (cons (x, xs)) ys -> cons (x, append xs ys)

let append_nil : ∀ {a : type 0} (xs : list a) -> append xs nil = xs :=
  | nil          -> refl
  | cons (x, xs) -> simp (append_nil xs)
```

What comes out is a term that one could write with [elim](sums.md), and `refl` proves the
two equal. The kernel checks that term and has no rule for patterns, coverage or recursion.
So nothing here is part of what one has to [trust](trusted.md), and an error in these files
can only refuse a program that is right.

## Patterns

| Pattern | Takes |
| --- | --- |
| `x`, `_` | Every value |
| `c`, `c p` | What the constructor c gives, with a pattern for its payload |
| `(p, q)` | A pair |
| `true`, `false` | That value |
| `0`, `3`, `(n + 2)` | That `nat`, or one from 2 on, where n is the rest |
| `{n := p}` | The implicit input n, also one of a constructor |

- Each clause has as many patterns as the first one, in parentheses where a constructor
  takes a payload. If `c p` is all there is, they can go.
- A name that is a constructor in scope is that constructor, also in a single clause, as in
  the full dialect. So an input cannot have such a name (`E76` if its type is another one).
  Any other name is a variable, also one for the same value, such as `let other := zero`.
  `match` and `with` are keywords.
- Clauses apply from the first one on. So a later one only takes what the earlier ones
  leave, and one that takes nothing is an error (`E74`).
- The clauses have to take every value (`E73`). The message has one that is missing, such
  as `cons (_, nil)`.

`match e with` and its clauses stand where the type is known (`E36` otherwise). The type
and the locals in scope that mention e, or an index in its type, are about the pattern in
each clause. A list of clauses ends where the line or the parentheses end, so a `match`
inside another one stands further right or in parentheses.

## Indices

In the clause for a constructor the indices of its type are what the constructor says. So
`first` below needs no clause for `nil`, and one would be an error (`E76`):

```lyren
let env.core.(num.(nat), universe.(type))

let vec : (a : type 0) -> nat -> type 0 :=
  | a -> (
    | nil : vec a 0
    | cons {n : nat} (a, vec a n) : vec a (n + 1)
  )

let first : ∀ {a : type 0} {n : nat} -> vec a (n + 1) -> a :=
  | cons (x, _) -> x
```

An induction is over every index at once, and its motive has to say something about a `nil`
too. It is itself an induction over the indices. Where they fit, it gives the goal.
Elsewhere it gives a type with a known element, such as `bool`. The checker writes that
element for each constructor that no value here can have. A list has at least one clause,
so a value of a type without any, such as `fin 0`, goes beside one that has some:
`| left x -> x` takes `choice a (fin 0)` on its own.

Each index has to be a variable of its own, a number or a constructor of such. `n + m`, an
index that stands twice and one that a parameter names are none (`E77`). For the second
kind, as in `x = x`, this is the axiom K. It does not hold here, since paths between types
carry information ([paths](paths.md)). An input for the index helps in all three cases.

## Recursion

A function can call itself on a part of what its pattern takes: on a component of a
constructor, also inside a pair, on `f x` for a component f, and on n for `n + 1`.
The induction has a hypothesis for that part, and it takes the place of the call. What the
other inputs are in a call does not matter.

[descents.lyr](descents.lyr) tries the inputs in their order and takes the first one that
gets smaller or stays in each call. If it stays in some, the other inputs have to do the
same for these, with one more induction inside the first one. Ackermann's function passes
this way. A call without a hypothesis is an error at its clause (`E75`).

Every call that a clause writes counts, also one that reduction discards. Behind
`discard : nat -> nat := | n -> 0`, the value of `discard (loop (n + 1))` is 0 and has no
call left. So the checker notes each call while it reads the clause
(`matches.named`, `matches.applied`), and [splits.lyr](splits.lyr) asks for a hypothesis for
those that the value has lost. The function itself without an input is one of them too.

The rule of [the specification](../../.x/spec/08-recursion.md#inductive-computation) takes
more. These functions end, and the checker refuses them so far:

- A call on a part of a part. `fib` calls itself on n in the clause for `n + 2`, but the
  induction only has a hypothesis for `n + 1`. A function that gives both values at once
  passes.
- Inputs that change places, and functions that call each other.
- A function that stands in its own body without an argument, as in `map f xs`, and a call
  on a part that comes from a `match` inside another term.

## Usages

An induction can run the clause for a constructor many times. So an input with `@ 1` is no
input for such a clause (`E49`), and neither is one with `@ 0` where the patterns need its
value. A single clause whose patterns take everything, such as `(x, y)`, becomes no
induction. Its body runs once.

There a `match` uses its value as often as the clause uses what the pattern names, so
`match x with` and `| y -> y` take `x @ 1` once. This is known only behind the clause. The
checker reads the value first without counting, then the clause, and then the value again
with the count. Uses of both parts of a pair are one use of the pair if they are as many.
Otherwise the pair counts as used many times.

## How it works

| File | Task |
| --- | --- |
| [arms.lyr](arms.lyr) | Read the clauses. A list of them is a record (108). |
| [cases.lyr](cases.lyr) | Check each clause on its own: a value for each pattern, what the indices say, the body. |
| [shapes.lyr](shapes.lyr) | Compare such values with those of a problem. Show one that is missing. |
| [descents.lyr](descents.lyr) | Find the calls, the input that gets smaller, and the hypothesis for a call. |
| [splits.lyr](splits.lyr) | Write the inductions. |
| [matches.lyr](matches.lyr) | Join these for a declaration, a function and a `match`. Count the usages. |

A body is checked once, even if its clause takes the values of several constructors. Then
its term stands at each of these. The name of the function is a variable while its body is
checked. If it is still in the term at the end, the function is refused. So a mistake in
the search for hypotheses cannot make a proof that goes in a circle.

Each clause splits what its patterns ask for, so a term can have as many cases as there are
combinations. 30 constructors for two inputs take 5 ms, and a list of 100 numerals 0.1 s.

Lean and Agda have guards, local definitions, patterns with a proof of an equation and
mutual recursion besides. They are open here, as in the list above. Numerals of `u32` are no
patterns yet, and neither are values of [sums with paths](sums.md#sums-with-paths) and of
[nested types](sums.md#nested-types), which still need `elim` (`E77`).
