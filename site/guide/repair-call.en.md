# Fix an argument

Convert a duration in hours and minutes to a total in minutes. One call in `minutes` passes the wrong argument.

:::hint What needs converting?
In `minutes 2 15`, which number is already in minutes?
:::

```lyren
let env.core.(io.(print), num.(u32))

let main :=
  | () -> match (minutes 0 7, minutes 1 0, minutes 2 15) with
    | (7, 60, 135) -> print "P"
    | _            -> print "F"

let minutes : u32 -> u32 -> u32 :=
  | hours extra -> convert extra + extra

let convert : u32 -> u32 :=
  | hours -> hours * 60

```

:::play repair-call
Open in Playground
:::

## Run the duration checks {#run}

Run the program. It prints `F` until the three totals match `(7, 60, 135)`. Then it prints `P`.

## Trace one hour {#units}

For `minutes 1 0`, write down the values of `hours` and `extra`. Follow the argument into `convert`. Why does the multiplication give zero for a whole hour?

## Pass the right quantity {#fix}

Change only the argument to `convert`. Predict the result for two hours and fifteen minutes before running again.

:::answer Check your answer
Use `convert hours + extra`. Multiplying 2 by 60 gives 120, then adding 15 gives 135. The first two calls return 7 and 60. All three pass and you see `P`.
:::

## Sources {#sources}

:::sources
[Lyren · Output](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
