# リストを数える

`count` がリストの要素数を返すように直しましょう．値が 0 の要素もひとつと数えます．

:::hint 7 だけが入ったリストの長さは？
`link (7, empty)` と `link (0, empty)` を比べます．中の値を変えると長さも変わるでしょうか．
:::

```lyren
let env.core.(io.(print), num.(u32))

let chain := (
  | empty
  | link (u32, chain)
)

let main :=
  | () -> (
    let three := link (0, link (0, link (3, empty)));
    match (count empty, count (link (7, empty)), count three) with
      | (0, 1, 3) -> print "P"
      | _         -> print "F"
  )

let count : chain -> u32 :=
  | empty          -> 0
  | link (x, rest) -> x + count rest

```

:::play repair-list
Playground で開く
:::

## 長さのテストを実行する {#run}

実行すると `F` が表示されます．空リストのテストは通ります．`three` も，0，0，3 の合計と長さが偶然一致するので通ります．

## 先頭の要素を取り出す {#head}

パターン `link (x, rest)` は先頭から要素をひとつ取り出します．`link (7, empty)` なら残りは `empty` です．その長さに `x` を足すと 7 になってしまいます．

## 要素をひとつずつ数える {#fix}

空リストの処理と `rest` に対する呼び出しは残します．2 つ目の節の足し算を書き換えて再実行しましょう．

:::answer 答えを確認する
`1 + count rest` に直します．先頭の要素をひとつ取り出すたびに 1 を足すので，長さは順に 0，1，3 となり，`P` が表示されます．
:::

## 参照資料 {#sources}

:::sources
[Lyren · 出力](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#output)
:::
