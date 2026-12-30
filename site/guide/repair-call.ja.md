# 引数を直す

時間と分を受け取って，合計何分かを求めます．`minutes` の中で関数に渡す引数をひとつ直しましょう．

:::hint 単位を変えるのはどちら？
`minutes 2 15` のうち，すでに分で表されているのはどちらでしょうか．
:::

```lyren
let env.core.(io.(print), num.(u32))

let main :=
  | () -> match (minutes 0 7, minutes 1 0, minutes 2 15) with
    | (7, 60, 135) -> print "P"
    | _            -> print "F"

let minutes : u32 -> u32 -> u32 :=
  | hours extra -> convert extra + extra

let convert : u32 -> u32 :=
  | hours -> hours * 60

```

:::play repair-call
Playground で開く
:::

## 合計時間のテストを実行する {#run}

実行すると，三つの合計が `(7, 60, 135)` に一致するまでは `F` が，一致すると `P` が表示されます．

## ちょうど 1 時間の場合を追う {#units}

`minutes 1 0` を呼ぶときの `hours` と `extra` の値を書き出します．`convert` に渡る値を追ってみましょう．1 時間あるのに，掛け算の結果が 0 になるのはなぜでしょうか．

## 時間を表す値を渡す {#fix}

`convert` の引数だけを変えます．2 時間 15 分の結果を予想してから，もう一度実行しましょう．

:::answer 答えを確認する
`convert hours + extra` に直します．2 に 60 を掛けた 120 に 15 を足すと 135 です．最初の 2 件も 7 と 60 になり，3 件とも正解で `P` が表示されます．
:::

## 参照資料 {#sources}

:::sources
[Lyren · 出力](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
