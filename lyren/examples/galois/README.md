# Galois computations over the rationals

Explore a number field K = Q[x]/(f). Supply the images of x under a few
automorphisms and an element z. The program finds the minimal polynomial of z,
closes the maps under composition, prints their multiplication table and gives
a Q-basis for the fixed field of **every subgroup** of the generated group.

**Choose a monic irreducible f over Q.** This is a precondition. The program
checks for repeated roots and rejects invalid maps. A square-free polynomial
can still be reducible, in which case the quotient need not be a field.
The program does not factor f or search for missing automorphisms. An order
equal to the degree certifies that all automorphisms have been found under
the field precondition. A smaller group can be useful in its own right.

## Build the reports and regression suite

Use the [wide compiler](../../bootstrap/c0/core/README.md) on a single joined
unit. Each library closes its own S0 module. From the repository root, use the
[Mac workspace tools](../../build/native_darwin.md#build-a-mac-program)
on PATH. Stop on any failure.

```text
src="$PWD/lyren/examples/galois"
sdk=$(xcrun --sdk macosx --show-sdk-path)
mkdir -p .work
work=$(mktemp -d "$PWD/.work/galois.XXXXXX")
cd "$work"
cat "$src/rational.lyr" "$src/polynomial.lyr" "$src/group.lyr" \
    "$src/fields.lyr" "$src/input.lyr" "$src/display.lyr" >lib
cat lib "$src/session.lyr" "$src/main.lyr" >unit
cat lib "$src/orbit.lyr" "$src/tests.lyr" >suite
cat lib "$src/session.lyr" "$src/orbit.lyr" "$src/certificate.lyr" \
    "$src/explore.lyr" >explore.unit
c0_wide <unit >p.b0
darwin_arm64 <p.b0 >p.o
/usr/bin/ld -arch arm64 -platform_version macos 13.0 13.0 \
  -syslibroot "$sdk" -lSystem -o p p.o
c0_wide <suite >tests.b0
darwin_arm64 <tests.b0 >tests.o
/usr/bin/ld -arch arm64 -platform_version macos 13.0 13.0 \
  -syslibroot "$sdk" -lSystem -o tests tests.o
c0_wide <explore.unit >explore.b0
darwin_arm64 <explore.b0 >explore.o
/usr/bin/ld -arch arm64 -platform_version macos 13.0 13.0 \
  -syslibroot "$sdk" -lSystem -o explore explore.o
./p <"$src/examples/symmetric.in"
```

Run the following checks in the same build directory. S0 drops the return
value of main. Compare stdout even when the process exits successfully.
The suite writes the names of failed checks before a final `failed` line.
The expected success transcript is the single line `ok`.

```bash
./tests >test.log
cmp test.log "$src/tests.out"
./p <"$src/examples/biquadratic.in" >biquadratic.log
cmp biquadratic.log "$src/examples/biquadratic.out"
./p <"$src/examples/nonroot.in" >nonroot.log
cmp nonroot.log "$src/examples/nonroot.out"
```

## Write a request

One invocation reads one request from stdin, up to 2048 bytes. Separate tokens
with spaces, tabs or line endings. The first two numbers are unsigned decimals.

1. Give the degree d from 2 through 6 and the number k of generators from 0
   through d. Identity is implicit. Duplicate images are harmless.
2. Give d coefficients of f, **constant first**. Omit the leading 1.
3. Give k rows of d coefficients each. Each row describes the image of x as a
   polynomial of degree less than d in x.
4. Give d coefficients of z in the same basis. End the input here.

A coefficient is a decimal integer with optional minus sign, optionally
followed by a slash and a positive decimal denominator. Use explicit zeros.
Here is [the biquadratic request](examples/biquadratic.in).

```text
4 2
1 0 -10 0
0 -1 0 0
0 10 0 -1
-5/2 0 1/2 0
```

Take x = sqrt(2) + sqrt(3). Then x² = 5 + 2 sqrt(6), so f = x⁴ − 10x² + 1
and z = (x² − 5)/2 has minimal polynomial T² − 6. The program uses the
letter x for the indeterminate in all output, including this polynomial.
The two maps send x to −x and to 10x − x³ = 1/x. They generate the four
independent choices of signs. In the [report](examples/biquadratic.out),
row i and column j mean apply j first and i second. Map 0 is identity.

The fixed fields of the three involutions have bases

| Map | Basis printed | Field |
| --- | --- | --- |
| 1 | 1, x² | Q(sqrt(6)) |
| 2 | 1, x³ − 11x | Q(sqrt(3)) |
| 3 | 1, x³ − 9x | Q(sqrt(2)) |

Indeed x³ = 11 sqrt(2) + 9 sqrt(3). The full group fixes just Q. The
identity fixes all four dimensions. Supplying only the first generator
and changing k to 1 gives the intermediate field Q(sqrt(6)) as the
fixed field of the generated group.

## Further examples

| Input | Observation |
| --- | --- |
| [Quadratic](examples/quadratic.in) | T = (1 + sqrt(2))/2 solves T² − T − 1/4. |
| [Cyclic cubic](examples/cyclic.in) | The square sends x to 2 − x − x². |
| [Real cubic](examples/cubic.in) | With no generators, the fixed basis is 1, x, x². |
| [Symmetric group](examples/symmetric.in) | Two maps generate six automorphisms. |
| [Nonroot](examples/nonroot.in) | (1 + x)² − 2 reduces to 1 + 2x in K. |

For the symmetric group, write a = cubert(2), s = sqrt(−3) and x = sa.
Then x⁶ = −108, s = −x³/6 and a = x⁴/18. The real cubic field Q(a) gains
degree two on adjoining s. The rotation multiplies x by (−1 + s)/2 and
complex conjugation negates x. Their two orders of composition give different
images. The rotations fix Q(s), and conjugation fixes Q(a). The other two
reflections fix its conjugate cubic fields.

## Can the embeddings be multiplied?

Run `explore` on the same request as `p`. It substitutes each map into z over Q,
collects equal images and writes a dependent Lyren unit. Read its opening
comments for the images in the power basis. Class c0 lists the stabilizer H.
Two maps give the same image exactly when they belong to the same left coset
of H. Thus each line gives one restriction to Q(z) and has |H| members.
For a proper supplied group, only embeddings reached by that group appear.
In particular the orbit size can be smaller than the minimal polynomial degree.

Try two elements of the **same** splitting field. With the real cube root a,
maps 0 and 2 agree on a. Apply each after map 1. The products send a to
distinct roots, (−a + x)/2 and (−a − x)/2. With s instead, the restrictions
are identity and sign change. Composing two sign changes fixes s.

```text
./explore <"$src/examples/symmetric.in" >cubic.lyr
cat cubic.lyr "$src/obstruction.lyr" "$src/reflection_test.lyr" >reflection.lyr
./explore <"$src/examples/rotation_field.in" >quadratic.lyr
cat quadratic.lyr "$src/rotation_test.lyr" >rotations.lyr
head -6 cubic.lyr
head -4 quadratic.lyr
```

The two inputs differ only in the last row. Change it to `0 1 0 0 0 0` for x.
Predict which maps fix this primitive element, then inspect `project` and the
six rows of `compose`. Change it to `1 0 0 0 0 0` for the opposite extreme.
On invalid input or arithmetic overflow the explorer prints a single error.

Each generated unit opens with imports of the names it uses, so the
[dependent checker](../../compiler/dependent/README.md) accepts the files from
the session above as they are. Each command prints nothing and exits with
status 0.

```text
lyr check --dependent reflection.lyr
lyr check --dependent rotations.lyr
```

The [standalone checker](../../compiler/dependent/README.md#build-the-standalone-checker)
reads the same unit on stdin, as in `dependent <rotations.lyr`.

To challenge the proof, edit the copy in `rotations.lyr`. In `coset_row1`,
replace the final two alternatives `c1 c0` with `c1 c1`. This claims that
two sign changes still change the sign. Checking the edited unit reports a
failed equality between c0 and c1. Restore the row and check the unit again.

[Orbit classification](orbit.lyr) chooses the first representative of each
fibre. It projects the products of those representatives into a candidate
table and compares it with all |G|² projected products. Agreement is
equivalent to normality of H. [Certificate emission](certificate.lyr) turns
the computed tables into finite sums and eliminators. On agreement, the unit
contains a proof of `project (mul a b) = compose (project a) (project b)`
for every pair. On disagreement, it identifies two pairs with equal projected
inputs and differently coloured products. [The obstruction](obstruction.lyr)
uses path induction to derive `true = false` from any operation satisfying
that law. Both cases also emit the action of G on the embeddings. Row g takes
the class of r to the class of gr. The `equivariant` theorem checks this for
every choice of r. In the cubic example rotation cycles c0, c1, c2, while
conjugation fixes c0 and exchanges the other roots.

The checker verifies statements about the emitted tables. The
connection to the number field uses the S0 arithmetic, substitutions and the
irreducibility precondition above.

## How the computation works

- [Rationals](rational.lyr) store sign, magnitude and positive denominator.
  Multiplication cancels cross factors first. Addition uses a common
  denominator and reduces the result. Magnitudes and denominators, including
  checked intermediate products and sums, must fit in 32 unsigned bits.
  An operation may exceed the range even if its reduced result would fit.
- [Polynomials](polynomial.lyr) use dense coefficient vectors with implicit
  trailing zeros. Long division drives both monic Euclidean gcd and reduction
  modulo f. Horner substitution evaluates f at every candidate image.
- [Groups](group.lyr) start with identity, insert distinct valid generators
  and extend the table until every product is present. Every row must contain
  identity. Enumerating subsets containing identity takes at most 32 candidates.
  Closure suffices for such a finite subset to be a subgroup.
- [Fields](fields.lyr) use elimination over Q. For z the first dependence
  among successive powers gives the monic relation of least degree. For a
  subgroup H, summing the images of each power of x gives invariant vectors.
  The sum operator acts by multiplication by |H| on fixed elements. Since
  |H| is invertible in Q, the independent rows span the whole fixed field.
- [Input](input.lyr), [display](display.lyr) and [main](main.lyr) keep parsing,
  calculation and rendering separate. A rejected request prints one line
  beginning with `error:`. Arithmetic failures suppress the whole report.
  This is bounded exact arithmetic. S0 arena exhaustion or a runtime trap
  is a failed run and must be checked separately.

[Tests](tests.lyr) include invalid requests, arithmetic limits, division with
remainder, duplicate generators, and both composition orders in the group of
order six. They check all six subgroups there, their fixed dimensions, and
the action of every subgroup member on every returned basis vector. For each
outsider they require a basis vector that moves. They check both inverse
orders, the conjugate values of a and s, the coset labels and the sign table.
[Reflection](reflection_test.lyr) and [rotation](rotation_test.lyr) checks
pin the orientation and class numbering of the emitted six-element examples.
