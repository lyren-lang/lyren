# Typed clauses and uniform definitions

[03 · Source profile 1](03-syntax.md) · [Contents](README.md) · [05 · Clause boundaries and bitwise OR](05-bars.md)

[Lyren decisions](10-elaboration.md) and remaining work for [#223](https://github.com/lyren-lang/lyren/issues/223). The [checked subset](#checked-subset) implements typed variable clauses, and the [Lyren checker](../../elaborate/declarations.md) reads more forms; remaining examples are acceptance criteria. The [current draft](02-language.md), S0, and C0 retain their meanings (see [S0 revision 7](s0/#uniform-definitions-in-revision-7)).

## One name, one expression

```text
let answer := u32 42
let id     := | x -> x
let copy   := | (n : nat) (xs : array u8 n) -> xs
let id_path : ∀ (n : nat) -> path (id n) n := | n -> refl
```

Every definition binds one expression; clauses are first-class values. Plain bindings evaluate once, while nullary clauses `| -> e` delay evaluation until each call (preserving value restriction, usage, and effect checks from [elaboration](09-types.md)). A `:` inside a binder checks that input; a `:` after the last binder checks **every** branch's result (parenthesize arrow result types). Names resolve lexically (the explicit checker requires declared binders; Lyren inserts [eligible signature binders](10-elaboration.md#which-names-can-be-omitted)).

Even a nullary clause keeps its [leading bar](05-bars.md#leading-clause-bars).

Clauses open fresh scopes with left-to-right dependent checking (`n` is in scope for `xs : array u8 n` and the result). `id_path` checks by kernel conversion (`id n` reduces to `n` in the total fragment; runtime equality provides no proof). Indent bars one level below the binding and [align related lines](02-language.md#source-and-formatting); whitespace never selects a parse ([clause boundaries](05-bars.md)).

## One application rule

```text
let add : u32 -> u32 -> u32 := | x y -> x + y
let id : (u : level) -> (a : type u) -> a -> a := | u a x -> x
let family : (u : level) -> type u -> type u -> type u := | u a b -> a -> b
```

Successive inputs form a binder sequence; grouped names share one domain resolved before any enters scope; commas build one product. This distinction survives formatting, partial application, and type queries.

### Canonical input spelling

Juxtaposition advances to the next explicit input, commas form products within one input, and parentheses only group (never adding an input), uniformly across declarations, callbacks, and pattern clauses:

| Clause | Application | Explicit inputs |
| --- | --- | --- |
| `\| x y -> body` / `\| (x, y) -> body` | `f x y` / `f (x, y)` | Two (curried) / one product |
| `\| x -> body` / `\| (x,) -> body` | `f x` / `f (x,)` | One value / one singleton product |

`| (x) (y) -> body` and `| x y -> body` bind identical inputs (preserve explicit groups in the syntax tree; never insert/remove commas for expected types). Omit inferable annotations in generated code (inspect via [editor hints](32-toolchain.md#inferred-input-hints)); when a full signature is needed, place it on the binding with bare clause patterns:

```lyren
let env.core.num.(u8)

let first : u8 -> u8 -> u8 :=
  | x y -> x

let project : (u8, u8) -> u8 :=
  | (x, y) -> x
```

The [dependent checker](../../compiler/dependent/README.md#checking-rules) supports only the first form (clause inputs inherit types from expected function types; if any clause input is annotated, all must be). In function types, `(n : nat) -> n = n` and `∀ (n : nat) -> n = n` are identical (use `∀` in statements, omit in function types; similarly for braces/usages). Binder names scope to the end of the function type; a comma forms a pair type (`(x : a, y : b x) -> c` has one input, so `x` is not in scope in `c`), and a typed non-comma group needs `->` or another group after it:

```lyren
let env.core.(
  num.(nat),
  proof.(refl),
  universe.(type),
)

let apply : {a b : type 0} (f : (x : a) -> b) (x : a) -> b :=
  | f x -> f x

let one_type : ((n : nat) -> n = n) = (∀ (n : nat) -> n = n) := refl
```

Clauses inherit types and [usages](#usage-annotations) positionally from signatures (clause names may differ without capture; unmentioned implicit signature binders retain signature names; body mismatches report at the body using clause names). A clauseless body also sits under signature implicits (shadowing outer definitions):

```lyren
let env.core.(
  num.(nat),
  proof.(refl),
  universe.(type),
)

let same : ∀ {a : type 0} {x : a} -> x = x := refl

let own : ∀ {n : nat} -> nat := n
```

A name whose own type equals the whole signature stands for itself. A [declared sum](12-kernel.md#declared-sums) takes its clause-bound inputs as parameters (by clause names) and remaining inputs (including implicits) as indices.

Group consecutive independent local annotations (`| (x y : u8) -> body`); keep dependent groups separate. Formatters never move annotations between signature and head (which alters inference/generalization/scope), omit redundant parentheses around single variable patterns only when reparsing preserves input sequence, roles, attachments, and scopes (keeping comments/recovery/ambiguity intact, never flattening products or coalescing by type text, and remaining idempotent). Keep `| -> body` distinct from `| () -> body` ([`arity.lyr`](../tests/syntax/inputs/arity.lyr)).

Ordinary application consumes one binder and substitutes into the codomain (including type and level arguments, with a separate level judgment and no top universe). Implicitness controls argument omission, never erasure ([relevance and explicit zero](10-elaboration.md#inferred-erasure-and-explicit-zero)); typed literal patterns like `(0 : u32)` remain patterns. The [dependent checker](../../compiler/dependent/) accepts `id 0 u32 42` and `id 1 (type 0) u32` without codegen; [S0](s0/#currying-and-products) lowers saturated calls and local prefixes.

### Pattern annotations

Pattern annotations check against a type without adding inputs, labels, conversions, or runtime tests, recursively across clauses, callbacks, match arms, and `let` patterns (identified syntactically before name resolution or expected types):

```lyren
let env.core.num.(u8, u32)

let project : (u8, u32) -> u8 :=
  | (x, y) -> x

let select :=
  | (x : u8, y : u32) -> x

let partial : (u8, u32) -> u8 :=
  | (x : u8, y) -> x
```

All three take one pair: in a pattern `,` delimits components (`(x, y : u32)` annotates only `y`; `(x y : u32)` introduces two inputs; `| ((x, y) : (u8, u32)) -> x` annotates the whole pair; trailing `,` marks singletons). In a **type**, `(x : u8, y : u32)` declares labeled fields, whereas in a **pattern** it annotates positional binders — only explicit `:=` matches labels:

```lyren
let env.core.num.(u8, u32)

let read_left : (left : u8, right : u32) -> u8 :=
  | (left := (x : u8), right := y) -> x
```

In an **expression** `(e : t)` is `e` checked against `t`, as in `(let v : t := e; v)`. With a
comma the same signs can also declare fields. A name is a value there if an input, a pattern
or a `let` around it binds it, and a label otherwise. Anything but a name is a value, and one
value makes the whole product one of values:

```lyren
let env.core.num.(u32)

let point := (
  x : u32,
  y : u32,
)

let both : u32 -> u32 -> (u32, u32) :=
  | x y -> (x : u32, y : u32)
```

Preserve [product order and identity](02-language.md#labels-spread-and-assignment) (never infer labels from expected types or merge arguments into products):
1. Propagate expected domains and product shapes inward; otherwise constrain unknowns via [inference](42-inference.md#decision-procedure) (omitted annotations add no implicit parameters).
2. Resolve annotations in preceding scope and check left to right (substituting earlier matched values into dependent types; binders cannot occur in their own annotations; later components cannot bind earlier names, though constraints may refine earlier unknowns).
3. Require conversion between written and expected domains (rejecting at the annotation), preserving coverage, guards, borrow projections, usage, and move commitment without extra evaluation/copies.
4. For independent positional components with equal domains, whole-pair and per-component annotations yield equal shapes/projections without licensing source rewrites or unfolding nominal types. See [`components.lyr`](../tests/syntax/inputs/components.lyr), [component checks](../tests/inference/patterns/components.lyr), and [`contexts.lyr`](../tests/inference/patterns/contexts.lyr).

## Usage annotations

Optional usage follows each individual binder name before `:`, uniformly in clauses and dependent function types (braces select implicitness):

| Explicit | Implicit | Demand |
| --- | --- | --- |
| `(x : a)` / `(x @ 0 : a)` | `{x : a}` / `{x @ 0 : a}` | Infer / Erase |
| `(x @ 1 : a)` / `(x @ q : a)` | `{x @ 1 : a}` / `{x @ q : a}` | Consume exactly once / Bound quantity `q` |

```lyren
let env.core.universe.(usage)

let apply :=
  | {q : usage} (f : (v @ q : a) -> b) (x @ q : a) -> f x

let forward :=
  | (x @ 1 : a) -> x
```

A quantity atom after `@` is `0`, `1`, an in-scope `usage` name, or a parenthesized quantity expression (no implicit free quantities, new arithmetic, or runtime inspection; usage belongs to binders, not carrier types). `(q x : a)` binds two inputs; `(x @ q : a)` binds one referencing earlier `q`; `(x @ 1 y : a)` attaches `@ 1` only to `x` (expanding to `(x @ 1 : a) (y : a)`; group members are out of scope in group annotations). `(1 : u32)` remains a literal pattern. Missing quantities after `@` are syntax errors even during recovery.

Format with spaces around `@`, preserve explicit quantities, display inferred quantities in expanded queries, and preserve binder identities on rename. Superseded prefix spelling `(0 x : a)` is rejected. The [dependent checker](../../compiler/dependent/README.md#usage-annotations) checks full annotations; the [Lyren checker](../../elaborate/usages.md) reads `0` and `1`; S0 has none. See [usage contracts](10-elaboration.md#usage-inference-and-polymorphism) and [usage cases](../tests/types/usage/).

## When the result depends on the pattern

Assuming `ilist` from [chapter 2](02-language.md#products-sums-and-nominal-identity):

```text
let first := | {n : nat} (cons (x, _) : ilist u8 (succ n)) -> x

let rebuild : (n : nat) -> ilist u8 n -> ilist u8 n / alloc, fail oom :=
  | n xs -> match xs with
    | nil          -> nil
    | cons (x, ys) -> cons (x, ys)
```

`{n : nat}` allows callers to omit uniquely reconstructible arguments. Coverage excludes `nil` in `first` by `0 != succ n` (changing input to `ilist u8 n` fails coverage). `rebuild` fixes expected result `ilist u8 n` (with [storage effects](25-placement.md#storage-in-contracts)) before checking branches; `nil` refines `n = 0` and `cons` refines `n = succ _` locally without escaping (`cons` returning `ys` fails). Prefer contextual expected function types; otherwise infer a common result in shared binder scope and request annotations rather than guessing dependent result families or leaking branch witnesses. Check recursive groups against declared contracts when needed; proof recursion requires termination. The dependent checker writes such clauses [as inductions](12-kernel.md#clauses-with-patterns).

## One lexical overload set

```text
let describe :=
  | (0 : u32) -> "zero"
  | (n : u32) -> "positive"
  | true      -> "yes"
  | false     -> "no"
```

This elaborates to two ordinary exhaustive functions (`u32` and `bool`); calls on known `bool` never test type tags.
1. Collect clauses from this expression only with matching argument structure; prefer one ordinary function when patterns share a type (body mismatches never create overloads).
2. Split only at the leftmost explicit argument position whose patterns determine closed, disjoint primitive/nominal heads in every clause (unfolding transparent aliases; typed patterns and unambiguous constructors supply heads, whereas untyped numerals, wildcards, and guards do not; start with a single split position; reject remaining incompatibilities).
3. Preserve source order within each group and check [coverage](53-coverage.md), guards, effects, ownership, results, and termination independently (reject shadowed variable arms; no generic fallback).
4. Select statically by input type (or expected function type for partial application), requiring a unique choice before forming a function value — never break ties via output types, trial execution, dictionary priority, proof search, or numeric defaulting.
5. Record the selected binding directly in the elaborated term and export complete input signatures for separate compilation (imports cannot extend the set; adding candidates can make calls ambiguous).

Type parameters are opaque to polymorphic bodies (use dictionaries for ad-hoc behavior). Never dispatch on universes, paths, proofs, erased indices, or memory layouts (univalence provides no type tag, and optimization specialization cannot change generic behavior).

## Checked subset

```lyren
let env.core.(
  bool.(bool, false),
  num.(u32),
  universe.(level, type),
)

let convert :=
  | (x : u32)  : u32 -> x
  | (b : bool) : u32 -> 1

let id : (u : level) -> (a : type u) -> a -> a :=
  | u a x -> x

let number := convert (u32 42)

let flag_to_word : type 0 := bool -> u32

let selected := id 0 flag_to_word convert

let flag     := selected false
```

The [shared checker](../../compiler/dependent/) checks all clauses (including unused bodies): `bool -> u32` selects the second clause (`number` = `42`, `flag` = `1`; `bool -> bool` still selects the second clause and reports a result mismatch; bare `let copy := convert` fails). Clauses may share a prefix of convertible domains (including level/type params) before normalizing to `u32` vs `bool` in either order (opaque `a` cannot select; numerals default to `u32` unless `nat` is expected). `lyr check`, `lyr types`, and LSP recognize multi-clause typed lambdas while preserving S0 single clauses and matches (fixture [`overloads.lyr`](../../../tests/dependent/overloads.lyr), `lyr test //editor:overloads`; see [chapter 42](42-inference.md)). The [Lyren checker](../../elaborate/declarations.md) also dispatches on nominal types and all integer widths, reads guards, checks public sets, and runs in the [reference evaluator](../../interpret/); the [standalone specializer](../../compiler/dependent/specialize.md) lowers resolved scalar overloads to S0.

Under a signature, the [Lyren checker](../../elaborate/) lowers common-input clause matrices to one function matching patterned inputs:

```lyren
let env.core.option.(none, option, some)

let map : (a -> b) -> option a -> option b :=
  | f none     -> none
  | f (some x) -> some (f x)
```

See [declaration rules](../../elaborate/declarations.md) and [`matches.lyr`](../tests/types/clauses/matches.lyr). For top-level single-input declarations, constructors from [different families](../tests/types/clauses/overloads.lyr) produce separate matches (selected by signature head; other matches get independent [inferred types](../tests/types/clauses/values.lyr) and coverage). Signatureless mixed matrices like `describe` remain unsupported.

## Boundary cases for the implementation

| Input / change | Required observation |
| --- | --- |
| `copy 3` on length-4 array / `n` used before binder | Reject length mismatch / unknown name. |
| Replace endpoint `n` with `succ n` in `id_path` | Reject `refl` (no Boolean equality or proof-search repair). |
| Equality from path alone / branching on erased index | Require explicit transport / reject unless justified by retained data. |
| Omit `false` in `describe` | Report missing `bool` case despite `u32` coverage. |
| `describe (u32 0)`, `describe (u32 2)`, `describe false` | Return `"zero"`, `"positive"`, `"no"`. |
| Clauses on `u32` and transparent alias / `array u8 0` vs `succ n` | Reject shadowed clause (nominal types may split) / reject overload split (match inside one function). |
| Split on implicit proof or return type / `u32` vs `u64` on bare `1` | Reject (independent of proof budget) / require `u32 1`. |
| Pass `describe` to `bool -> string` / generic `x : a` | Select `bool` arm (reject unconstrained escape) / reject even if all call sites pass `bool`. |

Verify round-trip parse/format/reparse, elaborated equality, independent proof checking, and codegen parity (tests, allocations, code size) against direct functions; keep unsupported cases visible in conformance reports.

## Edition boundary

[Pre-alpha policy](../../../.github/CONTRIBUTING.md#breaking-changes-during-pre-alpha) permits direct replacement without shipping legacy parsers or migration tools. Earlier drafts used `let user_id := u64` for nominal identity; Lyren makes `:=` transparent and uses `:= new u64` for nominal identity (S0 has only `u32`; opacity is separate). Any migration must consult the parsed old declaration kind, preserve defaults/identity, stop on ambiguity, never guess dialects from RHSs, and keep the [distinct roles of `:=`](10-elaboration.md#binding-update-and-equality) in the syntax tree.
