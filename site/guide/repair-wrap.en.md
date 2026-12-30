# Unwrap a value

A `tickets` value holds a ticket count. Make `unpack` return the number it received inside the wrapper.

:::hint Where does 12 go?
Line up `tickets 12` with the pattern `tickets n`. Which name takes the place of 12?
:::

```lyren
let env.core.(io.(print), num.(u32))

let tickets := new u32

let main :=
  | () -> match (unpack (tickets 0), unpack (tickets 1), unpack (tickets 12)) with
    | (0, 1, 12) -> print "P"
    | _          -> print "F"

let unpack : tickets -> u32 :=
  | (tickets n) -> 0

```

:::play repair-wrap
Open in Playground
:::

## Run the round trip {#run}

Each check wraps a count, unwraps it and compares it with the original. You see `F` because only zero makes the round trip.

## Read the wrapper pattern {#pattern}

`new u32` gives ticket counts their own type. In `unpack`, the pattern opens the wrapper. The signature `tickets -> u32` tells you to return a plain number.

## Return the stored count {#fix}

Replace only the expression after the arrow in `unpack`. Run the three checks again.

:::answer Check your answer
Use `n`. The pattern binds it to 0, 1 and 12 in turn. All three counts come back unchanged, so the program prints `P`.
:::

## Sources {#sources}

:::sources
[Lyren · Output](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
