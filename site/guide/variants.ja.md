# 直和と直積

値には，「いくつかのうちのどれか一つ」であるものと，「複数の要素がすべてそろったもの」があります．前者を表すのが直和型，後者を表すのが直積型です．この章では，その両方を使って短い曲を書きます．五つの音の名前から始めて，最後には曲の中に曲を入れます．

## 名前を並べる {#names}

[プログラム全体を実行します](/ja/playground/?example=full/sounds)．インポートは先頭に置いたまま，続く五つのコード片をこの下に書き足します．

弦が五本の小さな竪琴を用意します．それぞれの弦に名前を付けましょう．

```lyren
let env.core.(
  effect.(fail),
  failure.(oom),
  io.(println),
  mem.(alloc),
  num.(u32),
  text.(string),
)

let pitch := (
  | do
  | re
  | mi
  | so
  | la
)
```

`pitch` は直和型です．縦棒ごとに場合が一つ始まり，この型の値は必ずそのうちのどれか一つになります．ここでは，どの場合も「どれなのか」だけを表すので，`mi` と書けばそれだけで値になります．このように，値を持たない場合だけを並べた直和を列挙型とも呼びます．

直和を受け取る関数には，場合ごとに節を一つずつ書きます．

```lyren
let name : pitch -> string / alloc, fail oom :=
  | do -> "do"
  | re -> "re"
  | mi -> "mi"
  | so -> "so"
  | la -> "la"
```

## 場合に値を持たせる {#carry}

曲には休符も必要です．そして休符には長さがあります．場合の名前の後ろに，その長さの型を書きます．

```lyren
let sound := (
  | rest u32
  | tone pitch
)
```

`sound` は，数を持つ休符か，音の名前を持つ音の，どちらか一つです．値を作るときは，`rest 2` や `tone so` のように，場合を選んで値を渡します．

持たせた値は，その場合の名前を書いたところで取り出せます．特定の値だけを受け取る節も書けます．上から見て最初に当てはまった節が選ばれます．

```lyren
let spoken : sound -> string / alloc, fail oom :=
  | rest 1 -> "a short rest"
  | rest n -> "a rest of ${n}"
  | tone p -> name p
```

`n` が使えるのは `rest` の節の中だけです．音に対して「何拍休むのか」と尋ねる書き方は，そもそもありません．

## 二つの値をまとめて持つ {#together}

楽譜の音符には，音の名前と長さが必ず両方あります．これが直積型です．部分ごとに名前を付けます．

```lyren
let note := (
  pitch : pitch,
  beats : u32,
)
```

音符を一つ作り，そこから長い音符を作って，両方の部分を読んでみましょう．

```lyren
let main :=
  | () ->
    println (spoken (tone so))
    println (spoken (rest 2))
    let short : note := (pitch := mi, beats := 1)
    let long := (..short, beats := 4)
    println "${name long.pitch} for ${long.beats} beats"
```

`(..short, beats := 4)` は，`short` の部分をすべて引き継ぎ，一つだけ置き換えます．ここまでをまとめたファイルが [sounds.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/sounds.lyr) です．`lyr run lyren/compiler/examples/next/sounds.lyr` で実行すると，次のように表示されます．

```text
so
a rest of 2
mi for 4 beats
value ()
```

## どれか一つと，全部そろって {#sum-product}

どちらも，小さな型を組み合わせて新しい型を作ります．違いは一言で言えます．

| | 直和 | 直積 |
| --- | --- | --- |
| 値は | **どれか一つ** | **全部そろって** |
| 型の書き方 | `(\| rest u32 \| tone pitch)` | `(pitch : pitch, beats : u32)` |
| 作り方 | 場合を選ぶ．`rest 2` | 部分をすべて渡す．`(pitch := mi, beats := 1)` |
| 読み方 | 場合ごとに節を書く | 部分の名前で読む．`n.beats` |
| 行を足すと | 受け取る関数すべてに，扱う場合が増える | 作る側すべてに，渡す部分が増える |

「和」と「積」という名前は，値の個数から来ています．`pitch` の値は 5 個です．値を持たない場合を一つ足した `(| silent | tone pitch)` なら 1 + 5 で 6 個，音の名前を二つ並べた `(pitch, pitch)` なら 5 × 5 で 25 個になります．直和では足し算，直積では掛け算です．

型を設計するときは，「その二つは同時にありうるか」と考えてみてください．`is_rest`，`pitch`，`beats` の三つを並べた直積では，音の名前を持つ休符が作れてしまい，どの関数もその扱いに悩むことになります．直和の `sound` なら，そういう値は書きようがありません．

## 曲の中に曲を入れる {#tune}

二つの曲は，続けて演奏することも，同時に演奏することもできます．どちらの結果もまた曲です．それをそのまま型に書きます．

[別のプログラムを開きます](/ja/playground/?example=full/tune)．ここからは必要な定義を抜き出して説明します．

```lyren
let env.core.num.(u32)

let tune := (
  | rest     u32
  | play     note
  | after    (tune, tune)
  | together (tune, tune)
)
```

`tune` は直和です．`play` は直積の `note` を持ち，最後の二つは曲を二つずつ持ちます．このように，型は自分自身の名前を使えます．型の形に沿って関数を書くと，同じ場所で自分自身を呼ぶことになります．

```lyren
let env.core.(mem.(ref), num.(u32))

let length : ref tune -> u32 :=
  | rest n          -> n
  | play n          -> n.beats
  | after (x, y)    -> length x + length y
  | together (x, y) -> longer (length x) (length y)

let longer : u32 -> u32 -> u32 :=
  | x y when x < y -> y
  | x _            -> x
```

続けて演奏すれば長さは足し算になり，同時に演奏すれば長いほうで決まります．`ref tune` は，`length` が曲を読むだけだという意味です．呼び出した側は，その後も同じ曲を使えます．

## ないかもしれない，と書く {#option}

休符だけの曲には最初の音がありません．そのため，曲の最初の音を表す型も直和になります．ライブラリの `option` は，`none` か，値を持つ `some` のどちらか一つです．

```lyren
let env.core.(mem.(ref), option.(none, option, some))

let opening : ref tune -> option note :=
  | rest _          -> none
  | play n          -> some n
  | together (x, _) -> opening x
  | after (x, y) -> match opening x with
    | some n -> some n
    | none   -> opening y
```

関数の途中で値を場合分けするときは `match` を使います．節の書き方は同じです．`after` の前半に音がなければ，後半を調べます．

## 演奏する {#play}

[tune.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/tune.lyr) には，ここまでの宣言と，曲を文字で書き表す関数 `score` があります．

```lyren
let env.core.(io.(println), option.(none, some))

let main :=
  | () ->
    let low  := play (pitch := do, beats := 4)
    let mid  := play (pitch := mi, beats := 1)
    let high := play (pitch := so, beats := 2)
    let song := together (after (rest 1, after (mid, high)), low)
    println (score song)
    println "${length song} beats"
    match opening song with
      | some n -> println "It opens with ${name n.pitch}."
      | none   -> println "Nobody plays."
```

```text
(rest 1, mi 1, so 2 | do 4)
4 beats
It opens with mi.
value ()
```

上の声部は 1 + 1 + 2 で 4 拍，下の声部も 4 拍なので，曲全体も 4 拍です．`lyr run lyren/compiler/examples/next/tune.lyr` で試せます．

## 練習問題　場合を足す {#coverage}

繰り返しの部分は二度演奏します．`tune` に `| twice tune` を足し，ほかは何も変えないでおきます．検査器は `length` について何と言うでしょうか．

[小さくしたファイル](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/reject/tune.lyr)で確かめると，次のようになります．

```text
reject/tune.lyr:15:3  error[N30] Some values match nothing here, such as twice _. Add | twice _ -> and its result
  |   | rest n       -> n
  |   ^
```

検査器は，節が足りない最初の関数で止まります．`length` に足す節は `| twice x -> length x * 2` です．一つ直すと，`score` や `opening` のように次の関数が挙がり，全部直し終えるとエラーは出なくなります．最後に `| _ -> 0` と書いてあったら，この書き漏れは見つからないままでした．

## 練習問題　直和か直積か {#choose}

客が，ある日の席を予約します．番号の付いた席が取れるか，取れなければ何番目かで順番を待ちます．どちらの型が合うでしょうか．

答えは両方です．日付は必ずあるので，直積の部分にします．席の番号と待つ順番は同時にはありえないので，直和の場合にします．先に `let seat := (| table u32 | waiting u32)` を書き，それを `let booking := (day : u32, seat : seat)` で持ちます．
