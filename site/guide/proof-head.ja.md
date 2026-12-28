# 空でないリストの先頭

空のリストには先頭の値がありません．多くの言語では，先頭を求める関数は `option` を返すか失敗するので，呼び出すたびにその処理が必要です．リストの型に長さがあれば，値が 1 つ以上あるリストだけを受け取る関数を書けます．空のリストを渡すプログラムは，実行前に検査器が断ります．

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

let empty : type 0 := (
  | none
)

// The parts of a list of n values. An empty list has none, and a list of k + 1 values
// has its first value and a list of the other k.
let parts : type 0 -> nat -> type 0 :=
  | a n ->
    elim (| (n : nat) -> type 0) empty (| (k : nat) (before : type 0) -> (a, vec a k)) n

let open : ∀ {a : type 0} {n : nat} -> vec a n -> parts a n :=
  | xs ->
    elim (| (n : nat) (xs : vec a n) -> parts a n) none (
      | {k : nat} (x : (a, vec a k)) (before : parts a k) -> x
    ) xs

let head : ∀ {a : type 0} {n : nat} -> vec a (n + 1) -> a :=
  | xs -> (open xs).0

let tail : ∀ {a : type 0} {n : nat} -> vec a (n + 1) -> vec a n :=
  | xs -> (open xs).1

let days : vec u32 3 := cons (31, cons (28, cons (31, nil)))

let january : head days = 31 := refl

let february : head (tail days) = 28 := refl
```

```sh
lyr check --dependent head.lyr
```

## head の型 {#type}

`head` は `vec a (n + 1)` を受け取ります．`n` がいくつでも `n + 1` は 1 以上なので，空のリストは型が合いません．結果の型は `option a` ではなく `a` です．`tail` も同じ型のリストを受け取り，1 つ短い `vec a n` を返します．

`days` の要素は 3 つ，`tail days` の要素は 2 つです．2 は `1 + 1` なので，検査器は `head (tail days)` を受理します．

## 空のリストを渡したときのエラー {#empty}

```lyren
let nothing : vec u32 0 := nil

let first : u32 := head nothing
```

```text
nothing.lyr:35:25  error[E37] Argument type mismatch. Expected vec u32 (n + 1), found vec u32 0.
  | let first : u32 := head nothing
  |                         ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

`head` に渡せるのは，長さが `n + 1` の形をしたリストです．渡したリストの長さは 0 で，`n` をどう選んでも等しくなりません．

## 本体での nil の扱い {#parts}

`elim` には `nil` に対する結果も必要ですが，空のリストには返せる `a` 型の値がありません．そこで，結果の型を長さによって変えます．`parts a n` は `n` から計算される型です．`n` が 0 なら，値が `none` しかない型 `empty` になります．`k + 1` なら `(a, vec a k)` です．

`open` は，`nil` には `none` を返し，`cons` には先頭の値と残りのリストの組を返します．`head` が `vec a (n + 1)` を渡して `open` を呼ぶと，検査器は `parts a (n + 1)` を計算します．これは組なので，`.0` が先頭の値になります．

## 同じ長さの 2 つのリスト {#zip}

`zip` は，長さがどちらも `n` のリストを 2 つ受け取り，組のリストを返します．要素が余らないので，余ったときの処理は要りません．上の定義の後ろに，次の行を加えます．

```lyren
// Pair the values of two lists of the same length.
let zip :
  ∀ {a : type 0} {n : nat} -> vec a n -> ∀ {b : type 0} -> vec b n -> vec (a, b) n :=
  | xs ->
    elim (
      | (n : nat) (xs : vec a n) -> ∀ {b : type 0} -> vec b n -> vec (a, b) n
    ) (| {b : type 0} (ys : vec b 0) -> nil) (
      | {k : nat} (x : (a, vec a k)) (rest : ∀ {b : type 0} -> vec b k -> vec (a, b) k)
        {b : type 0} (ys : vec b (k + 1)) -> cons ((x.0, head ys), rest (tail ys))
    ) xs

let months : vec u32 2 := cons (1, cons (2, nil))

let days : vec u32 2 := cons (31, cons (28, nil))

let calendar : vec (u32, u32) 2 := zip months days

let as_expected : calendar = cons ((1, 31), cons ((2, 28), nil)) := refl
```

要素が 2 つのリストと 1 つのリストを渡すと，検査器は断り，両方の長さを表示します．

```lyren
let months : vec u32 1 := cons (1, nil)

let days : vec u32 2 := cons (31, cons (28, nil))

let calendar : vec (u32, u32) 2 := zip days months
```

```text
uneven.lyr:48:45  error[E37] Argument type mismatch. Expected vec u32 2, found vec u32 1.
  | let calendar : vec (u32, u32) 2 := zip days months
  |                                             ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

検査器は先に `days` を読んで，`n` が 2 だと知ります．そのため，次のリストにも 2 つの要素が必要です．

## 参照資料 {#sources}

:::sources
[head.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/head.lyr) ·
[zip.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/zip.lyr) ·
[省略できる引数](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/implicits.md)
:::
