# Count runs

Count groups of equal bytes on the first line. Each uninterrupted group is one run.

:::hint Why start with 256?
Every input byte lies between 0 and 255. Can the first byte match the initial value of `prev`?
:::

```lyren
let env.core.(
  array.(slice),
  num.(u8, u32),
  text.(str),
)

let env.std.io.(println)

let main :=
  | () -> (
    let input := str.bytes "aaabbacca\n";
    println "${runs input 0 256 0}"
  )

let runs : slice u8 -> u32 -> u32 -> u32 -> u32 :=
  | input i prev n when i < slice.len input -> (
    match u32 input[i] with
      | 10              -> n
      | b when b = prev -> runs input (i + 1) b n
      | b               -> runs input (i + 1) b (n + 1)
  )
  | _ _ _ n -> n

```

:::play ex-run
Open in Playground
:::

## Run it {#section-1}

Run with `"aaabbacca\n"` as the argument to `str.bytes`. The output is `5` followed by a newline. Read the five runs in order as `aaa`, `bb`, `a`, `cc` and `a`.

## Compare neighbors {#section-2}

The guard checks that byte `i` exists before reading it. At the end of the slice the last clause returns `n`, even if the line has no LF. Converting the byte to `u32` lets us compare it with 256.

The first `a` differs from 256, so the count becomes 1. The next two match `prev`. The first `b` raises the count to 2 and becomes the new neighbor. A line feed ends the count before the comparison.

## Join two runs {#section-3}

Replace the string with `"aaabbbaaa"`. Then replace the middle three letters with `aaa`. How far does the count fall?

:::answer Check your answer
The first run of the program prints `3` and a newline. Changing the middle removes both boundaries, so all nine letters form one run. You get `1` and a newline.
:::

## Sources {#section-4}

:::sources
[Lyren · Indexing](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#indexing)
:::
