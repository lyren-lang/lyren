# パスと関数の等しさ

`counted` と `direct` は，どちらも数を 2 倍にする関数で，計算の仕方が違います．このページでは，どの入力でも結果が同じであることを証明し，そこから 2 つの関数が等しいことを証明します．関数が等しければ，片方について証明したことを，もう片方にも使えます．証明には，Lyren の等式がパスであることを使います．

## プログラム {#program}

```lyren
let env.core.(num.(nat), proof.(elim, refl))

// Doubles a number by counting.
let counted : nat -> nat :=
  | n -> elim (| (k : nat) -> nat) 0 (| (k before : nat) -> before + 2) n

let direct : nat -> nat :=
  | n -> 2 * n

// Add 2 at every point of the path.
let grow : ∀ {m n : nat} -> m = n -> m + 2 = n + 2 :=
  | h i -> h i + 2

let agree : ∀ (n : nat) -> counted n = direct n :=
  | n ->
    elim (| (k : nat) -> counted k = direct k) refl (
      | (k : nat) (before : counted k = direct k) -> grow before
    ) n

// A path for every number gives a path between the functions.
let same : counted = direct :=
  | i n -> agree n i
```

```sh
lyr check --dependent same.lyr
```

## 結果が同じ 2 つの関数 {#two}

`counted` は `n` 回 2 を足し，`direct` は掛け算をします．3 のような具体的な数を渡すと，どちらも同じ数になります．引数 `n` のままでは計算が進まないので，関数が等しいことを `refl` では証明できません．数ごとに等しいことは，`agree` が[帰納法](/ja/learn/proof-induction/)で証明しています．

## パスとしての等式 {#path}

`x = y` の証明は，関数のように呼び出せます．引数は，0 と 1 を両端とする区間の点です．結果は，0 で `x`，1 で `y` になります．途中の点の値をプログラムで調べることはできませんが，その点を使って計算することはできます．

`grow` がその例です．`h` は `m` から `n` へのパスで，`h i` は点 `i` での値です．この値に 2 を足すと，`m + 2` から `n + 2` へのパスになります．

検査器は，パスの両端を命題と比べます．2 の代わりに 1 を足すと，両端が一致しません．

```lyren
// Add 2 at every point of the path.
let grow : ∀ {m n : nat} -> m = n -> m + 2 = n + 2 :=
  | h i -> h i + 1
```

```text
ends.lyr:13:7  error[E38] Declared result mismatch. Expected ((m + 2) = (n + 2)), found ((m + 1) = (n + 1)).
  |   | h i -> h i + 1
  |       ^
  = help: Check the body against its result type. The universe of type u is type (u + 1).
```

## 2 つの関数の等式 {#functions}

`agree n` は，`counted n` から `direct n` へのパスです．`n` ごとに 1 つあります．`same` は関数の間のパスなので，点 `i` での値は関数です．この関数は，`n` を受け取って `agree n i` を返します．`i` が 0 なら `counted`，1 なら `direct` になります．

この証明は，引数 `n` と `i` の順序を入れ替えているだけです．この規則を証明できず，公理として加える言語もあります．

## 練習問題：もう一方の関数についての証明 {#exercise}

`p` と `p counted` の値を受け取って，`p direct` の値を返す関数を書いてください．この関数があれば，`counted` についての証明を `direct` についての証明に変えられます．

:::answer 答えを確認する
数のときと同じ[書き換え](/ja/learn/proof-rewrite/)が，関数にも使えます．

```lyren
let moved : ∀ (p : (nat -> nat) -> type 0) -> p counted -> p direct :=
  | p x -> elim (| (f : nat -> nat) (q : counted = f) -> p f) x same
```
:::

## 参照資料 {#sources}

:::sources
[same.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/same.lyr) ·
[検査器でのパス](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/paths.md) ·
[パスを使うほかのプログラム](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/paths.lyr)
:::
