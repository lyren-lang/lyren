# 隣り合う値を交換する

最初の 1 行を 2 バイトずつ組にし，組ごとに順序を入れ替えて出力します．まずは ASCII で試しましょう．

:::hint 1 バイト余ったら？
`finish` を呼ぶ 2 か所を探しましょう．`pending` に 1 バイト残っていると，何が追加されますか．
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
Playground で開く
:::

## 実行する {#section-1}

`main` の文字列が `"ABCDE\n"` なら，出力は `BADCE` と改行です．`AB` と `CD` はそれぞれ順序が逆になり，最後の `E` は元の位置に残ります．

## 2 回の読み取りを追う {#section-2}

最初のバイトを `some a` として取っておきます．次のバイト `b` が来たら，ベクターに `b`，`a` の順に追加し，次の呼び出しには `none` を渡します．改行かスライスの末尾に達すると，`finish` が残ったバイトを 1 回だけ追加します．

このプログラムが並べ替えるのはバイトです．`"é"` を試しましょう．UTF-8 の 2 バイト `C3 A9` が `A9 C3` になり，UTF-8 の文字列として読めなくなります．その場合はバイト列を十六進数で `A9C3` と表示します．

## 最後のバイトにも相手を作る {#section-3}

末尾に改行を付けずに `ABCDEF` を試しましょう．次に元の出力 `BADCE` を入力してみてください．

:::answer 答えを確認する
新しい組 `EF` が `FE` に変わり，`BADCFE` になります．`BADCE` では `BA` と `DC` をそれぞれもう一度入れ替えるので，`ABCDE` に戻ります．どちらも最後に改行されます．
:::

## 参照資料 {#section-4}

:::sources
[Lyren · Indexing](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#indexing)
:::
