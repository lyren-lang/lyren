# 数値と演算子

一バイトには 255 が収まります．そこに 1 を足す場合，256 を直接一バイトの値として書く場合，幅の広い整数を一バイトに変換する場合には，それぞれ別の規則が働きます．まず演算の入力の型を確認しましょう．

## 整数の幅とリテラル {#widths}

[Lyren の検査器](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/README.md) では，符号なしの `u8`，`u16`，`u32`，`u64`，`u128` と，先頭を `i` にした符号付きの型が使えます．8 ビットの範囲はそれぞれ 0 から 255，−128 から 127 です．`i8 (-128)` のように負号を数字に付けます．空白を挟む `- 1` は別の演算になり，ここでは未対応です．

リテラルの型はもう一方の入力から決まることがあります．`u8 255 + 1` は両方とも収まります．`u8 255 + 256` は足す前に右辺が範囲を外れます．`i8 1 * u8 2` も符号の有無が違うためエラーです．共通の型を明示します．宣言の終わりまで型が決まらない整数リテラルには，この検査器では通常 `u32` が使われます．

## 幅を広げる変換と狭める変換 {#conversion}

`u16 x` は `u8` の全範囲を保てます．`u32` の入力 `n` には，`when n ≤ 255` というガードがあれば `u8 n` が収まると示せます．逆に `when 255 < n` の後で同じ変換をすると型エラーです．どちらとも判定できなければ，実行時の検査に備えて効果に `fail out_of_range` が必要です．[変換規則](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/rules.md) に例があります．

マスクを掛けると意味が変わります．300 に対する `u8 (n & 255)` は下位 8 ビットを残し，44 を返します．長すぎる入力を拒否する目的にはガードを使います．マスクでは別の長さとして受け入れてしまいます．

## 桁あふれと飽和演算 {#overflow}

固定幅の `+`，`-`，`*` は範囲を越えると反対側へ回り込みます．`u8 255 + 1` は 0，`i8 (-128) - 1` は 127 です．[加算のテスト](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/numbers/sums.lyr) と[評価規則](https://github.com/lyren-lang/lyren/blob/main/lyren/interpret/operators.md) を比べましょう．

一バイトの 255 と 1 を渡すと，`checked.add` は `none`，`overflowing.add` は真偽値 `true` だけを，`saturating.add` は 255 を返します．1 を 0 に替えると，順に `some 255`，`false`，255 です．飽和演算の結果だけでは両者を区別できません．同じ三種類の接頭辞を `sub` と `mul` にも使えます．引数は二つとも渡します．

## ビット演算とシフト量 {#shifts}

```lyren
let env.core.(
  array.(slice),
  mem.(ref),
  num.(u8, u16),
  option.(none, option, some),
)

let length : ref (slice u8) -> option u16 :=
  | xs when 2 ≤ slice.len xs -> some ((u16 xs[0] << 8) | u16 xs[1])
  | _                        -> none
```

[frames.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/frames.lyr) のガードは二バイト読めることを保証します．最初のバイトの幅を広げる操作は，シフトに必要な幅を確保します．シフト量はゼロ以上で左辺のビット幅未満です．`u8 1 << 8` はシフト量の箇所でエラーです．範囲が確定しないと `fail invalid_shift` が必要です．符号付き整数の右シフトは未対応です．

`&` は両方に立つビット，`|` は少なくとも一方に立つビット，`^` は片方だけに立つビットを選び，`~` は反転します．節の中の論理和は次の節の縦棒と区別できるよう括弧で囲みます．1 と 44 なら上位が 256，下位が 44 で，[実行記録](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/transcript.txt) の長さは 300 バイトです．

## 大小比較と等しさ {#comparison}

`<`，`>`，`≤`，`≥` は同じ型の値を比べて `bool` を返します．同じ 8 ビットすべてが 1 の値でも，符号の有無によって表す数が異なるため，`i8 (-1) < 1` は真になり，`u8 255 < 1` は偽になります．比較の連鎖は未対応なので，二つの比較を `∧` で結びます．ガードでは `x = y` を直接使えます．整数の等しさを真偽値として返すには `decide_bool (x = y)` を使います．

## 整数の除算と余り {#division}

整数には `div (u32 7) 3` のように二つの引数を渡します．整数間の `/` と `%` はエラーです．`div` は負の無限大へ丸め，余りは `mod` で求めます．`quot` はゼロへ丸め，`rem` と組にします．この例ではどちらも商は 2，余りは 1 です．符号付き整数の最小値を −1 で割ると商は最小値に回り込み，余りはゼロです．

除数にゼロを直接書くと拒否されます．最初の分岐でガードなしにゼロを受け取れば，後続の分岐からゼロを除けます．判定できない場合は[効果の規則](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/effects.md) により `fail zero_divisor` が必要です．

## 演習　商の丸め方を選ぶ {#exercise}

7 を −3 で二通りに割ります．商に除数を掛けて余りを足し，元の値に戻るか確かめます．余りが正になるのはどちらでしょうか．

[除算のテスト](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/numbers/quotients.lyr) で違いを確認できます．負の無限大へ丸めると商は −3，余りは −2 で，9 から 2 を引くと 7 です．ゼロへ丸めると商は −2，余りは 1 で，6 に 1 を足すと 7 です．後者には `quot` と `rem` を選びます．前者の商と後者の余りを組み合わせると 10 になってしまいます．
