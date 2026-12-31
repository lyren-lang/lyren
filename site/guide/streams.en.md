# A stream of bytes

Change each dot in a string to a hash. Scan the bytes one at a time and
print the text between dots in whole pieces. This lets a single loop
handle both ASCII and Japanese text.

:::hint What happens at each dot?
In `A..B.`, what text lies between the first two dots? Predict how many
hashes the program will print there.
:::

```lyren
let env.core.(
  array.(slice),
  effect.(diverge, fail, log),
  failure.(oom),
  io.(print),
  mem.(alloc),
  num.(u32),
  option.(none, some),
  result.(err, ok),
  text.(str),
)

let input := "A..B.\n"

let main :=
  | () -> example input

let example : str -> () / log, diverge, alloc, fail oom :=
  | text -> (
    let count := scan text 0 0;
              // ^?
    ()
  )

// The bytes before start are already on the screen.
// The bytes from start to i contain no dots.
let scan : str -> u32 -> u32 -> u32 / log, diverge, alloc, fail oom :=
  | text start i -> match slice.get i (str.bytes text) with
    | none -> (emit text start i; i)
    | some b when b = 46 -> (
      emit text start i;
      print "#";
      scan text (i + 1) (i + 1)
    )
    | some _ -> scan text start (i + 1)

let emit : str -> u32 -> u32 -> () / log, alloc, fail oom :=
  | text start end -> match str.slice start end text with
    | ok part -> print "${part}"
    | err _   -> ()

```

:::play streams
Open in Playground
:::

## Run it {#section-1}

Run the example. The input `"A..B.\n"` gives `A##B#` followed by a newline.
Edit `input` to try `".A."`, then `""`. The first gives `#A#`. The empty
string produces no output.

## Values that outlive a recursive call {#section-2}

`scan` keeps two byte offsets. Everything before `start` has already been
printed. From `start` up to `i`, the program has seen no dots. The next
lookup is [at index `i`](/learn/guards/#read).

- On an ordinary byte, advance only `i`.
- At a dot, print the waiting text and a hash. Start the next piece just
  after the dot.
- At `none`, print the last piece and return the number of bytes visited.

Each recursive call is the last operation in its arm. This is called tail
recursion. Both offsets are ready when the next call starts. Compare that
with returning `1 + scan ...`, which would leave an addition waiting in
each call.

## Try a change {#section-3}

Replace only the dots with exclamation marks. What does `"A..B.\n"` print?

:::answer Check your answer
Change `print "#"` to `print "!"`. You get `A!!B!` and the newline.
The byte the program looks for is still 46.
:::

## Trace a recursive call on paper {#trace}

Try `"A."`. Starting at (0, 0), byte 65 advances the positions to (0, 1).
Byte 46 ends the first piece. The slice from 0 to 1 gives `A`, then the
program prints `#` and continues at (2, 2). The final slice is empty.

The return value 2 stays in `count`. To display it, change the last
`()` in `example` to `print "${count}"`. The output becomes `A#2`.

## Count reads for a Japanese character {#utf8}

Try `"あ."` with the counter visible. UTF-8 encodes `あ` as 227, 129 and
130. The dot follows at byte 3. The result is `あ#4`.

Why can we slice at each dot? No byte of a multibyte UTF-8 character can
equal 46. Both sides of a dot are character boundaries, as are the start
and end of the string. Slicing at every byte would cut `あ` in the middle.
The error arm in `emit` handles an invalid range if you change the offsets.

## Account for the last read {#last-read}

Return to [the sample input](#section-1). After the last dot, `start` and
`i` are both 5. The next byte is 10, a newline. At index 6, `slice.get`
returns `none`, so `emit` prints that newline. Six bytes took seven lookups.

Remove the newline. The lookup at 5 now returns `none` and the last piece
is empty. Compare the [S0 loop](/learn/s0/#eof), where `read 0` advances
the input and a special number marks the end.

## Find the missing bytes {#extra-read}

If `"A.B."` prints just `##`, check the first argument after `text` in
`emit text start i`. Passing `i` twice would give an empty slice at both
dots. The hash would still appear each time.

Try `"A.B"` too. The last `B` has no dot after it. Only the call to `emit`
in the `none` arm can print that final piece. Restoring both calls gives
`A#B#` and `A#B`.

## Count replacements instead of bytes {#replacements}

How many dots are replaced in `"#..A"`? Counting hashes in the output
`###A` gives three, but one was already there.

Give `scan` one more `u32` argument, `dots`, starting at 0. Pass
`(dots + 1)` in the arm for 46 and `dots` in the other recursive call.
Return `dots` after printing the final piece. The counts after each byte
are 0, 1, 2 and 2. Both calls are still in [tail position](#section-2).

## Workshop — count words in a manuscript delivered in parts {#word-tally}

A long manuscript arrives in several pieces. You want to discard each piece as it arrives and still report lines, words and bytes for the whole manuscript. Open [Lines, words and bytes](/playground/?example=full/count) and find the string named `input`. Run it in one piece first. The first line reads `one two` and the second reads `three`. Both end with a newline.

Work out the three fields of the `tally` returned to `main`. There are two LF bytes for `line_end` to count and three words. The first line takes eight bytes including the space and LF, the second six. Expect `2 3 14` followed by a newline. Delete just the last LF and you get `1 3 13`. You can still see two lines on screen. This counter measures line endings.

## Decide what to carry across a break {#word-carry}

Pause after the first five bytes, `one t`. The tally already reads `(0, 2, 5)`. How can we have two words before we finish reading `two`? The only time `word_start` returns 1 is when the previous place was `gap` and the current one is `word`. The `t` after the space already qualifies.

To process the next byte, `w`, we need to remember that the previous place was `word`. Find where the tail call in `count` passes `here` as the next `before`. Carry that value along with the tally on paper. Neither `w` nor `o` starts another word. We can forget the spelling and have nothing left to settle if input ends in the middle of a word.

## Combine independent counts {#word-merge}

Now run just the remaining nine bytes as fresh input. The initial state is `gap`, so the program counts `wo` and `three` and prints `2 2 9`. Adding the first piece gives `2 4 14`. To count the pieces independently, we need a way to detect a word counted twice when we join the results.

For each nonempty piece, keep the classifications that `place_of` gives its first and last bytes. Subtract one word from the sum only when the last byte on the left and the first on the right both classify as `word`. Here `t` and `w` qualify, restoring the original three words. Skip empty pieces and join their neighbors directly.

## Exercise — change the separator {#word-separators}

Split `red.blue` just after the dot, with no final newline. How many words do the pieces give together? Try replacing the dot with a single tab.

Only 9, 10 and 32 map to `gap` in `place_of`. The dot is 46, so the two single words join to give `0 1 8`. A tab is 9, so the left piece ends in `gap` and simple addition gives `0 2 8`. If punctuation should separate words too, use the same classification rule for counting and joining.

## Sources {#section-4}

:::sources
[S0 · Nested calls](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/s0/README.md#nested-calls) ·
[Lines, words and bytes](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/std/count.lyr)
:::
