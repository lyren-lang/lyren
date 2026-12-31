# ガロア理論

√2 + √3 の最小多項式を，根を入れ替える 4 通りの方法から計算します．入力を 1 桁変えて，次数が下がる例も試します．

:::hint √6 の符号だけを反転できる？
自己同型は積を保ちます．符号を選ぶ前に √6 を積で書いてみてください．
:::

別の S0 プロジェクトでは，各部分群の固定体を求めます．[プロジェクトを開く](https://github.com/lyren-lang/lyren/tree/main/lyren/examples/galois)

```lyren
let env.core.(
  array.(slice),
  bool.(bool, decide_bool, false, true),
  effect.(fail, log),
  failure.(oom),
  mem.(alloc),
  num.(i32, u8, u32),
  option.(none, option, some),
  text.(bytes, str, string),
)

let env.std.(io.(print, println), text)

let element := (
  | q (i32, i32, i32, i32)
)

let main :=
  | () -> (
    let input := "0110\n";
    let line  := match text.cut "\n" input with
      | some (first, _) -> first
      | none            -> input;
    read (str.bytes line)
  )

let read : bytes -> () / log, alloc, fail oom :=
  | data when slice.len data = 4 -> (
    match (digit data[0], digit data[1], digit data[2], digit data[3]) with
      | (some a, some b, some c, some d) -> analyze (q (a, b, c, d))
      | _                                -> invalid ()
  )
  | _                            -> invalid ()

let digit : u8 -> option i32 :=
  | b when 48 ≤ b ∧ b < 58 -> some (i32 b - 48)
  | _                      -> none

let invalid : () -> () / log :=
  | () -> println "Expected four digits followed by LF or EOF."

let analyze : element -> () / log, alloc, fail oom :=
  | x -> (
    println "map   image in basis [1,r2,r3,r6]";
    let (degree, stable) := orbit x 4;
    println "degree ${degree} / stabilizer size ${stable}";
    print "minimal polynomial, leading first:";
    coefficients x degree 0
  )

// Count distinct images and maps fixing the input independently.
let orbit : element -> u32 -> (u32, u32) / log, alloc, fail oom :=
  | _ 0    -> (0, 0)
  | x left -> (
    let i := 4 - left;
    let y := image x i;
    let q (a, b, c, d) := y;
    let (mark, fixes) := match same x y with
      | true  -> ("  fixes input", u32 1)
      | false -> ("", u32 0);
    println "${signs i}    ${a} ${b} ${c} ${d}${mark}";
    let count := match fresh x i i with
      | true  -> u32 1
      | false -> u32 0;
    let (degree, stable) := orbit x (left - 1);
    (count + degree, fixes + stable)
  )

let signs : u32 -> string :=
  | 0 -> "++"
  | 1 -> "-+"
  | 2 -> "+-"
  | _ -> "--"

let coefficients : element -> u32 -> u32 -> () / log, alloc, fail oom :=
  | x left k -> (
    match coefficient x 4 k with
      | q (a, 0, 0, 0) -> print " ${a}"
      | _              -> print " NONRATIONAL";
    match left with
      | 0 -> println ""
      | _ -> coefficients x (left - 1) (k + 1)
  )

// Choose k distinct images to supply the constant terms of the factors.
let coefficient : element -> u32 -> u32 -> element :=
  | _ _ 0    -> q (1, 0, 0, 0)
  | _ 0 _    -> q (0, 0, 0, 0)
  | x left k -> (
    let i    := left - 1;
    let skip := coefficient x (left - 1) k;
    match fresh x i i with
      | false -> skip
      | true  -> (
        let rest := coefficient x (left - 1) (k - 1);
        subtract skip (multiply (image x i) rest)
      )
  )

let subtract : element -> element -> element :=
  | (q (a, b, c, d)) (q (e, f, g, h)) -> q (a - e, b - f, c - g, d - h)

let multiply : element -> element -> element :=
  | (q (a, b, c, d)) (q (e, f, g, h)) -> (
    let r := a * e + 2 * b * f + 3 * c * g + 6 * d * h;
    let s := a * f + b * e + 3 * c * h + 3 * d * g;
    let t := a * g + c * e + 2 * b * h + 2 * d * f;
    let u := a * h + d * e + b * g + c * f;
    q (r, s, t, u)
  )

// Compare this image with the n earlier ones before counting it.
let fresh : element -> u32 -> u32 -> bool :=
  | _ _ 0 -> true
  | x i n -> match same (image x i) (image x (n - 1)) with
    | true  -> false
    | false -> fresh x i (n - 1)

let same : element -> element -> bool :=
  | (q (a, b, c, d)) (q (e, f, g, h)) ->
    decide_bool ((a = e) ∧ (b = f) ∧ (c = g) ∧ (d = h))

let image : element -> u32 -> element :=
  | x 0                -> x
  | (q (a, b, c, d)) 1 -> q (a, 0 - b, c, 0 - d)
  | (q (a, b, c, d)) 2 -> q (a, b, 0 - c, 0 - d)
  | (q (a, b, c, d)) _ -> q (a, 0 - b, 0 - c, d)

```

:::play ex-galois
Playground で開く
:::

## 数体の元を読む {#basis}

`main` の `"0110\n"` を書き換えて試しましょう．先頭行の 4 桁 abcd は，K = ℚ(√2, √3) の元 a + b√2 + c√3 + d√6 を表します．初期値 0110 は √2 + √3 です．この座標が一意に決まる理由を確認します．有理数 r，s で √3 = r + s√2 と書けたとすると，両辺の 2 乗から 2rs = 0 です．すると 3 または 3/2 が有理数の平方になり，矛盾します．平方根を 1 つ加えるたびに拡大次数は 2 倍になり，4 つの基底元が必要になります．

改行のない `"0110"` でも結果は同じです．`"011"` と `"01100"` は長さの検査で，`"01x0"` は数字の検査で拒否されます．読み取るのは先頭行だけです．

## 軌道をたどる {#orbit}

ℚ を固定する自己同型は，それぞれの平方根を同じ 2 次式の根に移します．左の 2 列は √2 と √3 の符号です．積である √6 の符号はこれで決まります．4 つの選び方はどれも乗積表を保ち，自分自身が逆写像です．合成は成分ごとの符号の積で，クラインの四元群になります．

```text
map   image in basis [1,r2,r3,r6]
++    0 1 1 0  fixes input
-+    0 -1 1 0
+-    0 1 -1 0
--    0 -1 -1 0
degree 4 / stabilizer size 1
minimal polynomial, leading first: 1 0 -10 0 1
```

## 異なる一次因子を掛ける {#product}

`orbit` は，像が入力と一致する写像を安定化群に数えます．一方，次数に加えるのは，`fresh` がそれまでの行に同じ像を見つけなかった場合だけです．2 つの数の積が 4 になることを確かめましょう．

新しい像 y が現れるたびに (T − y) を掛けます．`coefficient` は各因子から T を選ぶ枝と −y を選ぶ枝を足し合わせます．次数を k だけ下げるには，ちょうど k 回だけ後者を選びます．0110 では符号が逆の像を組にすると，2 乗は 5 + 2√6 と 5 − 2√6 です．積は (T² − 5)² − 24 = T⁴ − 10T² + 1 になります．

`1111` を試すと，どの次数の係数も 0 以外になります．入力を (1 + √2)(1 + √3) と書きます．a を 1 + √2 または 1 − √2 に固定すると，√3 の符号を変えた 2 つの根の和は 2a，積は −2a² です．それぞれの a に対応する 2 つの二次式 T² − 2aT − 2a² を掛けると，T⁴ − 4T³ − 16T² − 8T + 4 が得られます．

## 最小である理由 {#minimal}

自己同型は一次因子の順序を入れ替えるだけなので，全係数が群全体で固定されます．2 種類の符号反転で不変な座標は有理数の成分だけです．逆に入力を根に持つ有理係数の多項式は，異なる像をすべて根に持ちます．この積は最高次係数が 1 で，次数がこの下限と一致します．真の部分体に入る元では，像の重複を除く操作が効いてきます．

## 整数の範囲を確認する {#limits}

4 つの座標を符号付き 32 ビット整数で表します．入力が各桁 9 以下なら，4 項の絶対値の和も 60 未満です．各係数は最大 4 個の共役の積を最大 6 項足したものです．6 × 60⁴ でも符号付き 32 ビットに収まります．入力の範囲を広げるときはこの評価も更新してください．

:::answer 0001 の固定体を予想する
++ と -- が √6 を固定します．両者で不変な元の基底は 1 と √6 なので，固定体は ℚ(√6) です．異なる 2 つの根から T² − 6 が得られます．0100 と 0010 で残りの 2 次部分体を確認し，最後に 7000 を試してください．
:::

:::sources
[Lyren · Arithmetic](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/14-data.md#arithmetic)
:::
