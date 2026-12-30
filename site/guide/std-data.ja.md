# CSV と表の整形

3 件の支出を用途別に集計します．`train, bus` のコンマをセルの中に残したまま読み取り，金額の桁をそろえて合計を見比べます．

## S0 のプログラムを二つ試す {#run}

ここで使うのは S0 の [encoding.csv](https://github.com/lyren-lang/lyren/blob/main/lyren/std/encoding/csv.lyr) と [text.table](https://github.com/lyren-lang/lyren/blob/main/lyren/std/text/table.lyr) です．よく似た名前の `full` の `env.std.table` はハッシュマップやハッシュ集合を支えるモジュールです．dialect による違いは [std を使う](/ja/learn/std/) で比べられます．

[ツールチェーンをビルド](/ja/learn/boot/)したら，リポジトリのルートで次のコマンドを Bash から実行します．どちらも入力データを自分で持っているので，端末からの入力を待たずに済むように標準入力を `/dev/null` に向けます．

```text
lyr=$(cat .work/boot-path)
"$lyr" run lyren/std/examples/s0/expenses.lyr < /dev/null
"$lyr" run lyren/std/examples/s0/notes.lyr < /dev/null
```

[実行記録](https://github.com/lyren-lang/lyren/blob/main/lyren/std/examples/s0/transcript.txt)で最初のプログラムの出力を探してください．次の 2 行が見つかります．どちらのプログラムも終了状態は 0 です．二つ目の出力は後で使います．

```text
tea         1280
train, bus   340
```

## セルの中のコンマを読み分ける {#quotes}

[expenses.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/std/examples/s0/expenses.lyr) の入力を見てみましょう．バックスラッシュは Lyren の文字列リテラルに引用符を書くためのものです．CSV を読む時点では `train, bus` の両側に二重引用符が一つずつあります．

```lyren
let env.std.text.copy

let spent := copy.concat [
  "date,for,yen\n",
  "2026-12-01,tea,1200\n",
  "2026-12-03,\"train, bus\",340\n",
  "2026-12-09,tea,80\n",
]
```

`csv.parse csv.comma spent` が各行をどう読むか追います．先頭行で列数が 3 に決まります．12 月 3 日の行では，最初のコンマで日付が終わります．次のコンマは引用符の内側にあるので，直後の空白も含めて用途名の一部です．引用符が閉じた後のコンマで金額欄に移ります．すべてのコンマで切ると 4 列になり，金額の位置に ` bus"` が来てしまいます．

[CSV のテスト](https://github.com/lyren-lang/lyren/blob/main/lyren/std/encoding/csv_spec.lyr)には，引用符で囲んだセルが 2 行にまたがる例もあります．先に改行で分割すると，このセルは途中で切れてしまいます．セルの中に引用符そのものを書きたいときは二つ重ねます．CSV の `"b""bb"` は `b"bb` と読めます．

## 列数の違いをどう扱うか決める {#width}

処理の入り口で，形式に誤りがある場合，行が一つもない場合，先頭行がある場合に分けます．先頭行を列名として使うのは，このプログラムが決めた約束です．

```lyren
let env.core.num.(u32)
let env.std.(encoding.csv, io.print, text.table)

let main : u32 -> u32 :=
  | _ -> match csv.parse csv.comma spent with
    | csv.wrong (flaw := why, ..) -> csv.explain why |> print.line
    | csv.rows all -> match all with
      | [] -> 0
      | [names, ..rows] ->
        table.aligned "  " [table.left, table.right] (total names rows [] |> lines)
          |> print.text
```

誤りがある行を探すには，`csv.wrong` のパターンで `flaw` と一緒に `at` も受け取ります．`a,b,c\n\nd,e` の先頭を 0 としてバイトを数えてみましょう．最初の改行が位置 5，空行の改行が位置 6 です．空行は読み飛ばすので，次の行は位置 7 の `d` から始まります．列の不足が分かるのは末尾まで読んだときですが，`csv.uneven_row` が指す位置は行頭の 7 です．

行ごとに列数が違ってよいなら，`csv.next csv.comma text 0` から始めます．`csv.row` を受け取るたびに，その `after` を次の開始位置として渡します．`csv.ended` で終了し，`csv.fails` は読み取りの失敗として扱います．この方法でも引用符の使い方は検査されます．列数の判定は呼び出し側に任されます．

## 列名で金額を引いて足し合わせる {#totals}

集計に使うセルは名前で探します．次の関数のパイプを左から右へ追ってみてください．

```lyren
let env.s0.mem.(bytes)
let env.std.encoding.csv
let env.std.text.maybe

let cell : bytes -> [bytes] -> [bytes] -> bytes :=
  | name names cells -> csv.under name names cells |> maybe.or_value ""
```

2 件目の支出で `cell "yen" names cells` が返すのは文字列の `340` です．[10 進数の読み取り](https://github.com/lyren-lang/lyren/blob/main/lyren/std/num/README.md)では欄全体を検査します．`digits.spells` が返ったら，`for` 列で見つけた用途の合計にその数を足します．まずお茶代が 1200 円，次に交通費が 340 円と別々に記録され，最後の支出でお茶代が 1280 円に増えます．

ここで，支出が集計から漏れる条件を確かめましょう．列が見つからないと `cell` は空文字列を返します．さらに `total` は `digits.no_digit` と `digits.too_large` のどちらでもその行を読み飛ばします．見出しの `yen` を書き間違えると，全行の列数がそろっていても合計が一つも出ません．見出しの誤りを一度だけ報告するなら，集計に入る前に列名を検査します．列の欠落を表す `csv.missing` と空欄を表す `csv.found ""` を，扱いが決まるまで区別しておきましょう．

## 表示幅に合わせて桁をそろえる {#layout}

`lines` は合計を 10 進数の文字列に戻します．`table.aligned "  " [table.left, table.right]` の空白二つは列の間隔です．用途名は最長の `train, bus` が 10 文字分なので，`tea` の後ろに 7 文字分の空白を足します．金額は最大 4 桁なので，`340` の前に空白をもう一つ足すと一の位がそろいます．

[整形のテスト](https://github.com/lyren-lang/lyren/blob/main/lyren/std/text/table_spec.lyr)では，`抹` と `abc` の右にそれぞれ次の列を置きます．どちらも UTF-8 で 3 バイトですが，端末での表示幅は順に 2 と 3 です．バイト数だけで余白を決めると，`抹` の右にある列が 1 文字分左にずれます．

## 同じ行を二通りに書き出す {#output}

[notes.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/std/examples/s0/notes.lyr) の入力は 1 行に一つの JSON オブジェクトです．個数が先に書かれた行でも，`name`，`cups` の順で値を取り出します．先頭に見出しを加えたら，同じ行の並びを二つの関数に渡します．

```lyren
let env.core.num.(u32)
let env.s0.mem.(bytes)
let env.std.encoding.csv
let env.std.io.print
let env.std.text.table

let show_both : [[bytes]] -> u32 :=
  | rows ->
    let all := [["name", "cups"], ..rows]
    let _   := table.markdown [table.left, table.right] all |> print.text
    csv.encode csv.comma all |> print.text
```

Markdown では先頭行が見出しになります．セル内の縦棒はエスケープされ，改行は `<br>` に変わります．CSV では，もう一度読み込んだときにセルの中身を復元できる形で書き出します．二つ目のプログラムの出力の末尾を見てください．

```text
name,cups
Mio,3
"Rémi, junior",12
Aki,
```

名前にコンマが含まれるので，名前全体が引用符で囲まれています．最後のコンマは，Aki の個数が分からず空欄にしたことを伝えます．[CSV の書き出し](https://github.com/lyren-lang/lyren/blob/main/lyren/std/encoding/README.md)では各行が CR LF で終わります．この例の `show` は端末用に改行を変えるので，ファイルに保存するときは `csv.encode` が返したバイト列をそのまま使います．

## 練習問題　消えた支出を探す {#exercise}

`spent` の最後の支出だけを，次のどちらか 1 行に差し替えます．一つ目は 80 の前に空白があり，二つ目は `tea` で終わります．それぞれの場合にお茶代の合計は表示されるでしょうか．表示されるならいくらでしょうか．

```text
2026-12-09,tea, 80
2026-12-09,tea
```

## 解答　数値より先に列数を調べる {#solution}

一つ目は 3 列そろっています．CSV が空白を残すため，10 進数を読む段階で位置 0 に数字以外の文字が見つかります．この支出は集計から外れ，お茶代は 1200 円，交通費は 340 円のままです．

二つ目は 2 列しかありません．ファイル全体の読み取りが `csv.uneven_row` で失敗し，`total` が呼ばれないので，どちらの合計も出ません．では `tea` の後にコンマだけを足し，金額を空欄にしてみます．今度は 3 列に戻ります．[数値のテスト](https://github.com/lyren-lang/lyren/blob/main/lyren/std/num/spec.lyr)で確かめられるように，空欄でも位置 0 で数値の読み取りに失敗します．合計は二つとも再び表示されますが，最後の支出はやはり集計に入りません．
