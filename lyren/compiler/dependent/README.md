# Dependent checking in Lyren

From the repository root, use a driver packed from this revision. The
[test package](../../../tests/dependent/.config.lyr) selects the full dialect,
so pass `--dependent` to check these files with the dependent grammar.

```
lyr check --dependent tests/dependent/identity.lyr
lyr --ai check --dependent tests/dependent/substitution.lyr
lyr check --dependent tests/dependent/overloads.lyr
lyr test //editor:overloads
lyr build //compiler:dependent
```

The first three commands check the files without running them. On success
they print nothing and exit with status 0. The fourth tests overload selection
and the choice of grammar. The last builds the
[standalone checker](#build-the-standalone-checker), which reads source bytes
on stdin. The CLI and LSP share its parser and checker. Start with the
[examples](../examples/README.md).

## Build the standalone checker

`lyr build //compiler:dependent` writes B0, not an executable. On Apple silicon,
lower and link it with the
[Mac workspace tools](../../build/native_darwin.md#build-a-mac-program)
on PATH, then add its directory to PATH. Run this from the repository root.

```text
sdk=$(xcrun --sdk macosx --show-sdk-path)
mkdir -p .work/bin
lyr build //compiler:dependent
darwin_arm64 <.work/dev/compiler/dependent.b0 >.work/bin/dependent.o
/usr/bin/ld -arch arm64 -platform_version macos 13.0 13.0 \
  -syslibroot "$sdk" -lSystem -o .work/bin/dependent .work/bin/dependent.o
export PATH="$PWD/.work/bin:$PATH"
```

`dependent` reads one unit on stdin. On success it prints nothing and exits
with status 0. A rejection prints its code and byte offset, such as `E38@6496`,
and exits with status 1.

## Checker source order

The [compiler package](../.config.lyr) assembles `//compiler:dependent_core` in this
order. Each file is a module that imports what it uses by name, also from a later one,
and all share the same arena. Other packages can import the `{pub}` names. To make a
unit by hand, give its files in this order to [join.sh](../../../.x/join.sh).

1. [arena.lyr](arena.lyr) holds the registers, the first error and the records.
2. [syntax.lyr](syntax.lyr) contains the lexer, parser and natural numbers. It
   imports [steps.lyr](../steps.lyr) for the columns of blocks.
3. [trust.lyr](trust.lyr) collects assumptions. [ledger.lyr](ledger.lyr)
   [replays direct uses](trusted.md#cross-checking-dependencies) after checking.
   [terms.lyr](terms.lyr) resolves names, records types, compares levels
   and reads implicit inputs off an argument's type. The next file,
   [faces.lyr](faces.lyr), computes with [dimension terms](faces.md#terms-and-faces).
4. [substitution.lyr](substitution.lyr) instantiates binders, reduces applications
   and checks conversion. Substitution keys are neutral identities. Opening a
   binder creates a fresh identity even for repeated partial applications.
5. [kernel.lyr](kernel.lyr) derives types from closed normal values and
   rechecks arguments and results of transparent calls in their lexical scopes.
   Before it come [rows.lyr](rows.lyr) for [effects](rows.md) and
   [arithmetic.lyr](arithmetic.lyr), [monomials.lyr](monomials.lyr)
   and [products.lyr](products.lyr) for [natural numbers](numbers.md),
   [composition.lyr](composition.lyr), which [closes boxes](paths.md#composition),
   [transport.lyr](transport.lyr), which [moves values](paths.md#transport), and
   [glue.lyr](glue.lyr), which makes [glued types](paths.md#equal-types). Those for paths
   are in [kernel_paths.lyr](kernel_paths.lyr), those for sums in
   [kernel_sums.lyr](kernel_sums.lyr) and [higher.lyr](higher.lyr), for glued types in
   [kernel_glue.lyr](kernel_glue.lyr), for usages in [kernel_uses.lyr](kernel_uses.lyr).
   [kernel_calls.lyr](kernel_calls.lyr) replays [delayed calls](trusted.md#delayed-unfolding).
6. [uses.lyr](uses.lyr) counts the uses of each input. [numbers.lyr](numbers.lyr)
   reads and types [sums, products and orders](numbers.md). [paths.lyr](paths.lyr)
   reads `x = y` and types [path, refl, points and elim](paths.md), and
   [univalence.lyr](univalence.lyr) types [ua, glue and unglue](paths.md#equal-types).
7. [modules.lyr](modules.lyr) reads the [imports](modules.md) of a unit.
   [pairs.lyr](pairs.lyr) types [dependent pairs](pairs.md), structures and projections,
   then [sums.lyr](sums.lyr) declares [sums](sums.md) and types induction. For [nested
   types](sums.md#nested-types), [nested.lyr](nested.lyr) adds sums to a group,
   [nested_maps.lyr](nested_maps.lyr) the functions to them and back, and
   [nested_inductions.lyr](nested_inductions.lyr) the inductions.
   [groups.lyr](groups.lyr) gives the order in which declarations are checked.
8. [check.lyr](check.lyr), behind `written_rows.lyr`, selects clauses and checks terms.
   [solutions.lyr](solutions.lyr) reads parameters from types and
   [evidence.lyr](evidence.lyr) searches for witnesses.
   [implicits.lyr](implicits.lyr) fills the implicit inputs of a call.
9. [signatures.lyr](signatures.lyr) types a declaration, by its signature if it has one.
10. [declarations.lyr](declarations.lyr) reads all declarations of a unit, checks each
   after those that it uses, then submits all to the kernel, with both overload arms.
11. [facts.lyr](facts.lyr) iterates checked occurrences and holds what the
   entries add: reading a request into the arena and the standalone
   error trap. The solver's kernel adapter stops before this file.

[display.lyr](display.lyr), behind `display_rows.lyr`, renders normal forms and details as the
separate `//compiler:display` library. Only units that print types link it. Append
[main.lyr](main.lyr) for the standalone checker. For [specialization](specialize.md),
append `specialize.lyr` and `specialize_main.lyr`. The [editor](../../lsp/README.md)
router selects the grammar with [dialect.lyr](dialect.lyr). The renderer uses
`common.lyr`, `response.lyr`, the checker, `display.lyr` and `render.lyr`. The overload
test joins `dialect.lyr`, the checker and `overload_tests.lyr`. It locates the selected
function through the same checked occurrences used by hover. The [goal
reporter](goals.md) joins `dialect.lyr`, the checker, `display.lyr`, `goals.lyr` and
`goals_main.lyr`. A tool that writes proofs asks the filter for [requests](requests.md),
which joins the checker, `display.lyr` and `requests.lyr`. No tool links the
[systems](faces.md#systems) of the cubical core yet.

The packaged [CLI entry](executable.lyr) links `dialect.lyr`, the checker sources
above, `display.lyr`, [export.lyr](export.lyr) and `specialize.lyr`. It reads a single
request byte followed by raw source. A selects the grammar automatically, D forces
dependent checking and T requests checked occurrences. X forces dependent checking and
requests the expanded preview of those occurrences. An LF requests executable
specialization. L starts a [length-prefixed assumption audit](modules.md#assumption-audits)
and E starts a [terms-and-claims export](export.md).
For workspace builds the first file separator supplies that LF, so the first
source byte is at offset zero. Only this entry prints a rejection as a line of
its own and the expanded preview, so it defines both printers itself. The
renderer and the goal reporter link `display.lyr` without them.

The units that join the checker hold more tokens than the 33,097 that the plain C0
reads. So the [wide compiler](../../bootstrap/c0/core/README.md#units-with-more-tokens)
builds each of them: the editor's `lsp_render`, the CLI's `specialize`, the
goal reporter, the solver's kernel adapter and the programs of the native
suites. The adapter joins `arena.lyr` through `declarations.lyr` with the
files of [solver](solver/). `lyr build` uses that compiler for every target. Its
image equals that of the plain C0 for a unit that both read.

The term, substitution and display helpers take curried inputs, as in `level b 0 0`. The
core writes `: u32` as a result type where C0 needs one, on a function that an earlier
definition or the function itself calls (E28). A `: bool` or product result stays
written. A record's tag is read with `tag_of b term`, which costs one call: the level
case of thirteen wraps took 0.23 to 0.24 s instead of 0.22 s on darwin-01. A byte inside
a record, such as the binder marks at `record + 2`, is still read with `get`.
`facts.next`, `origin_of`, `print_slice`, `report_error`, `display_type` and
`type_fields` keep one product input, since the editor's renderer and overload test call
them too. The overload test finds a declaration's value with `lookup` and `bucket`
itself, so the core keeps no helper for it.

S delegates the original source to S0 before checking. Successful checks
return D, followed by TSV for T. Successful specialization returns an S0
program. A dependent error ends the request without a success marker.

The checker accepts a source fragment without an entry point. It checks all declarations
and never runs the input. Success is silent. For the error that stands first in the text
the standalone entry writes `E<code>@<offset>\n` and calls `write 256` to trap. Offsets
count bytes from zero in the original input. The CLI renders the diagnostic with a
source location on stderr. Add `--ai` before `check` for one JSON object per diagnostic.

## Selecting a grammar

`lyr check` and the language server first
[select a dialect](../../build/next.md#dialects). If they select S0, they use
the same [token scan](dialect.lyr) as `lyr types` to choose between S0 and
dependent checking. `lyr check --dependent FILE` goes directly to the
dependent checker.

The scan skips line comments, escaped quoted bytes and whitespace.
It recognizes a ranked `type`, a `: level` annotation, `∀ (` or `forall (`. Greek
letters in a name, `@` or braces select dependent checking at once. So does `:= opaque` in
front of a clause. S0 has no `nat` or `usage` type either, so `: nat` and `: usage`
count like `: level`. S0 declarations can bind these names, including forward
references. For example, `let level := u32` keeps `: level` an S0 annotation and a
function called `type` can still take a number. Binding any of `level`, `nat` or `usage`
keeps all three annotations in S0, as in the [contract
fragment](../../.x/spec/contracts.lyr) that defines `usage`. An input without a type
binds `type` too: `| b type x -> x`. A ranked annotation such as `: type 0` selects
dependent checking even in mixed input. See [S0
names](../../../tests/dependent/s0_names.lyr).

A later typed clause can belong to either grammar. The scan keeps that choice open until
it has seen the rest of the unit. Literal patterns, wildcards, untyped arms, strings,
commas, semicolons and arithmetic select S0 in the absence of a stronger marker. A lone
`_` is a wildcard even in `(_ : u32)`. A name such as `_input` is a binder.

A [block](../../.x/spec/s0/blocks.md) leaves out the parentheses around its steps and
the semicolons between them. The scan finds them with the [reader of
columns](../steps.lyr) that other tools use too. So both spellings of a unit select the
same grammar, and the second step of a block selects S0 like a semicolon.

For otherwise ambiguous rows, the scanner remembers the first occurrence of each name.
An application before a later declaration selects S0, as does a first use of `size` or
`alloc` as a function. A parameter with that spelling takes precedence, including in a
group like `(next x : u32)`. The scan compares exact spellings and probes at most 16
slots per name. It reserves 384 bytes below 512 source bytes and 6,144 bytes otherwise,
and 1,036 bytes for the open blocks. It does not resolve scopes. An earlier unrelated
binder or a full probe can hide a forward call. Without a positive S0 marker the
dependent checker resolves the overload or reports an error. So the order of such a unit
still selects its grammar, although both checkers read the whole top level first. One
ranked type, such as `: type 0`, settles it.

Unmarked fragments keep S0 semantics. Use `--dependent` to check one explicitly as a
dependent fragment. The choice applies to the entire unit and a rejection ends the
check. The two fragments do not combine S0 arithmetic or execution with dependent terms.
A file named `.config.lyr` uses the [configuration front end](../build/).

`lyr types` and hover publish occurrences only after every declaration checks. The
[proof example](../../../tests/dependent/proof.lyr) instantiates a polymorphic identity
at `p n`. Changing the index of the witness [breaks the
result](../../../tests/dependent/reject/proof.lyr). A separate [negative
example](../../../tests/dependent/reject/result.lyr) checks the outer signature even
when the body satisfies its local annotation. Path types, `refl`, [paths by
points](paths.md#points-of-a-path), `elim` and the [order of numbers](numbers.md) with
the sums and products of its proofs are the only proof [primitives](paths.md).

## Grammar

```text
unit        = declaration*
declaration = import | "let" ["{" path "}"] binding ":=" initializer
binding     = name [":" (expr | "level")] | "{" name ":" expr "}"
import      = "let" "env." path [".(" name ("," name)* ")"]
path        = name ("." name)*
initializer = "axiom" | ["opaque"] expr | sum | "|" group+ ":" result "->" sum
sum         = "(" alternative+ ")"
alternative = "|" name implicit* [atom] [":" equality]
clause      = "|" (group+ [":" result] | name+) "->" expr
group       = "(" binder+ ":" (expr | "level") ")" | implicit
implicit    = "{" binder+ ":" (expr | "level") "}"
binder      = name ["@" quantity]
quantity    = "0" | "1" | name | "(" quantity ")"
expr        = clause [clause] | ["∀"] group+ "->" codomain | equality ["->" codomain]
result      = ["∀"] group+ "->" result | equality
equality    = pipeline ["=" pipeline]
pipeline    = join ("|>" application)*
join        = meet ("∨" meet)*
meet        = order ("∧" order)*
order       = total [("≤" | "<" | "≥" | ">") total]
total       = product ("+" product)*
product     = negation ("*" negation)*
negation    = "¬" negation | application
application = atom argument*
argument    = atom | "{" name ":=" expr "}" | "{" clause "}"
atom        = name | decimal | "true" | "false" | "u32" | "bool"
            | "type" rank | "(" expr ")" | rank | pair | atom "." ("0" | "1" | name)
pair        = "(" component ("," component)+ [","] ")"
component   = [name (":" | ":=")] expr
rank        = decimal | name | "max" rank rank | "(" rank ("+" decimal)* ")"
name        = [a-zα-ω_][a-zα-ω0-9_]*
decimal     = [0-9]+
```

Names can include the [Greek letters](implicits.md#levels-without-a-binder)
`α` through `ω`. Other than these letters and the signs below, use non-NUL ASCII.
Write `//` for comments. A comment ends at LF, CRLF or a lone CR, where
editors start a new line too. The word `forall` reads as `∀` and `→` as
`->`. `!`, `&&` and `||` read as `¬`, `∧` and `∨`, which are operations on
[dimensions](paths.md#points-of-a-path) here, and a clause in braces is the line of
types behind `path`. `<=` and `>=` read as `≤` and `≥`. The operations and the order
belong to [natural numbers](numbers.md), and `+` and `*` also to
[proofs of an order](../../.x/spec/12-kernel.md#proofs-of-orders). No rule of this stage needs `∃` yet (E30).
Keywords and a lone `_` are reserved.
`x |> f a` is `f a x`. Application and pipes associate left, arrows right.
Parenthesize an arrow in a clause result, as in `: (a -> a) -> f`.
Parentheses also group one argument, so `id 1 (type 0) bool` supplies three.
A codomain is an expression that can end in [a row of effects](rows.md), as `u32 / log`.
Write `type (max u (v + 1))` for levels. A `: level` alias also accepts a bare `u + 1`.

A body behind the arrow of a clause and a value behind `:=` can stand in a
[block](../../.x/spec/s0/blocks.md), by the same rules as in S0:

```text
let compose : ∀ (a b c : type 0) -> (b -> c) -> (a -> b) -> a -> c :=
  | a b c g f x ->
    g
      (f x)
```

This fragment has no sequences, so a block holds one expression. Its later lines stand
further right than the first one, or start with a bar, `|>` or a closing sign. Any other
line at the column of the block or further left is misplaced (E65). The arrow of a type
opens no block, and outside of blocks a line break means nothing.

## Checking rules

- The top level is read as a whole first. So a declaration can use one that
  stands further down, and a file can read from top to bottom. Each is checked
  after those that it uses, and the kernel sees them in that order. A
  declaration hides the built-in name in the whole unit, also above it.
- Definitions are transparent, unless they are [opaque](#opaque-definitions), and
  nonrecursive. Only [sums](sums.md#groups) can need themselves or each other. In any
  other cycle the use that closes it has no value yet (E32). For `let f := g` above `let
  g := f` that is the `f` in the second line. Two declarations that use each other
  through a type are such a cycle too.
- A parameter may shadow a definition. Repeating a name in one binder sequence
  or at top level is an error at the later one (E33). All names in a group
  share a domain checked before the group enters scope.
- An error rejects its declaration and the others are still checked. The unit reports
  the error that stands first in the text. The use of a rejected declaration is none of
  its own. Neither is an unknown name if a part of the text could not be read, since
  that part can declare any name. A limit (E39) is reported in place while reading, by a
  check at the name of its declaration and by the kernel at the end of the text.
- Leading `level` parameters form a prenex schema as in [the level
  rules](../../.x/spec/09-types.md#levels-and-dependent-terms). They can be specialized
  one at a time or aliased. An ordinary Pi cannot quantify over levels or return a
  schema. Levels cannot be passed as values. Numerals in level positions denote
  constants. A numeral checked against `nat` keeps its exact value there, as in `let big
  : nat := 4294967296`. Elsewhere it inhabits `u32` if it fits, including when nothing
  is expected, so `let n := 7` gives `n : u32`. A larger one inhabits `nat` when no type
  is expected, so `let n := 4294967296` gives `n : nat`, and is out of range at `u32`
  (E70). A numeral never wraps. Spec 14 defaults every unconstrained whole number to
  [arbitrary precision](../../.x/spec/14-data.md#literal-elaboration); this stage keeps
  `u32` for those that fit, since its executable units take only `u32`. Use `let zero :
  level := 0` for a named level. No letter follows the digits: `42u32` is wrong as a
  whole (E31).
- `type u` inhabits `type (u + 1)`. `u32` and `bool` inhabit `type 0`.
  Pi formation takes the maximum of the domain and codomain levels, the
  same level that `max` writes. A maximum drops a level that the other
  one bounds for every assignment, so `max (u + 1) (max u 1)` is `u + 1`,
  while `max u 1` stays apart from `u`. A successor raises both levels,
  so `(max u v) + 1` is `max (u + 1) (v + 1)`. Conversion checks equality
  of these symbolic maxima. Each maximum is kept as a chain with one
  level per base, the constant first and then the variables in the order
  their binders were opened, so `max v u` and `max u v` print alike as
  `(max u v)` and `max u 1` prints as `(max 1 u)`. Universes are
  non-cumulative, so neither `id 0 (type 0)` nor `id 1 u32` checks.
- Each ordinary argument must inhabit the next domain. The checker substitutes it into
  the codomain and the function body, freshening remaining binders and reducing
  applications exposed by substitution. It compares Pi types under a shared fresh
  variable, and a clause with any other function by
  [what both give there](../../.x/spec/12-kernel.md#eta-for-functions). Partial
  applications retain the remaining parameters. Result annotations are optional.
- The inputs of a clause have types, or all are names alone, as in
  `let first : ∀ {a : type 0} -> a -> a -> a := | x y -> x`. A name takes the type, the
  usage or the level of its input from the function that is expected there. The
  signature of a declaration, the domain of an argument, a pair type and the motive of
  `elim` give one. Below a signature the body has to have the type of the result, and
  E38 stands at the body if it does not. Where a path is expected, a name is
  [a dimension](paths.md#points-of-a-path). A name that has no explicit input is an
  error (E36). Without an arrow the names start [a sum](sums.md).
- A clause passes over each [implicit input](implicits.md) that it does not bind.
  The names of these inputs stay in scope, unless the clause uses them for other
  inputs. The body must meet their [usage](#usage-annotations) too, or E49 names the
  next input that the clause has.

For example, the following declarations exercise grouped parameters,
type-valued functions, partial application and a value-dependent domain.

```lyren
let env.core.bool.(bool, false)
let env.core.num.(u32)
let env.core.universe.(level, type)

let first : ∀ (u : level) (a b : type u) -> a -> b -> a :=
  | u a b x y -> x

let select := first 1 (type 0) (type 0) bool

let flag : select u32 := false

let family : u32 -> type 0 :=
  | n -> bool

let use : ∀ (p : u32 -> type 0) (n : u32) -> p n -> p n :=
  | p n x -> x

let result : bool := use family 3 flag
```

Replacing the body of `use` with `true` fails. Its declaration must hold
for an arbitrary `p`, even though this call specializes `p` to `family`.

## Theorems with quantifiers

A proposition is a type and its proof a term, so a theorem is a
declaration whose signature quantifies with `∀` and whose clause
binds one input per quantifier and premise. A law of a relation is a
function from its carrier and relation to such a type, a schema over the
levels of both. Applying the law gives the premise or result it states.

```lyren
let env.core.universe.(level, max, type)

let symmetric : ∀ (v u : level) (a : type v) -> (a -> a -> type u) -> type (max v u) :=
  | v u a r ->
    ∀ (x y : a) -> r x y -> r y x

let transitive : ∀ (v u : level) (a : type v) -> (a -> a -> type u) -> type (max v u) :=
  | v u a r ->
    ∀ (x y z : a) -> r x y -> r y z -> r x z

let euclidean :
  ∀ (v u : level) (a : type v) (r : a -> a -> type u) ->
    symmetric v u a r -> transitive v u a r ->
    ∀ (x y z : a) -> r x y -> r x z -> r y z :=
  | (v u : level) (a : type v) (r : a -> a -> type u) (sym : symmetric v u a r)
    (trans : transitive v u a r) (x y z : a) (h : r x y) (k : r x z) : r y z ->
      trans y x z (sym x y h) k
```

A use instantiates the quantifiers by application, as `trans y x z` does. A wrong proof
fails where its term stops fitting: E37 at an argument outside its domain, such as a
second `h` where `trans x y x` needs `r y x`, E38 at a body that proves another
proposition, and E32 at a name that the statement does not bind, as in a proof of
reflexivity from symmetry and transitivity alone. The [deduction
cases](../../.x/tests/evidence/relations/deductions.lyr) check these and apply the laws
to implication on `type 0` and to Leibniz equality on `u32`, deducing `same 2 3` from
`same 1 2` and `same 1 3`. The fragment has no `prop`, so a relation takes its values in
`type u`. `elim` gives induction over a [declared sum](sums.md) and over
[`nat`](numbers.md). Each input of a `∀` needs a type.

## Explicit axioms

An [audit](modules.md#assumption-audits) can admit a typed declaration without a body.
Ordinary checking, specialization and execution have no such permission. An axiom
stays neutral even if its type is a function. Use an implicit hypothesis instead
when the caller should supply the proof.

## Opaque definitions

`opaque` in front of a body [closes it](../../.x/spec/12-kernel.md#opaque-definitions).
Conversion then knows the name by its type alone:

```lyren
let env.core.num.(u32)

let idle := opaque
  | (n : u32) -> n

let four : u32 := idle 4
```

`four` is a `u32`, but `refl` does not prove `idle 4 = 4`. Close the laws of a library.
An open law puts its whole proof into each proof that uses it, and the checker compares
such terms again and again:

| [Laws about an order](../examples/dependent/bounds.lyr) | Instructions on aarch64 macOS |
| --- | --- |
| All proofs open | 334 million |
| `trans` and `cong` open, the laws opaque | 138 million |
| All proofs opaque | 92 million |

The type of an opaque definition is what its statement says. An input that only the body
leaves unused counts as used, so the body can change without its users.

If the statement stands in the text, as the result of the clause or behind a colon,
`lyr check` reads it alone first. Then the kernel sees the proof at that type, and the
records of the proof make room for the next one. A module of 60 proofs like
[this one](../../std/proof/README.md#equations) with 7 steps each takes 0.7 s and
no more room than its text and its statements. With open steps two of them spend
20 billion instructions.

If the reader rejects a declaration or meets a second one of a name, the unit cannot
supply evidence. The checker still checks the other proofs for earlier errors and reuses
their space. It leaves their statements unmarked and sends nothing from this module to
the kernel. See the [late error test](../../../tests/compiler/evidence/theorems.lyr).

A sum, a level or two clauses behind `opaque` give E31 at the body.
[Generated code](specialize.md) runs the body of an opaque function.

## Implicit inputs

Braces mark an implicit input, a level or a type, as in `∀ {u : level} {a : type u} -> a
-> a`. A call reads them off the types of its arguments or off the type that it has to
give. [implicits.md](implicits.md) has the rules, the names that a signature can leave
out and named arguments.

## Usage annotations

The [next-dialect notation](../../.x/spec/04-typed-clauses.md#usage-annotations)
writes a usage after each binder name, in clause inputs and in `∀`
domains. Braces mark implicit binders. The prelude supplies `nat` and
`usage` in `type 0` after every lexical and global name.

```lyren
let env.core.num.(nat)
let env.core.universe.(usage)

let ignore :=
  | (n @ 0 : nat) -> 7

let forward :=
  | (k @ 0 : nat) -> ignore k

let shared :=
  | {q : usage} (f : ∀ (v @ q : nat) -> nat) (x @ q : nat) -> f x
```

- In `(x @ 1 y : nat)` only `x` has a usage. A missing quantity, a second `@`, any other
  literal and the superseded prefix `(0 x : nat)` are syntax errors (E31).
- A name after `@` resolves before its own binder and must be an earlier
  `usage` parameter. An unknown or later name reports E32, any other kind
  E48. Level binders take no usage.
- The checker multiplies each use of a local by its position: zero in types and in
  arguments to an `@ 0` input, unchanged for `@ 1`, `q` for `@ q` and unrestricted
  elsewhere. An `@ 0` input then needs no use, an `@ 1` input exactly one and an `@ q`
  input exactly one use at `q`. Otherwise E49 names the binder. If the value only goes
  to an input that a function never uses, E49 says to write `@ 0` in its signature.
  Products other than `q` times `q` are unrestricted, which only rejects more programs.
  An implicit argument that the checker inserts counts like a written one.
  Count only the factors between a use and the binder it names. In
  `twice (| (n @ 1 : nat) -> n + x)` the clause uses its own `n` once,
  while the use of `x` also counts the input of `twice`. See
  [TYP.USAGE.040–060](../../.x/tests/types/usage/inline.lyr).
- The usage and braces belong to the binder key. Substitution keeps them
  and conversion compares them, so a function that reads its input cannot
  stand in for `∀ (v @ 0 : nat) -> u32`.
- A positional argument fills only explicit inputs. No argument type
  determines an implicit usage parameter, so a call through one reports
  E36, see [implicit inputs](implicits.md). Clauses split only at an
  explicit input whose shared prefix agrees in usage and braces (E41).
- After its body checks, an unannotated clause input without runtime demand is inferred
  as zero, for implicit inputs too. Bit 1 of byte two of its key records that. A call
  through this binder supplies the argument at multiplier zero, so a zero also flows
  through a chain of unannotated functions. A function parameter or a declared signature
  publishes its own binders, which stay unrestricted. So do the binders of a type that
  fills an implicit input or is the carrier of `x = y`, since other functions have that
  type too. A common input of two clauses keeps an inferred zero only if both clauses
  infer it. The kernel [checks the bit against demand](trusted.md#inferred-erasure).
  Conversion ignores it, so the function still fits an unannotated type.
- Request X prints the same facts as T and adds `@ 0` after the name of
  each input with an inferred zero, as the expanded preview. T, hover and
  diagnostics show only written usages.

Other unannotated inputs stay unrestricted. [Specialization](specialize.md)
omits written zero inputs of `main`. The kernel checks
[recorded demand](../../../tests/compiler/evidence/usages.md#source-counts)
separately from [normal bodies](../../.x/spec/12-kernel.md#usage-in-a-normal-form).
The checker does not infer linear or shared usage or check runtime resources. See the
[acceptance replay](../../../tests/compiler/evidence/README.md#usage-annotations).

## Static selection

See the [typed clauses example](../../.x/spec/04-typed-clauses.md#checked-subset).
Parenthesize an anonymous clause expression used as an argument. Both
arms have fresh scopes. The checker can carry alternatives through a
common prefix of a call, but every value use must resolve uniquely.
Only input types participate. The result is checked after selection.

Syntax tag 27 groups one or two clauses. A checked set pairs a value (tag 28, two
checked entries) with its type (tag 29, two signatures and the number of shared inputs
remaining). On a parsed name, the second field holds the type. The third holds the name
hash on a declaration and the normal value on a use. The global table keeps both
alternatives. A selected occurrence keeps the full ordinary function and its signature.
Application uses `apply` and `instance` as usual. Specialization can consume the
resulting normal term without inspecting an overload set or generating a type test.

## Diagnostics and tests

Rechecking begins only after source checks succeed. First the kernel walks over all
records to find what it has to check. Every reference must name a record, so that
nothing stays out of sight. Then it visits definitions in source order, including unused
ones. It checks each signature and derives the value's type without looking up source
names. For a source application that reduces a lambda, the root substitution retains the
lambda, argument and result entry. Each result entry holds the local context and
identifies the call that produced it. Even two calls returning the same value must keep
their own evidence. The kernel checks the body with a fresh parameter before
substituting the argument. For example, a constant function could erase an invalid
application. Consecutive calls under the same binders share a reconstructed scope. If
they also apply the same lambda, the kernel checks its body once.

Each argument must still satisfy its domain. The kernel repeats the
substitution and compares the result with the retained value. It checks
that value against its recorded type even when a later call discards it.

A numeral checked against `nat` is a copy whose second field holds that
type. The kernel derives `nat` for such a numeral, since every numeral
denotes a natural number, and `u32` for any other numeral that fits.
The checker marks every wider numeral that it accepts. Neither the mark nor its absence can make a numeral fit a type it does
not inhabit.

It uses the remaining arena as scratch and releases those records before
the editor or specializer reads the result. Invalid evidence reports E38
at the definition name, or at offset zero if a record itself is wrong.
Exhausting the arena or the calls that can nest reports E39.
Either failure suppresses all occurrences and generated code. See the
[mutation tests](../../../tests/compiler/evidence/mutations.md) for the limits of
this check and the [trusted base](trusted.md) for the code that it rests on.

| Code | Meaning |
| --- | --- |
| 30 | Invalid byte or punctuation |
| 31 | Unexpected token or end of input |
| 32 | Unknown name, or the use that closes a cycle of declarations other than sums |
| 33 | Duplicate declaration or parameter |
| 34 | Invalid level, misplaced level binder or escaping schema |
| 35 | Expected a type |
| 36 | Argument supplied to a non-function, an implicit input or path level that the argument leaves open, `path` without an endpoint, `elim` without a motive or a pair component whose type has no known universe |
| 37 | Argument, method or pair component type mismatch, or a projection of no pair |
| 38 | Declared type or result mismatch, or `refl` where no path type is expected |
| 39 | Source, arena or recursion depth limit |
| 40 | Overlapping variable clauses |
| 41 | First unequal domains lack disjoint primitive heads |
| 42 | Missing input or expected function domain for selection |
| 43 | Input type matches neither candidate |
| 44 | Different numbers of declared inputs |
| 48 | Usage annotation names no earlier usage parameter, or annotates a level |
| 49 | Body does not use an input as its written usage requires |
| 58 | An alternative mentions its sum outside a strictly positive place, as in the input of a function, at another parameter or in a [nested type](sums.md#nested-types) that is refused |
| 65 | A line in a block at the column of its first token, or at the column of no block |
| 70 | A numeral above 4294967295 where a `u32` is expected |

The [native CLI tests](../../build/tests/diagnostics.lyr) check the five
[examples](../../../tests/dependent/) and reject 17 invalid terms in
both human and JSON modes. They cover specialization, variable capture,
types returned by functions, symbolic universes and numeric levels beyond
a machine word. The [packaged checker tests](../../build/tests/check.lyr)
also exercise ordinary checks, native packages and incremental LSP edits.
The [level replay](../../../tests/compiler/levels/README.md) checks each
[level case](../../.x/tests/types/levels/README.md) that this fragment
can state: the scenarios of chapter 11 and the cases next to them.

A unit has at most 65,535 bytes, or 1,048,575 with
[accepted modules](modules.md#checked-once) in front. The arena of 3,904,136 bytes holds
up to 191,557 records between the source and the words at its end: the open blocks, the
[goal probe](goals.md), the modules and 1,024 buckets for global names. The
[goal reporter](goals.md) has one of 964,136 bytes with 44,557 records. Hash collisions
compare the full spelling.

The native CLI checker asks for 13 MiB. This gives each invocation 65 billion
B0 steps. On reaching that limit, `lyr check` reports E39 at the last declaration
the checker reached, or at the start of the unit if it reported none. Earlier
declarations also spent part of the budget. The driver's private `P` request
prints a decimal byte offset and LF before each declaration or group, then
the checker's reply. Only a complete offset counts. A progress line says
nothing about acceptance.

On `P` (check), `L` (audit) and `E` (export), E39 can name the limit
that stopped the check. Expression nesting counts the parser's open
expressions. Call depth counts stack frames while walking a term. Proof
records share space in the arena, so even a shallow expression can fill
it. An export retains the imported proofs too. These details leave the
code and byte offset unchanged. Raw `D` and `T` replies and the
[batch protocol](requests.md) still give the plain code and offset.

Display uses ellipses for large terms, long names and long numerals.
When both function types exhaust their 32 preview nodes on nested inputs,
the mismatch can show the depth and the two types that differ there.
Depth counts steps into input types. The printer follows only earlier
nodes with matching input visibility and no written usages. It keeps the
original previews when it cannot distinguish the two forms without conversion.
Conversion retains the full values. An expression nests 200 times at most, so 99 parentheses
can stand in each other. Every walk over a term asks how many more
[calls can nest](../../.x/spec/s0/nested-calls.md) and stops with E39 when these are
fewer than 40. A `u32` literal must fit 32 bits.
Neither `nat` literals nor universe levels have a fixed ceiling. Offsets below one billion are
immediate. Larger offsets use base 10^9 limbs in the same bounded arena.
Normalization can consume substantial space, and native programs also
have an instruction budget. Substitution leaves an application or binder
as it is when no binding can occur in it, since a key is allocated before
every term that contains it. Opening `a -> a` with a fresh key therefore
keeps a shared `a`. A substitution that reaches the variable still copies
each use, and the kernel reconstructs the type of a shared term at each
use. When `wrap a = a -> a` is applied through `twice`, the work doubles with each
application: fifteen check in 0.08 s on darwin-01 and sixteen exhaust the arena (E39).
The kernel also stops with E39 after 16,000 declarations and calls, since it numbers them
for its cache. The [level replay](../../../tests/compiler/levels/README.md) pins both.

Write the level after `type`. The checker
[inserts binders](implicits.md#levels-without-a-binder) for unbound one-letter
level names in a signature or in the typed inputs and result of a declaration's
only clause. It also generalizes free type letters in unnamed arrows, including
callback types such as the two inputs of `(b -> c) -> (a -> b) -> a -> c`.
It omits bare `type` inference, usage inference beyond zero, eta for
paths, local lets, patterns, tactics, recursive functions, arithmetic on values
and code for more than
[scalar programs](specialize.md).
