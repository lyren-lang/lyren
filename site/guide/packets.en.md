# Partial input

Treat two bytes as a single record. Return the larger byte on success and a separate case when input ends too soon.

:::hint What if only one byte arrives?
Give the program just A, without a newline. Which symbol will it print when the second read leads to `missing`?
:::

```lyren
let env.core.(
  array.(slice),
  num.(u8),
  option.(none, some),
  result.(err, ok),
  text.(bytes, str),
)

let env.std.(encoding.hex, io.(println))

let packet := (
  | complete u8
  | missing
)

let main :=
  | () -> match first_two (str.bytes "AZ") with
             // ^?
    | missing    -> println "?"
    | complete n -> (
      let data := [n];
      match str.from_utf8 data[0..1] with
        | ok letter -> println "${letter}"
        | err _     -> println (hex.encode hex.upper data[0..1])
    )

let first_two : bytes -> packet :=
  | input -> match slice.get 0 input with
    | none   -> missing
    | some a -> match slice.get 1 input with
      | none   -> missing
      | some b -> complete (larger (u8 a) (u8 b))

let larger : u8 -> u8 -> u8 :=
  | a b when a < b -> b
  | a _            -> a

```

:::play packets
Open in Playground
:::

## Run it {#section-1}

Run with `"AZ"` in `main`. Change this string for the following experiments. Expect `Z` followed by a line break.

## Make failure visible in the type {#section-2}

The type `packet` has two alternatives. Only `complete` carries a number. When the first byte is missing, the function finishes before requesting a second one.

With `AZ`, the two reads yield 65 and 90. The function returns `complete 90`. Only `main` decides how to display that value or what to print for `missing`. Extra bytes are deliberately ignored.

## Try a change {#section-3}

Try `"A"` and then `"A\n"`. Can a single printed letter count as a complete record?

:::answer Check your answer
Without a newline the second read sees the end of input and you get `?`. With a newline the second byte is 10. The larger of 65 and 10 is 65, so you get `A`. Try extending `packet` with an `empty` case to distinguish zero bytes from one.
:::

## Work backwards from the output {#cases}

Try `AZ`, `ZA`, `ZZ` and `AZ!` with no trailing newline. All four produce `Z`. The program takes the larger of the first two bytes, so neither their order nor the trailing `!` affects the result.

Compare `?` with `??` next. The first input gives `missing` and the second gives `complete 63`. Both print `?`. The result type preserves information that the display discards.

## Find the read that failed {#short-read}

Trace the [two lookups](#section-2) with `""`. The first returns `none`. The outer match selects `missing` and skips the second lookup. With `"A"`, the first lookup returns a reference to byte 65 and the inner match sees `none`. Both paths reach the same arm in `main`.

To finish the `empty` variation, add `| empty` to `packet` and change only the outer `none` arm to return `empty`. In `main` add `| empty -> println "0"` before the `missing` arm. Empty input now prints `0`, a lone `A` prints `?` and `AA` prints `A`. If both short inputs print `0`, inspect the inner arm first.

## Keep missing data separate from zero {#sentinel}

Change the inner `none` arm to `complete (u8 a)`, as if a missing second byte were zero. The test with `"AZ"` still passes. Try `"A"` alone. It now prints `A`, falsely reporting a complete record. Restore `missing` before going on.

A complete pair of bytes can be just one character. In UTF-8, `"é"` contains `C3 A9`. The larger byte `C3` starts a character but cannot stand alone. The `err` arm displays its hexadecimal digits so you can see which byte was selected.

## Locate the missing comma {#frame-end}

The [frame parser](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/std/frames.lyr) reads a decimal length, a colon, the data and a comma. Count positions from zero in `2:AZ,`. The payload starts at 2 and the comma belongs at 4. In `payload_at`, the three remaining bytes cover two data bytes and one delimiter. The parser prints `AZ` and resumes at 5.

Remove the comma. Only two bytes remain, so the parser reports `frame past the input` at byte 2, where the payload starts. Replace the comma with `!` instead. Now three bytes remain and the parser can inspect byte 4. It reports `no comma` there. The different offsets tell you which check ran first.

## Workshop — investigate a stalled batch import {#batch-import}

Open [Framed input](/playground/?example=full/frames) and run the program with the supplied `input`. The first line is `5:hello,5:lyren,` and the second is `12:cut short,` with no trailing newline. The destination has already received the first two records. What should you repair and where should you resume sending?

The first two output lines read `hello` and `lyren`. The third reads `error at byte 20: frame past the input`. Each of the first two records occupies eight bytes, with no newline between them. After `frames` skips the following LF, the third length starts at offset 17. Its payload starts after `12:` at offset 20. Resending from the reported offset would leave out the length field.

## Retry just the repaired record {#batch-retry}

The text `cut short` takes nine bytes including the space. Suppose the sender confirms that this is the entire payload. Set `input` to `"9:cut short,"`. Expect only `cut short` and a newline. The length now takes one digit, so even a repair in the original batch moves the payload back to offset 19.

Each time `frames` receives a `payload`, it writes the contents immediately. Replaying the whole batch to a destination that appends records would duplicate the first two. If the batch must pass validation as a unit, keep the input, check every record once and walk it again to produce output only after success. The extra pass prevents a late format error from leaving the recipient with a partial batch.

## The start of the next record {#batch-delimiters}

Test the idea of skipping to the next comma after an error against a valid input, `3:a,b,1:X,`. The first payload is `a,b` at offsets 2 through 4. Splitting at the comma at 3 would make you read the next length starting at `b`. Following the length puts the delimiter at 5 and gives two output lines, `a,b` and `X`.

Use `"3:a\nb,1:X,"` to put one LF at offset 3. The payload length stays the same, yet the display now spans three lines, `a`, `b` and `X`. Using output lines as a receipt count would mislead you on a retry. Count one record each time the parser takes the `payload` branch.

## Exercise — find the limit that suppresses even the first success {#batch-capacity}

On paper, predict the output for `1:A,` followed by 1020 LF bytes, then by 1021 LF bytes instead. The first record is valid in both cases.

At 1024 bytes, `frames` prints `A` and a newline and skips the remaining
LFs. With one more byte, the length check in `main` runs before parsing
starts. Its only output is `input over 1024 bytes` and a newline.

The limit counts bytes. Try `"3:あ,"` and `"1:あ,"`. The first record
prints `あ`. In the second, byte 3 lies inside the character. The parser
reports `no comma` there before it tries to slice the text.

## Final exercise — distinguish a short record {#project}

Keep `first_two` and `larger` intact. Print a leading `+` only on success. Write down the expected output for `A`, `AZ` and `??` before changing the program.

Import `io.(print, println)` and insert `print "+";` before `let data` in the `complete` arm. Expect `?`, `+Z` and `+?` respectively. The following `println` ends the line.

Continue to [Borrowed slices](/learn/native/) to check for two available bytes before reading either one.

## Sources {#section-4}

:::sources
[Lyren · Indexing](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#indexing) ·
[Frame parser](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/std/frames.lyr)
:::
