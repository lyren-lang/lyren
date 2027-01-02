# 構文と節

縦棒 `|` は，和型では値の候補を，関数では節を，パターン照合では分岐を始めます．どれに当たるかは，その行を囲む宣言で決まります．関数の節やパターン照合の分岐が一つだけでも，先頭の `|` は必ず書きます．

## 宣言と型シグネチャ {#declarations}

[steps.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/steps.lyr) にある二つの宣言を比べます．

```lyren
let coin := (
  | copper
  | silver
  | gold
)
```

```lyren
let env.core.num.(u32)

let worth : coin -> u32 :=
  | copper -> 1
  | silver -> 20
  | gold   -> 400
```

`let` の後に名前を置き，`:=` の後に定義を書きます．一つ目は三つの構築子を持つ和型の宣言です．二つ目は `worth` の名前の後に `:` を置き，型シグネチャを示しています．型の中の矢印は入力の型と結果の型を結びます．節の中の矢印はパターンと，選ばれたときに評価する式を分けます．

型シグネチャがあるので，検査器は `gold` を `coin` の場合の一つと解釈し，400 を `u32` として検査できます．パターンを使うときはこの型を残します．現在の検査器では，単独の `let twice := | x -> x * 2` だけでは入力の型が決まりません．関数の型を書くか，入力を `(x : u32)` と明記します．詳しくは[宣言の規則](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/declarations.md) を参照してください．

## 関数適用と式の並べ方 {#layout}

```lyren
let env.std.io.(println)

let main :=
  | () ->
    let total := worth gold + worth silver * 3
    println "a purse of ${total}"
    println (spoken total)
    total
```

関数と引数を空白で区切って適用します．合計の式は `(worth gold) + ((worth silver) * 3)` と読めます．`println (spoken total)` の括弧は，内側の呼び出しの結果を外側に渡すためのものです．2 行の出力が上から順に表示され，最後の式が式列全体の値を決めます．

行末の節の矢印や定義の `:=` からブロックを始められます．続く行の字下げを最初の行に揃えます．[構文解析の解説](https://github.com/lyren-lang/lyren/blob/main/lyren/syntax/README.md) には，区切りを明示する `(let x := 1; x + 1)` という形もあります．局所束縛の後には次の手順が必要です．呼び出し元に渡す値でブロックを終えます．

## パターンとガードと既定の節 {#patterns}

```lyren
let env.core.(num.(u8, u32), option.(none, option, some))

let in_month : u32 -> option u8 :=
  | m when m < 12 -> some days[m]
  | _             -> none
```

[arrays.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/arrays.lyr) の最初の節は入力に `m` と名付け，`when m < 12` で条件を調べます．配列を読むのはこの節だけです．11 なら結果は `some 31` です．12 ではガードが成立せず，ワイルドカード `_` が名前を付けずに入力を受け取り，`none` を返します．

二つの節を逆にすると，正しい月まで最初の節に入ります．無条件で何にでも一致する節を先に置くと，後の節が受け取れる入力がなくなります．個別の条件を先に書き，残りの入力をすべて同じ答えにしてよいか確認します．

## match の分岐と中身の取り出し {#match}

```lyren
let env.core.option.(none, some)
let env.std.io.(println)

let main :=
  | () ->
    println "${in_some_month 9}"
    match in_month 1 with
      | some n -> n
      | none   -> 0
```

`match` は式の結果に応じて分岐を選びます．ここで `in_month 1` の結果は `some 28` です．`some n` が導入する名前 `n` はその分岐の中だけで使えます．`none` には取り出す数がないので，分岐の側で 0 を用意します．両方の結果は同じ型，ここでは `u8` に揃えます．後者で `none` を返すと，取り出した数値とオプションが混在します．

## 名前の探索と隠蔽 {#scope}

`main` から同じファイル内の後ろにある `worth` を参照できます．局所変数が見えるのは初期化式の後からです．`let x := x;` の右辺には外側の `x` が必要で，なければ未定義です．後の局所束縛で前の名前を隠せます．[探索規則](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/rules.md) では局所名，宣言，プレリュードの順に優先します．トップレベルで同じ名前を二度宣言するとエラーです．

## S0 と Lyren と依存型の例 {#dialects}

[S0 の例](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/example.lyr) は節ごとに入力の型を書き，選んだバイトを `write` で出力します．ここで見た Lyren の例は `lyr run --interpret` で参照評価器を使います．一方，[levels.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/dependent/levels.lyr) には `lyr check --dependent` を使い，`let same : twice swap grid = grid := refl` のような証明を検査します．[依存型の検査記録](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/dependent/transcript.txt) では何も表示せず成功しています．この証明に照合すべき出力値はありません．

## 演習　足りない節を補う {#coverage}

[reject/steps.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/reject/steps.lyr) の `worth` は銅貨と銀貨だけを扱います．`main` から銀貨の値だけを尋ねるように変えると直るでしょうか．修正後，元の財布の例では何が表示されるでしょうか．

網羅性は `coin` の全体について調べます．[実行記録](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/transcript.txt) では最初の節を指す N30 が `gold` を挙げています．`| gold -> 400` を戻します．拒否される例の短い `main` で求めるのは金貨一枚の 400 です．元の長い例では 20 を三つ足して 460 です．`spoken` の 0 と 1 の節はどちらも一致せず，出力は `a purse of 460`，`many`，`value 460` となります．
