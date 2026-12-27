# 信頼の基盤とカーネル

Lyren が証明を受理したとき，どこに誤りがあれば結論が変わり得るでしょうか．宣言がソースから内部の記録に変わる過程を追い，両端が同じパスを例に，カーネルが端点以外にも何を確かめるのかを見ます．

## 判断の前提をたどる {#judgment}

`t : A` は「項 `t` の型は `A` である」と読みます．`A` が主張を表すとき，`t` はその証拠です．自由変数のない項を閉じた項と呼びます．体系が無矛盾なら，空の型 `void` を持つ閉じた項は存在しません．これは[健全性の約束](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/README.md#the-promise)の一つです．個々の項の検査で答えられる問いは，もっと限定されています．

ある結論を信頼するために正しく動く必要があるもの全体を，信頼基盤（TCB）と呼びます．まずメモリ上の記録についての判断を考えます．ソースにも同じことが書いてあると言うには，読み取ったコードも信頼する必要があります．実行時の振る舞いについては，[コンパイラの正しさ](/ja/learn/soundness-code/)に関する別の証明が必要です．

## 宇宙をそれ自身の要素にできるか {#universes}

宇宙は型を要素とする型です．[受理を期待する例](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/kernel/universe_above.lyr)の恒等関数は `type 1` の要素を受け取ります．ここでは引数も宇宙です．

```lyren
let small : type 1 -> type 1 :=
  | (a : type 1) -> a

let right := small (type 0)
```

`type 0 : type 1` なので，引数は要求を満たします．呼び出しをそのままにして，3 か所の `type 1` をすべて `type 0` に下げてみます．恒等関数の定義は依然として有効ですが，呼び出しには `type 0 : type 0` が必要になります．この[反例候補](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/kernel/universe_in_itself.lyr)の期待値は `refused` です．

[スイート 70](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/README.md#an-attack) の `refused` は，関係する規則による拒否と機能の未対応を許します．名前がスコープにない，検査の上限に達したといった偶発的な失敗は除きます．近い形の成功例と比べると変更の影響を絞れますが，この期待値から特定のエラー番号までは読み取れません．

## 型をもう一度導く {#records}

依存型チェッカーの [check_all](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/declarations.lyr) はエラボレーションを開始します．エラボレータは名前を解決し，アリーナというメモリ領域に項と型を記録します．定理はその場で証明を検査すれば，検査済みの定理の型を残して証明の領域を再利用できます．最後にカーネルが未検査の記録を調べます．

[recheck_from](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/kernel.lyr) では，`prepare_evidence` が記録を走査し，`verify_chain` が種類ごとに検査を振り分けます．変数の型は外側の束縛から導き直します．呼び出しでは，その場のスコープで引数を検査し，結果を与える代入をやり直します．直和型では構成子と宇宙に加え，厳密正値性を調べます．例えば `bad` の構成子が `bad -> nat` を持つと，関数の入力に自分自身が現れるため拒否されます．

受理には両方の検査の成功が必要です．両者は同じプロセスで同じ記録を使い，記録の末尾はエラボレータが示します．記録から宣言が丸ごと抜ければカーネルには調べようがありません．以前の記録を再利用するときは，その内容が保たれていることも前提です．

## 両方の検査を通る誤りを探す {#trust}

`small` に戻ります．両方の検査は宇宙の階層を同じ関数で比較します．[信頼基盤の調査記録](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/trusted.md#code-that-both-halves-use)によると，意図的に `below` を変更し，ある階層をそれ自身より低いと判定させると，両方が `type 0 : type 0` を受理しました．共有する変換判定や算術，記録の操作にも同じ注意が必要です．[共有部分を試す負例](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/evidence/shared.lyr)は，エラボレーション後の記録を壊すテストを補います．

数値の読み間違いは，検査に届く主張そのものを変えます．また本体での入力の使用回数は，エラボレーション中に [uses.lyr](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/uses.lyr) が数えます．カーネルも[正規形](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/12-kernel.md#usage-in-a-normal-form)で同じ注釈を調べますが，`x * 0` のように計算で消えた使用は見つけられません．[実行上の前提](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/trusted.md#what-else-has-to-hold)には起動イメージ，C0 とその低水準化処理，メモリの挙動，全バイトを渡して終了状態を確認する呼び出し側，システムとハードウェアも含まれます．深さや記録数の上限は E39 です．プロセスが停止しただけでは受理を確認できません．

## パスの両端を計算する {#dimensions}

パス `p : x = y` は次元が 0 で `x` を，1 で `y` を与えます．依存型チェッカーの[ループの例](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/kernel/dimension_never_one_loop.lyr)を追います．

```lyren
let loop :=
  | (a : type 0) (x y : a) (p : x = y) : x = x ->
  | i -> p (i ∧ ¬ i)
```

0 での `p` の引数は `0 ∧ 1`，1 では `1 ∧ 0` です．どちらも 0 なので両端は `x` です．[結果を x = y とした例](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/kernel/dimension_never_one.lyr)の期待値は E38 です．右端を計算しても任意の `y` にはなりません．

では途中の式も 0 に簡約できるでしょうか．[キュービカルな規則](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/12-kernel.md#cubical-core)では次元は自由ド・モルガン代数をなします．`i` が自由なままでは `i ∧ ¬ i` は 0 に簡約されません．両端だけでは区間全体を覆えないからです．計算による等しさを調べる変換判定では，このループ上のすべての点が `x` だとは言えません．

## 箱の側面を合わせる {#faces}

面は条件が成り立つ範囲を表します．セルは一部の次元を端点に固定し，残りを自由にしておきます．面 `i = 0` と `j = 1` は，両方を固定したセルで重なります．一方，`i = 0` と `i = 1` に共通のセルはありません．

型族に沿ってパスを移すと，内部で[合成](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/12-kernel.md#composition)が生じることがあります．底と，新しい次元 `k` に沿って伸びる側面を持つ箱を考えます．[verify_side](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/kernel_paths.lyr) は側面のセルごとに，点と型と底，さらにスコープ内の変数の型にも端点を代入します．点の型と `k = 0` での底との一致を確かめ，`verify_overlap` が重なる側面同士を比較します．

底が `a` で，`i = 0` の側面が別の値 `c` から始まるとします．`i = 0` かつ `k = 0` に制限すると，同じ角に値が二つあります．これが[スイート 56 の底が合わない例](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/faces/README.md#rows)です．このスイートは面と面の系を切り出して調べます．記号で表した値には型がないため，角の検査で確かめられるのはカーネルの仕事の一部です．

## 型のパスに沿って値を移す {#glue}

写像 `f : a -> b` の `y` 上のファイバーの要素は，`x` とパス `y = f x` の組です．`ua f g s c d` では `g y` と `s y` が一つの組を与えます．証明 `c` と `d` は，パスの成分も含め，その組をほかの任意の組に結びます．[カーネル](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/kernel_glue.lyr)は必要な証明の型を自分で組み立て，セルごとに同値性を検査します．

得られるパスは 0 で `a`，1 で `b` に計算されます．次元が自由なとき，[貼り合わせた型](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/47-glued-types.md)は写像と証明を保持します．[同じ写像の証明だけを替えた例](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/kernel/path_forgets_its_proofs.lyr)でも `refl` による等しさの証明は通りません．[このパスに沿う移送](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/47-glued-types.md#transport-along-glued-types)は写像を適用します．引数のない宣言済みの直和のような閉じた型では，`transport (ua f g s c d) x = f x` を `refl` で証明できます．仮定した型 `b` の上では `b` に沿う移送が残り，等式は帰納法で証明します．こうして値は[同値な二つの型の間を移り](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/examples/dependent/carry.lyr)，一方の型の上の関数はもう一方の型の上の関数になります．二つのパスは同じ値を異なる結果に移しうるため，[消去される入力でパスを選ぶことはできません](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/47-glued-types.md#erased-inputs-and-paths-between-types)．そのようなプログラムは E49 になるか，移送が中立項のまま残ってコード生成が E47 になります．

## 演習 — 円を基点に縮められるか {#circle}

[円の例](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/kernel/circle_ends_at_its_base.lyr)には点 `base` とパス構成子 `loop : base = base` があります．`loop 0 = base` と `loop = refl` のうち，`refl` で証明できるのはどちらでしょうか．後者は両端を調べれば決まるでしょうか．

前者は端点を計算すれば示せます．後者の[期待値は E38](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/kernel/circle_is_a_point.lyr) です．構成子と定値パスは両端で一致しますが，区間全体で同一視する変換規則はありません．この証明の失敗から逆に両者が異なるとも結論できません．

[健全性の証明義務](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/12-kernel.md#soundness-obligations)には，代入と面への制限，合成の安定性，Glue と高次帰納型の境界の整合性，検査の健全性の機械検証が残っています．型保存，自然数と真偽値の閉じた項の標準形，無矛盾性，対象とする変換規則の正規化と決定可能性も必要です．有限のテストでこれらの一般的な性質は証明できません．個々のソルバーの結果が依存する前提は[証明の検査と仮定](/ja/learn/soundness-proof/)で扱います．
