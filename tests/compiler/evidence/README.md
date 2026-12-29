# Dependent checking through native execution

[One corpus](corpus.lyr) supplies 20 sources and independent expectations.
Each case runs nine observations in order. The native harness checks the exit
status, empty stderr and exact stdout through EOF. A trap alone cannot pass.

| Cases | What changes |
| --- | --- |
| 0–2 | Wrong index in an unused proof after main, or a mistyped witness |
| 3–8 | Level instantiation, non-cumulativity, a wrong level and partial calls |
| 9–13 | Expected domain or argument selects a clause, ambiguity, no match, overlap |
| 14 | Two runtime calls use a value checked against an indexed family |
| 15–17 | Missing main, open type parameter, unavailable implicit I/O |
| 18–19 | One trailing space takes the same valid unit from 65,535 to 65,536 bytes |

The checker accepts 8 sources. The scalar stage accepts 5 and the function
stage accepts 6. Missing main (E45) and unsupported signatures (E46) are
stage errors. All 12 checker failures keep the same code and byte offset.
[The embedded entry](../../../lyren/compiler/dependent/tests/rejection.lyr) requires a recorded failure, no first fact
and empty stdout for all 14 function rejections.

For each successful function the runner joins [scalar.lyr](scalar.lyr) or
[binary.lyr](binary.lyr) with the actual emitted S0, then compiles and runs it.
The scalar driver exposes four full words. The binary driver checks
`8*x - 3*y` on all 65,536 byte pairs and two full-width pairs.

## Native replay

The [suite registry](../suites.lyr) runs [replay.lyr](replay.lyr) under `--all`
with the third-generation compiler and lowerer. The editor tests share the
[same assembly](../native/dependent.lyr) of the dependent checker and renderer.
Each unit goes through [join.sh](../../../.x/join.sh), which closes every file as a
module, and then through the
[wide compiler](../../../lyren/bootstrap/c0/core/README.md#units-with-more-tokens).
Under `lyren/compiler/dependent/`, core consists of `arena.lyr`, `syntax.lyr`,
`trust.lyr`, `ledger.lyr`, `terms.lyr`, `faces.lyr`, `substitution.lyr`,
`arithmetic.lyr`, `monomials.lyr`,
`products.lyr`, `composition.lyr`, `transport.lyr`, `glue.lyr`, `rows.lyr`, `kernel.lyr`,
`kernel_paths.lyr`, `kernel_sums.lyr`, `higher.lyr`, `kernel_glue.lyr`,
`kernel_ends.lyr`, `kernel_uses.lyr`, `kernel_calls.lyr`, `calls.lyr`, `uses.lyr`,
`numbers.lyr`, `paths.lyr`, `univalence.lyr`, `modules.lyr`, `pairs.lyr`, `sums.lyr`,
`nested.lyr`, `nested_maps.lyr`, `nested_inductions.lyr`, `groups.lyr`,
`written_rows.lyr`, `check.lyr`, `solutions.lyr`, `evidence.lyr`, `implicits.lyr`,
`signatures.lyr`, `declarations.lyr`, `facts.lyr`, `display_rows.lyr` and `display.lyr`
in that order. The pass adds `specialize.lyr`.

| Filter | Files in order |
| --- | --- |
| check | core, `main.lyr` |
| stage | pass, `specialize_main.lyr` |
| function | pass, `tests/function_entry.lyr` |
| rejection | pass, `tests/rejection.lyr` |
| cli | `dialect.lyr`, pass, `executable.lyr` |
| render | editor prefix, core, `lyren/lsp/render.lyr` |
| drawn | core, `tests/arithmetic.lyr` |
| ledger | core, [`tests/ledger.lyr`](mutations.md#assumption-ledgers) |

The editor prefix joins `lyren/lsp/common.lyr` and `lyren/lsp/response.lyr`.

Every part of the replay and every case runs in a child process. A process
never frees its 1 MiB of memory. Case 19 fills nearly half of one with its
requests of 64 KiB, and checking the image of each compiled program takes
another 8 KiB.

For a stream probe, compile the host, native run and ELF helpers followed by
`corpus.lyr`, `editor.lyr`, `observations.lyr` and `probe.lyr` with C0.
Send three raw bytes for case (0–19), observation and direction. Direction 0
returns stdin, or the driver filename for execution. Direction 1 returns
the expected decimal exit status, LF and all expected stdout bytes.

Observations 0–8 are checker, scalar stage, auto check, forced check, types,
hover row, diagnostics, function stage and execution or silent rejection.
Observations 2–4 invoke the CLI filter. The next two invoke the editor
renderer. Both run without transport or a packaged driver. They cover
explicit arguments, inferred results and ordinary proof terms. Ownership,
implicit insertion and tactics remain outside this checker. Supplied
operations must be pure.

[Part 2](replay.lyr) checks that written zero inputs disappear from
[supplied operations](../../../lyren/compiler/dependent/specialize.md#executing-on-real-inputs)
at the start, middle and end of a call, including a returned prefix and an
opaque alias. A bad index still gives E37. With the middle index removed,
the nested calls must agree with [the binary reference](binary.lyr).

## Usage annotations

The acceptance rows run as suite 35, apart from the corpus, which fills
C0's instruction budget. [rows.lyr](rows.lyr) builds the same CLI filter
with the bootstrap toolchain. The binder rows are the cases TYP.USAGE.001
to 019 of the [usage shards](../../../lyren/.x/tests/types/usage/), which
keep their former IDs as `legacy`. The
[conformance runner](../../../lyren/.x/tests/README.md#the-dependent-checker)
sends each one to the same filter, so they no longer run here.

[binders.lyr](binders.lyr) keeps twenty-two adjacent sources, which check the code
of each rejection: calls into erased and ordinary inputs, a linear input
used twice or at `q`, an unused linear input in an overload arm, usage in
conversion, a positional implicit argument, an implicit split, a level or
global name after `@`, the literal 2, a result type or a typed input after a
name without a type, an alternative with three payloads, a body without its
closing parenthesis behind a theorem, a second declaration of a name there and
a numeral with a suffix. Six rows require E49 at the precise binder of an
inline clause or its capture, including equal and distinct usage parameters.
The [usage fixture](../../dependent/usage.lyr) must
check and print braces and each written usage in its interface.

Its `clause_results` reports a wrong body below a declared type at the body, with the
result under the names of the clause, and a name without an input at that name.

The same replay checks [long equality errors](../../../lyren/compiler/dependent/paths.md#reading-a-long-equality-error)
for both a signature and a clause. The constant or coefficient hidden by
the preview must appear in the detail after E38. The rows move both
a term and its factors, change one count, and restore it. Changing x to y
on one side must identify a missing term. A neutral application in the
way prevents that conclusion.

## Erasure

The erasure rows are the cases TYP.ERASE.001 to 022 of the
[erasure shards](../../../lyren/.x/tests/types/erasure/), which keep
their former IDs as `legacy`. The
[conformance runner](../../../lyren/.x/tests/README.md#the-dependent-checker)
sends each one to the CLI filter with its request X and compares the
`zero` list of target from the expanded type. The old `previous` and
`client` modules of `freeze` and `regression` are now three modules of
their own: the client against the previous target, the frozen one and
the regressed one, which reports E49.

[erasure.lyr](erasure.lyr) keeps the adjacent checks. The expanded preview
must print `f : ∀ (k @ 0 : nat) -> u32` when
`f` only forwards `k` to an unannotated `i` that ignores its input, while
T prints `i : ∀ (n : nat) -> u32`. Ten adjacent sources check the
inference under D: the chain itself and an erased argument for such an
input are accepted, while the same argument through a function parameter
or a declared signature reports E49. Six more sources check that its text names an input
that a signature alone takes at run time. A common input of two clauses
accepts an erased argument when neither clause uses it and reports E49
when the clause selected later returns it. The last four sources give the type
of `i` to a function that keeps its input: inside a pair, as a result and at the
other end of a path from `i`.

A call that leaves out an implicit argument demands the locals in it as well.
The rows for that add one declaration to a [fixture](../../dependent/inserted.lyr).
Each covers one kind of term in such an argument, or one usage of its input.

Two automatic requests check grammar selection. The same chain has no
`@` or braces, yet T must print `f : ∀ (k : nat) -> u32`. A unit
that binds `nat := u32` itself must answer A with S. Two more end a comment at a
lone CR. A false claim behind it reports E38, since editors show it as a line of its
own, and a dependent declaration there selects its grammar.

Six more sources check numerals under D. An expected `nat` accepts
4,294,967,296 and an argument takes the type of its domain. The same
literal at `u32` reports E30. A `nat` value, a call returning `nat` and a
numeral defaulted to `u32` without an expected type each report E38 in
the other type.

## Code of both halves

The elaborator and [the kernel](../../../lyren/compiler/dependent/kernel.lyr) share
numbers, names, substitution and conversion. A fault there deceives both, and the
[changed evidence](mutations.md) cannot show it. The thirteen
rows of [shared_case](shared.lyr) have to fail under D at an exact place:

| Source | Code | What it is for |
| --- | --- | --- |
| `p 4000000001` for `p 5000000001`, and such levels | E38 | The upper digits of a number count |
| An input `derived_mac` for the declaration `random_half` | E38 | Names with one length and one hash differ |
| An input `unused_branch` for the declaration `copy_fields` | E38 | So do names with one hash and two lengths |
| `(x : 5)` and `let f : 5 := 5` | E35 | A value is no type. The kernel alone would say E38 |
| `forall {v : nat} -> nat` for `forall (v : nat) -> nat` | E37 | Braces belong to the type |
| `\| (v @ 0 : nat) -> 7` for `nat -> u32` | E37 | So does the usage of an input |
| `p n` for `p 3` below an input `n`, with a declaration `n := 3` | E38 | The input hides the declaration |
| `q p.0` for `q p.1` | E38 | The components of a pair differ |
| `let far : u32 := 5000000000` | E70 | Only the upper digits show that the number is too large |
| The square of 10^18 − 1 short by 10^18 | E38 | A carry contributes to the upper limbs |
| Only 22 copies of xy in (2x + 3y)(7x + 11y) | E38 | Both orders contribute to the coefficient of xy |

The conformance cases cover the rest. PRF.POINT.027 tells the points of a path at two
dimensions apart. [The trusted base](../../../lyren/compiler/dependent/trusted.md) lists
the shared code with a false statement for each part.

[The induction rows](rows.lyr) build a function by adding its input
80 times to itself, then apply that function twice in succession. Its
[closed step](../../../lyren/compiler/dependent/sums.md#sharing-a-closed-method)
can be shared. In a second fold the step returns `succ y` for an outer
`y`. At `y = zero`, the result on `succ zero` must equal `succ zero`
and must differ from `zero` (E38).

[The same suite](shared.lyr) checks commutativity for two sums of 24 variables
with 12 in common. Their product has 24² − 12·11/2 = 510 terms. Replacing c11
with c12 on just one side preserves the size and gives E38 at `refl`.
The suite doubles the same product and multiplies it by 0, 1 and 13,
rejecting 14 in place of 13. Multiplying `3*x*y + 5*y + 7` by 10^9 checks
each coefficient against its shifted value and rejects one extra copy of `y*x`.
For the 510 terms, `P + 3*P = 4*P` must fit the arena. Saving every
insertion step as a link used to exhaust it in a trial implementation.

For two disjoint sums of 28 variables the product P has 784 terms.
The suite checks `0 + P = P + 0` and adds 10^18 − 1 and 10^18 + 1 to P
on the right. The result must equal 2·10^18 + P. Increasing the expected
constant by one must give E38 at `refl`. All three checks used to reach E39.
The same P checks adding a variable on either side and adding a second
copy of the last product with its factors reversed. A different variable
or factor must give E38. Adding x to `P + 3*x + 5` must give `P + 4*x + 5`,
and keeping the coefficient at three must fail. The same 784 terms
must satisfy `P + 3*P = 4*P` and fail against both `5*P` and `2*P` at
`refl`. The latter catches taking the left coefficient twice.

Multiplying P by x or by x*y adds the same factors to all 784 terms.
Check both orders, combine the two orders with weights one and three
and reject a changed factor. In `(P + 13)*x` the final term must be
`13*x`. Request T checks the order of both factors and terms for
`(x + 2*y + 3)*z = z*(x + 2*y + 3)`.

The two cubics in `x*x*y + y = y*y*x + y` have the same degree and
the same variables. Matching by presence alone accepted this false
statement in a temporary checker. At x = 1 and y = 2 it says 4 = 6.
The control uses `y*x*x` on the right.

The [short product checks](shared.lyr) compare a quartic with a cubic
and a cubic with a quartic. The orders use one direction of comparison
so the reverse check cannot hide a leftover factor. At x = 2, y = 1
and z = 0 the wrong orders give `5 <= 3` and `5 <= 1`. Each passed in a
temporary checker that ignored a surplus on that side. The next order
reverses five factors. Keeping only four lost a factor and rejected it.
Finally, in `(x*a+x*b+x*c)*(d*a+d*b+d*c)`, the terms `x*a*d*b` and
`x*b*d*a` must combine. The first match for x needs the last of the
four places. The coefficient of that product in `(a+b+c)^2*x*d` is two.

For two sums A and B of eighteen variables, compare `(z*B)*(z^128*A)`
and the product in the other order with `z^128*(A*(z*B))`. Each side
has 324 products containing 129 copies of z. Recounting every copy
used to exhaust the native step budget in the first order. Repeat with
`(z*w)^64` in place of `z^128`. Recounting each run also exhausted the
budget in that order. Changing the last z to w must fail at byte 942
in both orders. Take z = A = B = 1 and w = 2. In both examples the
right side then doubles.

In `x*y*x*y*z + z <= y*y*x*y*z + z`, the binders between x and y
put the two products on the same probe chain. Counting the current
factor as an earlier copy would skip the first check of x and y.
At x = 2 and y = z = 1 this would accept 5 <= 3. Permuting factors
without changing their counts must succeed.

In `(a*x*x+b*x*x+c*x*x)*(a*x+b*x+c*x)`, each pair has three copies
of x split across both lists. The coefficient of `x*x*x*a*b` is two.
Check the expansion and reject a third copy.

For S = a+b+c, expand `(x^2*S)*(y^2*S)` with the first two factors
written out in each term. The coefficient of `x*x*y*y*a*b` is two.
After cancelling the two prefixes, the orders a,b and b,a must still
match. Reject an extra copy of that product.

The distribution check compares `A*B + B*C` with `B*(A+C)` for sums of
24 variables. A and C have twelve in common. Of 864 products, 288
occur on both sides of the addition in opposite factor order. The
remaining 576 occur once. A third copy of `a0*b0` must give E38.

Three disjoint sums of 12 variables give 1,728 distinct products
under either grouping. Adding one on the right must give E38.
For disjoint sums X and Y of 28 variables each, compare
`(z*X+3)*(w*Y+4)` with `(X*Y)*(z*w) + 4*(z*X) + 3*(w*Y) + 12`.
Reject 13 in place of 12. The control `(c*a+c*b)*(d*b+d*a)` shares
variables only in the second factors. The term `a*b*c*d` must count
twice, even though the factors occur in different orders.

[The square rows](rows.lyr) compare `(t+1)^2` with `t*(t+1)+t+1` and
reject one extra unit. At `t = (a+b+c+d+e+f+1)^4` the square uses
[packed exponents](../../../lyren/compiler/dependent/numbers.md#grouping-term-pairs).
Replacing the constant in the base with a seventh variable still fits.
With t the square of a sum of 13 variables, the pair codes fit in
13 base-five digits. With 14 variables the index must compare factors.
For `t = a^16 + b*(b+1)^14`, base 33 keeps the exponent of a in a^32
from carrying into the digit for b.

The rectangular rows distribute a sum of degree one over a sum of
degree three. In base five the fourth power of a cannot carry into
the next variable. Only the right sum introduces l and m, the 12th
and 13th variables. Adding n forces a return to factor comparison
after the left sum has been encoded. The reference splits the left
sum in two, so each product has a pair bound of at most 7 × 17 = 119,
below the threshold of 128. An extra copy of a*b must give E38.

For sums S of 12, 19, 24, 26, 27 and 28 distinct variables, compare `(S*S)*(S*S)` with
`S*(S*(S*S))` and reject an extra unit. With 19 variables, S squared
has 190 terms. Its square needs 18,145 pairs with repetition in place
of 36,100 ordered pairs. Both sides have 7,315 multisets of size four.
For 24 variables the left side squares a sum of 300 terms, giving
45,150 unordered pairs and 17,550 products. The right side multiplies
24 terms by 2,600 in its last step. Both checks used to run out of
space. Accumulating
[one coefficient per product](../../../lyren/compiler/dependent/numbers.md)
lets both finish. With 26 variables each side has 23,751 multisets of
size four. Reading the groups directly saves one link per multiset.
For this comparison the final product has a linear left operand.
At 27 variables there are 27,405 products. Sharing more of their
tails leaves room for the final multiplication. With the low bits of
the record hash both the equation and its negative control reached E39.
At 28 variables there are 31,465 products. A smaller table and
checking space as each group is read let both sides finish.
At 22 variables, add one eight times to the fourth power. Compare
with adding eight once and reject adding nine. Both used to reach E39.
For 32 variables, `(x0*S+3)^2` must have the cross term `6*x0*S`,
with `5*x0*S` rejected.

Let P be `a*a + 2*a*b + b*b`. Changing the last coefficient from 1
to 3 in the second operand adds `2*b*b*P` to the product. Replacing
`2*a*b` by `2*a*c` exchanges `2*a*b*P` for `2*a*c*P`. Adding 1 adds
P. In each case, treating the two operands as identical must fail.
Ignoring the coefficient or checking just the first factor of a product
made a temporary checker accept one of the false equations.

Independently expand `(N*a*a + 2*a*b + b*b)^2` in descending powers
of a. The coefficients are N squared, 4N, 2N+4, 4 and 1. For N equal
to 1 and to 10^9, reject N+4 in the middle. A temporary checker that
skipped the last of the three contributions accepted both wrong values.

For two different cubics with coefficients (2, 3, 5, 7) and
(11, 13, 17, 19) in descending order, the cubic term counts
`2*19 + 3*17 + 5*13 + 7*11 = 231`. Reject 154, which omits the last pair.
In `(25000*a*a + 2*a*b + 25000*b*b)^2` each pair contributes less than
10^9, but the middle coefficient is `2*625000000 + 4`. Reject half
the cross term. Finally, `(P+65536)^2` is `P*P + 131072*P + 4294967296`.
Reject the equation without its constant. A temporary checker that
left the constant out of the coefficient bound accepted that equation
because the product wrapped to zero in 32 bits.

## Blocks

[blocks.lyr](blocks.lyr) sends one program to the filter in both spellings.
[One](../../dependent/blocks.lyr) opens a block at each place that can have one, and
[the other](../../dependent/blocks_equiv.lyr) has parentheses there. Both select the
dependent checker, and they give the same types and the same S0. Then these layouts
fail under D at an exact place:

| Layout | Code |
| --- | --- |
| A second line at the column of the block, an operator there or a line at the column of no block | E65 at its first token |
| A `let` as a step, which this fragment does not have | E31 at the `let` |
| A semicolon in a block | E30 at the semicolon |
| A value behind `:=` or a body that is missing | E31 at the next `let` |

The last source has each token on a line of its own at column 0, as the
[editor contract](../../../lyren/.x/spec/05-bars.md#editor-contract) asks for. No
block opens there.

## Goals at a cursor

Suite 37 builds the [goal reporter](../../../lyren/compiler/dependent/goals.md)
from the same core as the acceptance rows with the
[wide compiler](../../../lyren/bootstrap/c0/core/README.md#units-with-more-tokens).
Then [goals.lyr](goals.lyr) sends every row of
[cases.jsonl](../../dependent/goals/cases.jsonl). A row
names a fixture or carries its source, gives the cursor byte offset and
ends with the exact JSON object that the reporter must write. Each run
must exit 0 with empty stderr. Every row must run and pass. With the acceptance
rows these checks would pass the 81,919 bytes that C0 once bound, so
[reports.lyr](reports.lyr) runs them in a unit of their own, with the row
helpers of [binders.lyr](binders.lyr).

| Rows | What they pin |
| --- | --- |
| `argument`, `head` | An argument expects its instantiated domain. A call head defers to the body's goal. |
| `binder`, `group_binder`, `group_domain` | A binder sees earlier binders only. A shared domain sees none of its group. |
| `declaration`, `keyword`, `between`, `commented_keyword` | A declaration's header, from its `let`, has an empty scope, also with a comment between `let` and the name. Spacing before `let` leaves the previous declaration in place. |
| `declared`, `signed_binder`, `introduced` | A written signature is the declaration's goal. Each binder of its clause expects the rest of it. |
| `group_body`, `usage`, `shadowed`, `second_arm` | Grouped lines, written usage, a hidden outer binder and a fresh clause scope |
| `inserted_level` | A level that a clause inserts stands before the input that names it. |
| `used_before`, `used_above`, `read_ahead` | A name that stands further down has its type at a use above it. |
| `dimension` | A dimension stands in the context with the type `dimension`. Its term can have ASCII signs. |
| `mismatch`, `within_error`, `unparsed`, `comment` | Partial state after E38, E31 and E30 in the cursor's own declaration |
| `skipped`, `cascade`, `unparsed_before`, `skipped_byte`, `skipped_depth` | A declaration rejected before the cursor's one, with E38, E32 for a rejected name, E31, E30 and nesting E39, leaves the goal complete. |
| `later_error`, `duplicate`, `unread_name` | A rejected declaration after the cursor, a second one of the same name (E33) and an unknown name next to a part that was not read |
| `skipped_reference`, `mutual`, `own_first` | The error of the cursor's own declaration follows the others, also when two functions use each other or when it is the first one in the text. |
| `eight_skips`, `ninth_skip` | Eight rejected declarations are listed. A ninth one is not and the goal stays complete. |
| `full_arena` | A declaration that fills the arena ends the check with E39. Nothing after it is checked, so the reply has no recovery. |
| `s0` | Source that selects S0 reports no goals. |

A unit of 65,535 bytes checks and one byte more reports E39 at offset
65,535 without a scope. A request of three bytes and a cursor past the
source each exit 1 with empty stdout. Built with the checker before the
probe, the first row already reports a scope of garbage and fails.

One more part bounds what follows an error. At the source limit `let b := u32`
at the end still has its header after a rejected first declaration. In 65,600
bytes, with `b` past the limit, nothing is checked.

## The VS Code companion

Then [companion.lyr](companion.lyr) builds the
[companion](../../../lyren/goals/) from this checkout. The suite's
wide C0 compiles the reporter, and Coda (`lift` then `compile`) lowers it
twice to the same `goals.wasm`. The module must start with the wasm header
and import exactly `env.read` and `env.write`, and it must fit 1 MiB. Every
generator runs twice per file with identical output: `package.json` and
`worker.js` within 2 KiB each, and the two parts of `extension.js`
within 16 KiB together. Any other request to the files generator exits 1
without output.

The manifest must name `extension.js`, the `lyrenGoals.view` view and the
`lyrenGoals.copy` command and support untrusted workspaces. It may
contribute no setting, language, grammar or command under `lyr.`.
Neither script may mention a webview, `innerHTML`, `child_process`, `fs`,
`http`, `net`, `fetch`, settings or evaluated code. `extension.js` must
carry the source, output and time limits from `limits.lyr`, the worker
heap cap, the byte-stream import check, the checker's E38 title and the
ticket test that keeps an old reply out of the view. Its reveal command
must check that the offset is a natural number and that the editor
still shows the answer's version. With other rejected declarations only the
error of the cursor's own one may label the goal as where checking stopped.
The others get a branch, and that error follows it unless the view shows it
already as the first one of the unit. Appending one `innerHTML` assignment
makes the check fail, and so does the tree from before recovery.

Finally [vsix.lyr](vsix.lyr) packs those files as a VSIX twice with
identical bytes. A CRC tool built from the packager's `crc.lyr` and
[crc_main.lyr](crc_main.lyr) must first print the published CRC-32 of
`123456789`, the empty input, `a` and the quick brown fox. It reads up to
the 1 MiB module budget into one buffer without copying it. A ZIP reader
of the test's own then walks back from the end record, one piece of the
archive at a time: six stored entries in order, the fixed time and date,
matching local and central headers, contiguous data ending at the
directory, each extension file byte for byte, the identity in both
manifests and each entry's CRC as the tool computes it. A count over
budget, a missing count, wasm version 2, a short module and a trailing
byte each exit 1 with no output. Changing one byte of the module inside
the archive fails the read.

These are static checks. No editor or JavaScript engine runs here, so the
companion's README lists the steps to try it in an editor.

## Proofs about paths

[library.lyr](library.lyr) puts [lyren/std/proof/path.lyr](../../../lyren/std/proof/path.lyr)
and one LF before each source of [tests/dependent/path](../../dependent/path/)
and checks it with request D. The sources of
[tests/dependent/algebra](../../dependent/algebra/) follow
[lyren/std/algebra/algebra.lyr](../../../lyren/std/algebra/algebra.lyr) too. `carry`, `regroup`
and `undo` must check. The specialized S0 of the first two must equal the
file with `_s0` in its name, where no proof is left. The other sources must
fail at the place that is wrong:

| Source | Observation |
| --- | --- |
| `path/backward` | E37 at the value, since the proof leads the other way |
| `path/order` | E37 at the second path, since the two do not meet |
| `path/erased` | E49 at the binder of an `@ 0` path that transport uses |
| `path/assumed` | E38, since transport along an assumed path does not reduce. Along a proof that is `refl` it does. |
| `algebra/gap` | E37 at the reason of the second stage, which is about another term |
| `algebra/not_a_unit` | E37 at the laws of a monoid whose value is no unit |
| `algebra/no_law` | E37 at `refl` for an operation that is not known to be associative |

The [tally proofs](../../dependent/tally/README.md) follow
[incremental.lyr](../../../lyren/compiler/examples/dependent/incremental.lyr).
Four units must check. Each of the six files in
[reject](../../dependent/tally/reject/) must fail in the last line of its claim:

| Source | Observation |
| --- | --- |
| `reject/partition` | E38 at `refl` for counts that ignore a move but keep the sum |
| `reject/edit` | E37 at the place of a witness that the sheet does not have |
| `reject/keys` | E38 at `refl` for the keys of two sheets with equal counts |
| `reject/order` | E38 at `refl` for the reports after either first edit |
| `reject/batch` | E38 at `refl` for two edits classified against the same old rule |
| `reject/repeated` | E37 at the evidence for a batch that removes one witness twice |

## Theorems

[theorems.lyr](theorems.lyr) checks the [theorems](../../dependent/theorems/README.md), each
in one unit with the files that it follows. A claim from
[reject](../../dependent/theorems/reject/) then goes behind the unit and must fail in its
last line:

| Source | Observation |
| --- | --- |
| `reject/logic` | E38 at a path between functions that agree at one input |
| `reject/group` | E38 at the law of an inverse with its factors in the same order |
| `reject/primes` | E38 at a prime below each number |
| `reject/pigeonhole` | E38 at two numbers with one image under a function between sets that may have the same size |
| `reject/irrational` | E38 at √2 without the condition that the denominator is at least 1 |
| `reject/hall` | E38 at a matching if all rows together have enough neighbors, but not each set of them |
| `reject/konig` | E38 at a least cover with members on one side only |
| `reject/menger` | E38 at a least set between a and b without a member of a |
| `reject/dilworth` | E38 at one chain less than there are tasks without an order |
| `reject/schedule` | E38 at a plan for one worker with no more rounds than a longest chain has tasks |
| `reject/chinese` | E38 at a number with two given remainders for divisors that may have a common factor |
| `reject/factors` | E38 at a permutation of any two lists with one product, whose numbers need not be prime |
| `reject/fermat` | E38 at a ^ p = a modulo p for a p that is at least 2 but need not be prime |
| `reject/rsa` | E38 at a key of RSA for any two primes, which may be the same one |
| `reject/lucas` | E38 at a prime n + 1 with one power n that is 1, without the condition about n / q |
| `reject/roots` | E38 at a primitive root for any number, which may be no prime |
| `reject/reed_solomon` | E38 at one message for a word with one error more than the code corrects |
| `reject/shamir` | E38 at one polynomial for fewer shares than it has coefficients |
| `reject/schnorr` | E38 at the exponent of the other base for who opens a commitment to two messages |
| `reject/merkle` | E38 at one tree for each root, although the hash of an entry may be the hash of a pair |
| `reject/wilson` | E38 at the claim that each n + 1 divides n! + 1, also if it is no prime |
| `reject/propositions` | E38 at `refl` for any two paths with the same ends |
| `reject/yoneda` | E38 at an arrow from y to x for each transformation of the arrows into x to those into y |
| `reject/monads` | E38 at `refl` for a second program that starts with the state from before the first one |
| `reject/lists` | E38 at parts whose results are joined in the other order by an operation that may not commute |
| `reject/excluded_middle` | E38 at a proof by contradiction for a type that is no proposition |
| `reject/bernstein` | E38 at a bijection between two sets that have any functions to each other |
| `reject/small` | E38 at the intersection of a set of sets in the universe of these sets |
| `reject/quotient` | E38 at `refl` for the classes of two related elements |
| `reject/trees` | E38 at `refl` for the claim that each map leaves a tree as it is |
| `reject/lift` | E37 at the proof that the identity respects every relation |

## Scheduling a stack program

[The stack compiler](../../dependent/stack_compiler.lyr) checks on its own.
`correct` covers every operator in source order. For one branch,
`scheduled_exchange` compares running the compiled right child first with
running the left child first. Only the parent operator needs a proof of
commutativity. The two applications of `correct` leave the same stack below
the result. The lemma `exchange` carries the law through the push and the
remaining instructions, even if those instructions underflow.

[The replay](library.lyr) appends each control separately. The
[reversed operands](../../dependent/reject/stack_compiler.lyr) give E38 at
`correct`. The [unjustified exchange](../../dependent/reject/scheduled_exchange.lyr)
gives E37 at the proposed law. For example, if the operator returns its first
argument, exchanging two distinct values changes the result. Reflexivity
alone cannot justify the swap.

The [expression compiler](../../../lyren/examples/compiler/) also folds
constants. The replay checks its proof on its own, then appends
[swapped_fold](../../dependent/reject/swapped_fold.lyr). The checker must
report E38 at `step_sound`, which preserves the original operand order.

## Memory rows

[memory.lyr](memory.lyr) replays the
[memory scenarios](../../../lyren/.x/tests/memory.jsonl) through the same
CLI filter with request byte D. The fragment has no imports, so each
source follows the [atomic interface](../../../lyren/std/sync/atomic.lyr)
and one LF. The program lists the ids of the rows that run, and each has a
source of that name in [tests/dependent/atomic](../../dependent/atomic/). An
accepted row must return D with status 0. A rejected row must exit 1 with E37
at the evidence `trivial`, so no other error can stand in for the order rule.

| Rows | Observation |
| --- | --- |
| `memory_invalid_load`, `memory_invalid_store`, `memory_bad_fence` | E37 for a release load, an acquire store and a relaxed fence |
| `memory_cas_release` | E37 for an acquire failure after a release success |
| `memory_cas_sc` | D for an acquire failure after a seq_cst success |
| `memory_order` | E37, since the table of an unknown order does not reduce |

Two adjacent sources forward the evidence of a generic load. The caller
choosing seq_cst checks, and the one choosing release reports E37 at its
`trivial`.

The replay then compiles and runs the independent
[order model](../../../lyren/.x/tests/orders.lyr) and checks all 45 of its
combinations: load, store, the type shared by every read-modify-write,
fence, and each success order of a comparison against every failure
order. Each forbidden combination is a unit of its own and must report
E37, because the first error ends a check. The 25 permitted ones share
one unit, which must check. On Darwin arm64 the whole replay takes about
2.4 s.

The other 21 rows stay pending.

- Executions with reads-from, modification order and happens-before:
  `memory_cas_weak`, `memory_cas_strong`, `memory_cas_read`,
  `memory_mixed`, `memory_width`, `memory_read_pair`, `memory_publish`,
  `memory_relaxed`, `memory_sequence`, `memory_break`, `memory_fences`,
  `memory_sb`, `memory_sb_sc`, `memory_coherence`, `memory_cycle` and
  `memory_volatile`
- Storage lifetimes shared with foreign threads: `memory_reuse` and
  `memory_ffi`
- Target support, address spaces and progress: `memory_irq`,
  `memory_device` and `memory_progress`

## Damaged evidence

[A page of its own](mutations.md) lists the changes to closed evidence that the
kernel must refuse. Those to [glued types](glued.md) have another one.

## Numbers of the kernel

[arithmetic.lyr](../../../lyren/compiler/dependent/tests/arithmetic.lyr) draws trees of
sums and products over three factors and small numerals. [The
library](../../../lyren/compiler/dependent/numbers.md) builds the normal form of a tree,
and the program computes the value of the tree itself. It reads one byte, checks that
part and writes K.

| Part | Cases |
| --- | --- |
| 0–21 | 30 pairs of trees each, as below |
| 22 | 60 pairs of numerals with up to seven limbs, checked modulo 65521 and 251 and against their successors. Also the exact square of 10^720 − 1 and its product with 10^720 in both orders |
| 23 | A factor that stands alone, disjoint sums, the coefficients and display order of (2x + 3y + 5)(7x + 11y + 13), and each of the 36 diagonal terms and 630 distinct pairs of a square. Twelve successive squares of 10 fit the full arena. With only 1,000 records left the test requires E39 within twelve steps and checks each completed square |
| 24–27 | 12 pairs of orders each, for the rules of their proofs |

Part 23 compares 324 distinct terms with their reversal using just 325
free words without advancing the allocation cursor. In the six-term
expansion, the coefficient of xy must be 43. Both 42 and 44 must fail.
Omitting xy on the left must also fail even though every remaining term
has an exact match on the right. Repeated terms exercise the first
sufficient match and the rule that each place is used at most once.
A 40-term sum also exercises the search fallback. With 46 records free,
adding the first four terms to a 40-term sum must still double all
four coefficients. Building 44 links would leave only two records.

[The identity probe](../../../lyren/compiler/dependent/tests/identity_bench.lyr)
checks one shared 200-row normal form 10,000 times, then rejects the same
sum with one added. Join it after the dependent core in place of
`tests/arithmetic.lyr` to compare the native process across revisions.

Run the [product probe](../../../lyren/compiler/dependent/tests/product_bench.lyr)
the same way. Input bytes 0 to 3 select a position to compute
`(a*b + c)*(d + e)` 5,000 times in one arena and compare the last
result with the sum of the two columns. Byte 0 uses offset 70,000,
byte 1 uses 3,400,000 and bytes 2 and 3 leave 2,000 bytes free.
Only byte 3 puts the variables near the end too.
Byte 1 also checks three products that map to slot 4,181 of the wide
arena's sharing table. Ignoring either address in a temporary checker
made it return the wrong product.

Bytes 4 and 5 square `x^d + y^2 + 2*z^2` in the narrow arena without
sharing. Check all factors in order and coefficients 1, 2, 4, 1, 4, 4.
The six groups copy `3*d + 6` factors in all. Allow three records per
term and two each for the initial and trailing zeros. For d = 2,
byte 4 leaves exactly 34 records. Copying the groups into links used
to exhaust the space. For d = 8, byte 5 leaves exactly 52 records.
Budgeting all six groups at degree eight would exceed that space.
All six inputs must write K.

- **Equal.** Two trees are one number if and only if they agree at three drawn points
  modulo 65521.
- **Below.** The two answers then hold at all 64 points that give each factor a number
  up to 3. So equal numbers have equal values there, and where one number has all that
  the other has, it is not less.
- **Order.** A tree that is built in another order is the same number, and each normal
  form has the value of its tree.
- **Damage.** Records that are no normal form can come from damaged evidence alone. The
  library may miss that two of these are one number, but it must not say so of different
  ones.

- **Proofs.** Where two drawn orders hold at one of the 64 points, so do the order of
  their sum and that of their product. An order that follows from another one holds
  where that one does, and an order with a refutation holds at no point.

The parts were tried on 22 faults written by hand, such as a carry that is lost, a count
that is dropped, a product that takes the place of another one or a factor that is used
twice. Each is noticed. So is each of 9 faults in the rules for proofs that let one prove
too much.

The rules of the kernel for these numbers have [damaged
evidence](mutations.md#rechecking-closed-evidence) and the sources of
[PRF.NUMBER](../../../lyren/.x/tests/evidence/numbers/terms.lyr).
