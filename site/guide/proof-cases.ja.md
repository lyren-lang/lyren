# 場合分けによる証明

信号は赤から青，青から黄，黄から赤へと変わります．そのため，どの色から始めても，3 回変わると元の色に戻ります．色は 3 つしかないので，このページではそれぞれの色について証明します．証明に足りない色があれば，検査器は受け付けません．

## プログラム {#program}

```lyren
let env.core.(proof.(elim, refl), universe.(type))

let light : type 0 := (
  | red
  | green
  | amber
)

// One result for each constructor, in the order of the type.
let next : light -> light :=
  | now -> elim (| (x : light) -> light) green amber red now

let start : next red = green := refl

// Three steps give the same light again. The checker computes each case.
let round : ∀ (x : light) -> next (next (next x)) = x :=
  | x -> elim (| (x : light) -> next (next (next x)) = x) refl refl refl x
```

```sh
lyr check --dependent cases.lyr
```

## コンストラクタごとの結果 {#elim}

`elim` は，値のコンストラクタに応じて結果を選びます．最初の引数は結果の型で，ここでは `| (x : light) -> light` です．次に，コンストラクタごとの結果を，型に並んでいる順に渡します．最後の引数が信号の色です．`next` の結果は，赤なら青（`green`），青なら黄（`amber`），黄なら赤です．

3 つの結果のうち 1 つでも足りないと，`elim` の呼び出しは型が合わず，検査器は受け付けません．

## 値を含む結果の型 {#motive}

`round` では，最初の部分が `| (x : light) -> next (next (next x)) = x` になっています．結果は証明で，何を証明するかが色によって変わります．`red` なら `next (next (next red)) = red` です．検査器が左辺を計算すると `red` になるので，`refl` で証明できます．`green` と `amber` も同じです．

`next` と `round` での `elim` の使い方は同じです．`next` は色を返し，`round` は証明を返します．

## 元の色に戻らない関数 {#stuck}

次の `next` では，黄の次も黄です．この `next` も色を受け取って色を返すので，検査器は受理します．受け付けられないのは `round` です．

```lyren
// One result for each constructor, in the order of the type.
let next : light -> light :=
  | now -> elim (| (x : light) -> light) green amber amber now

let start : next red = green := refl

// Three steps give the same light again. The checker computes each case.
let round : ∀ (x : light) -> next (next (next x)) = x :=
  | x -> elim (| (x : light) -> next (next (next x)) = x) refl refl refl x
```

```text
stuck.lyr:17:59  error[E37] Argument type mismatch. Expected (amber = red), found (amber = amber).
  |   | x -> elim (| (x : light) -> next (next (next x)) = x) refl refl refl x
  |                                                           ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

メッセージは `red` の証明を指しています．赤から 3 回進むと黄になるので，必要なのは `amber = red` の証明ですが，これは成り立ちません．

## 練習問題：1 つ前の色 {#exercise}

1 つ前の色を返す関数 `before` を書いて，`next (before x)` が `x` になることを証明してください．

:::answer 答えを確認する
赤の前は黄，青の前は赤，黄の前は青です．

```lyren
let before : light -> light :=
  | now -> elim (| (x : light) -> light) amber red green now

let undone : ∀ (x : light) -> next (before x) = x :=
  | x -> elim (| (x : light) -> next (before x) = x) refl refl refl x
```
:::

自然数は無限にあるので，すべてを並べて証明することはできません．自然数には，1 つ前の数の証明からその数の証明を作る[帰納法](/ja/learn/proof-induction/)を使います．

## 参照資料 {#sources}

:::sources
[cases.lyr](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/proofs/cases.lyr) ·
[検査器での直和型](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/sums.md)
:::
