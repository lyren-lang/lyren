# 型安全性

型安全性は二つの性質からなります．計算を一歩進めても式の型が変わらないことを型保存，型の付いた式が値であるか次の一歩に進めることを進行と呼びます．

## 一歩進める {#step}

[最初の証明対象](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/41-semantics.md#first-proof-target) は真偽値，オクテット，選択，桁あふれで折り返す加算からなる小さな言語です．計算を略記します．

```text
choose(true, 255 + 1, 7)
→ 255 + 1
→ 0
```

両分岐ともオクテットなので，左を選んでも型が保たれます．加算は 256 を 256 で割った余りを返すので，結果もオクテットです．直接 256 と書くと範囲検査に通りません．折り返すのは加算の規則です．

進行の鍵は値の形です．真偽値なら分岐を選べます．オクテットの値は数のリテラルなので，両辺が値なら加算できます．それまでは左辺，次いで右辺を進めます．最後の 0 はもう値です．

## 議論の範囲を測る {#scope}

[有限モデル](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/judgments.lyr) は二つの型に拒否を加え，境界の計算 3 件，加算の 9 通り，選択の 27 通りの計 39 件を扱います．木全体については仕様に紙上の帰納法があり，機械検査は別の課題です．

ここでは一歩ごとにコンストラクタが減りますが，一般の再帰にこの停止性の議論は使えません．[実行時の証明責務](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/12-kernel.md#soundness-obligations) は正しく型付けされた状態と有効な記憶領域から始め，型，権限，後始末の責任を保つよう求めます．実行は正常に戻るか，許されたエフェクトを出すか，規約に従って中断するか，許された場合に発散することがあります．進行が排除するのは次の動作が定まらず行き詰まることです．

## 抜けた入力を探す {#coverage}

[`full` dialect の例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/types/cover_guarded_payload.lyr) には両方のコンストラクタが書かれていますが，期待値は `rejected coverage` です．

```lyren
let env.core.(num.(u32), option.(none, option, some))

let below : option u32 -> u32 :=
  | some n when n < 9 -> n
  | none              -> 0
```

`some 8` は通りますが，`some 9` はガードに阻まれ，`none` にも合いません．[網羅性検査](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/coverage.lyr) は無条件に扱える入力を調べる際にガード付きの節を飛ばします．[対になる例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/types/cover_guarded_payload_twin.lyr) は直後に `| some n -> n` を補い，9 を期待します．

## 全分岐の結果を調べる {#arms}

[型が異なる例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/types/arms_of_two_types.lyr) は `true` を照合し，1 と `"one"` を返す節を持ちます．網羅的でも後者は宣言した `u32` に合いません．実際には 1 を選ぶ式でも期待は `rejected type` です．

どの節に進んでも呼び出し側は同じ結果型を使えます．[形式的な判断](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/41-semantics.md#one-checking-boundary) は出口ごとに権限と残る後始末も追います．次の式に直接進むのは正常な出口だけです．

## エフェクトが付く矢印を読む {#arrows}

[エフェクト規則](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/effects.md) では対応する矢印の適用が完了した時点で効果が生じ得ます．[部分適用の例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/effects/effect_of_partial_call_twin.lyr) を追います．

```lyren full
let env.core.(effect.(log), num.(u32))
let env.std.io.(println)

let late : u32 -> u32 -> u32 / log :=
  | n m -> (
    println "late";
    n + m
  )

let main : () -> u32 :=
  | () -> (
    let _ := late 1;
    3
  )
```

`late 1` はまだ `m` を待っています．関数を捨てるので `main` は純粋で期待値は 3 です．[最初の矢印に付く例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/effects/effect_of_first_arrow.lyr) の `u32 -> (u32 -> u32) / log` は，引数を一つ渡して関数を得る時点でログ出力を許す型です．

## 起こり得る効果をまとめる {#joins}

[arm_hides_effect](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/effects/arm_hides_effect.lyr) の `pick true` はログを出す関数，`pick false` は純粋な関数を返します．選ぶだけなら本体は動きません．呼ぶときは両方の可能性を考えるため，純粋と宣言した `main` が `(pick false) 1` を呼んでも `rejected effect` です．

[joins.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/joins.lyr) は入力型が一致する関数の結果の effect row を推論中に広げます．節の順序を変えても `log` は消えません．純粋と明記すれば各節が制約を受けます．可変セルの内部や関数の入力では自由に行を広げられません．

## 操作の位置で診断を読む {#diagnostics}

[拒否されるカレンダーの例](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/reject/arrays.lyr) は `in_month 1` を呼びます．それでも [診断記録](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/transcript.txt) の N30 は 11 行目の `days[m]` の `m` を指します．任意の `u32` を取る関数に `m < 12` の根拠が欠けています．

[正常例](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/arrays.lyr) はガードを置き，範囲外なら `none` を返します．`/ fail bounds` を宣言すると別の契約になります．N30 は網羅性の不足でも出るため，診断メッセージも読みましょう．[検査結果](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/README.md#verdicts) では規則違反，未対応，上限到達を区別します．

## 練習問題 — 境界を試す {#exercise}

`m ≤ 12` で十分でしょうか．`m & 7` を添字にしても各月の日数を正しく表せるでしょうか．

前者は 12 で 13 番目の要素を許します．後者は必ず 0 から 7 に収まりますが，10 月の添字 9 が 2 月の 1 に変わります．安全に読めても答えは誤りです．これが [健全性とは何か](/ja/learn/soundness/) で区別した型安全性とライブラリの契約の違いです．
