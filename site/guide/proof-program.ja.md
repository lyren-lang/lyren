# プログラムで使う条件付きの型

このページのプログラムは，12 枚のコインを何人かで分けます．人数が 0 のとき，割り算の答えはありません．プログラムは人数を一度だけ調べ，調べた結果の証明を人数の型に持たせます．そのあとの関数は，調べ直さずに割り算をします．

## プログラム {#program}

```lyren
let env.core.(
  arith.(div),
  effect.(fail, log),
  failure.(oom),
  io.(println),
  mem.(alloc),
  num.(u32),
  option.(none, option, some),
  proof.(refine),
)

// A number with a proof that it is above 0.
let positive := refine u32 (| n -> 0 < n)

let each : u32 -> positive -> u32 :=
  | coins people -> div coins people

// This function tests the number of people.
let share : u32 -> u32 -> option u32 :=
  | coins people when 0 < people -> some (each coins people)
  | _ _ -> none

let answer : u32 -> u32 -> () / log, alloc, fail oom :=
  | coins people -> match share coins people with
    | some n -> println "${coins} coins for ${people}: ${n} each"
    | none   -> println "${coins} coins for ${people}: nobody is there"

let main :=
  | () -> (
    answer 12 4;
    answer 12 0
  )
```

```sh
lyr run share.lyr
```

```text
12 coins for 4: 3 each
12 coins for 0: nobody is there
value ()
```

`lyr run` はコンパイルしてから実行します．`lyr run --interpret share.lyr` で参照評価器を使っても，同じ出力になります．

## 条件を付ける `refine` {#type}

これまでのページでは，数と証明を組にして書きました．プログラムでは，同じ組を `refine` で短く書けます．`positive` は `0 < n` という条件の付いた `u32` で，どの値にもその証明が付いています．`each` は `positive` で割るので，0 で割ることはありません．中で調べる必要はなく，失敗することもありません．そのため，結果の型に `fail` は付いていません．

## 条件分岐から得る証明 {#guard}

このプログラムに，証明は書いてありません．`share` は `0 < people` かどうかを調べます．検査器は，その節の右辺でこの条件を使い，`positive` に必要な証明を作ります．最後の節にはこの条件がないので，`none` を返します．

調べずに渡すと，検査器は条件を証明できません．

```lyren
// This function does not test the number of people.
let share : u32 -> u32 -> option u32 :=
  | coins people -> some (each coins people)

let answer : u32 -> u32 -> () / log :=
  | coins people -> match share coins people with
    | some n -> println "${coins} coins for ${people}: ${n} each"
    | none   -> println "${coins} coins for ${people}: nobody is there"

let main :=
  | () -> (
    answer 12 4;
    answer 12 0
  )
```

```text
open.lyr:18:38  warning[N31] Nothing proves that this value meets the condition of its type
  |   | coins people -> some (each coins people)
  |                                      ^
```

条件に合わない数を直接書いた場合は，エラーになります．

```lyren
let main :=
  | () -> println "${each 12 0} each"
```

```text
nobody.lyr:15:30  error[N30] This value does not meet the condition of its type
  |   | () -> println "${each 12 0} each"
  |                              ^
```

## コンパイル後のプログラム {#erased}

証明を使うのは検査器だけです．コンパイルしたプログラムにあるのは普通の `u32` で，`each` の中に検査はありません．`positive` を使わず，`share` の条件のすぐ後ろで割り算をするように書いたプログラムも，コンパイルすると同じバイト列になります．

## `lyr check` と `lyr check --dependent` {#styles}

`share.lyr` は普通のプログラムなので，`lyr check` で検査し，`lyr run` で実行します．この場合は，検査器が条件分岐や型や計算から証明を作ります．このシリーズのほかのページでは `lyr check --dependent` を使います．証明はプログラムに書きます．[整列済みのリスト](/ja/learn/proof-sorted/)や[すべての数で成り立つ公式](/ja/learn/proof-induction/)のように，より多くのことを表せます．

## 参照資料 {#sources}

:::sources
[share.lyr](https://github.com/lyren-lang/lyren/blob/main/site/guide/examples/proofs/share.lyr) ·
[条件の付いた型](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/refinements.md) ·
[証明の探し方](https://github.com/lyren-lang/lyren/blob/main/lyren/prove/README.md)
:::
