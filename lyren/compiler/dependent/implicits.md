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
against `succ zero`. A level `u` in the domain of an implicit `{a : type u}` is the sort
of `a`'s value: one above the level of a universe, zero for a primitive type, the level
that a type variable or an applied family has, as `v` for `t : type v`, and for a
function type the maximum of both sides, its input bound to its domain. So `small` fixes
`a` as `type 0` and `u` as 1, and `larger` fixes `a` as `type 1` and `u` as 2. Each use
instantiates the schema afresh.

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
- Only implicit inputs of the clauses around the call count. An explicit input or a
  definition of the unit must be named.
- If two inputs fit, the source has to name one (E36). All proofs of an order are equal, so
  there the nearest one is taken. A proof of `i + 1 < n` also fills `i < n`.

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

The typed inputs of a clause are a handwritten signature too, so a declaration given by
one clause inserts the levels of its inputs in the same way: `let pick := | {a : type u}
(x : a) : a -> x` has the interface `∀ {u : level} -> ∀ {a : type u} -> ∀ (x : a) -> a`,
and its value takes `u` as a leading implicit level. The chain is paused while the
clause's body checks, since a body is no signature, so `| (n : u32) -> type v` still
reports E32 at `v`. The levels that the inputs inserted are locals of the result and the
body, as in `| {a : type u} (x : a) : type u -> a`. The scope of a call begins with
them, since the type of an input can name one. A typed result, a pair of clauses and a
clause inside an expression insert no levels yet, and neither does a free type name such
as `a` in `a -> a`. Bare `type` without a level, generalization and constraints between
unknown levels are not supported.

## Named arguments

A [named argument](../../.x/spec/10-elaboration.md#binding-update-and-equality) such as
`keep {u := 2} 3` or `id {u := 1} {a := type 0} nat` fills the next input instead. That
input must be implicit and carry the same name, else E36. A level is read as written,
and a type is checked against the input's domain (E37). The label's fact is that domain.
A named argument may also skip one implicit level `u` when the named input follows it
and has the domain `type u`: in `id {a := nat} 42`, `u` is the level of `nat`'s type and
`nat` then fills `a`. A named argument only follows a function, so `{a := u32}` alone is
a syntax error (E31).
