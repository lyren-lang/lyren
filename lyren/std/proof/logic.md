# Propositional logic and choice

[Logical connectives](logic.lyr) combine propositions that may live in
different universes. Each result lives at the maximum of the input levels.
See [proofs about propositions](README.md#propositions) for the
representation by a type and a path between any two of its elements.

## Logical connectives

| Proposition | Evidence |
| --- | --- |
| `both p q` | A pair of proofs, one for each proposition |
| `implies p q` | A function from a proof of `p` to a proof of `q` |
| `either p q` | A proof of one side hidden by truncation |

The terms `left p q x` and `right p q y` introduce disjunction. If both
are available they give equal proofs. To derive a proposition `r`, give
`cases p q r` a function from each side to `r.carrier`. On a supplied
proof the corresponding function runs. A
[failed projection](../../../tests/dependent/library/choose_side.lyr)
shows why the second function must also produce the requested result.

The path `curry p q r` identifies implication from a conjunction with two
successive implications. The path `distribute p q r` distributes conjunction
over disjunction. Applying it pointwise proves that intersection distributes
over union in the [subset example](../../../tests/dependent/library/distribution.lyr).

## Mere existence and choice

[truncation.lyr](truncation.lyr) gives a proposition `exists a` at the level
of `a`. An element `x : a` gives `hide a x : (exists a).carrier`. The path
constructor identifies all such witnesses. For a proposition `p`, the
eliminator `into a p f` takes a hidden witness to a proof of `p.carrier`.
The law `into_hide` computes on `hide a x` by returning `f x`. A function
`a -> b` lifts by `map a b` to a function between the two truncations.
[Trying to return an arbitrary natural](../../../tests/dependent/library/extract.lyr)
fails at the path case because two naturals can differ.
In a [tree with a hidden subtree](../../../tests/dependent/library/hidden_tree.lyr)
the recursive field has type `(exists tree).carrier`. Reading back a closed witness
computes by `refl`. For a variable witness the proof uses `(exists tree).unique`.

[choice.lyr](choice.lyr) states `set_choice u v` for a family of sets at
level `v` indexed by a set at level `u`. Given mere existence in each
fiber, the hypothesis yields mere existence of a choice function.
If each fiber is a proposition, `unique_choice` constructs the function
without this hypothesis.

For finitely many inputs, [finite.lyr](finite.lyr) proves choice by
induction on their number. `indices 0` is empty. `zero n` and
`successor n` give the first and remaining positions of `indices (n + 1)`.
Use `cases head n tail` to read either part. The theorem `choose v n`
combines mere inhabitants of a family of types at level `v` into a mere
inhabitant of the dependent function type.

`by_indices` transfers the result to a type with an encoding into the
positions and a decoding that recovers each input. The
[boolean example](../../../tests/dependent/library/finite_choice.lyr)
chooses a number and a boolean. Both positions of a number table compute
under truncation. [One position](../../../tests/dependent/library/missing_index.lyr)
cannot recover both booleans.

For a map `f` between sets at one level, `onto h f` says that every fiber
is merely inhabited. Here `h` proves that the target is a set. A
`section f` consists of a right inverse and its law. With set choice,
`split` proves that a section merely exists. The
[example](../../../tests/dependent/library/choice.lyr) applies it to the
predecessor on naturals and checks that unique choice computes.

At a single universe level, choice for sets is equivalent to the mere
existence of a right inverse for every surjection of sets.
[Splitting](splitting.lyr) proves `set_choice u u = splitting u`.
For the converse, project the total space of a family onto its index
set. Inhabited fibers make this projection surjective. A section gives
an element over an index equal to the requested one. The function
`pick` transports that element along the section law. See the
[Boolean example](../../../tests/dependent/library/projection.lyr)
and the [missing transport](../../../tests/dependent/library/wrong_section.lyr).

[Diaconescu's argument](diaconescu.lyr) gives
`by_choice u : set_choice (u + 1) u -> excluded_middle u`.
For a proposition p, take two subsets of a two-point set. Each contains
one point unconditionally and the other if p holds. A selector picks
the same point from both exactly when p holds. Equality of the points
is decidable, and the decision of p is itself a proposition, so mere
existence of the selector suffices. The index of inhabited subsets
[lives one level higher](../../../tests/dependent/library/small_choice.lyr).
A [client](../../../tests/dependent/library/diaconescu.lyr) uses this
decision to resize propositions into any universe.

With a preimage at each input, `section_of f` collects the inverse and
its law. For an injection into a set, [bijection.lyr](bijection.lyr)
proves that the type of preimages is a proposition. Thus `inverse` takes
mere surjectivity to an actual section by unique choice. The law `left`
shows that this section is also a left inverse.

Use `equal_types` to turn an injection with a section into a path of types.
In the [boolean example](../../../tests/dependent/library/bijection.lyr),
transport along this path flips the bit. A
[constant map](../../../tests/dependent/library/collision.lyr) fails the
injectivity obligation.

The library contains no choice axiom. The
[audit fixture](../../../tests/dependent/library/admit_choice.lyr) declares
one at levels zero and zero. Checking it without admission gives E69.
Run the following from the repository root to see `root.ac` in the
dependencies of `root.consequence`.

```sh
lyr check --dependent --allow-axioms root.ac tests/dependent/library/admit_choice.lyr
```

## Maps out of a surjection

For a surjection `f : a -> b`, the law `cancel` in [choice.lyr](choice.lyr)
shows that two functions from `b` into a set agree if they agree after
composition with `f`. The [quotient projection](../../../tests/dependent/library/representatives.lyr)
is surjective by induction, so this also gives extensionality on classes.

[descent.lyr](descent.lyr) constructs the function on `b`. For `g : a -> c`,
`respects f g` says that equal images under `f` give equal values of `g`.
Given this proof and sethood of `c`, `descend` defines a map on `b` and
`computes` identifies its value at `f x` with `g x`. See the
[key calculation](../../../tests/dependent/library/descent.lyr)
and the [rejected data projection](../../../tests/dependent/library/not_constant.lyr).

The construction uses `extend` on each fiber. A constant function on a
merely inhabited type has a unique value together with equations at every
input. This pair is a proposition, so truncation can eliminate into it
without choosing a representative.
