# The trusted kernel

This page explains which parts have to work correctly before you can rely on a proof that Lyren accepts. It follows one declaration from the source to the records of the kernel. A path with two identical endpoints then shows what the kernel checks besides the ends.

## Read a judgment from the inside out {#judgment}

Read `t : A` as “the term `t` has type `A`.” When `A` states a claim, `t` is evidence for it. A term is closed if it requires no free variables. Consistency would rule out a closed term of `void`, the empty type. This is part of the [soundness promise](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/README.md#the-promise). Checking one term answers a much smaller question.

The trusted computing base, or TCB, consists of everything that must work correctly for a particular conclusion to hold. Start with the judgment about the records in memory. To conclude that the source says the same thing, add the code that read it. To draw conclusions about a running program, follow the separate obligations for [compiler correctness](/learn/soundness-code/).

## Try to put a universe inside itself {#universes}

A universe is a type whose elements are types. In this [accepted control](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/kernel/universe_above.lyr), the identity function takes an element of `type 1`. Its argument is itself a universe.

```lyren
let env.core.universe.(type)

let small : type 1 -> type 1 :=
  | (a : type 1) -> a

let right := small (type 0)
```

The argument fits because `type 0 : type 1`. Now lower all three occurrences of `type 1` to `type 0`, leaving the call alone. The identity function still makes sense. The call would require `type 0 : type 0`. The [attack](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/kernel/universe_in_itself.lyr) expects `refused`.

Read that expectation precisely. [Suite 70](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/README.md#an-attack) allows a relevant rejection or an unsupported feature for `refused`. It excludes incidental failures such as a name out of scope or exhaustion of the checker. The working twin helps isolate the change. The expectation alone gives no specific error code.

## Follow the second derivation {#records}

In the dependent checker, [check_all](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/declarations.lyr) starts elaboration. The elaborator resolves names and writes terms and types into an arena, a region of memory holding records. A theorem can have its proof checked immediately so the checker can reclaim its records and retain the checked statement. At the end the kernel takes the records it has yet to see.

In [recheck_from](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/kernel.lyr), `prepare_evidence` walks the records and `verify_chain` dispatches the checks. The kernel reconstructs variable types from enclosing binders. For a call it checks the argument in the call's scope and replays the substitution that gives the result. For a sum it checks the constructors, their universe and strict positivity, which rules out a recursive occurrence in a function input such as a payload of type `bad -> nat` in `bad`.

Both passes must succeed. They run in one process, on the same records, up to an end position supplied by the elaborator. A missing declaration leaves the kernel nothing to check. Reusing earlier records also assumes they have stayed intact.

## Locate a mistake both passes could miss {#trust}

Return to `small`. Both passes use the same level comparison. The [trusted base inventory](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/trusted.md#code-that-both-halves-use) reports a deliberate change to `below` that allowed a level below itself. Both passes then accepted `type 0 : type 0`. Shared conversion, arithmetic and record handling deserve the same scrutiny. [Negative sources for shared code](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/evidence/shared.lyr) complement tests that damage records after elaboration.

Other errors occur before the second pass has a chance to observe them. A misread numeral changes the claim. During elaboration [uses.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/uses.lyr) counts how often a body uses each input. The kernel repeats the check on the [normal form](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/12-kernel.md#usage-in-a-normal-form), where a use can already be gone, as in `x * 0`. The [execution assumptions](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/trusted.md#what-the-kernel-cannot-see) extend to the boot image, C0 and its lowerer, memory behavior, the caller supplying every byte and checking the exit status, the system and hardware. A depth or record limit gives E39. A stopped process supplies no acceptance.

## Compute the endpoints of a path {#dimensions}

A path `p : x = y` gives `x` at dimension 0 and `y` at 1. Try the [loop example](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/kernel/dimension_never_one_loop.lyr) in the dependent dialect.

```lyren
let loop :=
  | (a : type 0) (x y : a) (p : x = y) : x = x ->
  | i -> p (i ∧ ¬ i)
```

At 0 the argument of `p` becomes `0 ∧ 1`. At 1 it becomes `1 ∧ 0`. Both give 0, so both ends are `x`. The [version promising x = y](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/kernel/dimension_never_one.lyr) expects E38. Its right end would have to compute to the arbitrary `y`.

The expression in the middle remains unsimplified. Under the [cubical rules](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/12-kernel.md#cubical-core), dimensions form a free De Morgan algebra. With `i` still free, `i ∧ ¬ i` does not simplify to 0. The two endpoints do not cover the interval. Conversion, the check for equality by computation, cannot conclude that every point of this loop is `x`.

## Fit the sides of a box together {#faces}

A face says where a condition holds. A cell specifies endpoints for some dimensions, leaving the others free. For instance, the faces `i = 0` and `j = 1` overlap on the cell fixing both. The faces `i = 0` and `i = 1` have no common cell.

Moving a path along a family of types can generate a [composition](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/12-kernel.md#composition) internally. Picture a box with a base and sides running along a fresh dimension `k`. For each cell of a side, [verify_side](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/kernel_paths.lyr) substitutes its endpoints into the point, type, base and types of variables in scope. It checks the point's type and agreement with the base at `k = 0`. Then `verify_overlap` compares sides wherever both apply.

Suppose the base is `a` and the side on `i = 0` starts at a distinct `c`. Restrict to `i = 0` and `k = 0`. The same corner would have two values. This is the [bad base example in suite 56](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/faces/README.md#rows). The suite isolates faces and systems. Its symbolic values have no types, so its corner check covers only part of the kernel's work.

## Move a value along a path of types {#glue}

For a map `f : a -> b`, the fiber over `y` consists of an `x` and a path `y = f x`. In `ua f g s c d`, `g y` and `s y` give a chosen pair. The proofs `c` and `d` connect it to any other pair, including the path component. [The kernel](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/kernel_glue.lyr) constructs the required proof types and checks the equivalence on each cell.

The resulting path computes to `a` at 0 and `b` at 1. At a free dimension the [glued type](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/47-glued-types.md) retains the map and proofs. Even changing just the [proofs for the same map](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/kernel/path_forgets_its_proofs.lyr) defeats the proposed equality by `refl`. [Transport along the path](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/47-glued-types.md#transport-along-glued-types) applies the map. In a closed type such as a declared sum without parameters, `transport (ua f g s c d) x = f x` holds by `refl`. Over an assumed type `b` a transport along `b` remains, and an induction proves the equation. So a value [moves between two equivalent types](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/dependent/carry.lyr), and a function on one becomes a function on the other. An [erased input must not choose between two paths](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/47-glued-types.md#erased-inputs-and-paths-between-types), because each path can move the value to a different result. Such a program gets E49, or its transport stays neutral and code generation gives E47.

## Exercise — collapsing a circle to its base {#circle}

The [circle fixture](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/kernel/circle_ends_at_its_base.lyr) declares a point `base` and a path constructor `loop : base = base`. Which claims can `refl` establish, `loop 0 = base` and `loop = refl`? Would checking both endpoints settle the second claim?

The first follows by computing the endpoint. The second [expects E38](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/kernel/circle_is_a_point.lyr). The constructor and the constant path agree at both ends, but conversion has no rule identifying them throughout. Failure of this particular proof does not prove the opposite either.

The [soundness obligations](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/12-kernel.md#soundness-obligations) still require machine-checked proofs of substitution and face restriction, stability of composition, coherent boundaries for Glue and higher inductive types, and soundness of checking. They also require preservation, canonical closed results for naturals and booleans, consistency, and normalization and decidability for the claimed conversion fragments. Finite tests cannot establish these general results. For the assumptions behind an individual solver result, continue to [Proof checking and assumptions](/learn/soundness-proof/).
