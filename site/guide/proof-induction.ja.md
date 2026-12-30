# 自然数についての帰納法

0 から `n` までの数の和は `n * (n + 1) / 2` です．`n` が 100 なら 5050 になります．テストで確かめられるのは，試した数についてだけです．帰納法を使うと，すべての数について証明できます．必要なのは，0 の場合の証明と，`k` の場合から `k + 1` の場合を導く証明の 2 つです．

## プログラム {#program}

```lyren
let env.core.(num.(nat), proof.(elim, refl))

// 0 + 1 + ... + n
let sum : nat -> nat :=
  | n -> elim (| (k : nat) -> nat) 0 (| (k before : nat) -> before + (k + 1)) n

let hundred : sum 100 = 5050 := refl

// If two numbers are equal, a function gives equal results for them.
let same : ∀ {x y : nat} -> x = y -> ∀ (f : nat -> nat) -> f x = f y :=
  | {x y : nat} (h : x = y) (f : nat -> nat) ->
    elim (| (z : nat) (q : x = z) -> f x = f z) refl h

let gauss : ∀ (n : nat) -> 2 * sum n = n * (n + 1) :=
  | n ->
    elim (| (k : nat) -> 2 * sum k = k * (k + 1)) refl (
      | (k : nat) (before : 2 * sum k = k * (k + 1)) ->
        same before (| (x : nat) -> x + 2 * (k + 1))
    ) n
```

```sh
lyr check --dependent induction.lyr
```

## `elim` を使った和の計算 {#sum}

自然数に使う `elim` には，結果の型と，0 に対する結果と，1 つ進めるための関数を渡します．この関数は，`k` と，`k` に対する結果 `before` を受け取って，`k + 1` に対する結果を返します．`sum` では，それまでの和に `k + 1` を足しています．これは 0 から `n` までのループです．

`hundred` を検査するとき，検査器は実際にこのループを計算します．数が間違っていると，メッセージに正しい数が表示されます．

```lyren
let hundred : sum 100 = 5000 := refl
```

```text
guess.lyr:7:33  error[E38] Declared result mismatch. Expected (5050 = 5000), found (5050 = 5050).
  | let hundred : sum 100 = 5000 := refl
  |                                 ^
  = help: Check the body against its result type. The universe of type u is type (u + 1).
```

## `refl` の限界 {#stuck}

`gauss` は `refl` だけでは証明できません．検査器は E38 のエラーを出します．`sum n` を計算するには `n` がいくつか決まっていなければなりませんが，ここでの `n` は任意の数です．検査器は `+` や `*` の式を整理しますが，その規則は `sum` の中には使えません．

## `elim` を使った証明 {#gauss}

`gauss` での `elim` の使い方は，`sum` と同じです．結果の型は `2 * sum k = k * (k + 1)` という命題です．割り算を避けるために，左辺を 2 倍しています．

0 のときは両辺とも 0 なので，`refl` で証明できます．

次に，`k` の場合の証明 `before` から `k + 1` の場合の証明を作ります．`k` が 1 つ増えると，`sum` は `k + 1` 増えるので，その 2 倍は `2 * (k + 1)` 増えます．そこで，`same` を使って `before` の両辺にこれを足します．右辺は `k * (k + 1) + 2 * (k + 1)` です．これが `(k + 1) * (k + 2)` に等しいことは，検査器が式を整理して確かめます．

`same` は，等しい数を関数に渡すと等しい結果が得られることを表しています．`x = y` なら，どんな関数 `f` でも `f x = f y` です．ここでは等式そのものに `elim` を使っています．

## 練習問題：奇数の和 {#exercise}

1，1 + 3，1 + 3 + 5 を計算すると，1，4，9 になります．最初の `n` 個の奇数の和が `n * n` になることを証明してください．

:::answer 答えを確認する
1 つ進むごとに `2 * k + 1` を足します．`k * k + 2 * k + 1` は `(k + 1) * (k + 1)` に等しくなります．`same` は上のプログラムと同じものです．

```lyren
let env.core.(num.(nat), proof.(elim, refl))

// 1 + 3 + ... + (2 * n - 1), the first n odd numbers
let odds : nat -> nat :=
  | n -> elim (| (k : nat) -> nat) 0 (| (k before : nat) -> before + (2 * k + 1)) n

// If two numbers are equal, a function gives equal results for them.
let same : ∀ {x y : nat} -> x = y -> ∀ (f : nat -> nat) -> f x = f y :=
  | {x y : nat} (h : x = y) (f : nat -> nat) ->
    elim (| (z : nat) (q : x = z) -> f x = f z) refl h

let squares : ∀ (n : nat) -> odds n = n * n :=
  | n ->
    elim (| (k : nat) -> odds k = k * k) refl (
      | (k : nat) (before : odds k = k * k) ->
        same before (| (x : nat) -> x + (2 * k + 1))
    ) n
```
:::

## 参照資料 {#sources}

:::sources
[induction.lyr](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/proofs/induction.lyr) ·
[検査器での数の扱い](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/numbers.md)
:::
