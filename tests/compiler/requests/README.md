# Requests of other tools

Suite 66 builds the filter for [proofs from other tools](../../../lyren/compiler/dependent/requests.md)
and asks it about the [fixtures](../../dependent/requests/) in one process.
[replay.lyr](replay.lyr) has their order. The answers must be those of answers.txt.

| Unit | What it shows |
| --- | --- |
| `library`, `lemma` | They stay, and each unit after them can use their names. |
| `goal`, `cases` | Both declare `goal`. The first one ended, so its name is free. |
| `weak` | An error comes with the place that the client gave, here 2000. |
| `ended` | The name of a unit that ended is unknown (E32). |
| `again` | A name of the library cannot have a second declaration (E33), and the kernel does not see the theorem below it. The unit would stay, but a refused one leaves nothing. |
| `four`, `five` | Units of the same shape with other numbers do not see each other's results. |
| `proved`, `later` | Nor does a unit see one from behind a theorem of the unit before. |
| `full` | The kernel runs out of room (E39), and the next unit has all of it again. |
| `full_theorem` | The same for a theorem, which the kernel sees before the rest of the unit. |
| `register`, `use_evidence` | The proof is available only if its unit stays. |
| `family`, `own`, `foreign`, `own` | The open module can register a witness. Closing it loses that right (E68). A refused request restores it. |

[`full`](../../dependent/requests/full.lyr) applies the wrapper fifteen
times. Each result has fifteen natural inputs before the final copy of a.
With five inputs, [nested function types](../evidence/usages.md#nested-function-types)
now fit in the arena. The larger example must still fit elaboration.
To check which phase runs out, omit `recheck_from kernel start` in
[`prove`](../../../lyren/compiler/dependent/declarations.lyr) in a test
build. The two E39 answers should change to K. Each E39 points to the declaration
name (`fifteen` or `seventeen`), even when the kernel runs after the last declaration.

For each complete batch, [the full Lyren reader](batches/batches.lyr)
counts units from their little-endian lengths, including the place tables.
The filter must exit successfully and give one line per unit, even when
a proof fails. Replay still compares the exact bytes of each fixture.
Suite 66 lists the reader before replay in [its sources](../suites.lyr)
so that the existing flat join can call it.

One process gets a unit that is too long and then a short one.
Two others get a request that ends in a word or a text. They must exit 1
without an answer. A cut through the place table of a second request must
also give exit 1, with just the first answer on stdout.

Another process gets [numbers.lyr](../../../lyren/std/proof/numbers.lyr) and
[words.lyr](../../../lyren/std/proof/words.lyr) as its library and then the
[programs about machine words](../../dependent/words/). Seven of them hold. `lost` leaves
out the bound that keeps a sum from wrapping, `borrow` the order that a difference needs,
`narrow` asks for less than a mask gives, and `rounded` wants back what a shift dropped.

Then [signed.lyr](../../../lyren/std/proof/signed.lyr) joins the library, with four more
programs that hold and three that do not. `signed_long` allows a length that reaches the
words of negative numbers, `signed_sum` adds one to the greatest number, and
`signed_least` negates the least one. [web.lyr](../../../lyren/std/proof/web.lyr) and its
programs come last.

Seven more processes check the [rules of the optimizer](../../../coda/rules/README.md)
behind the laws of words, and 27 [rewrites](../../dependent/rules/) that are wrong. The
texts of a process have room for 64 KiB together, so the replay leaves the comments of laws
and rules out and each space that keeps no two words apart.

| Rewrite | What is wrong |
| --- | --- |
| `gap_twice` | `(a - b) - b` does not give a |
| `moved_past` | `x + 9 < 5` as `x < 5 - 9`, where the word 5 - 9 wraps |
| `scaled_more` | `x / n < k` as `x < k * n + 1` |
| `xor_once` | `x + y - (x and y)` as `xor` |
| `seventh_short` | A factor for `x / 7` that is too far from 2^34 / 7 |
| `extra_bit` | Doubling a number with one known low bit gives two known bits, but the claim needs three |
| `product_bit` | Two even factors can both be 2, so their product need not be a multiple of 8 |
| `square_step` | The squares of 3 and 5 agree modulo 16, but that of 7 differs |
| `missed_cross` | Dropping the product of the slopes predicts that 1 times 3 is even |
| `partial_alignment` | Rounding to a multiple of 8 can change a multiple of 4 |
| `unequal_counts` | A left shift by two cannot undo an unsigned right shift by three |
| `wrapped_index` | Doubling an index can wrap even if the index fits |
| `next_field` | An offset equal to the stride changes the index |
| `wrapped_field` | Adding a field offset to a product that fits can wrap |
| `high_tag` | Three bits cannot hold a tag of 8 |
| `lost_index` | Packing 2^29 above three tag bits loses the index |
| `stray_bit` | Letting one bit of the other operand pass can change the result |
| `two_scales` | The difference of 9x and 7x gives 2x, so recovering x fails at 1 |
| `swapped_difference` | In `s + x*5 - x*2`, subtracting `x*(5-2)` reverses the two signs |
| `half_long`, `right_wide` | A half that is a whole word |
| `full_turn` | A shift by the width as a product |
| `sign_lost` | `shr_s` as `shr_u` for a word that can have the sign |
| `sign_past` | The bits of the sign by a count of 32 |
| `sign_rises` | x as a lower bound of `x shr_s n` without the sign |
| `halved_up` | `shr_s` by 1 as a division by 2, which gives -3 for -7 |
| `wide_rest` | 32 less the count for the bits that go from one half to the other |

`third`, `seventh`, `gauss`, `signed_byte`, `signed_lane`, `halved_down` and `wide_pair` are
uses that hold. The answers of the seven processes are in answers.txt, remainders.txt,
sums.txt, halves.txt, signed.txt, lanes.txt and wide.txt. The last two have no laws of
signed numbers, since the shift on halves needs the room. The last one uses about 93% of
its [budget](../../../lyren/compiler/dependent/requests.md#answers) of instructions and
leaves about 6 KiB for more text.

One further process uses [the same seven comparisons](../coda/graph/scaled.txt)
as [suite 52](../coda/graph/README.md#passes). For each row the filter checks
a positive divisor at place 1, a product below 2^32 at place 2 and a use of
`test_scaled` with the literal in the proposed graph at place 3. The three
`apply` rows must give `K`. A zero divisor must give `E38@1`, and each
overflow must give `E38@2`. In `scale_high_wrap` the product of 3 and
2147483648 wraps to 2147483648. Both graphs return 1 at input 2, so
suite 52 also runs them at that wrapped word. Only `apply` may remove
the division. This tests the link to the emitted comparisons
for those constants. It leaves the general correctness of the optimizer open.

Each of these changes made the suite fail:

| Change | Answer |
| --- | --- |
| Give all rounds of the elaborator one number | E38 for `five` |
| Take the rounds back with a unit that ends | E38 for `later` |
| Start each run of the kernel at the first round | E38 for `five` |
| Keep the error of the kernel | The place of `full` for `full_theorem` |
| Keep the names of a unit that ended | E38 for `five` |
| Keep the registers of such a unit | The message of `weak` once more for `ended` |
| Leave the kernel out | `K` for `full` |
| Leave out the kernel for theorems alone, or take the mark of the elaborator | E38 for `library` |
| Keep the proofs of theorems | E39 for the laws of signed words behind those of bits |
