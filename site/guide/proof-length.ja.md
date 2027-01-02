# 長さを型に書いたリスト

リストの型には，要素の個数を書けます．個数が型にあれば，2 つのリストをつないだ結果の長さを，検査器が実行前に計算します．途中で要素を落としてしまう関数は，検査でエラーになります．

## プログラム {#program}

```lyren
let env.core.(
  num.(nat, u32),
  proof.(elim, refl),
  universe.(type),
)

// vec a n holds exactly n values of the type a.
let vec :=
  | (a : type 0) : (nat -> type 0) -> (
    | nil : vec a 0
    | cons {k : nat} (a, vec a k) : vec a (k + 1)
  )

// A list of m values in front of a list of n values.
let append :
  ∀ {a : type 0} {m : nat} -> vec a m -> ∀ {n : nat} -> vec a n -> vec a (m + n) :=
  | xs ys ->
    elim (| (k : nat) (x : vec a k) -> vec a (k + n)) ys (
      | {k : nat} (x : (a, vec a k)) (rest : vec a (k + n)) -> cons (x.0, rest)
    ) xs

let morning : vec u32 2 := cons (9, cons (11, nil))

let evening : vec u32 1 := cons (20, nil)

let day : vec u32 3 := append morning evening

let in_order : day = cons (9, cons (11, cons (20, nil))) := refl
```

```sh
lyr check --dependent length.lyr
```

検査器がファイルを受理したので，何も表示されません．

## 長さごとに別の型 {#family}

`vec` は型 `a` を受け取り，数ごとに型を 1 つ用意します．`vec u32 2` と `vec u32 3` は別の型です．`nil` の長さは 0 です．`cons` は値を 1 つと要素が `k` 個のリストを受け取って，要素が `k + 1` 個のリストを作ります．どのリストもこの 2 つで作るので，型に書かれた個数は実際の個数と一致します．

`append` は `vec a (m + n)` 型の値を返します．波括弧で囲んだ引数は，呼び出すときに省略します．検査器が，渡されたリストの型から `a` と `m` と `n` を求めます．

本体の `elim` は，リストを末尾から順に処理します．リストの前に，次の 3 つを渡します．

- 要素が `k` 個のリストに対する結果の型．ここでは `vec a (k + n)` です．
- `nil` に対する結果．ここでは `ys` です．
- `cons` に対する結果．`x` は先頭の値と残りのリストの組で，`rest` はその残りのリストに対してすでに得られた結果です．

## 長さの間違い {#short}

予定は午前に 2 件，夜に 1 件あるので，1 日では 3 件です．次の行では，これを 4 件と書いています．

```lyren
let day : vec u32 4 := append morning evening
```

```text
short.lyr:26:24  error[E38] Declared result mismatch. Expected vec u32 4, found vec u32 3.
  | let day : vec u32 4 := append morning evening
  |                        ^
  = help: Check the body against its result type. The universe of type u is type (u + 1).
```

検査器は型から `2 + 1` を計算しました．リストの中の値は使っていません．

## 値を落とす関数 {#lost}

次の `append` は，`cons` の場合に `rest` をそのまま返していて，先頭に `x.0` を付けていません．

```lyren
let append :
  ∀ {a : type 0} {m : nat} -> vec a m -> ∀ {n : nat} -> vec a n -> vec a (m + n) :=
  | xs ys ->
    elim (| (k : nat) (x : vec a k) -> vec a (k + n)) ys (
      | {k : nat} (x : (a, vec a k)) (rest : vec a (k + n)) -> rest
    ) xs
```

```text
lost.lyr:18:58  error[E37] Argument type mismatch. Expected ∀ {k : nat} -> (a, vec a k) -> vec a (k + n) -> vec a (k + n + 1), found ∀ {k : nat} -> ∀ (x : (a, vec a k)) -> ∀ (rest : vec a (k + n)) -> vec a (k + n).
  |     elim (| (k : nat) (x : vec a k) -> vec a (k + n)) ys (
  |                                                          ^
  = help: Check the argument against the domain after substituting earlier inputs.
```

2 つの型は末尾が違います．`cons` の場合の結果は `vec a (k + n + 1)` でなければなりませんが，この関数は `vec a (k + n)` を返しています．最初のリストが空のテストでは，この間違いは見つかりません．正しい `append` も，その場合は `ys` を返すからです．

## 値の順序 {#order}

長さは，値の順序については何も表しません．2 つの値を入れ替える `append` も型は同じなので，検査器は受理します．順序は，プログラムの最後の行で確かめています．`in_order` は，結果が期待するリストと等しいという主張です．計算するとどちらも同じリストになるので，`refl` で証明できます．

## 練習問題：末尾に値を足す {#exercise}

リストの末尾に値を 1 つ足す関数 `add` を書いてください．結果の長さも型に書いてください．

:::answer 答えを確認する
結果は 1 つ長くなります．リストは `append` でつなぎます．`one` は，要素が 1 つのリストを作る関数です．`cons (x, nil)` だけではリストの型が決まらないので，別の関数にしています．

```lyren
let one : ∀ {a : type 0} -> a -> vec a 1 :=
  | x -> cons (x, nil)

let add : ∀ {a : type 0} {n : nat} -> vec a n -> a -> vec a (n + 1) :=
  | xs x -> append xs (one x)

let morning : vec u32 2 := cons (9, cons (11, nil))

let longer : add morning 15 = cons (9, cons (11, cons (15, nil))) := refl
```
:::

## 参照資料 {#sources}

:::sources
[length.lyr](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/proofs/length.lyr) ·
[添字の付いた直和型](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/sums.md) ·
[検査器での数の扱い](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/numbers.md)
:::
