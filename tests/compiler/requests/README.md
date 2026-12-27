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
| `again` | A name of the library cannot have a second declaration (E33). It would stay, but a refused unit leaves nothing. |
| `four`, `five` | Units of the same shape with other numbers do not see each other's results. |
| `proved`, `later` | Nor does a unit see one from behind a theorem of the unit before. |
| `full` | The kernel runs out of room (E39), and the next unit has all of it again. |
| `full_theorem` | The same for a theorem, which the kernel sees before the rest of the unit. |

A second process gets a unit that is too long and then a short one. Two others get a
request that ends in a word and one that ends in a text. They must fail without an answer.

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
behind the laws of words, and 13 [rewrites](../../dependent/rules/) that are wrong. The
texts of a process have room for 64 KiB together, so the replay leaves the comments of laws
and rules out and each space that keeps no two words apart.

| Rewrite | What is wrong |
| --- | --- |
| `gap_twice` | `(a - b) - b` does not give a |
| `moved_past` | `x + 9 < 5` as `x < 5 - 9`, where the word 5 - 9 wraps |
| `scaled_more` | `x / n < k` as `x < k * n + 1` |
| `xor_once` | `x + y - (x and y)` as `xor` |
| `seventh_short` | A factor for `x / 7` that is too far from 2^34 / 7 |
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
