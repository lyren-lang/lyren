# Implicit inputs

Braces mark an implicit input, a level or a type, as in the
[motivating example](../../.x/spec/11-levels.md) of universe schemas:

```lyren
let env.core.num.(nat)
let env.core.universe.(level, type)

let id : ∀ {u : level} {a : type u} -> a -> a :=
  | x -> x

let small  := id nat

let larger := id (type 0)
```

A positional argument fills the first explicit input. The checker infers that argument
once, at that input's multiplier, and reads each implicit input before it off the
argument's type. If the explicit domain is the implicit `a`, then `a` is that type. If
the domain is `type u`, then `u` is the level of that type. A function type is read
through its domain and then through its codomain, so `(f : a -> b)` fixes both. A domain
`path x y` fixes its carrier and both endpoints. A domain `vec a n` is read against
another call of `vec` argument by argument, so it fixes `a` and `n`, and so is `succ n`
against `succ zero`. A component of a pair can be called too: `c.arrow x y` is read
against another call of the same component of the same `c`. A level `u` in the domain of
an implicit `{a : type u}` is the sort of `a`'s value: one above the level of a
universe, zero for a primitive type, the level that a type variable or an applied family
has, as `v` for `t : type v`, and for a function type the maximum of both sides, its
input bound to its domain. So `small` fixes `a` as `type 0` and `u` as 1, and `larger`
fixes `a` as `type 1` and `u` as 2. Each use instantiates the schema afresh.

A filled type must inhabit its domain (E37). The argument is then checked against the
filled domain (E37). An implicit input that no rule determines is never guessed: the
argument reports E36. If the type of the argument's own input names it, the message has
both types, as `Expected vec u32 (m + n), found vec u32 2`. Two numbers that no value
can make equal are E37 instead, as `n + 1` and 0 in
`Expected vec u32 (n + 1), found vec u32 0`. The filled values become ordinary arguments
of the call, so the kernel rechecks them with the call's other inputs. A level can no
longer be passed positionally to an implicit `{u : level}`. Write `(u : level)` for
that.

## Families of types

An implicit input can be a family of types, or any other function. A call reads it off a
type that binds the inputs of the family itself:

```lyren
let env.core.universe.(level, max, type)

let is_prop : ∀ {u : level} -> type u -> type u :=
  | a -> ∀ (x y : a) -> x = y

let functions :
  ∀ {u v : level} {a : type u} {b : a -> type v} -> (∀ (x : a) -> is_prop (b x)) ->
    is_prop (∀ (x : a) -> b x) :=
  | h f g i x -> h x (f x) (g x) i

let two_inputs :
  ∀ {a : type 0} {c : a -> a -> type 0} -> (∀ (x y : a) -> is_prop (c x y)) ->
    is_prop (∀ (x y : a) -> c x y) :=
  | h -> functions (| (x : a) -> functions (h x))
```

The inner call asks for `is_prop (b y)` at each `y` and gets `is_prop (c x y)`. So `b` is
the function `| (y : a) -> c x y`, and `v` is the level of the types that it gives. The
rule needs three things:

- The family stands at inputs that the type around it binds. `b 0` against `0 = 0` tells
  nothing, since `| n -> n = n` and `| n -> 0 = 0` both do.
- Each input stands there once, for the same reason.
- The value names no other input that the type binds. `b x` against `x = y` has no
  answer if `y` is bound to the right of `x`.

If one of them fails, the search goes on in the rest of the type and with the next
argument, and in the end it gives E36. The kernel checks the function that comes out like
a written one. [solutions.lyr](solutions.lyr) has these rules.

## Inputs that wait

An argument need not tell all implicit inputs before it. An input that the type of a
later argument names waits for that argument:

```lyren
let env.core.num.(nat)
let env.core.universe.(level, max, type)

let both : ∀ {u v : level} -> type u -> type v -> type (max u v) :=
  | a b -> (x : a, b)

let mixed : both nat (type 0) := (1, nat)

let counted := both nat
```

Here `nat` tells `u` and not `v`. So `both nat` is the function
`| {v : level} -> both {u := 0} {v := v} nat`, and `type 0` then tells `v`.
[implicits.lyr](implicits.lyr) builds this function after it checked the argument, and
the kernel checks it like a written one. An input that no later argument tells still
gives E36 at once.

## Hypotheses

An implicit input that no argument tells can be a hypothesis. A call fills it with the
implicit input in scope that has its type:

```lyren
let env.core.universe.(type)

let is_prop : type 0 -> type 0 :=
  | a -> ∀ (x y : a) -> x = y

let same : ∀ {a : type 0} {h : is_prop a} (x y : a) -> x = y :=
  | x y -> h x y

let turned : ∀ {a : type 0} {p : is_prop a} (x y : a) -> y = x :=
  | x y -> same y x
```

`same y x` is short for `same {a := a} {h := p} y x`, and the kernel checks the long
form.

- The type has to be a function type, a path type, a pair type or an order. Numbers, types
  and elements of sums are data, and a call never picks data from the scope.
- In the clauses around the call, only implicit inputs count. An explicit
  input must be named. With no local match, try
  [registered evidence](#registered-evidence).
- If two inputs fit, the source has to name one (E36). All proofs of an order are equal, so
  there the nearest one is taken. A proof of `i + 1 < n` also fills `i < n`.

When no witness fits, the checker can build one for
[`is_prop` of an order](../../.x/spec/48-mathematical-foundations.md#proof-irrelevance-conversion-and-erasure).
Here `same` uses the standard library definition at any level.

```lyren
let env.core.(num.(nat), proof.(refl), universe.(level, type))

let env.std.proof.prop.(is_prop)

let same : ∀ {u : level} {a : type u} {h : is_prop a} (x y : a) -> x = y :=
  | x y -> h x y

let order :=
  | (m n : nat) (p q : m ≤ n) : same p q = refl -> refl
```

The type of `p` fixes `a` to `m ≤ n`. The remaining input has type
`∀ (x y : m ≤ n) -> x = y`, so the checker inserts `| x y -> refl`.
It reads the two binders and the endpoints after substitution. The name
`is_prop` plays no part. Replacing `m ≤ n` by `m = n` leaves the input open
(E36). See [the examples](../../.x/tests/evidence/numbers/lemmas.lyr).

The same call works on functions and pairs. For example, under an implicit
`h : is_prop a`, the checker can fill in the following two paths:

```text
f g : nat -> a      same f g = | i x -> h (f x) (g x) i
p q : (a, a)        same p q = | i -> (h p.0 q.0 i, h p.1 q.1 i)
```

At each component the checker first looks for a unique implicit proof in
scope. Two candidates leave the choice to the caller (E36). With none it
can descend again, or prove uniqueness for an order.

For a family `b : a -> type v`, an implicit
`k : ∀ (x : a) -> is_prop (b x)` works at every x. The bound input
must be explicit and have no written usage. The checker compares the
two families at that input. A proof about one particular `b z` cannot
stand for k. A direct proof of a fixed result still takes priority.

- For `f g : ∀ (x : a) -> b x`, follow `k x (f x) (g x)` at each x. If
  there is no k the result can still be an order, as in `∀ (i : nat) -> i ≤ n`.
- For `p q : (x : a, b x)`, first find a path r between `p.0` and `q.0`.
  Then `p.1` and `q.1` can have different types. Path induction on r
  reduces the task to joining two elements of `b p.0`, which k does.
  The resulting path follows the types `b (r i)`. Without a witness
  for the family, only a fixed second type can be checked independently.

The [library example](../../../tests/dependent/library/fibers.lyr)
checks that the inferred paths agree with `functions k` and `pairs h k`
at arbitrary levels.

Under a dimension, reducing an order proof to `refl` too early would give
the first projection or application at both ends. Instead the checker uses
one closed opaque proof of `∀ (m n : nat) (x y : m ≤ n) -> x = y`. The kernel
checks its body, `| m n x y -> refl`, just as for a written definition.
Reusing that definition lets two calls compute to the same path.

## Registered evidence

Braces around a definition and its type offer a witness to the calls in
the module. Compare these two declarations, each on its own:

```lyren
let two : 2 = 2 := refl
let {two : 2 = 2} := refl
```

Both check the same proof. Only the second supplies `h` in this example:

```lyren
let need :=
  | {h : 2 = 2} (n : u32) : 2 = 2 -> h

let goal := need 3
```

A second registration with the same conclusion leaves the call open.
Write `need {h := two} 3` to choose. With no unique proof, E36 prints
the instantiated claim, here `(2 = 2)`. See the
[scope rules](modules.md#registered-evidence) for evidence from other modules.

A rule may have leading implicit inputs. For example, the library's
`prop_set` offers `is_set a` given `is_prop a`. The requested conclusion
fixes `a` and its level. Compare the whole remaining type, including any
explicit inputs. Count matching conclusions before seeking their premises,
so an extra hypothesis cannot turn a tie into a choice. Only then apply the
unique rule, solving each premise in the scope of the call. This keeps
speculative calls out of the records that the kernel checks.

With no matching rule, structural derivation is still available. With a
matching rule whose premise cannot be supplied, the call needs an explicit
argument. Stop at a repeated goal or before a 33rd nested rule. The
[examples](../../../tests/dependent/library/registered.lyr) compare the
inserted witnesses with calls to the original laws.

## Uses without a call

A first-class use of such a function where an explicit function type is expected, as in
`let on_nat : ∀ (x : nat) -> nat := id` or as an argument, reads its implicit inputs off
that type's domain in the same way. Without an expected function type it keeps its
schema. Conversely, a clause checked against an implicit input that it does not bind
takes the input from the expected type under the signature's name, so `let pick : ∀ {a :
type 0} -> ∀ (x : a) -> a := | (x : a) -> x` checks. The leading level binders of a
signature form a schema, as those of a clause do, so the chapter's `id` can be declared
as `∀ {u : level} -> ∀ {a : type u} -> ∀ (x : a) -> a` with the clause `| (x : a) -> x`.
Schemas convert binder by binder.

The expected type comes first for a constructor of a [declared sum](sums.md), also for
one that takes a [nested type](sums.md#nested-types) and is a function for the kernel.
In `let xs : vec nat (succ zero) := cons (1, nil)` it fixes `a` and `n`, so
the payload checks against `(nat, vec nat zero)`, the numeral as a `nat` and
`nil` at `vec nat zero`. Any value whose inputs are all implicit, such as
`nil`, takes them from the type that is expected of it.

## Levels without a binder

[Eligible signature names](../../.x/spec/10-elaboration.md#which-names-can-be-omitted)
abbreviate level binders. While a declaration's signature checks, a one-letter name `a`
to `z` in a level that no local or declaration of the unit binds becomes a level
parameter at its first occurrence, so `∀ {a : type u} -> ∀ (x : a) -> a` declares the
same schema as `∀ {u : level} -> ∀ {a : type u} -> ∀ (x : a) -> a`. Such names become
implicit level binders after the written leading ones, in the order of their first
occurrence, and later occurrences share them. A binder of the signature reserves its
name, so a level inserted for that name, even in the binder's own domain, was a forward
reference (E32 there). A longer name stays unbound, a known binding of another kind is
not reinterpreted (E34) and an inserted level cannot also be a type (E34). The word
`levels` of the arena holds the chain of inserted levels, which ends at 1, and zero
there means no signature.

In a declaration given by one clause, the typed inputs and result form one
handwritten signature. In `| {a : type u} (x : a) : type u -> a` the result shares
the level of the input. In `| (n : u32) : type (u + 1) -> type u` the result alone
introduces `u`. Both the value and its type take the inserted levels after any
written level binders. See the [level cases](../../.x/tests/types/levels/eligible.lyr).

Insertion stops at the arrow. The body sees the inserted levels as locals, also
when the kernel replays a call. A name first used in the body, as in
`| (n : u32) -> type v`, still reports E32 at `v`. A pair of clauses and a clause
inside an expression insert no levels yet, and neither does a free type name such
as `a` in `a -> a`. Bare `type` without a level, generalization and constraints
between unknown levels are not supported.

## Named arguments

A [named argument](../../.x/spec/10-elaboration.md#binding-update-and-equality) such as
`keep {u := 2} 3` or `id {u := 1} {a := type 0} nat` fills the next input instead. That
input must be implicit and carry the same name, else E36. A level is read as written,
and a type is checked against the input's domain (E37). The label's fact is that domain.
A named argument may also skip one implicit level `u` when the named input follows it
and has the domain `type u`: in `id {a := nat} 42`, `u` is the level of `nat`'s type and
`nat` then fills `a`. A named argument only follows a function, so `{a := u32}` alone is
a syntax error (E31).
