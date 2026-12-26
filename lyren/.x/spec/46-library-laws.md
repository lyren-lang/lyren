# Standard library evidence and derived operations

[Contents](README.md) · [Inventory](20-std-crosswalk.md) · [Services](19-services.md)

## Evidence for every export

The full dialect requires a checked contract for every public operation
under env.core, env.alloc and env.std, including generated overloads,
derived operations and unsafe entries. Apply the same rule to public
constants, constructors and protocol implementations. A re-export refers
to its origin and its evidence. An adapter that changes a precondition,
effect, representation or ordering needs its own refinement proof.

For each implementation publish the following through its existing
interface. The names below describe obligations, not new source syntax.

| Obligation | What must be checked |
| --- | --- |
| Meaning | For all admitted inputs and environments, every result and failure satisfies the declared relation. Prove coverage and termination or specify divergence or productivity. |
| Resources | Refine the input ownership ledger to the output ledger on each exit, including failure, suspension and cancellation. Account for outstanding loans, initialization, drop order and allocation failure. |
| Effects | Project the implementation trace to allowed observations. Preserve order, multiplicity, short circuiting and error values. State what the environment may do. |
| Cost | Prove promised bounds in the [cost model](31-cost.md), including scratch space. Account for callbacks separately. Prove any advertised absence of allocation or dynamic dispatch. |
| Laws | Quantify over the exact operations and relations selected. Prove every law used by callers, optimizations or further derivations. |

Use ordinary dependent functions and paths. Generalize over an abstract
implementation and its hypotheses to prove a derivation once. Instantiate
that proof at each selected dictionary. Check evidence with the kernel
before erasure. A specialized body must preserve the proved observations.
An external primitive has a named assumption, target and scope. Publish
its transitive use in all dependent claims. A wrapper may prove a theorem
conditional on that contract. A syscall returning the requested bytes,
eventual scheduling and successful allocation are never implicit axioms.

Cache the statement, body, selected methods, normalized hypotheses,
assumptions, kernel profile and dependency fingerprints together. Recheck
on any semantic change. Show each claim as pending, checked with its
assumption set, or rejected. An unavailable checker leaves it pending.
A stable profile may publish only checked claims within its declared
trust boundary. A pre-alpha run, a finite model and a written argument
are separate evidence. No existing inventory row gains proof status
from this policy. No new runtime proof object or implicit heap is needed.

## Selecting operators and helpers

Use [implicit bindings](18-interfaces.md#implicit-bindings) and the
[ordinary selection algorithm](42-inference.md). Built-in infix syntax
and its parenthesized operator share the standard operation's identity.
The named path must be in scope when spelled as a name. Resolving an
operator never searches all imported modules for a method. A local value
called add cannot change the meaning of +.

For the following families, fix the protocol and input heads before
projecting the associated result, effects, usage and laws. Each row
describes the smallest sufficient evidence. Type letters are schematic.

| Origin | Required evidence | Available operations |
| --- | --- | --- |
| env.std.ops | One checked binary method on A and B with unique output C and row E | The corresponding operator, named function, higher-order form and its ordinary partial applications |
| env.std.cmp | A shared comparison consistent with the selected equivalence, with totality, transitivity, antisymmetry modulo that equivalence and reflexivity | cmp, min, max, clamp and total comparisons |
| env.std.slice | That order with a terminating, pure, non-retaining comparator | sort, is_sorted, binary_search on a sorted slice |
| env.std.iter | A checked step and its disposal contract | from, map, filter, take, fold, any, all, find, enumerate, zip |
| env.std.iter | Traversal plus a specific sink and its resource contract | collect_as, fill_into subject to capacity and sink support |
| env.std.algebra | A closed combination, a two-sided identity and associativity | gather and grouping preserving element order |

Each operator has its own key. For example add, sub, mul and bitxor
have spellings +, -, * and ^. Distinct heads can give a different
answer type, as for a point minus a point giving a displacement.
Two add implementations on the same heads cannot be distinguished
by result alone. Commutation, reassociation, a reverse direction or
an assignment method requires separate evidence. A consuming method
cannot stand in for a borrowing method. No implicit copy, integer
widening or conversion through an unrelated type is permitted.

```lyren
let env.std.iter.(exact, fold)

let parity : exact u8 3 -> u8 :=
  | xs -> xs |> fold 0 (_^_)
```

The iterator fixes the next element to u8. The expected accumulator
and the homogeneous XOR signature determine the zero and the first
operand. Solve the entire stage before defaulting literals. A blocked
dictionary waits for those constraints. A selected prefix never changes
implementation at a later use. A sequential fold needs no associativity.
For a checked addition retain overflow effects on every step unless
the bound is proved. For an empty fold return the seed without calling
the operation. This follows by eliminating the step once, then applying
the same argument to the remaining sequence after each emission.

### Ordering

min and max consume two values, compare through shared loans once
and return the first minimum or last maximum. End loans before moving
the winner and discharge the other exactly once. The three outcomes
less, equal and greater select respectively (left, right), (left, right)
and (right, left) for the two independent operations. Thus each result
is an original input and bounded by both inputs on the indicated side.
This also defines the explicit comparator versions smaller and larger.

clamp takes two bounds in either order, then the value. Compare bounds,
borrow the lower and upper, and select the lower below range, the upper
above range and the original value otherwise. The three cases plus
transitivity prove containment and identity inside the interval, even
for reversed or equal bounds. Never duplicate a bound to compute both
extrema. Drop unselected inputs in ordinary cleanup order. Numeric
[clamp](43-operations.md) agrees on the common domain.

A partial comparison alone yields no total methods. In particular, IEEE
numerical comparison cannot authorize a total sort. Supply an explicit
proved total ordering or a refined domain. Keep the explicit comparator
API for alternate orders. Passing an unproved function grants no law.

For a mutable slice, sort is a stable permutation under the selected
order. Require exclusive access, no implicit allocation and no lost
owner. A reference implementation inserts each next element after the
equal prefix by rotating its range. Initially the empty prefix is sorted.
A rotation is a permutation. The cut partitions the old prefix into
elements at most the key and those greater, preserving their internal
order. Thus the extended prefix is sorted and stable by induction.
This construction takes constant auxiliary element storage and at most
n(n-1)/2 comparisons. Charge comparison cost separately. is_sorted
checks adjacent pairs, with transitivity covering more distant pairs.
binary_search returns the first equal index or the insertion point,
maintaining a half-open interval with all earlier keys strictly smaller
and all later keys at least the query. Each midpoint shrinks the interval.
Use an overflow-safe midpoint and require sortedness evidence for the
search guarantee. No unchecked memory access follows from user evidence.

## Pairs

[Implementation](../../std/next/function.lyr) · [Examples](../../../tests/next/function_pairs.lyr)
· [Core proofs](../tests/evidence/functions/utilities.lyr)
· [Pending checks](../tests/library/derived.lyr)

| env.std.function | Inputs in order | Result |
| --- | --- | --- |
| map_first | A -> C / E, (A, B) | (C, B) / E |
| map_second | B -> D / F, (A, B) | (A, D) / F |
| bimap | A -> C / E, B -> D / F, (A, B) | (C, D) / union E F |
| swap | (A, B) | (B, A) |

For any pair eliminate its sole constructor to obtain x and y. Reduction
gives (f x, y), (x, g y), (f x, g y) and (y, x) respectively. Every
input occurs exactly once, so no copy constraint is needed. Reducing
swap twice gives (x, y). Substituting same for both callbacks gives
(x, y). Applying map_first f then map_second g gives (f x, g y) in
the same callback order as bimap. These are pointwise derivations for
total pure functions. No equality of function bodies is assumed.

For effects, evaluate f before g. If f fails, release untouched y and
do not start g. If g fails, release the completed first component.
Account for cleanup and callback effects. No helper requests storage
or loops. Each supplied callback runs once on success. Swapping effectful
callbacks requires independent evidence about their observed order.

The explicit dependent translation checks double swap, map composition
and identity for pure functions over type 0. Its negative control asks
whether a single swap preserves an arbitrary homogeneous pair. It does
not check module elaboration, effectful callbacks or generated code.
The imported equations in LIB.DERIVE remain pending until the checker
can follow the actual module definitions.

## Function proof coverage

The [utility cases](../tests/evidence/functions/utilities.lyr) are
explicit terms. Recheck each against the dependent checker.

| Case | Checked statement or control |
| --- | --- |
| PRF.UTIL.001 | swap twice returns the original pair |
| PRF.UTIL.002 | bimap agrees with successive component maps and preserves identity |
| PRF.UTIL.003 | A claimed identity after one swap fails at refl |
| PRF.UTIL.004 | compose has same as both units, associates and preserves a constant outer function |
| PRF.UTIL.005 | flip is involutive and curry and uncurry cancel pointwise |
| PRF.UTIL.006 | on projects both operands and preserves the operation at identity |
| PRF.UTIL.007 | A pure trace model of tap records the observation and returns the input |
| PRF.UTIL.008 | Both projections associate |
| PRF.UTIL.009 | Two pure mapping steps fuse in input order |
| PRF.UTIL.010 | First and last cannot be equated for arbitrary inputs |

The trace model imposes no runtime representation for a trace. Proving
that the concrete tap issues exactly one borrow and releases it on all
exits requires the effect and ownership semantics as well.

## Fold consumers

Assume a source that visits each owned input once in order and returns the
final accumulator. On normal completion, reduce_with on n items invokes join
exactly max(0, n - 1) times. The accumulator after an empty prefix is none.
The first input establishes some x. Each subsequent input y replaces some x
by some (join x y). Induction on the prefix gives left association even
for subtraction. Preserve the effect order and the source's cleanup on exit.

For mapping f step, substitute f x for the input of step. Substitution twice
gives g (f x). For filtering p step, borrow x for p once. End that borrow
before passing x to step or dropping x and keeping the accumulator. Neither
adapter needs storage proportional to input length. Preserve moves, drops
and observable effects in any fusion.

For a total preorder, ordered compares once and exchanges only a descending
pair. Its projections select the first minimum and last maximum. Applying
each selector to the prefix result and the next item preserves this
invariant, proving the tie rule of min_by and max_by. Equivalent keys alone
give no path between payloads.

The optional lift has none as both units. In any triple containing none,
both associations delete the absent operands and keep the remaining order.
For three present operands the obligation is precisely associativity of
the supplied operation. The first and last projections satisfy it by
reduction. An arbitrary supplied function still needs evidence before
regrouping. The checked terms above cover pure models. Connecting them
to the executable modules remains a separate refinement obligation.

## Items in place

These operations of `env.std.vector` change the items of a vector and never ask for
storage. `xs` is the row of items, `xs ++ ys` one row behind the other, o an order and f a
test. The items that `retain` leaves out are dropped, and every other one is still there
once.

```text
reverse (reverse xs) = xs
rotate (len xs) (xs ++ ys) = ys ++ xs
retain f (xs ++ ys) = retain f xs ++ retain f ys
retain f (retain f xs) = retain f xs
sort o xs = a permutation of xs in the order o, items that are equal in it as before
sort o (sort o xs) = sort o xs
sort_unstable o xs = a permutation of xs in the order o
search o x (sort o xs) = found i, the least i of an item that is equal to x
search o x (sort o xs) = gap i, if none is equal and x would keep the order at i
```

A place that the vector does not have changes nothing. An order that contradicts itself
gives some permutation, and the call still ends.

A [program](../../../tests/next/vectors/laws.lyr) runs these laws on each length up to 40.
None of them has a proof yet.

## Maps in place

`env.std.hash_map` changes a map m in place. `get k m` is the value under the key k, j is a
key that is not the same as k, and f is a test of a key and its value. Two maps are equal
here if they have the same keys with the same values, in whatever order.

```text
get k (insert k v m) = some v
get j (insert k v m) = get j m
insert k w (insert k v m) = insert k w m
get k (remove k m) = none
get j (remove k m) = get j m
remove k (insert k v m) = m, if m has no k
get k (retain f m) = get k m, if f passes k with its value, and none otherwise
reserve n m = m
size m = the number of keys that lead to a value
look visits each key of m once
```

They hold if the test for equal keys is an equivalence and equal keys have one hash.
Without that a key may stand in the map twice, and each call still ends. The order of
`look` is that of the first insert of each key, but `remove` puts the last key in the place
of the one that goes. `env.std.hash_set` has the same laws without values.

A [program](../../../tests/next/hash_maps/laws.lyr) runs these laws on maps of up to 30
keys, also where all keys have one hash. None of them has a proof yet.

## The first in place

`env.std.heap` changes a heap h in place. `items h` is its row of items, o the order and
`sort` that of [items in place](#items-in-place). `drain h` is the row of what `pop o h`
gives until it gives none, x is an item and f a function of one. Two rows are equal here if
o finds none before the other at any place.

```text
drain (of_vector o xs) = sort o xs
drain (push o x h) = sort o (items h ++ [x])
first h = the first of drain h, or none
push_pop o x h = the item that pop o gives behind push o x h, and the same heap is left
drain (update o f h) = sort o (items h with f applied to the item of first h)
size h = the number of items of drain h
look visits each item of h once
```

They hold for an order in which any two items have a place and which does not contradict
itself. With any other one each call still ends, and `drain` gives each item once.

A [program](../../../tests/next/heaps/laws.lyr) runs these laws on heaps of up to 40 items,
with few and with many different ones. None of them has a proof yet.

## A row with two ends

`env.std.deque` changes a deque d in place. `items d` is its row of items from the first to
the last, as `look` visits them, `[]` the empty row, and ++ puts one row behind another. n,
i and j are numbers and x an item. A line with an arrow says what a change makes of
`items d`.

```text
push_back x d        items d -> items d ++ [x]
push_front x d       items d -> [x] ++ items d
pop_back d           xs ++ [x] -> xs, and gives x; [] stays, and gives none
pop_front d          [x] ++ xs -> xs, and gives x; [] stays, and gives none
rotate n d           xs ++ ys -> ys ++ xs, where n is the size of xs and ys is not empty
replace n x d        xs ++ [y] ++ ys -> xs ++ [x] ++ ys, and gives y, where n is the size of xs
swap i j d           the items behind the first i and the first j trade places
truncate n d         xs ++ ys -> xs, where n is the size of xs
clear d              items d -> []

size d = the number of items of d
at n d = the item behind the first n, or none
first d = at 0 d
last d = at (size d - 1) d, or none where size d = 0
```

Where a number reaches past the last item, `rotate`, `swap` and `truncate` change nothing,
and `replace` gives none and drops x. A refused push fails with `oom` and leaves `items d`.

A [program](../../../tests/next/deques/laws.lyr) runs these laws on rows of up to 20 items
from each of ten slots on, against [items in place](#items-in-place). None of them has a
proof yet.

## Texts in place

`env.std.text.builder` changes a text b in place. `view b` is the text so far, "" the empty
one, and + puts one text behind another. s is any text and c the number of a character.
`within` is the [cut of a text by bytes](../../std/next/text.md#characters).

```text
view (empty_in r) = ""
view (add s b) = view b + s
view (add_char c b) = view b + the character c
view (add_u64 n b) = view b + the digits of n
view (add_f64 x b) = view b + shown x
view (truncate n b) = the first part of within n (view b)
view (clear b) = ""
text b = view b
len b = the number of bytes of view b
last b = the last byte of view b, or none
ends s b = whether view b is t + s for some t
```

A builder whose provider refuses an `add` stays as it was. The numbers that have no
character stand for 65533.

A [program](../../../tests/next/text/builder/laws.lyr) runs these laws on twelve texts, on
all pairs of them and on every cut. The
[numbers](../../../tests/next/text/builder/numbers.lyr) have one of their own. None of the
laws has a proof yet.

## Numbers as short texts

`shown x` of `env.std.num.f64` is a text of an `f64`, and `parse` reads one.

```text
parse (shown x) = ok x, for every finite x
no text with fewer digits reads as x
of those with as many digits none is nearer to x
```

Two programs compare it with what Node writes, for
[chosen numbers](../../../tests/next/floats/shown.lyr) and for
[150,000 others](../../../tests/next/floats/shown_many.lyr).

## Sums and texts of data

`env.std.checksum.crc32` and `env.std.checksum.adler32` have the same names. x and y are
rows of bytes, and ++ puts one behind another.

```text
of x = add x start
add y (of x) = of (x ++ y)
```

In `env.std.encoding.base64` f is a form and x a row of bytes. `into` puts bytes behind
those of a vector, and `items` is what the vector has.

```text
items (into f xs (encode f x)) = items xs ++ x
encode f x = encode f y only if x = y
if into f xs s has no problem and puts x behind xs, then encode f x = s
```

In `env.std.encoding.csv` s is a separator and t a table, a list of rows of texts.

```text
rows s (encode s t) = t, if all rows of t have as many cells and at least one
fold_uneven s step b (encode s t) = what step makes of the cells of t, if no row is empty
```

In `env.std.encoding.json` v is a value whose numbers are finite, whose objects have no name
twice and which nests at most 128 levels deep. n is a number of blanks.

```text
parse (encode v) = v
parse (indented n v) = v
encode (parse (encode v)) = encode v
find "" v = some v
```

The programs of each module, listed at [checksums](../../std/next/checksum.md),
[Base64](../../std/next/encoding.md#base64), [tables](../../std/next/csv.md) and
[JSON](../../std/next/json.md), run these laws on their cases and compare the texts with
those that Python, Node or Go write. None of the laws has a proof yet.
