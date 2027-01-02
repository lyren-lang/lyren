# A model of dependent functions, pairs, booleans and based paths

The [checked model](../../../tests/dependent/library/kernel.lyr) uses the dependent
dialect of Lyren. Run these commands from the repository root after `./x boot`.

```sh
lyr check --dependent tests/dependent/library/kernel.lyr
lyr types --dependent tests/dependent/library/kernel.lyr
lyr check --dependent tests/dependent/library/wrong_argument.lyr
lyr check --dependent tests/dependent/library/wrong_projection.lyr
lyr check --dependent tests/dependent/library/wrong_path.lyr
```

The first command accepts. The second lists no admitted axioms. All three negative
examples must fail with E38.
See the [CLI replay](../../../tests/dependent/library/transcript.txt).

## Judgments

A context G is a small type of environments. A type A in G is a function
from G to `type 0`. The extension G.A consists of pairs (r, x) with r in G
and x in A(r). For a type B in G.A write Pi(A,B)(r) for the dependent
function type taking x in A(r) to B(r, x). Write S for Sigma(A,B). Its
elements at r are pairs (x, y) with x in A(r) and y in B(r, x). Type
equality uses conversion in the host language.

The judgment G ⊢ A has a derivation of type `derives G A`. To check a tree,
check its children at the indicated indices and compare its result indices
to the expected ones. Each row is one constructor.

| Rule | Premises | Conclusion | Interpretation |
| --- | --- | --- | --- |
| variable | A in G | G.A ⊢ A ∘ first | Return x from (r, x) |
| abstraction | G.A ⊢ B | G ⊢ Pi(A,B) | Map x to the body at (r, x) |
| application | G ⊢ Pi(A,B) | G.A ⊢ B | Apply the function at r to x |
| substitution | G ⊢ A, s maps H into G | H ⊢ A ∘ s | Evaluate in s(r) |
| bit | x is false or true | G ⊢ bool | Return x |
| cases | G ⊢ B(-, false), G ⊢ B(-, true) | G.bool ⊢ B | Select the method at the input |
| pairing | B in G.A | G.A.B ⊢ S ∘ first ∘ first | Map ((r, x), y) to (x, y) |
| first | G ⊢ S | G ⊢ A | Return x from the interpreted pair (x, y) |
| second | B in G.A | G.S ⊢ B ∘ unpack | Return y from (r, (x, y)) |

An argument d of type A determines the environment map taking r to
(r, meaning(d, r)). Thus `apply` derives ordinary dependent application
from the last-variable application rule and substitution. The environment
map determines the result type, even when the argument occurs in it.

For a pair z, `unpack` takes (r, (x, y)) to (r, x). Substitution of z into
the second rule therefore gives a derivation at B(r, meaning(fst z, r)).
Conversely, `pack` substitutes two derivations into the pairing rule.
The second must already be typed over the value of the first.

## Based paths

Fix a section x of A over G. The context P of
[based paths](../../.x/spec/12-kernel.md#path-induction)
contains triples (r, y, h), with y in A(r) and h a path from x(r) to y.
For a family B over P, its restriction to the base sends r to B(r, x(r), refl).
The two remaining constructors of `derives` use the same substitution rule as
pairs and functions.

| Rule | Premises | Conclusion | Interpretation |
| --- | --- | --- | --- |
| reflexivity | x in A over G | G ⊢ x = x | Return refl at x(r) |
| induction | G ⊢ B(-, x(-), refl) | P ⊢ B | Eliminate h with the method at r |

The equation `path_beta` computes induction on the interpreted reflexivity
proof for every B, including families that depend on h. For `symmetry` the
family asks for a path back from y to x(r). Its method is reflexivity.
A second example uses a constant Boolean family. The method reads false
from the environment while the starting point is true. Returning the point
would fail `at_base` and incorrectly accept `wrong_path.lyr`.

## Claims and boundary

By induction, `meaning` maps each derivation of G ⊢ A to a function taking
every r in G to an element of A(r). The corollary `no_empty` uses an actual
environment to refute a derivation of the impossible order 1 ≤ 0. The
equations `beta`, `reindex_twice`, `cases_false` and `cases_true` hold
by computation for arbitrary premises. One example applies the
identity to true in the environment false. Returning the environment
instead of the argument breaks the test.

The laws `first_beta` and `second_beta` recover both components of a
constructed pair. The law `pair_eta` reconstructs the value of any pair.
All three use reflexivity. A client pairs true with false in a family
selecting bool at true and the impossible order at false. Reading the
first component in place of the second fails the final equation.

This is a semantic model. Contexts, families and environment maps are
Lyren values. Only derivations are inductive syntax. The starting section is a
semantic input. The model uses host path induction for a fixed carrier at
each environment. It omits dimension and face rules, general composition,
Glue, higher sums, quantities, admitted constants and the universe hierarchy.
There is no translation from [kernel records](trusted.md) to these trees.
The result depends on the Lyren checker itself. An independent review and a
correspondence proof remain necessary for any claim about the implementation.
