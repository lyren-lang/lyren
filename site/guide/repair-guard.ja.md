# 境界を直す

トレーにはカップが 8 個まで載ります．全部載るときは `true`，載りきらないときは `false` を返すように `fits` を直しましょう．

:::hint ちょうど満杯になるのは何個？
真ん中のテストを手で追ってみます．8 は 8 より小さいでしょうか．
:::

```lyren
let env.core.(
  bool.(bool, false, true),
  io.(print),
  num.(u32),
)

let main :=
  | () -> match (fits 7, fits 8, fits 9) with
    | (true, true, false) -> print "P"
    | _                   -> print "F"

let fits : u32 -> bool :=
  | n -> match n with
    | _ when n < 8 -> true
    | _            -> false

```

:::play repair-guard
Playground で開く
:::

## 上限の前後を試す {#run}

実行すると `F` が表示されます．7 個なら載り，9 個なら載りきりません．この 2 件はすでに `(true, true, false)` の最初と最後の値に一致します．

## 満杯のときの処理を追う {#limit}

`when` の後の条件が偽になると，最後の節が `false` を返します．8 個のときの処理を追いましょう．本来は何個からこの節に進むべきでしょうか．

## 最後の 1 個も載せる {#fix}

条件式だけを書き換え，3 件のテストをそのまま実行します．

:::answer 答えを確認する
`n < 9` に直します．7 と 8 は条件を満たし，9 は最後の節に進みます．三つの答えがすべて一致し，`P` が表示されます．
:::

## 参照資料 {#sources}

:::sources
[Lyren · 出力](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
