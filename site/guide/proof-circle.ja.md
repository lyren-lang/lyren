# 高次帰納型で表す円周

2 つの数の間の等式の証明は，すべて等しくなります．型によっては，同じ 2 点の間に異なるパスがあります．このページの型 `circle` には，ある点からその点自身への，定数ではないパスがあります．関数 `reverse` は，このパスを逆向きのパスに移します．

## プログラム {#program}

```lyren
let env.core.(proof.(elim, refl), universe.(type))

// A type with one point and a path from this point to itself.
let circle : type 0 := (
  | base
  | loop : base = base
)

// The same path in the other direction.
let reverse : circle -> circle := elim (
  | (x : circle) -> circle
) base (| i -> loop (¬i))

let still : ∀ {a : type 0} (x : a) -> x = x :=
  | x i -> x

let back_again : ∀ (x : circle) -> reverse (reverse x) = x := elim (
  | (x : circle) -> reverse (reverse x) = x
) (still base) (| i j -> loop i)
```

```sh
lyr check --dependent circle.lyr
```

## パスのコンストラクタ {#constructors}

`circle` にはコンストラクタが 2 つあります．`base` は点です．`loop` は，始点も終点も `base` であるパスです．点のコンストラクタに加えてパスのコンストラクタも持つ型を，高次帰納型と呼びます．

## 円周の上の関数 {#elim}

`elim` には，[ほかの直和型](/ja/learn/proof-cases/)と同じように，コンストラクタごとの結果を渡します．パスのコンストラクタに対する結果はパスです．`reverse` は，`base` を `base` に，`loop` を逆向きのパスに移します．点 `i` が 0 から 1 へ動くとき，`¬i` は 1 から 0 へ動きます．

## `reverse` を 2 回使った結果 {#back}

`back_again` は，円周のすべての `x` について，`reverse (reverse x)` が `x` に等しいことを証明します．`base` の場合の証明は，定数パス `still base` です．`loop` の途中の点では，`loop (¬(¬i))` が `loop i` に等しいので，証明の値は点 `j` によらず一定です．

## `loop` と定数パス {#trivial}

`loop` と `still base` は，始点も終点も同じです．この 2 つが等しいことは，`refl` では証明できません．

```lyren
let trivial : loop = still base := refl
```

```text
trivial.lyr:17:36  error[E38] Declared result mismatch. Expected (loop = | i -> base), found (loop = loop).
  | let trivial : loop = still base := refl
  |                                    ^
  = help: Check the body against its result type. The universe of type u is type (u + 1).
```

右辺の `| i -> base` は，定数パスです．`loop` は，途中でほかの値を取ります．このエラーは，`refl` が証明にならないことだけを示しています．ほかの証明もないことは，ホモトピー型理論の定理です．

## 練習問題：逆向きの逆向き {#exercise}

`reverse (loop (¬i))` は，どの点でしょうか．すべての `i` についてこの点を通るパスを書いて，それがどのパスに等しいかを証明してください．

:::answer 答えを確認する
`loop i` です．したがって，このパスは `loop` に等しくなります．

```lyren
let once : base = base :=
  | i -> loop i

let undone : base = base :=
  | i -> reverse (loop (¬i))

let there : undone = once := refl
```
:::

## 参照資料 {#sources}

:::sources
[circle.lyr](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/proofs/circle.lyr) ·
[検査器での直和型](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/sums.md) ·
[円周についてのほかのプログラム](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/dependent/circle.lyr)
:::
