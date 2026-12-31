# 連続する値を数える

最初の 1 行で，同じバイト値が続く部分をひとまとまりとして，まとまりの数を求めます．

:::hint なぜ 256 から始める？
入力の各バイトは 0 から 255 までの値を取ります．最初のバイトが `prev` の初期値と一致することはあるでしょうか．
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
Playground で開く
:::

## 実行する {#section-1}

`str.bytes` に `"aaabbacca\n"` を渡すと，`5` と改行が出力されます．左から `aaa`，`bb`，`a`，`cc`，`a` の 5 組に分かれます．

## 直前の値と比べる {#section-2}

ガードで位置 `i` にバイトがあることを確かめてから読みます．改行がなくても，末尾に達すると最後の節が `n` を返します．バイトを `u32` に変換すると 256 と比較できます．

最初の `a` は 256 と異なるので，ここで 1 組目です．続く 2 文字は `prev` と一致します．最初の `b` で 2 組目に入り，次からはこの `b` と比べます．改行が来たら比較の前に数を返します．

## まとまりをつなげる {#section-3}

文字列を `"aaabbbaaa"` に変えて試しましょう．次に中央の 3 文字を `aaa` に変えると，まとまりはいくつ減るでしょうか．

:::answer 答えを確認する
最初の出力は `3` と改行です．中央を変えると両側の境目が消え，9 文字がひと続きになります．出力は `1` と改行です．
:::

## 参照資料 {#section-4}

:::sources
[Lyren · Indexing](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#indexing)
:::
