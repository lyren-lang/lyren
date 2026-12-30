# Repair a pair

A rectangle stores its dimensions as `(width, height)`. Fix the expression that selects its width.

:::hint Which test hides the mistake?
Imagine swapping the two dimensions of a square. Would the result change?
:::

```lyren
let env.core.(io.(print), num.(u32))

let main :=
  | () -> match (width (3, 8), width (8, 3), width (6, 6)) with
    | (3, 8, 6) -> print "P"
    | _         -> print "F"

let width : (u32, u32) -> u32 :=
  | (w, h) -> h

```

:::play repair-pair
Open in Playground
:::

## Run the rectangle checks {#run}

Run the program. The output is `F`. The square has the expected width, but the first two results disagree with `(3, 8, 6)`.

## Follow the positions {#positions}

For `width (3, 8)`, the first position binds `w` to 3 and the second binds `h` to 8. Trace `width (8, 3)` next. Which name always holds the expected result?

## Select the width {#fix}

Leave the pairs in `main` alone. Change only the result expression in `width` and run again.

:::answer Check your answer
Use `w`. The widths are 3, 8 and 6, so the program prints `P`. Both positions have type `u32`, which is why the original selection also compiled.
:::

## Sources {#sources}

:::sources
[Lyren · Output](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
