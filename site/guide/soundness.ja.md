# 健全性とは何か

検査を通ったプログラムでも，関数の型に書いてある失敗は実行時に起こり得ます．ゼロ除算を例に，関数の型からテストが期待する最後の一行までを追います．

## 呼び出し側から約束を読む {#division}

検査に通ったことから導いた結論が，実行時にも成り立つかを問うのが健全性です．次の [`full` dialect の例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/numbers/divide_unhandled.lyr) では，戻り値の型に続くスラッシュの先まで読んでください．

```lyren
let env.core.(
  arith.(div),
  effect.(fail),
  failure.(zero_divisor),
  num.(u32),
)

let main : () -> u32 / fail zero_divisor :=
  | () -> half 0

let half : u32 -> u32 / fail zero_divisor :=
  | n -> div 1 n
```

正常に戻れば，呼び出し側は `u32` を受け取ります．もう一つの出口が `zero_divisor` です．`n` に 0 を代入するとこちらに進みます．`main` も失敗を外に伝えるので，テストの期待値は `failed zero_divisor` です．ここで勝手に整数を返すと，たとえ 32 ビットに収まっても除算の契約に反します．

[失敗を宣言しない例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/numbers/divide_unchecked.lyr) は，同じ本体を持つ `half` を純粋な関数と宣言しており，検査を通らないことを要求します．[失敗を処理する例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/numbers/divide_checked.lyr) は `half` の型に失敗を残し，`main` で `with attempt` を使います．関数 `given` が `err _` を 0 に変えるので，今度の期待値は `value 0` です．この 0 はプログラムが選んだ値です．

## 四つの問いを分ける {#claims}

[健全性のテスト群](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/README.md#the-promise) が掲げる目標には，それぞれ別の根拠が必要です．

証明については，空の型を持つ閉じた項を作れるかが問題です．所定の仮定の下でそのような項が存在しないことを無矛盾性と呼びます．プログラムについては，検査に通った計算が行き詰まったり，解放済みの領域にアクセスしたり，契約にないエフェクトを起こしたりしないかを問います．[型安全性](/ja/learn/soundness-types/) と [所有権とメモリ安全性](/ja/learn/soundness-memory/) で詳しく扱います．

変換については，評価器とコード生成器と Coda で観測できる振る舞いが一致するかを調べます．ライブラリについては，それぞれの操作が許されたすべての入力で仕様を満たすかを問います．同じ誤ったアルゴリズムを二通りの方法で実行して結果が一致しても，最後の問いは残ります．

## カーネルが受け取るもの {#records}

[宇宙のテスト](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/kernel/universe_in_itself.lyr) に登場する恒等関数の引数の型は `type 0` です．ここに `type 0` 自身を渡すには，宇宙が自分自身の要素である必要があります．このテストは受理されないことを期待します．[対になる例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/kernel/universe_above.lyr) は渡す値を `type 0` のままにして入出力の型を `type 1` に上げ，受理を期待します．こうして宇宙の階層の違いを切り分けます．

依存型検査器の [check_all](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/declarations.lyr) はソースを elaboration し，できたレコードからカーネルに型を再導出させます．関数適用なら，引数が入力の型に合うか，結果の型が引数を代入して得た型と一致するかを調べます．

両者はレコードや変換判定のコードを共有し，同じプロセスで動きます．読み取り時に別の引数を記録すれば，カーネルが正しく検査しても命題が違ってしまいます．本体での使用回数の集計も elaborator に依存します．[信頼する部分の一覧](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/trusted.md) にはコンパイラやハードウェアも含まれます．詳しくは [信頼の基盤とカーネル](/ja/learn/soundness-kernel/) を参照してください．

## 数値の証明を追う {#replay}

`full` dialect の検査器は算術の証明に別の経路を使います．[監査ライブラリの解説](https://github.com/lyren-lang/lyren/blob/main/lyren/audit/README.md) には，Tono の探索と最初の再検査が同じ誤りを含み，次の不等式を認めた事例があります．

```text
2 < 2 * (x * (x + 3) + 1)
```

`x` を 0 にすると右辺は 2 になり，主張は `2 < 2` になります．同じ計算を繰り返せば誤りも繰り返しかねません．現在は数の表現も多項式の評価方法も異なる実装で証明書をもう一度調べます．両方が確認した証明だけを採用し，食い違えば `internal proof` で検査を止めます．

それでも両者が読む証明目標の記述は共通です．[スイート 73](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/audit/README.md) では選んだプログラムから証明を取り出し，アダプターを介して依存型のカーネルにも渡し，改変した例も試します．この追加の比較はテストで行います．普段の二重検査の前提は [証明の検査と仮定](/ja/learn/soundness-proof/) で扱います．

## スイート 70 の結果を読む {#verdicts}

[判定処理](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/soundness/judge.lyr) は各ファイルの期待値を読みます．`rejected coverage` なら網羅性の規則による拒否が必要です．より広い `refused` なら機能が未対応でも通る場合があります．構文の誤り，未定義の名前，検査の上限到達ではこの期待を満たせません．よく似た正常例を並べると，どこまで検査できたかを判断できます．

`value` と `failed` では評価器が期待される結果に達し，コードを生成できた場合はネイティブ実行でも一致する必要があります．言語上の失敗を正しく報告した場合も，判定処理はプロセスの終了値に 0 を要求し，失敗の文面を確認します．終了値だけではどの出口を通ったか分かりません．

[ほかのテスト群との比較](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/soundness/corpora.lyr) ではネイティブ実行ができない例を別に集計します．[evaluated.txt](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/soundness/evaluated.txt) に記録できるのは比較できない理由です．実行結果の不一致は許されません．

## テストと定理の違い {#obligations}

[カーネル仕様](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/12-kernel.md#soundness-obligations) は認証に必要な証明を定めています．純粋な項では代入，変換，型保存に加え，自然数や真偽値の閉じた項が標準形を持つことも対象です．実行時にはスケジューラーや外部コードへの仮定を明示し，記憶領域，権限，後始末の責任を一歩ごとに追う必要があります．

[コンパイラの正しさ](/ja/learn/soundness-code/) にはさらに，消去後も必要な観測が保たれること，各 lowering が実行履歴，失敗，資源の上限，呼び出し規約を保つことの証明や変換証明書の検査が必要です．最後の整数の一致で確かめられるのは一つの観測だけです．

仕様は各命題に意味論のバージョン，依存関係，検査器のビルド，仮定を結び付けた ledger と，独立した再検査を求めます．[認証の要件](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/41-semantics.md#certification) は紙上の議論，有限の検査，独立に検査した定理を区別します．テストの成功や自己コンパイルの結果の一致だけで全体の健全性は導けません．

## 練習問題 — 三つの観測を読み分ける {#exercise}

失敗を宣言しない例が `only unsupported`，処理する例が `not native yet` で `value 0`，外に伝える例が両方の実行で期待どおりの失敗だったとします．エフェクト規則とネイティブ実行の一致について，何を根拠にできますか．

一つ目で分かるのは，この検査器が例を通さなかったことです．規則を特定するには，その規則を名指しした拒否と対応する正常例を探します．二つ目はこの入力に対する評価器の挙動だけを裏付けます．二通りの実行を比較したのは三つ目だけで，一致したのは外に伝わる失敗です．失敗からの回復も確かめるには，ハンドラが失敗を 0 に変えるところをネイティブ実行でも観測する必要があります．
