# バイト値を直す

0 から 9 までの数を，対応する数字の ASCII コードに変換します．`digit` の式をひとつ直しましょう．

:::hint 数字の並びはどこから始まる？
`n` に 0 を入れると，足し算の結果にどの部分が残るでしょうか．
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
Playground で開く
:::

## 3 件のテストを実行する {#run}

実行してみましょう．パターン `(48, 53, 57)` は 0，5，9 に対応するバイト値です．三つとも一致すると `P`，一つでも違えば `F` が表示されます．最初は `F` です．

## 数字の先頭の値を求める {#offset}

数字の `5` のバイト値は 53 です．53 から 5 を引いて，数字の並びの先頭の値を求めましょう．`9` のバイト値 57 から 9 を引いても同じ値になるでしょうか．

## 変換式を直す {#fix}

`main` のテストはそのままにして，`digit` の矢印の右側を書き換え，もう一度実行します．

:::answer 答えを確認する
`48 + n` に直します．結果は順に 48，53，57 となり，`P` が表示されます．元の式ではどの数字もバイト値が 1 ずつ大きくなっていました．
:::

## 参照資料 {#sources}

:::sources
[Lyren · 出力](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
