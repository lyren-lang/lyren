# 証明の付いた数

偶数にしか使えない関数があります．関数の中で偶数かどうかを調べると，奇数だったときの処理も書くことになります．Lyren では，偶数であることの証明を数と一緒に受け取れます．証明は実行前に検査器が確かめるので，関数に失敗したときの処理を書く必要はありません．

## プログラム {#program}

```lyren
let env.core.(
  num.(nat),
  proof.(refl),
  universe.(type),
)

// A number, its half, and a proof that the number is twice the half.
let even : type 0 := (n : nat, (half : nat, n = 2 * half))

let six : even := (6, (3, refl))

// Twice a number is even. The function returns the number with the proof.
let double : nat -> even :=
  | n -> (2 * n, (n, refl))

// One proof for every number.
let twice_is_sum : ∀ (n : nat) -> 2 * n = n + n :=
  | n -> refl
```

`number.lyr` という名前で保存して，検査します．

```sh
lyr check --dependent number.lyr
```

検査器がファイルを受理したので，何も表示されません．

## 偶数の型 {#type}

`even` 型の値は，数 `n`，その半分の `half`，`n = 2 * half` の証明という 3 つの部分からできています．3 番目の部分の型には，前の 2 つの値が含まれています．このように値を含む型を**依存型**と呼びます．

`six` では，検査器が 3 番目の型に 6 と 3 を当てはめて `6 = 2 * 3` を作ります．右辺を計算すると `6 = 6` です．`refl` は，ある値がそれ自身と等しいことの証明なので，この主張を証明できます．

## 奇数を渡したときのエラー {#odd}

`six` を次の行に置き換えて，`seven.lyr` という名前で保存します．

```lyren
let seven : even := (7, (3, refl))
```

```text
seven.lyr:8:29  error[E37] Argument type mismatch. Expected (7 = 6), found (7 = 7).
  | let seven : even := (7, (3, refl))
  |                             ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

型が求めているのは `7 = 2 * 3` の証明です．検査器は右辺を計算して `7 = 6` と表示します．`refl` が証明するのは `7 = 7` で，これは別の主張です．半分を 4 にすると `7 = 8` と表示されます．半分にあたる数がないので，7 で始まる `even` 型の値は作れません．

## 証明を返す関数 {#double}

`double` は，どんな数を渡しても偶数を返します．半分にあたる数は入力そのものなので，3 番目の部分で証明するのは `2 * n = 2 * n` です．`n` の値はわかりませんが，両辺は同じ式なので `refl` で証明できます．

`double` を呼んだ側は，数と一緒に証明を受け取るので，偶数かどうかを調べ直しません．`twice_is_sum` も，すべての数について成り立つ主張を証明しています．検査器は，値のわからない数の和や積の項を決まった順序に並べるので，`2 * n` と `n + n` は同じ式になります．`0 + 1 + … + n` の公式はこの方法では証明できません．その証明には帰納法を使います．

## 練習問題：奇数の型 {#exercise}

奇数を表す型と，どんな `n` からも奇数を作る関数を書いてください．

:::answer 答えを確認する
変わるのは，3 番目の部分の主張だけです．

```lyren
let env.core.(
  num.(nat),
  proof.(refl),
  universe.(type),
)

let odd : type 0 := (n : nat, (half : nat, n = 2 * half + 1))

let seven : odd := (7, (3, refl))

let next : nat -> odd :=
  | n -> (2 * n + 1, (n, refl))
```
:::

## 参照資料 {#sources}

:::sources
[number.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/number.lyr) ·
[依存型の検査器](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/README.md) ·
[数の比べ方](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/numbers.md)
:::
