# Ordered guards

Read the first byte of a string and decide whether it is an ASCII digit. The order of the guards lets you test one boundary at a time.

:::hint Which branch handles empty input?
Look for the clause that handles `none` before the guards compare any bytes.
:::

```lyren
let env.core.(
  array.(slice),
  mem.(ref),
  num.(u8),
  option.(none, option, some),
  text.(str, string),
)

let env.std.io.(println)

let main :=
  | () -> (
    let input := str.bytes "7";
    println (classify (slice.get 0 input))
          // ^?
  )

let classify : option (ref u8) -> string :=
  | none               -> "-"
  | some b when b < 48 -> "?"
  | some b when b < 58 -> "D"
  | some _             -> "?"

```

:::play guards
Open in Playground
:::

## Run it {#section-1}

Run with `"7"` in `main`. Edit this string for each experiment. Expect `D` followed by a line break.

## Trace the first match {#section-2}

`str.bytes` gives a view of the UTF-8 bytes. The first byte of `"7"` is 55. The lookup returns `some b`, with `b` referring to that byte. The pattern `none` fails, as does `55 < 48`. The next guard succeeds because `55 < 58`. The result is `"D"`.

The earlier guard already ruled out everything below 48. Only values from 48 through 57 can reach the digit clause.

## Try a change {#section-3}

Try `/`, `0`, `9` and `:` separately. Now swap the two guarded lines and try `/` again.

:::answer Check your answer
The original answers are `?`, `D`, `D` and `?`. The slash has value 47, so the swapped test `47 < 58` accepts it too early. Restore the lower bound first.
:::

## Choose a byte by index {#read}

Try `"7A"`. The zero in `slice.get 0 input` selects the first byte. Change just the index to 1 to select `A`. You get `?`. Change it to 2 to go past both bytes and you get `-`.

A lookup leaves the input unchanged. In [streams](/learn/streams/) the
next call receives the next index. Compare [S0](/learn/s0/#eof), where
each call to `read 0` advances the input and ignores its argument.

## Tell an empty string from a blank line {#empty}

Restore index 0. The empty string `""` has no byte there, so `slice.get` returns `none` and the first clause gives `-`.

Try `"\n"`. The line feed has value 10, so `10 < 48` succeeds and you get `?`.

## An upper bound that leaves out 9 {#upper-bound}

Suppose `7` still gives `D` but `9` gives `?`. In the [boundary experiment](#section-3), keep the lines in their original order and change `b < 58` to `b < 57`. Walk through the last two digits.

- `8` is 56. It passes the lower boundary and `56 < 57` succeeds.
- `9` is 57. It reaches the same guard, but `57 < 57` fails. The final clause returns `"?"`.
- `:` is 58. It also reaches the final clause, just as it did before.

Restore 58, the first value you want to exclude. Test both `9` and `:`. Raising the limit to 59 would fix the digit while accidentally admitting the colon.

## Read twice and predict both marks {#two-reads}

Replace the `println` line with `println "${classify (slice.get 0 input)}${classify (slice.get 1 input)}"`. Try `"7"` first. What if you use the same index twice?

The second lookup finds no byte, so you get `D-`. With index 0 in both places you get `DD`. Restore indices 0 and 1. The string `"7\n"` gives `D?` because the [second byte is 10](#empty). Empty input gives `--`.

## Keep the digit you recognized {#echo-digit}

Return to one lookup. Interpolating the digit in `classify` allocates a string and can run out of memory. In the `env.core` imports, replace `mem.(ref)` with `effect.(fail), failure.(oom), mem.(alloc, ref)`. In the type of `classify`, change `-> string :=` to `-> string / alloc, fail oom :=`.

Replace `"D"` with `"${u8 b - 48}"`. The guard order guarantees a byte from 48 through 57, so subtracting the [ASCII offset](/learn/hello/#decimal-digits) gives a number from 0 through 9.

For `"7"`, the byte is 55. The subtraction gives the number 7 and interpolation writes that number as the digit `7`. Try `"/"` and `":"` too. Neither reaches the subtraction.

## Workshop — capitalize parts labels {#guards-labels}

Prepare labels for a shelf. Open [uppercase.lyr](/playground/?example=full/uppercase)
and run the program with `"hello, playground\n"`. The result is
`HELLO, PLAYGROUND` and a newline. The comma and space stay in place.

Set `input` to `"az-19 B"`. The loop appends the result of `upper` to a
vector for each byte. It turns the vector back into text after the last
byte. How can one guard check both ends of the lowercase alphabet?

## Measure the distance from a {#guards-distance}

In `byte - 97 < 26`, the 97 is the position of `a`. Counting from there puts `a` itself at 0 and `z` at 122 minus 97, or 25. Both distances are below 26, so subtract 32 from each original value. The results are 65 and 90, giving the label `AZ-19 B`. The two subtractions serve different purposes. One tests membership and the other produces the output.

The hyphen has value 45. Here `byte` has type `u8`, so subtracting 97
wraps around to 204. That fails the comparison with 26. The last arm
keeps the original 45. The bytes of a multibyte character also fall
outside the lowercase range. Try `"あéx"` to get `あéX`.

## Preserve the x between dimensions {#guards-dimensions}

The printer asks to keep the lowercase letter in dimensions like `3x4`. Insert `| 120 -> 120` immediately before the guard in `upper`. The 120 stands for `x`. Now `ab 3x4` becomes `AB 3x4`. Move that line just below the guard. By the time you reach it, the guard has already handled 120 as a lowercase letter at distance 23. The result is `AB 3X4`.

Putting the exception first is convenient if you want to preserve every `x`. What happens in a warehouse where part numbers can contain an `x` too?

## Exercise — distinguish a separator from a letter {#guards-context}

Restore the exception to first place and enter `ax 3x4 3xa`. If only an `x` between digits should survive, where does the rule go wrong? Would remembering the previous byte suffice?

The rule gives `Ax 3x4 3xA`. The target is `AX 3x4 3XA`. The last two items share the prefix `3x`. When a digit precedes an `x`, hold off on writing the letter. Write 120 if the next byte is a digit and 88 otherwise. Remember to process the byte you inspected too. For `3xa`, capitalize the a after writing X. If the input ends with `3x`, write the pending capital X before stopping.

## Sources {#section-4}

:::sources
[Lyren · Indexing](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#indexing) ·
[Part labels](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/std/uppercase.lyr)
:::
