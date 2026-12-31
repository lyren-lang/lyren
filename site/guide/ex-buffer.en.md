# Reverse a buffer

Read up to 16 bytes of the first line and reverse them in place. Try ASCII text so each letter occupies one byte.

:::hint Which byte stays put?
In a five-byte word, swap the first and last bytes, then the second and fourth. What remains?
:::

```lyren
let env.core.(
  array.(array, slice),
  effect.(fail, log, state),
  failure.(oom),
  mem.(alloc, mut),
  num.(u8, u32),
  option.(none, some),
  result.(err, ok),
  text.(bytes, str),
)

let env.std.(encoding.hex, io.(println))

let main :=
  | () -> (
    let buf := mut [u8 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    let n   := fill (str.bytes "straw\n") buf 0;
    reverse buf 0 n;
    show buf[0..16] n
  )

let fill : bytes -> mut (array u8 16) -> u32 -> u32 / state :=
  | input buf i when i < 16 -> (
    match slice.get i input with
      | none    -> i
      | some 10 -> i
      | some b  -> (
        buf[i] := u8 b;
        fill input buf (i + 1)
      )
  )
  | _ _ i -> i

let reverse : mut (array u8 16) -> u32 -> u32 -> () / state :=
  | buf lo hi when 1 < hi ∧ lo < hi - 1 ∧ hi ≤ 16 -> (
    let last  := hi - 1;
    let saved := buf[lo];
    buf[lo] := buf[last];
    buf[last] := saved;
    reverse buf (lo + 1) (hi - 1)
  )
  | _ _ _ -> ()

let show : bytes -> u32 -> () / log, alloc, fail oom :=
  | data n when n ≤ slice.len data -> (
    let result := data[0..n];
    match str.from_utf8 result with
      | ok line -> println "${line}"
      | err _   -> println (hex.encode hex.upper result)
  )
  | _ _ -> println "invalid length"

```

:::play ex-buffer
Open in Playground
:::

## Run it {#section-1}

With `"straw\n"` in `main`, expect `warts` and a newline. The middle `r` stays put. An empty input produces just a newline.

## Move both ends inward {#section-2}

`fill` returns 5, so `hi` starts one past the last byte. Save the byte at `lo` before overwriting it with the byte at `hi - 1`. The next call skips both positions. Once fewer than two bytes remain, `show` reads the first `n` bytes of the same buffer in index order.

The program rearranges bytes. Try `"é"`. Its two UTF-8 bytes `C3 A9` become `A9 C3`, which cannot form a UTF-8 string. In that case the program shows the bytes in hexadecimal as `A9C3`.

## Fill every slot {#section-3}

Try `"abcdefghijklmnopq"`. Will the output start with `q` or `p`?

:::answer Check your answer
You get `ponmlkjihgfedcba` and a newline. The byte at index 15 is `p`. At index 16 the capacity check stops `fill` before it reads `q`.
:::

Try `"0123456789abcdeé"`. The first 15 bytes leave one slot for `é`. Only `C3` fits, so the reversed bytes start with `C3 65`. The program prints `C3656463626139383736353433323130`.

## Sources {#section-4}

:::sources
[Lyren · Indexing](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#indexing)
:::
