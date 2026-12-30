# Count a list

Make `count` return the number of elements in a list. Every element counts, including zero.

:::hint How long is a list containing only 7?
Compare `link (7, empty)` with `link (0, empty)`. Should changing the value change the length?
:::

```lyren
let env.core.(io.(print), num.(u32))

let chain := (
  | empty
  | link (u32, chain)
)

let main :=
  | () -> (
    let three := link (0, link (0, link (3, empty)));
    match (count empty, count (link (7, empty)), count three) with
      | (0, 1, 3) -> print "P"
      | _         -> print "F"
  )

let count : chain -> u32 :=
  | empty          -> 0
  | link (x, rest) -> x + count rest

```

:::play repair-list
Open in Playground
:::

## Run the length checks {#run}

Run the program. You see `F`. The empty list passes. So does `three`, because the sum of 0, 0 and 3 happens to equal the length of the list.

## Separate the first item {#head}

The pattern `link (x, rest)` takes one element off the front. For `link (7, empty)`, the rest is `empty`. Adding `x` to the length of that empty list gives 7.

## Count each item once {#fix}

Keep the empty case and the call on `rest`. Change the addition in the second clause and run again.

:::answer Check your answer
Use `1 + count rest`. Each nonempty list adds 1 to the count of the rest. The lengths are 0, 1 and 3, so the program prints `P`.
:::

## Sources {#sources}

:::sources
[Lyren · Output](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
