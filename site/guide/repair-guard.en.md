# Fix a boundary

A tray holds up to eight cups. Make `fits` return `true` if every cup fits and `false` otherwise.

:::hint Which tray is exactly full?
Try the middle test by hand. Is 8 strictly less than 8?
:::

```lyren
let env.core.(
  bool.(bool, false, true),
  io.(print),
  num.(u32),
)

let main :=
  | () -> match (fits 7, fits 8, fits 9) with
    | (true, true, false) -> print "P"
    | _                   -> print "F"

let fits : u32 -> bool :=
  | n -> match n with
    | _ when n < 8 -> true
    | _            -> false

```

:::play repair-guard
Open in Playground
:::

## Test both sides of the limit {#run}

Run the program. You see `F`. Seven cups fit and nine overflow. Those two answers already match the first and last entries of `(true, true, false)`.

## Trace the full tray {#limit}

When the guard after `when` is false, the last arm returns `false`. Follow that path for eight cups. Which number is the first one that should take this path?

## Include the last cup {#fix}

Change just the guard. Run again with all three tests in place.

:::answer Check your answer
Use `n < 9`. Both 7 and 8 pass the guard, while 9 reaches the last arm. All three answers match and the output is `P`.
:::

## Sources {#sources}

:::sources
[Lyren · Output](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
