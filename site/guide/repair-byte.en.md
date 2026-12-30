# Repair a byte

Turn a number from 0 to 9 into the ASCII byte for the corresponding digit. Fix one expression in `digit`.

:::hint Where does the sequence start?
Substitute 0 for `n`. Which part of the expression survives the addition?
:::

```lyren
let env.core.(io.(print), num.(u32))

let main :=
  | () -> match (digit 0, digit 5, digit 9) with
    | (48, 53, 57) -> print "P"
    | _            -> print "F"

let digit : u32 -> u32 :=
  | n -> 49 + n

```

:::play repair-byte
Open in Playground
:::

## Run the three checks {#run}

Run the program. The pattern `(48, 53, 57)` lists the expected bytes for 0, 5 and 9. If all three match, the program prints `P`. Any other triple gives `F`, which you see now.

## Find the offset {#offset}

The byte for `5` is 53. Subtract 5 to find the start of the digit sequence. Try the same calculation with `9` and 57. Do you get the same starting byte?

## Repair the digit expression {#fix}

Keep the tests in `main` intact. Change the expression after the arrow in `digit` and run again.

:::answer Check your answer
Use `48 + n`. The three results are 48, 53 and 57, so the program prints `P`. The original expression shifted every digit up by one byte.
:::

## Sources {#sources}

:::sources
[Lyren · Output](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
