# Swap neighbors

Group the bytes of the first line in pairs. Try ASCII text first. Print each pair in reverse order.

:::hint What happens to an odd byte?
Find both calls to `finish`. What does it append when `pending` holds a byte?
:::

```lyren
let env.core.(
  array.(slice, vec),
  effect.(fail, state),
  failure.(oom),
  mem.(alloc, arena, mut),
  num.(u8, u32),
  option.(none, option, some),
  result.(err, ok),
  text.(bytes, str),
)

let env.std.(encoding.hex, io.(println))

let main :=
  | () -> (
    let room := arena 4294967295;
    let out : vec u8 := mut (vec.empty_in room ());
    pairs (str.bytes "ABCDE\n") 0 none out;
    match str.from_utf8 (vec.view out) with
      | ok line -> println "${line}"
      | err _   -> println (hex.encode hex.upper (vec.view out))
  )

let pairs : bytes -> u32 -> option u8 -> mut (vec u8) -> () / state, alloc, fail oom :=
  | input i pending out when i < slice.len input -> (
    match (input[i], pending) with
      | (10, _)     -> finish pending out
      | (a, none)   -> pairs input (i + 1) (some a) out
      | (b, some a) -> (
        add b out;
        add a out;
        pairs input (i + 1) none out
      )
  )
  | _ _ pending out -> finish pending out

let finish : option u8 -> mut (vec u8) -> () / state, alloc, fail oom :=
  | (some a) out -> add a out
  | none _       -> ()

let add : u8 -> mut (vec u8) -> () / state, alloc, fail oom :=
  | byte out -> match vec.push byte out with
    | ok _  -> ()
    | err _ -> fail (oom ())

```

:::play ex-pair
Open in Playground
:::

## Run it {#section-1}

With `"ABCDE\n"` in `main`, expect `BADCE` and a newline. Within each of the pairs `AB` and `CD`, the two bytes change places. The last `E` stays put.

## Stop between reads {#section-2}

The first byte becomes `some a`. When the next byte `b` arrives, the program appends `b` and then `a` to the vector. It passes `none` to the next call. At a line feed or the end of the slice, `finish` appends any waiting byte exactly once.

The program rearranges bytes. Try `"é"`. Its two UTF-8 bytes `C3 A9` become `A9 C3`, which cannot form a UTF-8 string. In that case the program shows the bytes in hexadecimal as `A9C3`.

## Give the last byte a partner {#section-3}

Try `"ABCDEF"` without a trailing newline. Then use the original output `BADCE` as input.

:::answer Check your answer
The new pair `EF` becomes `FE`, giving `BADCFE`. Swapping `BA` and `DC` internally a second time restores `ABCDE`. Both results end with a newline.
:::

## Sources {#section-4}

:::sources
[Lyren · Indexing](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#indexing)
:::
