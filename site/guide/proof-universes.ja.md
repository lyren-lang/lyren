# 型のレベル

`twice` は，受け取った関数を 2 回呼び出します．数やリストの関数のほかに，型から型を作る関数も渡せます．1 つの定義でそのすべてに対応するには，型のレベルを引数にします．

## プログラム {#program}

```lyren
let env.core.(
  num.(nat, u32),
  proof.(refl),
  universe.(level, type),
)

// Apply a function twice.
let twice : ∀ {u : level} {a : type u} -> (a -> a) -> a -> a :=
  | step x -> step (step x)

let five : twice (| (n : nat) -> n + 1) 3 = 5 := refl

// A function from one type to another.
let pair : type 0 -> type 0 :=
  | a -> (a, a)

let grid : twice pair u32 := ((1, 2), (3, 4))
```

```sh
lyr check --dependent twice.lyr
```

## 暗黙の引数 {#implicit}

`{a : type u}` のように波括弧で囲んだ引数を，暗黙の引数と呼びます．呼び出すときには書かず，検査器が決めます．`five` で渡すのは `nat` から `nat` への関数なので，`a` は `nat` です．3 に 2 回適用すると 5 になり，`refl` で証明できます．

## 型の型 {#membership}

`u32` のような普通の型は `type 0` に属します．`type 0` は `type 1` に，`type 1` は `type 2` に属し，これが限りなく続きます．この数をレベル，型の型を宇宙と呼びます．

`grid` で繰り返すのは `pair` です．`pair` は `type 0` から `type 0` への関数なので，`a` は `type 0`，`u` は 1 になります．`u32` に 2 回適用すると `((u32, u32), (u32, u32))` という型になり，右辺の値はこの型を持ちます．

## レベルを引数にしない `twice` {#small}

次の `twice` には，引数 `u` がありません．

```lyren
// Apply a function twice.
let twice : ∀ {a : type 0} -> (a -> a) -> a -> a :=
  | step x -> step (step x)

let five : twice (| (n : nat) -> n + 1) 3 = 5 := refl

// A function from one type to another.
let pair : type 0 -> type 0 :=
  | a -> (a, a)

let grid : twice pair u32 := ((1, 2), (3, 4))
```

検査器は `five` を受け付けますが，`grid` は受け付けません．

```text
small.lyr:17:18  error[E37] Argument type mismatch. Expected type 0, found type 1.
  | let grid : twice pair u32 := ((1, 2), (3, 4))
  |                  ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

`^` は `pair` の下を指しています．`a` は `type 0` に属する型でなければならないのに，`type 0` という型が属するのは `type 1` だからです．レベルは厳密に区別されるため，レベル 0 の型をレベル 1 の型として使うこともできません．

## 自分自身を含む型 {#membership-all}

自分自身を含む `type` を認めると，`0 = 1` を含むすべての命題が証明できます．検査器は，このような型を受け付けません．

```lyren
let all : type 0 := type 0
```

```text
all.lyr:3:21  error[E38] Declared result mismatch. Expected type 0, found type 1.
  | let all : type 0 := type 0
  |                     ^
  = help: Check the body against its result type. The universe of type u is type (u + 1).
```

## 関数の型のレベル {#maximum}

`nat -> nat` は，レベル 0 の型の値を受け取って返す関数の型で，`type 0` に属します．`pair` の型である `type 0 -> type 0` は，矢印の両側が `type 1` に属するので，全体も `type 1` に属します．両側のレベルが違うときは大きいほうになり，`max u v` と書きます．

## 練習問題：型のレベル {#exercise}

`type 0 -> nat` は，どの宇宙に属するでしょうか．また，これを `twice` の `a` にできるでしょうか．

:::answer 答えを確認する
左側は `type 1`，`nat` は `type 0` に属します．大きいほうを取るので，全体は `type 1` に属します．`twice` はどのレベルの型にも使えるので，`a` にできます．このとき `u` は 1 です．
:::

## 参照資料 {#sources}

:::sources
[twice.lyr](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/proofs/twice.lyr) ·
[検査器でのレベルの扱い](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/polymorphism.md) ·
[レベルを使うほかのプログラム](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/dependent/levels.lyr)
:::
