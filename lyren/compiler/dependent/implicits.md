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
through its domain and then through its codomain, so `(f : a -> b)` fixes both.
If neither fixes the input, one [failure type](rows.md) in each row can
supply it, as in `(f : nat -> nat / fail a)`.
The [matcher](solutions.lyr) reads the components of a pair in the same
order. It [distinguishes functions from pairs](../../../tests/compiler/evidence/usages.lyr)
before inferring anything from their components. For example, `(bool, nat)`
supplies `bool` for `a` in `(a, nat)` and leaves `a` unknown in `a -> nat`. A domain
`path x y` fixes its carrier and both endpoints. A domain `vec a n` is read against
another call of `vec` argument by argument, so it fixes `a` and `n`, and so is `succ n`
against `succ zero`. A pair in an index can meet a pair variable. For
`pack (x, y)` against `pack a`, [pair eta](../../.x/spec/12-kernel.md#dependent-pairs)
allows the matcher to try `a.0` for `x` and `a.1` for `y`. The same rule
applies to a projected pair and to the result of a call. The checker
still compares the whole index. A component bound inside a function
type cannot [escape its scope](../../.x/tests/evidence/sums/families.lyr).

A component of a pair can be called too. The matcher reads `c.arrow x y`
against another call of the same component of the same `c`. A level `u` in the domain of
an implicit `{a : type u}` is the sort of `a`'s value: one above the level of a
universe, zero for a primitive type, the level that a type variable or an applied family
has, as `v` for `t : type v`, and for a function type the maximum of both sides, its
input bound to its domain. So `small` fixes `a` as `type 0` and `u` as 1, and `larger`
fixes `a` as `type 1` and `u` as 2. Each use instantiates the schema afresh.

A level of the form `u + n` determines `u` when the actual level is an
`n`-fold successor. For instance, matching `type (u + 3)` against
`type (max (v + 4) (w + 3))` gives `u = max (v + 1) w`. Subtract the
offset from every summand of the canonical maximum, including a constant
if present. If even one subtraction would be negative, this match supplies
no level. The same rule applies to the sort of an inferred type or family.
A domain `type (max u v)` alone still fixes neither unknown. See the
[level constraints](../../.x/tests/types/levels/constraints.lyr).

For `d * n + k` or `d * n * n + k` with one unknown natural `n`, the
multiplier `d` must be a positive numeral. The offset `k` can also
contain products of known terms. Subtract its constant and each of its
coefficients from the actual index. For example, if `m` is already given,
matching `p (n + m)` against `p (m + a)` gives `n = a`, and matching it
against `p m` gives `n = 0`. If both `m` and `n` are unknown, neither is
determined. A missing product or a negative difference gives no solution.

Divide the remaining coefficients and constant by `d` exactly.
Thus `p (2 * n)` against `p (2 * a + 2)` gives `n = a + 1`.
For a repeated factor take the [exact natural root](numbers.md) of the
quotient. Matching `p (2 * n * n + m)` against `p (m + 18)` gives `n = 3`.
All three steps are unique by strict monotonicity on the naturals.

When a natural is still unknown, try the other implicit naturals before
the next explicit input. For instance, matching `p (n + m) m` against
`p (a + b) b` determines `m = b`. Substitute it in the type and try
`n` again. This gives `n = a` in either binder order. The same step can
use an expected result type.

[Combine constraints](indices.lyr) across one application when a
natural is still missing. Suppose `get` takes `x : p (n + m)`,
`y : p (m + k)` and `z : p k` after its implicit naturals. In
`get x y z` with inputs of types `p (a + b)`, `p (b + c)` and `p c`,
the type of `z` gives `k = c`, then `y` gives `m = b` and `x` gives
`n = a`. Declaring `k` before `n` works too.

Try the current argument first, then later arguments in order and
finally the expected type of the whole application. For a function
taking just `x` and `y` and returning `p k`, an expected `p c` can
supply `k`. A partial application can have a function type as its
expected result. A constructor still tries its result first.

A later argument can supply its type if it is a local name or a
[projection](pairs.lyr) from one. For `w : (i : nat, data : p i)`, both
`w.1` and `w.data` have type `p w.0`. With `x : p (a + w.0)`, a call
taking `p (n + m)` and `p m` can infer `m = w.0` and `n = a`. For nested
fields, open each component type at the preceding projections.

A call of such a name or projection can also supply its result type.
For example, `f 0 1` supplies `p b` when `f : nat -> nat -> p b`.
Each applied input must be positional and explicit. For
`g : ∀ (k : nat) -> p k -> p b`, the call `g a x` supplies `p b`
but `g a` alone cannot supply `p a -> p b`.

When a call is followed by projections or more calls, inspect the
final type. For `f : ∀ (k : nat) -> (u : p k, data : p b)`, both
`(f a).1` and `(f a).data` supply `p b`. A bounded [scan](terms.lyr)
must show that the selected type mentions neither an applied binder
nor the [fresh receiver](indices.lyr) used to read the fields. For a result
`(i : nat, data : p i)`, the type of `data` needs the receiver, so
`(f a).data` supplies no type. A missing field also leaves the
argument in its slot without contributing a type.

Read the type without checking the argument or charging a use.
Do not cross a named argument or an intervening implicit input, or
substitute an unchecked argument. All arguments still check at their
own multipliers. If the current domain can be filled without an input,
it can [wait for a later argument](#inputs-that-wait).

Each round must determine at least one new input. The caller still
supplies every value in declaration order and checks its uses. Two
copies of `n + m` alone determine neither input. If a multiplier turns
out to be zero, `n * 0` also says nothing about `n`. See the
[linked indices](../../../tests/compiler/evidence/proofs.lyr).

Either endpoint of a path can supply an input. For example, given
`h : 0 = f a` at a domain `0 = f n`, try `a` for `n`. The matcher reads
the arguments of the same call, including a constructor, and the
components of a pair just as it does in an index. It does not use a
proof of `f a = f b` to conclude that `a = b`. The filled term must
still check against [both endpoints](../../.x/tests/evidence/paths/points.lyr).

A natural endpoint can also determine a shifted input or a square.
An unannotated `1000000000 = 1000000000` compares words and cannot
supply a natural index. See the
[inference cases](../../../tests/compiler/evidence/indices.lyr).

When the argument is a pair, its components [come one after the other](payloads.lyr).
Those that have a type by themselves, as a name, a projection or a call of a function, are
inferred until they fix the open inputs. The others, as `refl`, a constructor or `| x -> x`,
then check against a known type. In `go (m, stop)` for
`go : ∀ {p q : s} {w : list s} -> (t p q, runs s t q w) -> runs s t p (cons (p, w))` the
type of `m` tells `q`, so `stop` has the type `runs s t q nil`. Each component is checked
once, and its uses count once. If nothing fixes an input, the pair gets the type of its
components as before. See [the cases](../../../tests/compiler/evidence/places.lyr).

When the explicit domain is already `nat` or `u32`, it determines the type
of a numeral even if a later argument will supply the implicit inputs.
For example, [lookup](../../../tests/dependent/library/literal_index.lyr)
takes a natural index before a callback. In `lookup 0` the index is a
natural while the callback result type and its level are still open.
A numeral beyond the word range at a known `u32` input gives E70. With
the domain itself unknown, the ordinary numeral default still applies.

A filled type must inhabit its domain (E37). The argument is then checked against the
filled domain (E37). An implicit input that no rule determines is never guessed: the
argument reports E36. If the type of the argument's own input names it
and the two types still differ, the message has both types, as
`Expected vec u32 (m + n), found vec u32 2`. Two numbers that no value
can make equal are E37 instead, as `n + 1` and 0 or `2 * n` and 5.
The kernel rechecks the filled values as ordinary arguments of the call.
A level can no longer be passed positionally to an implicit `{u : level}`.
Write `(u : level)` for that.

When an input is missing, [the diagnostic](implicits.lyr) reuses the
result of matching the first input. It tries the remaining inputs to
show the most specific domain it knows. For example, matching
`p (2 * n) m` against `p a 7` leaves `n` open but fixes `m` to 7. The
[message](../../../tests/compiler/evidence/indices.lyr) shows
`Expected p (2 * n) 7, found p a 7`. Only a separate check that the
indices cannot agree justifies E37. For example, replacing `a` with 7
would require `2 * n = 7`.

## Calls of neutral functions

Consider `f 1 2` with a local `f : ∀ {a : type 0} -> a -> a -> a`. The first
argument fixes `a` as `u32`. Both arguments must check against `u32`, even
though the second domain still says `a` in the signature. A partial call
`f 1` must give the complete type `u32 -> u32`.

When another argument follows, [calls.lyr](calls.lyr) can open just its
domain. The head entry (105) holds the application, the next binder in
the original signature and the bindings of earlier inputs. Its position
word holds the opened domain. Both [written](check.lyr) and
[inferred](implicits.lyr) arguments use this domain. Each application still
goes to the ledger. The kernel derives its type independently.

The next input must be explicit and have no written usage. Inference
can read the rest of the signature and a usage can depend on an earlier
input. If substitution turns a domain into an order, open the binder too
so that its input becomes a proof. At any of these boundaries and at the
last argument, apply all pending bindings to the remaining type.
[Suite 20](../../../tests/compiler/evidence/replay.lyr) checks the domains,
the result, a partial application, a usage and a level.

## Calls of transparent functions

When a [lambda waits for more arguments](trusted.md#delayed-unfolding),
the same entry (105) can hold its prefix (92) in place of the application.
For example, in `take u32 1 2` with `take := | (a : type 0) (x y : a) -> x`,
both domains open to `u32`. The original lambdas still refer to `a`.

A plain explicit term or level input can take this path. A lambda as
the first argument opens the body immediately, as in
[`twice wrap`](../../../tests/dependent/goals/full_arena.lyr). A later lambda
can join it while the next body is itself a lambda. Before a nested
induction takes a method, finish the ordinary call. Replay checks
its arguments independently of the pending entry.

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

For [a functor](../../../tests/dependent/specialize/functor.lyr), the first category
tells two levels and the second tells two more. Keep the solutions already found
while waiting for the second category. When comparing two unfolded types,
[solutions.lyr](solutions.lyr) gives corresponding binders a common fresh key
and carries both substitutions to the next domain. A solution must still be
independent of every such key. To see which argument can tell a missing level,
[implicits.lyr](implicits.lyr) renames just that level and compares each domain
with its renamed form. The [acceptance rows](../../../tests/compiler/evidence/rows.lyr)
repeat this call and check a mismatch in the last definition.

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
  The resulting path follows the types `b (r i)`. Without k, a fixed
  second type can be checked independently. If `b x` is an order under
  the binder x, the order theorem below works at every index. Use it
  at `p.0` for the method of path induction.

The [library example](../../../tests/dependent/library/fibers.lyr)
checks that the inferred paths agree with `functions k` and `pairs h k`
at arbitrary levels.

A call can also ask for a particular equality `s = t` of pairs. A direct
witness takes priority. Otherwise the checker looks for a local implicit
path `p : s.0 = t.0`. With no p it can use `refl` if the projections convert.
Otherwise it looks for a proof of uniqueness of the first type or builds
the path by its structure. For instance, `h : is_prop A` gives
`p := h s.0 t.0` in `from_first` and `across` below.

For `s t : (A, B)` the second type stays fixed. Look for a local implicit
`q : s.1 = t.1`, again trying `refl` only after an empty search. The path
is `| i -> (p i, q i)`. Without q or reflexivity the checker can still use
`h : is_prop B` to follow `h s.1 t.1`, use a family witness or build the
second path recursively. See `projected`, `fixed`, `constant` and `nested`
in [lift_pair](../../../tests/dependent/library/lift_pair.lyr).

For `s t : (x : A, B x)` the same search works at `B s.0` when the
checker chose `refl` on the left. In `stationary` a path between the two
fields wins. In `at_index` the proof at this index wins even with two
family witnesses in scope. In `common` only the family witness is
available.

A local `p : x = x` can still move the second field through other types.
For a varying family and any first path except the generated `refl`, use
`p i` in the first component and `over k p s.1 t.1 i` in the second.
With no k the checker can use order uniqueness. In the same file,
`by_index` needs only p and `rechecked` needs neither input.

A tie still needs an explicit choice (E36). The checker counts uses of
each inserted witness, even when `refl` would also work (E49).
See [PRF.PAIR.034–041](../../.x/tests/evidence/pairs/dependent.lyr),
[PRF.PAIR.042–051](../../.x/tests/evidence/pairs/paths.lyr) and
[PRF.PAIR.052–064](../../.x/tests/evidence/pairs/fibers.lyr).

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
Write `need {h := two} 3` to choose. E36 prints the instantiated claim,
here `(2 = 2)`. For a tie it names two candidates. For an unsolved
premise or a cycle it shows the registered rules leading to that goal.
The search limit has a separate message. See the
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
This also applies at [path endpoints](paths.md) while the sum is being declared.
An index that is a call on a pair, as `cons (c, w)` in the type of a word that starts
with `c`, fixes both components.
In `let xs : vec nat (succ zero) := cons (1, nil)` it fixes `a` and `n`, so
the payload checks against `(nat, vec nat zero)`, the numeral as a `nat` and
`nil` at `vec nat zero`. Any value whose inputs are all implicit, such as
`nil`, takes them from the type that is expected of it.

## Levels without a binder

[Eligible signature names](../../.x/spec/10-elaboration.md#which-names-can-be-omitted)
abbreviate level binders. While a declaration's signature checks, a one-letter name `a`
to `z` or `α` to `ω` (U+03B1–U+03C9) in a level that no local or declaration
of the unit binds becomes a level parameter at its first occurrence. So
`∀ {a : type u} -> ∀ (x : a) -> a` declares the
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
inside an expression insert no levels yet.

In a written signature, a free letter that stands for a whole input or result
of an unnamed arrow introduces an implicit type and its own level.
For example, `let same : a -> a := | x -> x` checks as if its type were
`∀ {u : level} -> ∀ {a : type u} -> a -> a`. The display writes `^a` for
this level and `^α` for the level of `α` in `α -> α`. It has no source name.
Each use can choose a different level, also when passing `{a := type 0}`.
The [cases](../../.x/tests/types/levels/constraints.lyr)
check the shared parameter, independent uses and errors at a fixed type.

The search visits the input before the result, including both sides of
an arrow inside a callback type. In `(b -> c) -> (a -> b) -> a -> c` the
parameters come in the order `b`, `c`, `a`. Both callbacks share the same
`b`. The [specialization example](../../../tests/dependent/specialize/polymorphic.lyr)
uses this signature to compose two functions.

The search stops at a named binder. Names already in scope keep their
meaning and a later binder still reserves its name. The checker does not
infer a type constructor, turn a value argument into a binder or solve
constraints on bare `type` here.

## Named arguments

A [named argument](../../.x/spec/10-elaboration.md#binding-update-and-equality) such as
`keep {u := 2} 3` or `id {u := 1} {a := type 0} nat` fills the next input instead. That
input must be implicit and carry the same name, else E36. A level is read as written,
and a type is checked against the input's domain (E37). The label's fact is that domain.
A named argument only follows a function, so `{a := u32}` alone is a syntax error (E31).

A named input can skip the implicit level `u` immediately before it when
its domain is `type u` or a family returning `type u`. In `id {a := nat} 42`,
`u` is the level of `nat`'s type and `nat` fills `a`. For a
[family](../../../tests/dependent/specialize/universes.lyr) of type
`u32 -> type u`, the checker reads the level of the result after one
input. A domain or family result `type (u + n)` also works when its
actual level admits the same subtraction as a positional argument.
A different number of inputs or a fixed result universe leaves
the level unknown (E36). When the level is known the whole argument
must still fit, including the input types (E37). See the
[named cases](../../.x/tests/types/levels/named.lyr).
