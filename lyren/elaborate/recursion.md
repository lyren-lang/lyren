# Recursive groups

[Next-dialect checking](README.md) · [08 · Recursive groups and productivity](../.x/spec/08-recursion.md) · [Recursion replay](../../tests/compiler/recursion/)

The group filter checks what
[recursive groups and productivity](../.x/spec/08-recursion.md) asks
of a unit after name resolution and before any type: it finds the
recursive groups, checks that each group of types is strictly positive
and decides whether each group of functions terminates or, when it
returns a stream, is productive. It checks the
[binding scopes](README.md#binding-scopes) first. A unit goes on
to the checker only once the filter accepts it. The list
[groups.files](groups.files) names its files: `lyren/syntax/arena.lyr`,
`tree.lyr`, `words.lyr`, `print.lyr`, `arena.lyr`, `allowance.lyr`, `nodes.lyr`,
`spellings.lyr`, `scope.lyr` and `report.lyr`, which give it the checker's declaration
table, scope rules, limits and verdicts without any type, then these
files, [recursion.lyr](recursion.lyr) for the order of the passes and
[grouping.lyr](grouping.lyr) for the entry of the filter. The walk tells
`note_use`, `note_binder` and `note_label` of each name that it meets. They do
nothing here, and [occurrences.lyr](../lsp/occurrences.lyr) of the editor, whose
unit has it in place of `grouping.lyr`, keeps what the names stand for. The checker's
effect sets, moved states and default resolutions stay in its own files,
so this unit does not carry them. Joined, it takes 254,000 bytes and
49,900 tokens of the 425,982 that the wide compiler reads.

1. [groups.lyr](groups.lyr) holds the filter's arena and reads what each
   declaration is: a sum, which declares its constructors as names of
   the unit, a record, a nominal type, a transparent alias of a type, a
   function or another value. [denoted.lyr](denoted.lyr) tells a type from a value, so
   `u32 base` and `meters 3` are values and `option meters` is a type.
2. [references.lyr](references.lyr) records which declarations each one
   names in its signature and value. Clause inputs, arm patterns, local
   bindings and record fields shadow declarations, since a local wins
   over a declaration, and a constructor stands for its sum. A label
   names a field: `left` in `node (left : tree, right : tree)` refers to
   no declaration, and in the pattern `node (left := l, right := r)` only
   `l` and `r` are bound, so a function may share a label's name. The labels of a
   product in any other type name nothing either, as in `option (left : tree, n : u32)`,
   and behind its component the label is what the name means. The name of an effect
   after a result, as `log` in `u32 -> u32 / log`, is no
   reference either, so a function may be called `log`, while `failure` in
   `/ fail failure` is one, and so is the name of a declared row. In `x / log y`
   the slash divides. The
   region `r` of `ref {r} t` and `state r` is no reference. The walk
   detaches such a name from the unit, so no later pass finds a
   declaration under it. [misnamed.lyr](misnamed.lyr) rejects the head of a pattern that
   nothing gives, as `cons` in `cons (x, later)` without its import, which would
   else be one more input. The same walk reads the interface of each public
   binding, whose [binding scopes](README.md#binding-scopes) recursion.lyr
   checks before any group.
3. [components.lyr](components.lyr) finds the strongly connected
   components of these references with Tarjan's search, which keeps its
   own stack, since a unit can have more declarations than calls
   [can nest](../.x/spec/s0/nested-calls.md). A component is a
   recursive group when a member names a member, itself included. It
   also closes a group's size-change graphs under composition.
4. [positivity.lyr](positivity.lyr) checks each group that holds a sum, a
   record or a nominal type.
5. [termination.lyr](termination.lyr) reads the calls of each group of
   functions as size-change graphs, has them closed and decides from
   their loops.
6. [facts.lyr](facts.lyr) walks the arms of a match and keeps what the path to a
   call proves of the numbers that a function takes, [counted.lyr](counted.lyr)
   reads `slice.len xs`, `str.len s` and `len xs` there, and
   [steps.lyr](steps.lyr) decides which arguments bring one closer to a bound.
7. [stable.lyr](stable.lyr) follows what may write behind an exclusive loan, so that a
   part or a length there [counts only while it stays](#behind-an-exclusive-loan).

The walk over the names also checks the phases of
[values at build time](stages.md) with [phases.lyr](phases.lyr), where a
violation is `rejected stage`.

Request `G` prints `accepted` followed by each decided group, as in
`accepted inductive nat total even,odd` or `accepted coinductive stream
productive ones`, and ` comptime` at the end for a unit with a `comptime`
expression or input, or the verdict with its detail and source offset. Request `W`,
which `lyr` sends, writes ` unknown` behind the offset of a name that nothing has. With
the source of TYP.REC.003 in
[fields.lyr](../.x/tests/types/recursion/fields.lyr) saved as negative.lyr:

```text
$ printf I | cat - negative.lyr | parse > negative.image
$ printf G | cat - negative.image | groups
rejected positivity@142
```

Each field of a sum's constructors, each stated field type of a record
and a nominal type's representation may name the group only strictly
positively.

- **Direct and product.** A member, a member applied to arguments free
  of the group as `tree a`, and a product of positive parts are
  positive, a labeled part, as `left : tree`, by its type. A member
  applied to the group itself, as `tree (tree a)`, is not.
- **Functions.** The domain of a function type must be free of the
  group, so `tree -> nat` and `(tree -> nat) -> nat` are rejected: two
  negations repair nothing. The codomain is checked in turn, and so is
  what a failure after it carries, since both leave the call: in a `knot`,
  `u32 -> u32 / fail (knot -> u32)` is rejected as
  `u32 -> result u32 (knot -> u32)` is. The arguments of any other effect
  are opaque.
- **Aliases.** A transparent alias that names the group belongs to it,
  and its body is checked where it occurs. An arrow, a product of types,
  a type's name and a type parameter written with its sort are types, and
  a labeled part is one by its type, so `(tree, tree)`,
  `| (a : type) -> (a, a)` and `| (a : type) -> (first : a, second : a)`
  are aliases. A bare parameter may be a value, so `| x -> (x, tree)`
  stays a function. An alias of a constructor, as `let maybe := option` or
  `let parsed := result u32`, stands for it, so `maybe tree` holds what
  `option tree` does.
- **Summaries.** A type applied to an argument that names the group
  must keep that parameter strictly positive. The filter checks the
  parameter at the type's own declaration: `list a` with `cons (a, list
  a)` keeps it, while `test a` with `check (a -> bool)` and an alias
  family `| a -> (a -> bool)` do not. The prelude's `option`,
  `result`, `array`, `box`, `vec`, `future` and `lazy` keep theirs, as
  [chapter 08](../.x/spec/08-recursion.md#inductive-declarations) lists,
  so `node (array tree 2)` is a field of `tree` and `array (tree -> u8) 2`
  is none. `ref`, `mut`, `cell`, a declaration that is no
  sum or alias family, such as a function, and any parameter of the
  type being declared, such as `f` in `| (f : type -> type) -> ...`,
  have no summary, so the group may not occur inside them: covariance
  alone is not strict positivity. Nor may it be an argument past the
  type's parameters. Each summary needs a byte, so only the first four
  parameters have one, and a family over a value, as
  `| a (n : nat) -> ( | tag a )`, has none yet. The group at a later
  parameter is unsupported `recursion` and at any parameter of such a
  family unsupported `type`, never rejected for a bound of the filter.
- **Coinduction.** A group that occurs under `lazy` is coinductive,
  since its values may go on forever, and every other group of types is
  inductive. A summary also records whether its type holds the
  parameter under `lazy`, so a group at such a parameter is coinductive
  too, as `tree` in `wrap tree` with `wrap := | a -> ( | w (lazy a) )`,
  and the fact passes on to a summary that holds the parameter in
  `wrap`. A function over such a tree that asks to be total is
  rejected, since its decompositions shrink nothing.
- **Results.** A constructor may state its result, as an indexed family
  does in `nil : ilist a 0` and `cons (a, ilist a n) : ilist a (succ n)`.
  The result's arguments may refine the family's indices, yet an index
  that names the group, as `shape (shape a)`, hides another occurrence of
  it and is rejected. The arguments are references of the sum, so an
  index alone can make a family recursive.
- **Code.** A group may hold a function or a value beside its types, as
  a record whose initializer calls a function that names the record.
  Chapter 08 checks types for positivity and code for termination, and
  the filter decides no group that needs both: it is unsupported
  `recursion` at its first function or value, never accepted.

A rejection carries the offset of the offending occurrence. An
initializer that states its type, as `next := (none : option link)`,
gives the field that type, which is checked like a stated field type.
A field typed only by any other initializer could hide the group, as
`next := | (l : link) -> 0` does, so any occurrence in that initializer
offends.

Chapter 08 also requires a stated result to be the family that declares
the constructor. While it reads each sum's references, in any group or
none, the filter rejects for `type` a result whose head is not that
family, as `leaf : nat` in a `tree` or a constructor of `a` that states
`b`. A result in parentheses is read inside them. The result must also
keep the family's parameters, the type parameters that its clause binds:
in `| a -> ( ... )` its first argument must be `a`, so `tree u32`, a bare
`tree` and `two b a` for `| a b -> ( ... )` are rejected for `type` at
the first argument that differs, or at the result that lacks one. The
arguments after the parameters are indices, which may refine the result,
as `vect a (succ n)` does. A family split into one clause per index, as
D04 allows in
`| a 0 -> ( | nil ) | a (succ n) -> ( | cons (a, ilist a n) )`, is no
function, yet the filter does not read its constructors or their
positivity: a clause list any of whose clauses yields a sum is
unsupported `type`, so neither a function's checks nor a false
acceptance apply. That clause may follow one that yields another type,
as `| 0 -> u32 | (succ n) -> ( | mk (bad n -> u32) )` does.

A group of functions is total when the filter certifies it, and
otherwise it retains `diverge`: such a definition may run, yet it never
reduces during conversion. A member whose written signature names no
`diverge` on the arrow its clause saturates asks to be total, and a
group that cannot be certified rejects it for `termination` at the call
that starts a failing loop or at the escaping use.

### Without a signature

A clause that writes the type of each input and of its result says as much as a
signature, so it may call itself, alone or in a circle:

```lyren full
let env.core.(
  array.(array),
  mem.(ref),
  num.(nat, u32),
)

let sum :=
  | {n @ 0 : nat} (xs : ref (array u32 n)) (stop i total : u32) {h @ 0 : stop ≤ n}
    : u32 -> match i with
      | k when k < stop -> sum xs stop (k + 1) (total + xs[k])
      | _               -> total
```

[annotated.lyr](annotated.lyr) also recognises guarded clauses with one input
of the same named type and written results, where the clauses omit their rows.
The group filter uses the input types for the same descent checks as a signature.
A coinductive result asks for [productivity](../.x/tests/types/recursion/guards.lyr)
whether the signature or the clause supplies it.
A loop without a proof of descent is rejected for `termination` unless the clause
writes `/ diverge`. Limits of the descent check still give `unsupported` or `limit`.

For a recursive call [interfaces.lyr](interfaces.lyr) starts with the written row
or the empty row. Once the numerals have their types it compares the inferred row
with the one the recursive calls used. If they differ, [callees.lyr](callees.lyr)
checks the unit again with the new row, including earlier callers in the group.
A verdict from a reading that changed a row is provisional too. A later
`attempt` may otherwise see `never` where the next reading finds a failure.
Inside the cycle an attempt can use its expected error type to finish the
clause while its recursive call still has an empty row. The checker verifies
that assumption on a fresh reading. Without an expected error type that
dependency is unsupported `recursion`. See the
[handler cases](../.x/tests/evaluation/programs/functions.lyr), the
[program cases](../.x/tests/evaluation/programs/claims.lyr) and
[recursive effect dependencies](../.x/spec/28-computation.md).

Masks, host requests, operations without parameters and failure payloads at fixed
type addresses survive a reading. An inferred row needing other type records,
local regions or effect variables is unsupported `recursion`. So are inputs that
hold functions and results that keep loans, arenas or functions.

Any other function without a signature is unsupported `recursion` in the checker, at its
name. The filter says whether its group is total or diverges.

### Sizes and guards

- **Sizes.** An input has its own size. Decomposing it with a
  constructor of an inductive sum gives payloads that are strictly
  smaller, in a match arm, a clause's input pattern and a local `let`
  alike, as `n` in `| (succ n) -> drain n` and `m` in `let succ m := n`.
  A name that binds the whole subject, input or value, as a `let` of a
  sized name does, keeps the size. A rebuilt value, a call's result and
  anything else relate to no input. A payload of a coinductive sum is no
  smaller, since its value may go on forever. A part that a pattern names with a type
  `mut t` is smaller [until something may write there](#behind-an-exclusive-loan). Arms, inputs and local
  bindings bind their names with one rule, in which a name with a
  written type, as `(cons : t)`, is bound even when a constructor is
  spelled the same. A product built in place, as a match subject or the
  value of a `let`, relates to no input as a whole, yet each part of a
  product pattern takes the size of the product's part in its position:
  in `match (m, n) with | (succ p, q) -> f p q`, `p` is smaller than
  `m`, and `let (p, q) := (m, n)` gives `p` the size of `m`.
- **Numbers.** An argument that brings an input of an integer type closer to a
  bound shrinks it too, by the table of
  [chapter 08](../.x/spec/08-recursion.md#recursion-on-numbers). The type comes
  from the written signature or the clause, also through an alias. The facts come from clauses
  and arms that took or refused a numeral, `true` or `false`, from a guard that
  holds or fails and from the left side of `∧` and `∨`. They compare an input with a
  numeral in decimal digits, which may stand under its type as in `u32 1`, or with
  another input. A number above another input is above
  0 only in a type without a sign. A local keeps the size of a
  step that it names, as `m` in `let m := n - 1;`. A step up to a bound and one
  down are two relations, and a call of each in a row relates nothing, so a loop
  that goes up and down is not certified.
- **Binary search.** For two inputs of the same unsigned word type, a strict
  `lo < hi` proves that `let mid := lo + div (hi - lo) 2;` gives
  `lo ≤ mid < hi`. The difference fits and the quotient is strictly below it.
  A local keeps both endpoints. Passing `mid` decreases the upper endpoint.
  Passing `mid + 1` increases the lower endpoint without wrapping, since
  the result is at most `hi`. The word maximum bounds that increase even
  when other calls change `hi`. The ordinary graphs therefore cover both
  branches of [RUN.PROG.207](../.x/tests/evaluation/programs/lengths.lyr).
  Passing `mid` as the new lower endpoint can repeat a singleton interval
  (RUN.PROG.208). This check requires the prelude's `div` and the exact
  pair of inputs in the guard. General measures still need the prover.
- **Bounds that are inputs.** `i + 1` with `i < n` counts if the group has one
  function and each of its calls passes `n` on in its place. So does `i + 1` with
  `i < slice.len xs` or `i < str.len xs` for an input `xs` of the type `str`, `bytes`,
  `slice t` or a `ref` to one, and with `i < vec.len xs` for a `ref (vec t)`. The
  loan may name its region, as in `ref {r} (vec t)`. A
  field behind a loan counts too, as in `i < vec.len p.xs`, and behind `mut` a length
  is a bound [while nothing may change it](#behind-an-exclusive-loan). Where another call changes
  `n`, or two functions share the loop, the group is unsupported `recursion` and not
  rejected, and so is one with a numeral that is below 0, needs more than 32 bits
  or has another spelling than decimal digits, as `0xff`.
- **Graphs.** Each call of a member records how the callee's first eight
  inputs relate to the caller's: smaller, closer to a bound above, equal or unknown. The graphs
  are closed under composition, and every idempotent graph of a member
  back to itself must shrink one input on its diagonal. A call that
  swaps two inputs, as `f n m` in `| (succ m) (n : nat) -> f n m`,
  shrinks neither on its own, yet two such calls in a row shrink both.
  A loop may still shrink a later input of a wider member, which no
  graph shows, so a group that fails is unsupported `recursion`, not
  rejected, when a call passes such an input anything but its own size.
  A call that passes every later input unchanged is rejected as at any width.
- **Composition.** Each row of a graph names at most one caller input.
  The argument has one source of size, if any. Settling a bound can
  relabel or erase that relation. To compose two calls, follow a row of
  the second back to its input in the middle, then follow that row of
  the first. Every other path has an unknown step. The result therefore
  has at most one relation per row too. [The filter](components.lyr)
  reads at most two rows per output row and still charges one step per
  entry, including every unknown. If a future argument can give several
  relations, the composition must consider every path again.
- **Escapes.** A member used other than in a full call, as an argument
  or by partial application, may be called from anywhere, so its group
  is not certified. Application takes one argument after another, so
  `(f m) n` is the full call `f m n` and `((f m) n) k` the full call
  `f m n k`, while `f m` alone, as the argument of `apply (f m) n`,
  escapes. The arguments of every level are read, the innermost first,
  and parentheses that hold a call or its callee alone, as in
  `((f m)) n` and `(f) m n`, change nothing. A pipeline passes its left
  value last, so `n |> add p` is the full call `add p n`, and `m |> f`
  alone, for an `f` of two inputs, escapes.
- **Values.** A value in a group runs before the program and cannot
  retain `diverge`, so its group must be certified, values alone such as
  `let count : u32 := count` included.

### Behind an exclusive loan

An input of type `mut t` and each name that a pattern gives a part of it stand for a
place, as [chapter 08](../.x/spec/08-recursion.md#stable-projections) asks. A place has a
size as any other value until something may write there:

```lyren full
let env.core.(
  effect.(state),
  mem.(mut),
  num.(u32),
)

let double : mut list -> u32 / state :=
  | nil -> 0
  | cons ((x : mut u32), (rest : mut list)) -> (
    x := x * 2;
    1 + double rest
  )
```

- **What a write reaches.** The place, all above it and all below it. The names of one
  pattern are disjoint, so the write to `x` leaves `rest` alone. Names of two patterns on
  one place may show the same thing, and a write through either reaches the other.
- **What counts as a write.** The filter has no types, so each use of a name does, apart
  from the subject of a match, the value of a `let`, which gives the place another name,
  the base of an index, the argument of a length and an argument of a recursive call.
  A guard only reads, which the checker makes sure of.
- **Recursive calls.** The call compares the sizes behind its other arguments, since
  those may write, and then counts as a write to each place that it took. So `f rest`
  a second time has no evidence.
- **Lengths.** `xs[i] := e` takes the size of `xs` and keeps its length. Any other write
  takes both.
- **Paths.** Each arm of a match starts from what held before it. Behind the match only
  what every arm kept still holds.
- **Clause values.** One may run later or twice. In it no place from outside has a size,
  and a use there is a write.
- **Gaps.** `p.n := e` counts as a write to all of `p`, and so does a read of `rest` by a
  function that takes a `ref`. A match on a product, as `match (xs, n) with`, uses `xs`.
  The filter follows 32 places at once and gives no size behind one more.

A group whose functions all have a written result that is a sum of a
coinductive group, as `stream` or `stream a`, and whose values all have
such a written type, need not end: each observation must yield a
constructor, which chapter 08 calls productive and which the filter
checks instead of termination, as D56 asks. A function that asks to be
total, or any value, is rejected for `productivity`.

- **The place returned.** A clause body is the place its function
  returns, and a value's initializer is its place. The place runs
  through a group, the end of a sequence and every arm of a match. A
  constructor of a coinductive sum there, or the name of a coinductive
  record or plain nominal type, which constructs it, delays each argument
  in a field typed `lazy t`, labeled or not, until the next observation:
  a nominal type's fields are the parts of its representation, and one
  with constructor clauses of its own has none here. Such an argument is
  in the place again, so `cons (1, cons (2, f ()))` delays both. A
  strict field's argument is built with its constructor, in the
  place that the constructor has: `wrap (cons (1, ones ()))` and
  `cons (1, wrap (ones ()))` delay the call, while in `wrap (ones ())` it
  is an unguarded edge. A labeled argument, as `tail := ones ()`, fills
  the field of its label, wherever defaults leave gaps before it, and
  its value takes that field's place. A value whose written type is a
  sum, a record or a nominal type of the unit is no alias, so
  `let ones : stream := stream (head := 1, tail := ones)` constructs
  the record.
- **Guards.** A call of a member, or a name of a value member, that
  stands in a delayed place is guarded and records no graph, so `let
  ones : stream := cons (1, ones)` is productive. One that stands
  anywhere else in the place returned, as in `first () := second ()`, is
  an unguarded edge.
- **Consumers.** Any other use consumes what the member yields: one in a
  `let`, a match subject or the argument of any other function, even one
  with a `lazy` input or a local that shares a constructor's name, or of
  a constructor of another type, as `some (ones ())`. The code around it may force the lazy fields that
  guard the member's own calls before the next observation, as
  `tail_of (ones ())` does, and every member of the group is reachable
  from that member, so no guard of the group would hold. Such a use
  fails the group like an escape. The stream of another group, which is
  productive on its own, may be consumed.
- **No loop.** The unguarded edges may form no loop at all, even one
  that shrinks an input, since chapter 08 admits a group only when
  deleting its guarded edges leaves no cycle. An escaping member fails
  the group as before.
- **Gaps.** A `let` inside a lazy field, as
  `cons (1, (let r := ones (); r))`, is still rejected for
  `productivity`: the filter does not follow where `r` goes, and code
  that forced it, as `tail_of r` would, could run before the next
  observation.

As for termination, only the group's own calls are decided. A call of a
function that may diverge before the constructor, as `cons (spin 1,
ones ())`, is an effect, which the checker requires the signature to
name.

The filter records each target once per referring declaration. The
[reference table](groups.lyr) has one slot for each of the 65,520 possible
tree nodes. A slot holds the target declaration index in two bytes. Both
ends of a list, the search position and the reference count take full words.

Each group of functions has 512 graphs and 65,536 steps of their closure,
each meeting of two graphs, entry and comparison in insertion order taking
one. The [index](components.lyr)
uses the first 4,096 bytes of the search frames once the component search
ends. A slot belongs to one group root and holds a graph number. Only the
caller and callee determine where probing starts, since settling bounds
can change the entries. A match needs both endpoints and all 16 entries.
Probing finds identical graphs in insertion order, so the first call
keeps its source position. A hit on graph number `i` costs `i + 1`
comparisons, counting from zero. A miss costs the number of graphs
already present. Collisions leave these costs unchanged.

The graph lists by caller and by callee take 12 KiB of the 16 KiB
before the component stack, where the references used to be.
Each declaration belongs to just one group. Before processing graph
`x`, append it to both lists so a self-call can meet itself. Merge the
list starting at its callee and the one ending at its caller in graph
order. A graph `y` on both lists gives `x` then `y` first and `y` then
`x` second. This preserves the order of discovery and the first
diagnostic. Enumerating candidates takes one append per list per graph
and one visit per ordered composition. Each graph still pays for all
`x + 1` meetings at once, including pairs it skips. All limits during
closure point at the same group root.

The [group arena](groups.lyr) ends with 131,040 bytes for references.
The editor stores [occurrences](../lsp/occurrences.lyr) after the table.
The search visits each declaration and follows each reference once.
[Suite 43](../../tests/compiler/recursion/README.md) checks that after
8,192 references to leaves the next edge still forms a recursive group.
A chain of 24
member aliases unfolded one inside another ends with `limit depth`,
while 23 are accepted. A summary that needs another's takes a level of
depth of its own, so 15 types whose summaries each need the next one's
are accepted and a 16th ends with `limit depth`. Before it did, a chain
of 22 overflowed the native frames and stopped without a verdict. A ring
of 10 functions, each calling the next on the same input, retains
`diverge` after 0.18 s, and a ring of 14 total ones ends with `limit calls`
after 0.19 s. No one call is to blame for a group that spends its steps or
fills its graphs, so the limit points at the group's root. Where no
member asks to be total, nothing depends on the closure. Such a group
keeps `diverge` once it exceeds a limit, as if a loop had been found that
shrinks no input, and a parser or an engine of many functions that call
one another on is accepted.
