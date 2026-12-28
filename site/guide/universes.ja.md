# 宇宙とレベル

値には型があり，その型は宇宙に属します．Lyren の依存型検査器で多相関数の呼び出しを読むには，まず関数が何を受け取るかを特定し，そこから何回「その型は何か」とたどったかを数えます．

## 宇宙への所属と type u {#membership}

`7 : u32` から始めます．次の二段は `u32 : type 0` と `type 0 : type 1` です．一般に `type u` は `type (u + 1)` に属します．[依存型検査器](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/README.md)の宇宙には累積性がありません．`type 1` を要求する場所に，一段下の宇宙に属するという理由だけで `u32` を渡すことはできません．

[reject/levels.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/reject/levels.lyr) の `let all : type 0 := type 0` は宇宙をそれ自身に所属させようとします．E38 が示す期待型は `type 0`，実際の型は `type 1` です．右辺を残すなら宣言した結果のレベルを一段上げます．宣言をレベル 0 に保つなら，右辺には `bool` のような小さい型を置きます．

## レベル引数と暗黙の引数 {#implicit}

[levels.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/levels.lyr) では同じ操作を二度適用し，一度目の結果を二度目の入力にします．このため `step` の入力と出力はともに `a` である必要があります．

```lyren
let env.core.universe.(level, type)

let twice : ∀ {u : level} {a : type u} -> (a -> a) -> a -> a :=
  | step x -> step (step x)

let pair : type 0 -> type 0 :=
  | a -> (a, a)
```

波括弧は暗黙の引数を示します．`twice pair u32` で最初に明示した引数 `pair` の型は `type 0 -> type 0` です．これを `a -> a` と照合すると，`a` は `type 0` に決まります．この宇宙は `type 1` に属するので `u` は 1 です．これで次の引数 `u32` が要求に合います．

[推論規則](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/polymorphism.md)では，直後の明示的な引数から，その前に省略した引数を決める必要があります．決められない引数が残ると E36 が出ます．レベルを位置で指定して渡すには，宣言側で `(u : level)` と丸括弧を使います．

## 型構築子と値への適用 {#square}

一度目の `pair` で `(u32, u32)` ができ，もう一度適用すると `((u32, u32), (u32, u32))` になります．例ではこの型を `square` と呼びます．`twice` のレベル引数は 1 でしたが，できた型は引き続き `type 0` に属します．

```lyren
let swap : square -> square :=
  | x -> (x.1, x.0)

let grid : square := ((1, 2), (3, 4))
```

`twice swap grid` では `swap` から `a` が `square` に，`u` が 0 に決まります．一度交換すると `((3, 4), (1, 2))` です．行を丸ごと入れ替えるので，行の中の順序は保たれます．二度目で元に戻るため，`let same : twice swap grid = grid := refl` は計算によって検査に通ります．

## 関数型の宇宙と max {#maximum}

`a : type u` と `b : type v` に対し，関数型 `a -> b` は `type (max u v)` に属します．結果の型が引数に依存する場合も最大値を取ります．`type 0 -> type 0` では左右の型がそれぞれレベル 1 に属するので，最大値も 1 です．

変数を含む最大値から項を取り除けるのは，ほかの項が常にそれ以上になる場合です．レベルは零から始まるので `max (u + 1) (max u 1)` は `u + 1` に簡約できます．一方，`max u 1` を単に `u` とすると零で食い違います．宣言の先頭で束縛するレベル引数を，通常の関数が実行時の値として受け取ることはできません．

## 高ランク多相と ∀ の作用域 {#rank}

[ranks.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/ranks.lyr) では呼び出し側が選択関数を渡し，受け取った側がどの型に適用するかを決めます．

```lyren
let env.core.(
  bool.(bool),
  num.(u32),
  universe.(type),
)

let choice : type 1 := ∀ (a : type 0) -> a -> a -> a

let pick : choice -> (u32, bool) -> (u32, bool) -> (u32, bool) :=
  | choose x y -> (choose u32 x.0 y.0, choose bool x.1 y.1)
```

`pick` が受け取る引数の型の内側に全称量化子があります．これが高ランク多相です．`choice` のレベルが 1 になるのは，量化する変数の型が `type 0` だからです．量化子の本体 `a -> a -> a` はレベル 0 に属します．ここで引数の型の中で量化できる対象は型であり，レベルを量化することはできません．

## 練習問題 — 二つの射影を追う {#exercise}

`pick second (7, true) (9, false)` を紙の上で計算してください．結果の最初の成分しか使わない場合，二つの整数を受け取って零を返す関数で `second` を置き換えられるでしょうか．

整数の呼び出しは 9 を，真偽値の呼び出しは `false` を選ぶので，答えは `(9, false)` です．`first` に変えると `(7, true)` になります．例ではどちらの等式も `refl` で確かめています．[整数専用の関数](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/reject/ranks.lyr)には型引数がなく，真偽値も扱えません．`pick` に渡した時点で E37 が出ます．後から結果の一部だけを取り出しても，引数への要求は変わりません．

[検査記録](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/transcript.txt)では，正しい二つのファイルは `lyr check --dependent` で何も表示せず終了状態 0 になります．組の値は等式の宣言の中で検査するため，画面に組が表示されることはありません．
