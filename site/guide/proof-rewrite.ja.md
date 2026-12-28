# 等式による書き換え

要素が `m` 個のリストを，`n` 個のリストを受け取る関数に渡します．プログラムには，長さを比べて得た `m = n` の証明もあるとします．検査器がこの証明を自動で使うことはないので，等式をどこに使うかをプログラムに書きます．これを書き換えといいます．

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

// A list of m values is one of n values if m = n.
let resized : ∀ {m n : nat} -> m = n -> ∀ {a : type 0} -> vec a m -> vec a n :=
  | h xs -> elim (| (k : nat) (q : m = k) -> vec a k) xs h

let flipped : ∀ {x y : nat} -> x = y -> y = x :=
  | {x y : nat} (h : x = y) -> elim (| (z : nat) (q : x = z) -> z = x) refl h

let chained : ∀ {x y z : nat} -> x = y -> y = z -> x = z :=
  | {x y z : nat} (h : x = y) (g : y = z) -> elim (| (k : nat) (q : y = k) -> x = k) h g

// The proof says m = n, and this function needs n = m.
let back : ∀ {m n : nat} -> m = n -> ∀ {a : type 0} -> vec a n -> vec a m :=
  | h xs -> resized (flipped h) xs
```

```sh
lyr check --dependent rewrite.lyr
```

## 書き換えないときのエラー {#direct}

検査器は，`vec a m` と `vec a n` をそれぞれ計算して比べます．`m` と `n` は別々の引数なので，2 つの型は一致しません．型を比べるときに，証明 `h` は使われません．

```lyren
let resized : ∀ {m n : nat} -> m = n -> ∀ {a : type 0} -> vec a m -> vec a n :=
  | h xs -> xs
```

```text
direct.lyr:12:13  error[E38] Declared result mismatch. Expected vec a n, found vec a m.
  |   | h xs -> xs
  |             ^
  = help: Check the body against its result type. The universe of type u is type (u + 1).
```

## `elim` による書き換え {#elim}

`elim` は等式にも使えます．等式の作り方は `refl` の 1 つだけなので，書く場合も 1 つです．

- 最初に，数によって変わる型を書きます．ここでは `| (k : nat) (q : m = k) -> vec a k` です．
- 次に，`k` が `m` そのものである場合の値を書きます．`vec a m` 型のリスト `xs` がそのまま使えます．
- 最後に，証明 `h : m = n` を渡します．結果は `k` を `n` にした型，つまり `vec a n` になります．

リストの要素は変わりません．変わるのは型だけです．

## 対称律と推移律 {#flip}

同じ規則で，等式の左右を入れ替えられます．`flipped` で証明するのは `z = x` です．`z` が `x` のときは `x = x` なので，`refl` で証明できます．これを `h` で書き換えると `y = x` になります．`chained` は，`x = y` の証明の `y` を，`g` で `z` に書き換えます．

## 等式の向き {#against}

`h : m = n` は，`m` を `n` に書き換えます．`back` が受け取るリストの要素は `n` 個なので，逆向きの等式が必要です．そのため，先に `flipped` で左右を入れ替えます．入れ替えないと，検査器は要素が `m` 個のリストを求めます．

```lyren
// The proof says m = n, and this function needs n = m.
let back : ∀ {m n : nat} -> m = n -> ∀ {a : type 0} -> vec a n -> vec a m :=
  | h xs -> resized h xs
```

```text
against.lyr:23:23  error[E37] Argument type mismatch. Expected vec a m, found vec a n.
  |   | h xs -> resized h xs
  |                       ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

## 比較から得る証明 {#compare}

このページでは，`h` を引数として受け取りました．2 つの数を比べる関数は，等しい場合にこの証明を返せます．[整列済みのリスト](/ja/learn/proof-sorted/)の `compare` は，大小関係について同じことをしています．`+` や `*` の法則は検査器が計算に使うので，書き換えは要りません．要素が `m + n` 個のリストは，`n + m` 個のリストとしても使えます．

## 参照資料 {#sources}

:::sources
[rewrite.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/site/guide/examples/proofs/rewrite.lyr) ·
[std の path.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/std/proof/path.lyr) ·
[検査器でのパス](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/paths.md)
:::
