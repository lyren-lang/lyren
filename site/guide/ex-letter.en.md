# Classify a letter

Turn the first line of ASCII input into a row of marks. Use `U` for uppercase letters, `L` for lowercase letters and a dot for everything else.

:::hint Where does the underscore belong?
Its byte value is 95. Compare it with the last uppercase letter `Z` (90) and the first lowercase letter `a` (97).
:::

```lyren
let env.core.(
  array.(slice),
  effect.(log),
  num.(u8, u32),
  text.(bytes, str, string),
)

let env.std.io.(print, println)

let main :=
  | () -> scan (str.bytes "Az9_B\n") 0

let scan : bytes -> u32 -> () / log :=
  | input i when i < slice.len input -> (
    match input[i] with
      | 10 -> println ""
      | b  -> (
        print (label b);
        scan input (i + 1)
      )
  )
  | _ _ -> println ""

let label : u8 -> string :=
  | b when b < 65  -> "."
  | b when b < 91  -> "U"
  | b when b < 97  -> "."
  | b when b < 123 -> "L"
  | _              -> "."

```

:::play ex-letter
Open in Playground
:::

## Run it {#section-1}

Run with `"Az9_B\n"` in `main`. The scan stops at the first line feed or the end of the slice. Expect `UL..U` followed by a newline. The two dots line up with `9` and `_`.

## Follow the guards in order {#section-2}

For `A`, the test `b < 65` fails and `b < 91` succeeds. That leaves exactly 65 through 90 for the arm that returns `"U"`. The next guard catches the punctuation between uppercase and lowercase letters before it can reach the arm for `L`.

## Test the edges {#section-3}

Replace the string with `"@AZ[az{"`. Predict the marks. Then change `b < 91` to `b < 90`. Which letter loses its mark?

:::answer Check your answer
The original prints `.UU.LL.` and a newline. With the smaller bound, `Z` reaches the guard `b < 97` and gets a dot. The result is `.U..LL.` and a newline.
:::

## Sources {#section-4}

:::sources
[Lyren · Indexing](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#indexing)
:::
