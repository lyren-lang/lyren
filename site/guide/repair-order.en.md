# Reorder clauses

Pack up to eight books in boxes of four. An empty order needs no box. Fix the order of the clauses in one `match` expression.

:::hint Which clauses accept zero?
Start at the top and stop at the first match. Does the search reach the literal 0?
:::

```lyren
let env.core.(io.(print), num.(u32))

let main :=
  | () -> match (boxes 0, boxes 4, boxes 5) with
    | (0, 1, 2) -> print "P"
    | _         -> print "F"

let boxes : u32 -> u32 :=
  | n -> match n with
    | _ when n < 5 -> 1
    | 0            -> 0
    | _            -> 2

```

:::play repair-order
Open in Playground
:::

## Run three orders {#run}

Run the program. You see `F`. Four books need one box and five need two. Check the remaining order by hand.

## Spot the overlap {#overlap}

Zero satisfies `n < 5`. The first clause returns 1 immediately, even though a later clause names zero explicitly.

## Give the exception priority {#fix}

Move one whole clause inside `boxes`. Keep each result with its pattern and run again.

:::answer Check your answer
Use `match n with | 0 -> 0 | _ when n < 5 -> 1 | _ -> 2`. Zero now gets its own clause. The other orders still use one and two boxes, so you see `P`.
:::

## Sources {#sources}

:::sources
[Lyren · Output](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
