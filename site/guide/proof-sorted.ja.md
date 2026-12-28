# 整列済みのリスト

二分探索や 2 つのリストの併合には，整列済みのリストが必要です．整列を忘れて呼び出すと，エラーが出ないまま間違った答えになります．このページの型には値の順序が含まれています．この型のリストは，値が整列していることの証明がなければ作れません．

## プログラム {#program}

```lyren
let env.core.(
  num.(nat),
  proof.(elim, refl),
  universe.(type),
)

// A sorted list whose values are all at least low.
let sorted : nat -> type 0 := (
  | nil  {low : nat} : sorted low
  | cons {low : nat} (x : nat, low ≤ x, sorted x) : sorted low
)

let times : sorted 0 := cons (9, refl, cons (12, refl, cons (12, refl, nil)))
```

```sh
lyr check --dependent sorted.lyr
```

## 整列済みのリストの型 {#type}

`sorted low` は，どの値も `low` 以上であるリストの型です．空のリストは，どんな `low` でもこの型の値です．`cons` は，値 `x` と，`low ≤ x` の証明と，`sorted x` 型のリストを受け取ります．`x` の後ろの値はすべて `x` 以上になるので，リスト全体が整列しています．

`times` に入っている証明は，順に `0 ≤ 9`，`9 ≤ 12`，`12 ≤ 12` です．どれも数がわかっているので，`refl` で証明できます．

## 順序の間違い {#unsorted}

```lyren
let times : sorted 0 := cons (12, refl, cons (9, refl, nil))
```

```text
unsorted.lyr:11:50  error[E37] Argument type mismatch. Expected (12 ≤ 9), found (12 ≤ 12).
  | let times : sorted 0 := cons (12, refl, cons (9, refl, nil))
  |                                                  ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

12 の後ろの値は 12 以上でなければならないので，9 は置けません．

## 値を挿入する {#insert}

`insert` は，整列済みのリストに値を挿入して，整列済みのリストを返します．挿入する場所を決めるには比較が必要で，比較した結果の証明も使います．そのため `compare` は，真偽値ではなく，`x ≤ y` の証明か `y ≤ x` の証明のどちらかを返します．

```lyren
// The answer of a comparison is a proof.
let order :=
  | (x y : nat) : type 0 -> (
    | before (x ≤ y)
    | after  (y ≤ x)
  )

let raised : ∀ {x y : nat} -> order x y -> order (x + 1) (y + 1) :=
  | e ->
    elim (
      | (e : order x y) -> order (x + 1) (y + 1)
    ) (| (h : x ≤ y) -> before h) (| (h : y ≤ x) -> after h) e

let compare : ∀ (x y : nat) -> order x y :=
  | x y ->
    elim (| (y : nat) -> ∀ (x : nat) -> order x y) (| (x : nat) -> after refl) (
      | (y : nat) (all : ∀ (x : nat) -> order x y) (x : nat) ->
        elim (| (x : nat) -> order x (y + 1)) (before refl) (
          | (x : nat) (r : order x (y + 1)) -> raised (all x)
        ) x
    ) y x

let insert : ∀ {low : nat} -> sorted low -> ∀ (x : nat) -> low ≤ x -> sorted low :=
  | xs x ->
    elim (
      | (low : nat) (xs : sorted low) -> low ≤ x -> sorted low
    ) (| {low : nat} (h : low ≤ x) -> cons (x, h, nil)) (
      | {low : nat} (y : (x : nat, low ≤ x, sorted x)) (rest : y.0 ≤ x -> sorted y.0)
        (h : low ≤ x) ->
          elim (| (e : order x y.0) -> sorted low) (
            | (a : x ≤ y.0) -> cons (x, h, cons (y.0, a, y.1.1))
          ) (| (b : y.0 ≤ x) -> cons (y.0, y.1.0, rest b)) (compare x y.0)
    ) xs

let times : sorted 0 := cons (2, refl, cons (5, refl, nil))

let more :
  insert times 3 refl = cons (2, refl, cons (3, refl, cons (5, refl, nil))) := refl
```

`insert` は，新しい値 `x` をリストの値 `y.0` と順に比べます．`x ≤ y.0` なら `x` を前に置き，証明 `a` を使って，その後ろに元のリストをつなぎます．そうでなければ `y.0` を前に残し，証明 `b` を使って，残りのリストに `x` を挿入します．

## 2 つの場合の取り違え {#swapped}

次の `insert` は，`x ≤ y.0` なのに `y.0` を前に残しています．

```lyren
let insert : ∀ {low : nat} -> sorted low -> ∀ (x : nat) -> low ≤ x -> sorted low :=
  | xs x ->
    elim (
      | (low : nat) (xs : sorted low) -> low ≤ x -> sorted low
    ) (| {low : nat} (h : low ≤ x) -> cons (x, h, nil)) (
      | {low : nat} (y : (x : nat, low ≤ x, sorted x)) (rest : y.0 ≤ x -> sorted y.0)
        (h : low ≤ x) ->
          elim (| (e : order x y.0) -> sorted low) (
            | (a : x ≤ y.0) -> cons (y.0, y.1.0, rest a)
          ) (| (b : y.0 ≤ x) -> cons (y.0, y.1.0, rest b)) (compare x y.0)
    ) xs
```

```text
swapped.lyr:40:55  error[E37] Argument type mismatch. Expected (y.0 ≤ x), found (x ≤ y.0).
  |             | (a : x ≤ y.0) -> cons (y.0, y.1.0, rest a)
  |                                                       ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

残りのリストの値はすべて `y.0` 以上なので，そこに `x` を挿入するには `y.0 ≤ x` の証明が必要です．この関数が持っているのは `x ≤ y.0` の証明です．

## この型の限界 {#open}

新しい値を捨てて元のリストを返す `insert` も，同じ型になります．元のリストも整列済みだからです．これを防ぐには，[長さを型に書いたリスト](/ja/learn/proof-length/)のように，長さも型に入れます．順序と個数の両方を扱う例は，[insert.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/insert.lyr) にあります．

## 参照資料 {#sources}

:::sources
[sorted.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/sorted.lyr) ·
[このページの insert.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/insert.lyr) ·
[添字の付いた直和型](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/sums.md)
:::
