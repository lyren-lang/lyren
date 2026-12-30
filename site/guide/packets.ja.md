# 短い入力を扱う

先頭の 2 バイトを比べ，値が大きい方を返します．入力が 2 バイトに満たない場合も，戻り値の型で表してみましょう．

:::hint 1 バイトしか届かなかったら？
改行を付けずに `A` だけを入力してみましょう．2 バイト目がなくて `first_two` が `missing` を返すと，どの記号が出るでしょうか．
:::

```lyren
let env.core.(
  array.(slice),
  num.(u8),
  option.(none, some),
  result.(err, ok),
  text.(bytes, str),
)

let env.std.(encoding.hex, io.(println))

let packet := (
  | complete u8
  | missing
)

let main :=
  | () -> match first_two (str.bytes "AZ") with
             // ^?
    | missing    -> println "?"
    | complete n -> (
      let data := [n];
      match str.from_utf8 data[0..1] with
        | ok letter -> println "${letter}"
        | err _     -> println (hex.encode hex.upper data[0..1])
    )

let first_two : bytes -> packet :=
  | input -> match slice.get 0 input with
    | none   -> missing
    | some a -> match slice.get 1 input with
      | none   -> missing
      | some b -> complete (larger (u8 a) (u8 b))

let larger : u8 -> u8 -> u8 :=
  | a b when a < b -> b
  | a _            -> a

```

:::play packets
Playground で開く
:::

## 実行する {#section-1}

`main` の文字列を `"AZ"` にして実行します．以降の実験ではこの文字列を書き換えます．`Z` が表示され，続いて改行されます．

## 失敗の可能性を型に表す {#section-2}

`packet` 型の値は，数値を持つ `complete` と，入力の不足を表す `missing` の 2 通りです．入力が空なら，`first_two` は 2 バイト目を読まずに `missing` を返します．

`AZ` の各文字に対応する値は 65 と 90 です．`first_two` は大きい方を選んで `complete 90` を返します．`complete` と `missing` のそれぞれで何を出力するかは `main` が決めます．3 バイト目以降は読みません．

## 書き換えて試す {#section-3}

`"A"` と `"A\n"` を比べてみましょう．画面に見える文字はどちらも 1 つですが，入力は何バイトでしょうか．

:::answer 答えを確認する
`A` だけなら入力は 1 バイトです．2 回目の読み取りで入力の終わりに達し，`?` が出力されます．改行を入れると 2 バイト目は 10 です．65 と 10 を比べて 65 が選ばれるので，`A` が出力されます．最後に `packet` に `empty` を追加し，入力が空の場合と 1 バイトの場合を区別してみましょう．
:::

## 出力から入力を推理する {#cases}

改行なしで `AZ`，`ZA`，`ZZ`，`AZ!` を順に試します．どれも `Z` を出力します．最初の 2 バイトの大きい方を選ぶため，順番や後続の `!` は結果に影響しません．

次は `?` と `??` を比べます．最初の入力は `missing`，二つ目は `complete 63` です．ところが画面には同じ `?` が出ます．結果の型が保持していた情報が，表示するときに失われています．

## 入力が途中で終わる場合 {#short-read}

空文字列 `""` で[2 回の読み取り](#section-2)を追います．最初の戻り値は `none` です．外側の `match` が `missing` を選ぶので，2 回目の読み取りは行いません．一方，`"A"` なら最初の戻り値は値が 65 のバイトへの参照を含み，内側の `match` が `none` を受け取ります．どちらも `main` では同じ節に入ります．

先ほどの課題を仕上げましょう．`packet` に `| empty` を加え，外側の `none` の節だけで `empty` を返します．`main` では `missing` の節の前に `| empty -> println "0"` を置きます．空なら `0`，`A` だけなら `?`，`AA` なら `A` が出ます．空でも `A` でも `0` が出たら，内側の節を確認してください．

## バイトの不足と値の 0 を区別する {#sentinel}

2 バイト目がないときに 0 が届いたと仮定し，内側の `none` の節で `complete (u8 a)` を返してみましょう．`"AZ"` は変わりませんが，`"A"` でも `A` が出て，入力がそろったかのように見えます．次に進む前に `missing` に戻します．

2 バイトが 1 文字を表す場合もあります．`"é"` は UTF-8 では `C3 A9` です．大きい方の `C3` は文字の先頭のバイトで，単独では文字になりません．そこで `err` の節で十六進数の桁を表示し，どちらのバイトが選ばれたかを確認できるようにしています．

## コンマの欠落を検出する位置 {#frame-end}

[フレームの解析例](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/std/frames.lyr)では，長さを表す十進数，コロン，本文，コンマの順に読みます．`2:AZ,` の先頭を位置 0 とすると，本文は位置 2 から始まり，コンマは位置 4 に来ます．`payload_at` で数える残り 3 バイトは，本文 2 バイトと区切り 1 バイトにぴったりです．`AZ` を出力し，位置 5 から処理を続けます．

コンマを消すと残りは 2 バイトです．本文の先頭の位置 2 で `frame past the input` と報告されます．今度はコンマを `!` に置き換えます．残りが 3 バイトあるので位置 4 を調べることができ，そこで `no comma` と報告されます．報告された位置の違いから，どちらの検査が先かを読み取れます．

## 実習　途中で止まった一括取り込みを調べる {#batch-import}

[フレームの読み取り](/ja/playground/?example=full/frames)を開き，`input` を変えずに実行します．1 行目は `5:hello,5:lyren,`，2 行目は `12:cut short,` で，末尾に改行はありません．取り込み先には最初の 2 件がもう届いています．どこを直し，どこから送り直せばよいでしょうか．

出力の最初の 2 行は `hello` と `lyren`，3 行目は `error at byte 20: frame past the input` です．先頭の 2 件は各 8 バイトで，間に区切りの改行はありません．続く LF を `frames` が読み飛ばすので，3 件目の長さは位置 17，本文は `12:` の後の位置 20 から始まります．エラーの位置から送り直すと長さの欄が抜けてしまいます．

## 修正したレコードだけを再送する {#batch-retry}

`cut short` は空白を含めて 9 バイトです．本文がこれで全部だと送信元に確認できたとします．入力を `9:cut short,` の 1 件に替えると，出力は `cut short` と改行だけになります．長さの欄が 1 桁になったので，元の入力の中で直す場合も本文の先頭は位置 19 に移ります．

`frames` は `payload` を受け取るたびに本文を書き出します．レコードを追記する送信先に全件を再送すると，先の 2 件が重複します．一括で成否を決めたい場合は，入力を保持したまま一度全件を検査し，成功してからもう一度たどって出力する設計も選べます．読み直す手間と引き換えに，後半の形式エラーで前半だけが届くのを防げます．

## 次のレコードの開始位置 {#batch-delimiters}

失敗したら次のコンマまで飛ばす案を，正常な `3:a,b,1:X,` で検討します．最初の本文は位置 2 から 4 の `a,b` です．位置 3 のコンマで切ると，次の長さを `b` から読もうとしてしまいます．長さに従えば位置 5 が区切りで，出力は順に `a,b` と `X` の 2 行です．

`"3:a\nb,1:X,"` で位置 3 を LF 1 個に替えてみましょう．本文の長さは同じまま，表示は `a`，`b`，`X` の 3 行になります．出力の行数を受領した件数として記録すると，再送の判断を誤ります．件数を数えるなら `payload` の枝で 1 件ずつ数えます．

## 課題　先頭の成功も消える境界を探す {#batch-capacity}

`1:A,` に LF を 1020 個続けた場合と，1021 個続けた場合の出力を紙の上で予想してください．どちらも先頭のレコードは正しく書けています．

合計 1024 バイトなら，`frames` は `A` と改行を出し，残りの LF を読み飛ばします．
もう 1 バイトあると，解析の前に `main` の長さの検査に引っかかります．
出力は `input over 1024 bytes` と改行だけです．

長さはバイト単位です．`"3:あ,"` と `"1:あ,"` で試しましょう．
前者は「あ」を出力します．後者では位置 3 が文字の途中です．
文字列を切り出す前にその位置で `no comma` が出ます．

## 仕上げの課題　欠損を見分ける {#project}

`first_two` と `larger` を変えずに，成功したときだけ先頭に `+` を出すようにします．まず `A`，`AZ`，`??` に対して期待する出力を書いてから編集してみましょう．

`io.(print, println)` をインポートし，`complete` の節の `let data` の前に `print "+";` を挿入します．順に `?`，`+Z`，`+?` が得られれば成功です．後続の `println` で改行します．

次は[スライスと境界の証明](/ja/learn/native/)で，読み取る前に 2 バイトあることを確かめます．

## 参照資料 {#section-4}

:::sources
[Lyren · Indexing](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#indexing) ·
[Frame parser](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/std/frames.lyr)
:::
