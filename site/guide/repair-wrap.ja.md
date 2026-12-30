# 値を取り出す

`tickets` はチケットの枚数を包んだ値です．`unpack` で中の数を取り出し，そのまま返しましょう．

:::hint 12 はどこに入る？
`tickets 12` とパターン `tickets n` を見比べます．12 に対応する名前はどれでしょうか．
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
Playground で開く
:::

## 包んで取り出すテストを実行する {#run}

実行してみましょう．各テストでは枚数を包んでから取り出し，元の数と比べます．一致するのは 0 枚のときだけなので，`F` が表示されます．

## 値を取り出すパターンを読む {#pattern}

`new u32` でチケットの枚数専用の型を作ります．`unpack` のパターンで中身を取り出します．型 `tickets -> u32` を見ると，数値を返せばよいと分かります．

## 元の枚数を返す {#fix}

`unpack` の矢印の右側だけを書き換え，3 件のテストを再実行します．

:::answer 答えを確認する
`n` に直します．パターンが `n` に結び付ける値は順に 0，1，12 です．どれも元の枚数と一致し，`P` が表示されます．
:::

## 参照資料 {#sources}

:::sources
[Lyren · 出力](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
