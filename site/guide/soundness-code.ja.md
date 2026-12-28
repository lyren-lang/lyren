# コンパイラの正しさ

ゼロとの掛け算は必ずゼロになりますが，もう一方の式に副作用があれば，コンパイラはその評価を省けません．これを確かめるテストをソースからネイティブ実行まで追い，続けて Coda の最適化を調べる別のテストを読みます．

## 翻訳しても保つもの {#observations}

[product_with_zero_runs](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/code/product_with_zero_runs.lyr) の `bump xs n` は先頭要素に `n` を加え，`n` を返します．先頭要素の初期値はゼロです．結果の 4 成分を別々に計算してみましょう．

```lyren
let a := 0 * bump xs 1;
let b := bump xs 10 & 0;
let c := bump xs 100 - bump xs 100;
let _ := bump xs 1000;
(a, b, c, xs[0])
```

積，ビットごとの論理積，差はすべてゼロです．カウンタは 1，11，111，211，1211 と変化します．100 を渡す最初の呼び出しの結果を次にも使い回すと，差は正しくてもカウンタが 1111 になります．期待値 `(0, 0, 0, 1211)` の最後の成分がこの誤りを捉えます．

[健全性の証明課題](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/12-kernel.md#soundness-obligations) は，消去の前後の実行をシミュレーションで対応付け，各変換段階を証明するか，翻訳の証明書を検査するよう求めています．実行の履歴，失敗，資源の上限，バイナリ境界の呼び出し規約も対象です．安全性を仮定する外部関数や機器の振る舞いは前提として明示します．有限のテストやコンパイラの自己再現だけでは，この認証条件を満たせません．

## 同じソースから二つの経路を追う {#paths}

[スイート 70 の判定処理](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/soundness/judge.lyr) は次期方言の例を解析し，宣言のグループを検査して判定を確定します．期待する実行結果が指定された例が受理されると，評価器の観測結果を取得し，ネイティブプログラムの生成を試みます．

```text
評価器    構文木 + 確定した検査情報 -> 評価 -> 観測結果
生成器    構文木 + 宣言 + 確定した検査情報 -> S0 -> B0 -> ネイティブ実行
```

[生成器](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/generate/README.md) は宣言を集めてから S0 を出力します．C0 がそれを B0 にコンパイルし，後段で機械語に変換します．両経路は構文木を共有します．コンパイル時に評価する式では，評価器の求めた値を生成側が使うこともあります．両者に共通の誤りは比較をすり抜けます．ソースから直接求めた 1211 が，もう一つの判断材料になるわけです．

依存型検査器の[信頼の基盤](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/trusted.md#what-else-has-to-hold) にも同様の依存関係があります．検査器の実行ファイルは固定したブートイメージに由来する C0 と後段の変換器に依存します．証明項を再検査しても，その機械語とソースの対応までは検査できません．

## 境界の証明が有効な範囲 {#bounds}

[proved_index_then_cut](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/code/proved_index_then_cut.lyr) ではベクタの要素は 1 と 2，添字は 1 です．1 は長さの 2 より小さいので最初の枝に入ります．

```lyren
let env.core.(
  array.(vec),
  effect.(fail, state),
  failure.(bounds),
  mem.(mut),
  num.(u32),
)

let f : mut (vec u32) -> u32 -> u32 / state, fail bounds :=
  | xs i when i < vec.len xs -> (
    let _ := cut xs;
    xs[i]
  )
  | _ _ -> 77
```

`cut` は末尾の要素を 2 回取り出して 7 を返します．長さはもうゼロです．枝は選択済みなので 77 を返す枝に戻ることはありません．読み取りが `fail bounds` を要求し，呼び出し側の `with attempt` が捕捉します．期待する結果は `value err bounds` です．[対の例](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/code/proved_index_then_cut_twin.lyr) は呼び出し前に 2 を読み取って保存し，7 を足すので `value ok 9` になります．

可変ベクタが長さを保つと分かっている使い方を外れると，検査器は[長さの情報を破棄](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/elaborate/sized.lyr) します．証明がなければ[生成された読み取り処理](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/generate/vecs.md) が現在の長さと添字を比較します．排他的に借用した別のベクタを変更してもこの境界が保たれる理由は，[所有権とメモリ安全性](/ja/learn/soundness-memory/) で扱った借用の規則から分かります．

## 比較器が見る範囲 {#comparison}

期待値が明記された例では，[ended](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/soundness/judge.lyr#L183-L213) が評価器の結果の末尾を調べ，ネイティブ実行があれば出力の末尾と終了ステータスも調べます．捕捉されない失敗を期待する場合も，このテストでは終了ステータスはゼロです．評価器が付けたソース位置を除いて失敗の値を比較します．プロセスの異常終了では代用できません．評価器だけで終わった例ではネイティブ実行の裏付けは得られません．

[他のテスト集との比較](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/soundness/corpora.lyr#L60-L123) では評価器の結果を基準にします．ログも比べますが，評価器の行に `other` が含まれるとログの比較を省きます．値の中の `other` は成分 1 個に対応し，その周囲は一致する必要があります．比較器自体のテストには成分の不足や過剰も含まれます．[例外の一覧](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/soundness/evaluated.txt) は未対応の式などを記録します．一覧への記載は一致の証拠にはなりません．

## 省ける読み取りと省けない読み取り {#loads}

ここからは Coda の [loads パス](https://github.com/ubugeeei-prod/lyren/blob/main/coda/graph/loads.lyr) を個別に見ます．一つの基本ブロック内でアドレス，アクセス幅，値を記録します．同じアドレスに同じ幅でアクセスできたなら，固定長のメモリにその範囲が収まると分かります．関数呼び出しはメモリを書き換える可能性があるため，記録を消します．書き込みがあれば，アドレスを表す名前が違っていても以前の記録を捨てます．

[alias_clobber](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/modules/loads.coda#L20-L22) ではアドレス 0 に 11 を，次のアドレスに 22 を書いてから 0 のワードを読みます．[実行例](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/actions.txt#L192-L198) の期待値は，2 回目のアドレスが 0 なら 22，4 なら 11 です．[変換後の期待形](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/modules/loads_after.coda#L20-L22) は読み取りを残します．11 に置き換える誤りは，領域が重ならない例だけでは見つかりません．

## 変換後の形と振る舞いを調べる {#evidence}

局所的な変換で[最適化器](https://github.com/ubugeeei-prod/lyren/blob/main/coda/graph/way.lyr#L214-L236) は新しい関数を検査し，拒否されると以前の版を残します．しかし定数 11 でも型は合います．そこで[スイート 52](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/passes.lyr) は期待する変換結果を調べるほか，パスの前後で実行を比較します．終了する例では出力と消費した資源の単位数も調べます．

[演算の走査テスト](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/README.md#L505-L509) は，リテラルに対する演算と同じ値を入力で渡した演算を比べます．1 バイトの全値を選んだ相手と組み合わせます．意図的に異なる入力を与えた例では差を検出する必要があります．比較そのものの検査にもなりますが，より広いビット幅の値の大部分は対象外です．

[証明付きコンパイラ](/ja/learn/ex-compiler/#kernel) では，任意の初期スタックに対する定理を Lyren の依存型検査器に渡せます．左右の値を逆にした主張がどこで拒否されるかも確認できます．

## 練習問題 — 同じアドレスで幅が違う場合 {#exercise}

[narrow_to_wide](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/modules/loads.coda#L32-L34) は 65536 バイトのメモリの同じ位置から，1 バイトと 4 バイトを読みます．65535 で最初の読み取りが成功したら，次も成功すると仮定できるでしょうか．両方が収まる最後の開始位置はどこでしょうか．

最初の読み取りで末尾の 1 バイトを使います．ワードにはさらに 65536 から 65538 までが必要なので，[期待する結果](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/coda/graph/actions.txt#L195-L198) はトラップです．65532 なら両方が収まります．それでも最初の 1 バイトから残りの 3 バイトの値は分かりません．アクセスできることと，読み出す値が等しいことには別々の根拠が必要です．[信頼の基盤とカーネル](/ja/learn/soundness-kernel/) では，どの判定が再検査されるかを見ます．
