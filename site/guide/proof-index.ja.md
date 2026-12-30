# 範囲内であることの証明が付いた添字

要素が 3 つのリストで使える添字は，0 と 1 と 2 です．添字 3 を読むと，多くの言語では実行時エラーになり，リストの範囲外のメモリを読んでしまう言語もあります．このページの関数は，添字が長さより小さいことの証明を受け取ります．そのため，添字 3 を使うプログラムを，検査器は実行前に受け付けません．

## プログラム {#program}

```lyren
let env.core.(
  num.(nat, u32),
  proof.(elim, refl),
  universe.(type),
)

let vec :=
  | (a : type 0) : (nat -> type 0) -> (
    | nil : vec a 0
    | cons {k : nat} (a, vec a k) : vec a (k + 1)
  )

// The value at index i. The proof says that i is below the length.
let at : ∀ {a : type 0} {n : nat} -> vec a n -> ∀ (i : nat) -> i < n -> a :=
  | xs ->
    elim (
      | (n : nat) (xs : vec a n) -> ∀ (i : nat) -> i < n -> a
    ) (| (i : nat) (h : i < 0) -> elim (| (z : i < 0) -> a) h) (
      | {k : nat} (x : (a, vec a k)) (rest : ∀ (i : nat) -> i < k -> a) (i : nat) ->
        elim (| (i : nat) -> i < k + 1 -> a) (| (h : 0 < k + 1) -> x.0) (
          | (j : nat) (before : j < k + 1 -> a) (h : j + 1 < k + 1) -> rest j h
        ) i
    ) xs

let days : vec u32 3 := cons (31, cons (28, cons (31, nil)))

let february : at days 1 refl = 28 := refl

// The value behind the first one, for every list with two or more.
let second : ∀ {a : type 0} {n : nat} -> vec a (n + 2) -> a :=
  | xs -> at xs 1 refl
```

```sh
lyr check --dependent index.lyr
```

## `at` の型 {#type}

`at` は，`n` 個の値が入ったリストと，添字 `i` と，`i < n` の証明を受け取ります．結果の型は `a` です．`option` は返さず，失敗することもありません．

`at days 1 refl` で証明するのは `1 < 3` です．どちらの数もわかっているので，検査器は成り立つかどうかを計算で確かめ，`refl` を証明として受理します．

## 範囲を超えた添字 {#beyond}

```lyren
let april : u32 := at days 3 refl
```

```text
beyond.lyr:27:30  error[E37] Argument type mismatch. Expected (4 ≤ 3), found (4 ≤ 4).
  | let april : u32 := at days 3 refl
  |                              ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

自然数では `3 < 3` と `4 ≤ 3` は同じ意味で，検査器は後者の形で表示します．この主張は成り立たないので，証明はありません．

## 長さのわからないリスト {#unknown}

`second` は，要素が 2 つ以上あるどんなリストでも使えます．`n` の値はわかりませんが，`1 < n + 2` はどんな `n` でも成り立つので，`refl` で証明できます．要素が 2 つ以上あることはリストの型に書いてあるので，呼び出す側は証明を渡しません．

受け取るリストの長さを `n + 1` に変えると，添字 1 は受け付けられません．

```lyren
let second : ∀ {a : type 0} {n : nat} -> vec a (n + 1) -> a :=
  | xs -> at xs 1 refl
```

```text
single.lyr:26:19  error[E37] Argument type mismatch. Expected (2 ≤ (n + 1)), found (2 ≤ 2).
  |   | xs -> at xs 1 refl
  |                   ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

`n` が 0 なら，要素は 1 つしかありません．

## `at` の本体 {#body}

本体は，リストと添字を同時に 1 つずつ進めます．`nil` のとき，証明の主張は `i < 0` です．0 より小さい自然数はないので，この場合は起こりません．このような証明に `elim` を使うと，どんな型の結果でも作れます．

`cons` のときは，添字によって 2 つの場合があります．添字が 0 なら先頭の値を返します．`j + 1` なら，残りのリストの添字 `j` を読み，証明 `h` をそのまま渡します．`j + 1 < k + 1` と `j < k` は同じ意味なので，型が合います．

## 参照資料 {#sources}

:::sources
[index.lyr](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/proofs/index.lyr) ·
[検査器での大小関係の扱い](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/numbers.md)
:::
