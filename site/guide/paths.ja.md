# 等しさとパス

依存型検査器は二つの式を計算して結果が一致するかを調べます．また，等しさの証拠として与えられたパスも扱います．この違いが重要になるのは，パスの一方の端点に依存する型の値を関数が返す場合です．

## 等式の型と refl {#equality}

型 `a` の要素 `x` から `y` へのパスの型を `x = y` または `path x y` と書きます．`a : type u` ならパスの型も `type u` に属します．等号は矢印より強く結合し，連続して書くことはできません．`x` から `y` を経て `z` へ進むには二つの証明を用意します．

[パスの規則](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/paths.md)では，期待される等式の左辺から `refl` の始点を決めます．`refl` が証明するのは `x = x` です．これで `x = y` を証明するには，両端が計算によって一致する必要があります．仮定 `h : x = y` が一つ増えても，検査器の計算結果は変わりません．

## elim によるパス帰納法 {#induction}

[paths.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/paths.lyr) の対称律はパスの向きを逆にします．`elim` は目標の族，`refl` の場合の解，対象のパスを順に受け取ります．

```lyren
let env.core.(proof.(elim, refl), universe.(level, type))

let symm : ∀ {u : level} {a : type u} {x y : a} -> x = y -> y = x :=
  | h -> elim (
    // For refl this says x = x.
    | (z : a) (q : x = z) -> z = x
  ) refl h
```

始点 `x` を固定し，もう一方の端点 `z` とそこまでのパス `q : x = z` を一緒に動かします．このときの目標の族を帰納法の動機と呼びます．始点では `z` に `x` を代入するので目標は `x = x` です．終点では `y` を代入して `y = x` を得ます．今回のように結果に `q` が現れなくても，動機はパスを引数に取る必要があります．

## 推移律と合同性 {#congruence}

`h : x = y` と `k : y = z` があるとき，`trans h k` は `k` に関する帰納法を使います．動く端点を `w` とすると目標は `x = w` です．`k` の始点は `y` なので，最初に必要な証明は `h` です．ここに `refl` を置くには `x` と `y` が計算で一致しなければなりません．

`f : a -> b` に対して `cong f h` が与えるのは `f x = f y` です．最初の目標は `f x = f x` なので `refl` が使えます．`f` が返す値は型そのものでも構いません．この性質を使うと，通信規約の版に応じて利用できる応答の型を決められます．

## 応答の型の間で値を輸送する {#transport}

```lyren
let env.core.(
  num.(nat),
  path.(transport),
  universe.(type),
)

let relay : ∀ (reply : nat -> type 0) (n m : nat) -> n = m -> reply n -> reply m :=
  | reply n m h x -> transport (cong reply h) x
```

まず `cong reply h` で `reply n = reply m` を得ます．次に `transport` が左辺の型の値を右辺の型へ運びます．この帰納法の動機は現在の型そのものを返します．始点では手元の値 `x` がすでにその型を持っています．`refl` に沿う帰納法は始点で与えた解を返すので，`relay word 3 3 refl 7` を計算すると 7 になります．

[拒否される例](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/reject/paths.lyr)は `x` を直接返します．E38 が示す期待型は `reply m`，実際の型は `reply n` です．例で使う型族 `word` はいつも `u32` を返しますが，関数の定義は呼び出し側が渡せるすべての型族について成り立つ必要があります．

## 円の構築子と次元 {#circle}

[circle.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/circle.lyr) は一点と，そこから出発して同じ点に戻るパスを宣言します．円からの写像を定義するときは，点とパスのそれぞれに行き先を与えます．

```lyren
let env.core.proof.(elim)

let reverse : circle -> circle := elim (
  | (x : circle) -> circle
) base (| i -> loop (¬i))
```

点の行き先は `base` です．パスは逆向きにたどります．一般にパス `p` の両端は `p 0` と `p 1` で取り出せます．次元の否定で両端が入れ替わります．次元 `i` は `∧` や `∨` を使った式にも現れます．通常の `nat` の変数を次元の代わりに使うことはできません．

[構築子の規則](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/sums.md)では端点を引数や先に宣言した構築子から作ります．パスに与える処理は両端の像を結ぶ必要があります．添字付きの直和型ではパス構築子はまだ使えません．

## 練習問題 — 向きを二度反転する {#exercise}

`reverse (reverse (loop i))` を計算してください．次に，両端が同じというだけで `loop` と `base` に留まるパスの等しさを `refl` で証明できるか考えます．

一度反転すると `loop (¬i)`，二度反転すると `loop i` です．`back_again` の `(| i j -> loop i)` は証明の次元 `j` が動く間，その点を固定します．`i` の両端ではどちらも `base` に留まるため，点に与えた処理と一致します．

[一定のパスとの比較](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/reject/circle.lyr)は失敗します．両端が一致すると二つのパスの型は同じになります．それでも変数 `i` での点を計算すると，一方は `loop i`，他方は `base` です．[検査記録](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/transcript.txt)では `let trivial : loop = still := refl` に E38 が出ます．ここから分かるのは計算だけではこの証明が通らないことです．正しい二つのファイルは `lyr check --dependent` で何も表示せず検査に通ります．
