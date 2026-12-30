# ペアを直す

長方形の寸法を `(幅, 高さ)` の順でペアにします．幅を選ぶ式を直しましょう．

:::hint 間違いに気づけないテストはどれ？
正方形の幅と高さを入れ替えたら，結果は変わるでしょうか．
:::

```lyren
let env.core.(io.(print), num.(u32))

let main :=
  | () -> match (width (3, 8), width (8, 3), width (6, 6)) with
    | (3, 8, 6) -> print "P"
    | _         -> print "F"

let width : (u32, u32) -> u32 :=
  | (w, h) -> h

```

:::play repair-pair
Playground で開く
:::

## 長方形のテストを実行する {#run}

実行すると `F` が表示されます．正方形の幅は正しいのですが，最初の二つの結果が `(3, 8, 6)` の値と違います．

## ペアの位置を追う {#positions}

`width (3, 8)` では，先頭の 3 が `w` に，次の 8 が `h` に入ります．続いて `width (8, 3)` を追いましょう．どちらの場合も期待する値が入るのはどの名前でしょうか．

## 幅を選ぶ {#fix}

`main` のペアはそのままにして，`width` が返す式だけを書き換え，もう一度実行します．

:::answer 答えを確認する
`w` に直します．幅は順に 3，8，6 となり，`P` が表示されます．幅も高さも型は `u32` なので，元の式でもコンパイルは通ります．
:::

## 参照資料 {#sources}

:::sources
[Lyren · 出力](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
