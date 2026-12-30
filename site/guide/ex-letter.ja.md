# 英字を分類する

文字列の最初の 1 行をバイト単位で読み，大文字を `U`，小文字を `L`，それ以外の文字を `.` に置き換えます．

:::hint アンダースコアはどこに入る？
`_` のバイト値は 95 です．大文字の最後の `Z`（90）と小文字の最初の `a`（97）に挟まれています．
:::

```lyren
let env.core.(
  array.(slice),
  effect.(log),
  num.(u8, u32),
  text.(bytes, str, string),
)

let env.std.io.(print, println)

let main :=
  | () -> scan (str.bytes "Az9_B\n") 0

let scan : bytes -> u32 -> () / log :=
  | input i when i < slice.len input -> (
    match input[i] with
      | 10 -> println ""
      | b  -> (
        print (label b);
        scan input (i + 1)
      )
  )
  | _ _ -> println ""

let label : u8 -> string :=
  | b when b < 65  -> "."
  | b when b < 91  -> "U"
  | b when b < 97  -> "."
  | b when b < 123 -> "L"
  | _              -> "."

```

:::play ex-letter
Playground で開く
:::

## 実行する {#section-1}

`main` の `"Az9_B\n"` をそのまま使います．最初の改行かスライスの末尾で読み取りが終わります．実行すると，`UL..U` が表示され，続いて改行されます．2 つの点は `9` と `_` の位置にあります．

## ガードを上から順にたどる {#section-2}

`A` では `b < 65` が偽，`b < 91` が真になります．このため，`"U"` を返すのは 65 から 90 までの範囲です．次のガードで大文字と小文字の間にある記号を拾うので，記号が `L` に変わることはありません．

## 範囲の端を試す {#section-3}

文字列を `"@AZ[az{"` に変えて，出力を予想しましょう．次に `b < 91` を `b < 90` に変えると，どの英字が点に変わるでしょうか．

:::answer 答えを確認する
元の出力は `.UU.LL.` と改行です．上限を下げると，`Z` が次の `b < 97` に当てはまるので，出力は `.U..LL.` と改行になります．
:::

## 参照資料 {#section-4}

:::sources
[Lyren · Indexing](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#indexing)
:::
