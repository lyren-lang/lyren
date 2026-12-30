# 累積値を直す

`sum n total` で，初期値 `total` に `n` から 1 までの数を順に足します．再帰呼び出しの式をひとつ直しましょう．

:::hint 最初に足す数は？
`sum 4 0` から始めます．残りが 3 になった時点で，合計には何が入っているはずでしょうか．
:::

```lyren
let env.core.(io.(print), num.(u32))

let main :=
  | () -> match (sum 0 7, sum 1 0, sum 4 0) with
    | (7, 1, 10) -> print "P"
    | _          -> print "F"

let sum : u32 -> u32 -> u32 :=
  | n total -> match n with
    | 0 -> total
    | _ -> sum (n - 1) (total + 1)

```

:::play repair-loop
Playground で開く
:::

## カウントダウンを実行する {#run}

実行すると `F` が表示されます．最初のテストでは初期値の 7 が残り，次のテストでは正しく 1 が加わります．最後の結果は 10 のはずが 4 です．

## 途中の合計を追う {#trace}

第 1 引数は毎回 1 ずつ減ります．第 2 引数は毎回 1 ずつ増えるので，繰り返した回数を数えています．4 から順に足すと，合計は 4，7，9，10 と変わるはずです．

## 第 2 引数を直す {#fix}

カウントダウンと 0 のときの処理はそのままにして，足し算だけを書き換え，再実行します．

:::answer 答えを確認する
足し算を `total + n` に直し，`sum (n - 1) (total + n)` とします．毎回その時点の数を足すと，最後は `sum 0 10` に到達し，3 件とも正解で `P` が表示されます．
:::

## 参照資料 {#sources}

:::sources
[Lyren · 出力](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
