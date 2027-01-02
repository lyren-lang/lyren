# Source, binding and evaluation

[01 · Development profiles](01-profile.md) · [Contents](README.md) · [03 · Source profile 1](03-syntax.md)

[Specification](README.md) · Book chapters 0–5 and 15 · [Rules](38-rules.md) R001–R012, R035–R060, R139–R188, R226–R269

This chapter specifies the full language draft ([S0](s0/) has its own smaller grammar). Examples are independent fragments unless explicitly linked, and grammar notes describe forms rather than parser-generator inputs.

## Source and formatting

Use UTF-8 `.lyr` files; diagnose malformed bytes before parsing while keeping original bytes and offsets for recovery. Quantifiers, orders, and logical connectives use mathematical symbols (e.g., `∀ (n : nat) -> 0 ≤ n`), each with an [ASCII input spelling](03-syntax.md#tokens-and-source-spans) canonicalized by the formatter. Identifiers permit Unicode letters, compare in NFC while preserving display spelling, never encode kind via capitalization, and use `snake_case` in the public library and examples. Alternative accepted arrows elaborate to the same term ([syntax profile](03-syntax.md)). Parsing must not depend on type checking.

Whitespace separates tokens; line breaks and indentation are insignificant except that a [multi-line sequence drops parentheses and semicolons](03-syntax.md#layout-of-sequences) using starting columns (not yet in S0). Comments and their attachment are preserved. `///` line comments directly above a declaration form one doc block (broken by a blank line or regular comment); [`lyr docs`](../../build/README.md#generate-api-documentation) currently covers top-level `let` declarations starting at column 1.

Formatter rules (2-space indent level): one blank line between top-level declarations; group adjacent imports and wrap long import lists; keep leading comments with declarations; group related locals; print each sum constructor on its own line; indent function clauses one level below their declaration and match arms one level below `match`. Tabularly align related lines at `:=`, label/local `:`, `->`, constructor payloads, matching leading words in neighboring labels/steps, and parallel lines differing only in names/numbers/strings, omitting unrelated lines and lines past the [formatter's alignment limits](../../fmt/README.md#alignment).

```text
let id :=
  | x -> x

let read :=
  | value -> match value with
    | some x -> x
    | none   -> 0
```

Anonymous functions, named functions, matches, and callbacks all use `| patterns -> body` (`| -> body` for zero patterns; patterns in application order; comma forms one product argument). Sum constructors are alternatives, not executable arms. At clause depth a bare `|` starts a sibling; parenthesize infix bitwise OR as `| n -> (n | 1)` ([clause boundaries](05-bars.md)).

[One clause without its bar](05-bars.md#one-clause-without-its-bar) describes where an arrow starts a clause in a value.

## Declarations and scope

Plain `:=` is transparent, `:= new` creates nominal identity ([binding and identity](10-elaboration.md#binding-and-identity)), updates and labels use `:=` ([binding, update and equality](10-elaboration.md#binding-update-and-equality)), and `=` always forms a path.

| Form | Meaning |
| --- | --- |
| `let x := e` | Transparent binding (including type definitions). |
| `let x : t := e` | Check `e` against `t` before binding; does not seal representation. |
| `let t := new representation` | Distinct nominal type identity (optionally indexed by parameters). |
| `let x := e; body` | Evaluate `e` once, then `body` with `x` in scope. |
| `let (a, b) := e; body` | Destructure as `match e with \| (a, b) -> body`; pattern must be exhaustive. |
| `let _ := e; body` | Evaluate `e` and discard only if its usage contract allows. |
| `let x := mut e; body` | Introduce a mutable place; writes require exclusive access. |
| `place := e` | Update an existing assignable place; never declares a new name. |

A top-level declaration or EOF ends the preceding declaration. Module names are collected first; mutually dependent groups check together, rejecting cycles requiring an initial value before it exists. Local initializers cannot reference themselves or later locals. Top-level initialization forbids ambient I/O and ambient randomness (declared build inputs follow staging rules).

Values, functions, types, universes, and proofs share one binding model (a value is arity 0). Referencing a computed value shares it; a nullary closure `| -> ...` delays evaluation until each `()` call (`let x := tick (); (x, x)` yields `(1, 1)`, whereas `let f := | -> tick (); (f (), f ())` yields `(1, 2)`). Application associates left (`add 7 5` = `(add 7) 5`), function types associate right, partial application retains captured usage constraints, argument types omit names unless later types depend on them (`(n : nat) -> u8 -> array u8 n`), and immediately saturated static calls require no intermediate closure allocation.

### Positional application

Ordinary application passes one argument to the next explicit binder. Binder names are local (renamable even when referenced in dependent results) and never looked up at call sites.

```lyren
let env.core.num.(u32)

let add :=
  | (x : u32) (y : u32) -> x + y

let inc   := add 1

let three := inc 2

let settings := new (
  port    : u32,
  retries : u32 := 3,
)

let listen :=
  | (config : settings) -> config.port

let direct := listen (port := 80,)

let saved : settings := (port := 80,)

let forwarded := listen saved

let explicit  := listen (settings (port := 80,))
```

`listen` takes one record (`direct` and `saved` use the [expected record type](07-defaults.md#expected-record-type); the trailing comma marks a singleton). `add (x := 1, y := 2)` fails because it passes one product where a number is expected — no implicit unpacking, reordering, or per-parameter defaults occur. Named instantiation (`id {a := nat} 42`) targets only [implicit binders](10-elaboration.md#binding-update-and-equality).

### Curried calls and product adapters

Use one binder per independent input, or a product when callers already hold one (e.g., `zip` items). `env.core.function` and `env.std.function` export the same `curry` and `uncurry`:

```lyren
let env.core.num.(u8)
let env.std.function.(curry, uncurry)

let difference : u8 -> u8 -> u8 :=
  | x y -> x - y

let from_ten := difference 10

let on_pair  := uncurry difference

let direct   := curry on_pair

let a        := difference 10 3

let b        := from_ten 3

let c        := on_pair (10, 3)

let d        := 3 |> direct 10
```

All four results are `7`. Larger tuples use local clauses (`| (x, y, z) -> f x y z` / `| x y z -> consume (x, y, z)`). Their strict binary equations, after binding `f` once, are:

```lyren
let curry :=
  | f x y -> f (x, y)

let uncurry :=
  | f (x, y) -> f x y
```

`curry`/`uncurry` operate strictly on anonymous positional pairs (substituting the first input into dependent types where well-formed, keeping nested components intact, with no implicit conversion for nominal records, unit, singletons, triples, or overload/expected-type insertion):
- `curry` captures the first input with its usage/loan (possibly making the prefix one-shot, needing cleanup on abandonment, and unable to escape a borrowed origin), builds the pair on the second call, and runs `f` once.
- `uncurry` destructures an evaluated pair once and applies `f` in order, discharging the second component if the first application fails (a strict pair cannot delay its second component).
- `curry (uncurry f) x` can delay effects of `f x` until `y` arrives (skipping on abandonment or repeating on reuse); cancel or eta-expand only with proven stage equivalence (failure, termination, capture, cleanup).
- Saturated static adapters may lower directly to operand passing without pair/closure allocation, indirect dispatch, or arity tests while preserving observable address identity and escaping capture lifetimes. See [adapter cases](../tests/inference/operators/adapters.lyr).

### Projections and pipelines

An attached dot selects a field; a leading dot forms a projection function. Boundaries are purely lexical (like [indexing](03-syntax.md)), independent of types, imports, or indentation:

| Source | Meaning |
| --- | --- |
| `p.name` / `p.f x` | Select visible member `name` of `p` / apply selected `p.f` to `x` |
| `map .name` / `map .profile.name` | `map (\| p -> p.name)` / `map (\| p -> p.profile.name)` |
| `xs \|> map .name` | Evaluate `xs` once, then apply `map .name` |
| `(join jobs).await` / `jobs \|> join.await` | Await future from `join` / stage is `join.await` (no implicit regrouping) |
| `response.await?.users` | Await once, propagate once, then select `users` on success |

1. At expression start or after whitespace/comment at an argument boundary, `.ident` starts a projection function; an attached dot continues the receiver (write `p.name` for selection, `p .name` for application; breaking before an attached dot changes meaning). Spaced selections with a gap after `.`, numeric projections, and grouped imports keep their grammar. A projection is no pattern: a clause names a constructor without a dot, as in `| espresso -> 0`.
2. Module paths resolve by visibility and value projections by declared fields only — never search free functions or type namespaces, never insert implicit receivers, and never let imports fill missing fields (use `f x` or the [pipeline](17-library.md)).
3. A leading field path elaborates to one clause with a fresh receiver under normal [place and loan rules](26-destruction.md#field-projection-functions), with no outer captures, closure allocation, or double receiver evaluation. Parentheses end the path (`(.profile).name` selects from the function itself).
4. Propagate expected input from the whole [application](42-inference.md) (including left pipe input), deferring field resolution until the receiver is known; reject unresolved receivers without enumerating types, synthesizing structural subtyping, or guessing from return types. Record resolved field identities for rename/preview and invalidate on field changes.
5. Selection and indexing after `?` run only on success. `.await` is the [postfix await operation](28-computation.md#awaitable-values) requiring a receiver; bare `.await` is not a projection function (use an explicit clause in callbacks).

This changes earlier parses of `map .name` as `map.name` (invalidate affected parse/format/semantic caches; migration joins dot to receiver without dropping comments, or requests an explicit edit). Lyren intentionally avoids Lean's [generalized field notation](https://lean-lang.org/doc/reference/latest/Terms/Function-Application/) to keep one application rule alongside `|>`. See [input trees](../tests/syntax/inputs/projections.lyr) and [receiver checks](../tests/inference/patterns/projections.lyr).

### Stage boundaries and partial application

Every pipeline edge requires a written `|>`. A line break, indentation or a
group cannot supply it. In `x |> f g`, moving `g` to a continuation line
still gives one stage. Write `x |> f |> g` for two. A formatter must preserve
the distinction and a checker must never retry a failed call as a pipeline.

Pipelines read left to right: each stage receives one more explicit input after its written arguments, while selection and postfix operators keep their lexical boundaries regardless of types:

```lyren
let names :=
  (url |> fetch headers).await?.users
    |> filter .active
    |> map .name
    |> collect
```

| Source | Value used |
| --- | --- |
| `x? \|> f` / `x \|> f?` / `(x \|> f)?` | Propagate `x` then `f` / propagate callable `f?` then apply to `x` / apply `f` to `x` then propagate |
| `x \|> f a?` / `x \|> f (a?)` | Propagate `f a` then apply to `x` / propagate `a` then supply to `f` |
| `x \|> f.await` / `(x \|> f).await` | Await callable then apply to `x` / await result of `f x` |
| `x \|> f \|> g` / `x \|> (f \|> g)` | Pass `f x` to `g` / build stage `g f` then supply `x` |

The [failure rule](21-resources.md#typed-failure-composition) applies `?` to an application; selection binds tighter (`fetch url.await?` awaits `url` then propagates `fetch`; use `(fetch url).await?` to await the call). Neither `.await` nor `?` is a standalone stage, and stages never implicitly lift over results, futures, or iterators — name an ordinary function to reuse a boundary:

```lyren
let load_users :=
  | url -> (url |> fetch headers).await?.users

let names :=
  url
    |> load_users
    |> filter .active
    |> map .name
    |> collect
```

#### Checking and evaluation

1. `x |> f a` checks as `f a x` under [one instantiation](42-inference.md#inference-across-an-application), using earlier and later arguments to constrain the stage (resolving projections from known receiver domains), without trying other insertion positions, unpacking products, filling wildcards, or selecting overloads by output type. A pipe boundary does not generalize like `let`.
2. Piping may saturate or leave a residual function (`u8 7 |> pair` retains `7` first; `u8 7 |> pair 3` yields `(3, 7)`). A saturated stage needs a callable result to take another input. Residual functions follow [capture and usage checks](28-computation.md#functions), including borrow escape.
3. Prepare the left input first, once (evaluate strict inputs, keep place for automatic borrows, capture delayed computation for explicit lazy params, skip erased inputs; see [parameter rules](21-resources.md)), then evaluate callee and written arguments in order and supply the retained input. The temporary has no source name, forces no copy/allocation, uses one stable value in dependent types, and obeys move/loan rules.
4. Failure or cancellation preparing the input skips stage construction; stage exit before accepting the input unwinds live temporaries and discharges the retained input once (transferring duty upon acceptance; apply [suspension rules](28-computation.md) across `await`). Reordering to call order requires proof that the reorder is unobservable.
5. Editors preview type, effects, and remaining inputs per pipe, preserve stage/application spans, report misplaced postfixes on their actual operand, and may offer grouping fixes without moving postfixes during formatting or silently retrying.

#### Canonical layout

A single pipe needs no break; 2+ consecutive pipes at one depth put the input on its own line with each `|>` indented one level and aligned. Groups format independently, comments keep source order, dots/postfixes stay attached, projection separators stay intact, newlines never retarget operations, and a trailing `|>` keeps a missing operand for editors. See [stage trees](../tests/inference/pipelines/stages.lyr), [applications](../tests/inference/pipelines/inputs.lyr), and [effects](../tests/inference/pipelines/effects.lyr).

## Grouping and evaluation

- `()` is unit (also named `unit` as a type, e.g., `unit -> nat`; `unit` names no value). `(x)` groups; `(x, y)` is a positional product; labeled fields use `:=`; a trailing comma can mark a singleton field.
- `(e; f)` desugars to `(let () := e; f)`. Evaluate `e : ()`, then `f` on normal completion. `(e; f;)` appends `()`. Non-unit before `;` is an error. Use `let _ := e; f` to discard a value intentionally, preserving its effects and destruction obligations. Multi-line sequences [omit punctuation](03-syntax.md#layout-of-sequences).
- Calls, operands, and product components evaluate once left to right (spreads read their fields [where written](#labels-spread-and-assignment); physical layout never changes effect order). A `;` after `match` sequences outside it; parenthesize multi-step arms (`(log x; use x)`) and ambiguous inner matches.
- `match` evaluates its subject once and tries arms in order, testing pattern before guard; only a passing guard commits moves; failed [extractors](06-guards.md#extractor-patterns) continue to the next arm. Matches require [exhaustive coverage](53-coverage.md) after refinement (rejecting unreachable arms hidden by earlier unconditional patterns; guards add no coverage; impossible indexed constructors need justification).
- Conditionals use guarded clauses/matches (no `if`/`else`). [Guards](06-guards.md) allow pure computation and shared inspection; the evaluator traces guard entry for R146.

## Products, sums and nominal identity

```lyren
let env.core.num.(f64, u64, uint)

let byte    := uint 8

let user_id := new u64

let uid     := user_id

let option :=
  | a -> (
    | none
    | some a
  )

let coord := new (
  x : f64 := 0.0,
  y : f64 := 0.0,
)

let origin := coord ()
```

`uid` and `user_id` share identity; another `let post_id := new u64` is distinct despite identical representation. A nominal type's constructor unpacks values (`| (user_id n) -> n`) where visible; transparent aliases unfold by visibility. A name for a type, also for an applied one as in `let words := list u32`, is such an alias: it makes no new type, and the constructors of `list` make and match its values. There is no structural width subtyping (project and reconstruct explicitly; structural equality of anonymous products grants no subtyping).

`,` separates product components (positional or labeled); `|` separates sum alternatives (`(nat | string)` uses `inl`/`inr`; named alternatives carry 0 or 1 payload, possibly a product). Recursive types may self-reference without explicit `box` everywhere. Indexed constructors refine result indices (`nil : ilist a 0`, `cons (a, ilist a n) : ilist a (succ n)`; shortened form requires uniquely recoverable result). Constructor availability and destructuring follow public interfaces.

Type constructors take ordinary terms (`uint 64 3` applies width then constructs; resolved typed values do not revert to literals). Public constructors and expected types supply missing type arguments (require annotation if ambiguous). `coord ()` invokes defaults when available; [direct construction and derived defaults](07-defaults.md) distinguish scalars from constructors, and unit constructors provide canonical generic defaults.

### Constructor patterns

Once a pattern head resolves to a constructor, its arity is fixed.
Given `let wrap := (| w u32 | e)`, accept `e`, `w x` and `w _`. Reject
bare `w` at that name before checking coverage. Suggest binding or
explicitly ignoring the payload. A missing argument cannot turn a
constructor into a catch-all. This rule neither reserves a spelling nor
changes [which names bind variables](21-resources.md#typed-failure-composition).
See the [payload cases](../tests/types/matches/payloads.lyr).

### Labels, spread and assignment

Product identity comprises component order, label presence/spelling, and component types in preceding binder contexts (never sorted: `(x : u32, y : u32)`, `(y : u32, x : u32)`, and `(u32, u32)` are distinct regardless of layout; permute via explicit reconstruction).

In construction and patterns, explicit fields must follow declaration order — never reordered by expected type. Reject repeated, unknown, or missing required fields; never curry missing fields. [Defaults](07-defaults.md#products) fill gaps without altering supplied field order. Always write both sides (`(x := x, y := y)` reads/binds; `(x, y)` is positional; `:x` and `x :=` are not shorthands, and a missing RHS stays incomplete for editing; see R158, R161, R165; R160 needs no expected type so its fields may appear in any order).

Leading `..` spreads a positional or labeled product preserving order/labels, checked after overrides (overrides replace their original slot while executing where written; allow one override, require resolving competing sources, preserve unused owned fields where partial moves are legal, forbid exposing hidden representations, recompute dependent implicit fields, and treat present spread fields as supplied). A spread reads all non-overridden fields at its source position: for `p := (x := 1, y := 2, z := 3)`, `(..p, y := (p.z := 9; 7))` yields `(x := 1, y := 7, z := 3)`. Non-copy fields move at the spread (unavailable to later overrides, while overridden fields remain in `p`), and spread loans stay live during overrides (blocking conflicting writes).

Separate [field updates](26-destruction.md#field-updates) do not require declaration order. Simultaneous assignment `(x, y) := (y, x);` evaluates all RHSs recursively before writing (RHS failure leaves destinations untouched without rolling back unrelated effects), rejects conflicting targets and invalid dependent lengths, supports swapping distinct non-copy owners, and is non-atomic.

## Control as application

```text
let find :=
  | xs target -> (
    let found := with escape;
    each xs with
      | x when x = target -> found (some x)
      | _                 -> ();
    none
  )
```

`let x := with f a; body` passes the continuation as the last callback (`f a (| x -> body)`); `let _ := with attempt; ...` ignores the bound value; postfix `each xs with | x -> body` and `match x with` share clause syntax and contract-checked continuation usage/lifetimes. Repeated state transitions use `loop initial with` and `next state` (final result exits); `each` traverses sources; scoped escapes give targeted early exit; streams provide scoped yield; exits cannot outlive their handlers (no separate `return`/`break`/`yield` statements).

## Operators and extension scopes

`|>` is one left-associative token below application/arithmetic and above sequencing ([stage boundaries](#stage-boundaries-and-partial-application)).

Precedence is a transitive DAG: reject cycles, mixed unrelated operators without parentheses, and unresolved ambiguities. Associativity applies within each declared group (`**` right-associative, `^` bitwise XOR). Comparison chains share middle operands and short-circuit on the first false result. Mixfix holes bind one argument each; partial application remains available. Overload resolution happens after parsing; dictionaries never regroup tokens.

Grammars enter lexically with ordinary visibility (outside scope, words remain ordinary names). Parsers consume only their delimited fragments and embedded expressions, preserving hole order and binding structure up to alpha-renaming, with hygienic temporaries and valid free references. Expanded terms are rechecked with nested origin maps and without executing generated runtime code for previews; completion is optional. Reject reads past delimiters, forbidden compile-time effects, and ambiguous trees; reparse dependents on grammar changes and re-expand on observed config changes ([#77](https://github.com/lyren-lang/lyren/issues/77)).

### Equality and comparison precedence

In the full language `=` has the precedence of `<`. It binds more
tightly than `∧`, then `∨`, then `|>`. Thus `a = b ∧ c = d` means
`(a = b) ∧ (c = d)`. Parenthesize a pipeline on either side of `=`.
Ordering chains such as `a < b ≤ c` remain legal. Reject a chain
containing `=`, including `a = b = c`, `a < b = c` and `a = b < c`.
Grouping precedes [logical elaboration](12-kernel.md#logical-elaboration).

This changes the pre-alpha [parser order](../../syntax/README.md).
Compare parsed trees when updating the parser, dependent checker,
formatter and diagnostics together. Preserve intended grouping with
parentheses and invalidate cached trees. Keep the S0 grammar fixed.

### Declaring operator groups

Full dialect. Prelude `precedence`, `operator`, `mixfix`, and descriptors (`left`, `right`, `nonassoc`) are ordinary definitions recognized by resolved origin in declaration headers without running user code:

```lyren
let {pub} middle := precedence (above := sum, below := product, associativity := left)

let {pub} (_⊗_) := operator middle tensor_product
```

`sum` (additive) and `product` (multiplicative) resolve lexically; bounds accept a group, product of groups, or `()` (unconstrained) in literal field order. New groups lie below application and above `|>`, preserving built-in precedence and rejecting cycles or new edges between unrelated imported groups. Separate declarations between identical bounds are incomparable; sharing requires the same definition or alias. Unrelated operators require parentheses only when their relative order affects grouping.

Module headers are collected before grouping expressions; local declarations affect only subsequent expressions in their block. Importing an operator brings its group identity and transitive edges (without binding the group name; diamonds preserve identity; import order cannot change grouping). Reject competing visible spellings (overload the target function instead). Operator symbols must be fresh two-hole infix tokens not claiming reserved syntax, built-in tokens, comment delimiters, normalized spellings, or clause bars. Recover unfinished definitions at the next declaration; invalidate parses on spelling/precedence changes and only semantic clients on implementation changes. After grouping, occurrences elaborate to ordinary application (selecting the same dictionary across direct calls, partial application, and pipes; descriptors have no runtime payload). See [group cases](../tests/inference/operators/groups.lyr).

### Mixfix declarations

```lyren
let band := precedence (above := sum, below := product, associativity := nonassoc)
let (_ ∈ _ to _) := mixfix band contains
```

Syntax: hole, fresh infix symbol (identifying one pattern in scope), hole, then 1+ `(literal identifier, hole)` pairs. Middle holes end at their continuation word at matching nesting depth; outer operands use the group's precedence; words bind no outer names; missing parts and ambiguities are rejected. `x ∈ low to high` elaborates to `contains x low high` (parenthesized pattern names the target with all overloads, resolved post-grouping). See [notation notes](../../elaborate/notation.md).

### Operators as functions

Infix operators supply two inputs in source order; parenthesized operators name the same binding with both inputs open under normal [application/selection](42-inference.md):

```lyren
let env.core.num.(u8)

let subtract : u8 -> u8 -> u8 := (_ - _)

let from_ten := subtract 10

let a        := u8 10 - 3

let b        := subtract 10 3

let c        := 3 |> from_ten
```

All three yield `7`. Constrain ambiguous literals explicitly; saved prefixes freeze their chosen dictionary. `x |> (_-_) y` supplies `x` last (evaluated first; no inferred reverse sections). Underscores denote declared holes only (not general placeholder syntax), and bare operators need not allocate closures ([function cases](../tests/inference/operators/functions.lyr)). Partial application preserves binder modes ([lazy parameters](21-resources.md) keep demand semantics; strict bit ops evaluate both operands). Comparison chains keep shared middle operands and short-circuiting; binding, `Path`, sequencing, and `|>` keep their own judgments.

### Laws and optimization

Parsing fixes the tree and checking resolves the operation; only then may an optimizer request a checked proof (via parameter or dictionary — never trusted Booleans, naming conventions, or special forms). Missing evidence leaves the program valid and unchanged; invalid explicit proofs are checking errors.

For a closed binary `f`, obligations hold over **all reachable inputs and intermediate values** on observations (`Path` on a pure carrier, or a checked relation preserved by all consumers; Boolean equality grants no substitution, and quotients cannot alter observable representatives):

| Proposed change | Required evidence on values |
| --- | --- |
| Rotate tree / exchange inputs | `f (f a b) c` agrees with `f a (f b c)` / `f a b` agrees with `f b a` |
| Insert empty partitions / merge equal inputs | Left & right identity for each used side / `f a a` agrees with `a` |
| Permute reduction | Rotation + exchange (+ identity if empty blocks occur) |
| Distribute over another op | Exact directed law for both selected operations and side used |

Heterogeneous/indexed ops require both trees well-typed with indices aligned by conversion or explicit transport; subset proofs need closure/range evidence at new nodes; one-sided units work only on that side; nonempty order-preserving reductions need no identity (reused for [partitioning](43-operations.md#partition-parallel-execution-and-simd)).

Independently verify execution schedules: preserve operand evaluation, demand, first failure, progress, float observations, resource bounds, loans, drop order, and visible effects (reordering values need not reorder producers; duplicating/deleting uses needs separate usage/evaluation evidence — value equations never duplicate owners or skip callbacks). Fixed-width wrapping addition is associative, whereas binary32 nearest-even IEEE addition is not (`(16777216 + 1) + -16777216 = 0` vs `16777216 + (1 + -16777216) = 1`); checked/saturating ops need their own proofs, and [numeric permissions](15-numeric.md) stay scoped to declared observations.

Bind each law application to resolved definition/dictionary, type/index args, domain assumptions, relation, arithmetic policy, target facts, and evidence dependencies; revalidate on changes (including shadowing). Never run proof search to break overload ties; erase proof-only inputs post-check; report rewrites/obligations in [inspection](45-inspection.md); fall back to the original tree if optional search fails. [Finite law models](../tests/models.md#operator-models) exercise these distinctions without granting production laws.
