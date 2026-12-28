# 証明の検査と仮定

証明の結論に `true = false` が現れても，体系が矛盾するとは限りません．まず入力を読みます．次に配列の境界を例に，証明探索と再検査，さらに証拠を依存型カーネルに渡すテストを追います．

## 足りない引数を探す {#premise}

この[依存型チェッカーの例](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/kernel/order_never_holds_refuted.lyr)は受理を期待しています．

```lyren
let env.core.(
  bool.(false, true),
  num.(nat),
  proof.(elim),
)

let right : ∀ (n : nat) -> n < n -> true = false :=
  | n h -> elim (| (_h : n < n) -> true = false) h
```

ここで閉じた項は関数です．結論の等式を取り出すには，自然数と，その数が自分自身より小さいという証拠を渡す必要があります．条件を満たす自然数はありません．この不可能な順序関係の除去規則から指定した結論を導けます．では 2 か所の `n < n` を `n ≤ 0` に替えるとどうでしょうか．今度は 0 が仮定を満たします．[変更後の証明](https://github.com/ubugeeei-prod/lyren/blob/main/tests/soundness/kernel/order_that_holds_refuted.lyr)の期待値は E37 です．

## 不透明な定義の根拠をたどる {#opaque}

仮定は束縛によって導入されます．[不透明な定義](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/12-kernel.md#opaque-definitions)は，先に本体を検査して型を確立します．仕様の法則 `start` では，`start 3` は `3 = 3` の証明ですが，変換判定で `refl` に展開できません．こうして後続の証明に展開済みの本体を持ち回らずに済みます．循環を通じて自分自身を根拠にすることもできません．

## 配列を読む場所で使える事実を集める {#index}

この[次期方言の例](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/prove/README.md)では，ガードから得た事実を使えるのはその分岐の中だけです．

```lyren
let env.core.(array.(array), num.(u8, u32))

let xs : array u8 4 := [10, 20, 30, 40]

let after : u32 -> u8 :=
  | i when i < 3 -> xs[i + 1]
  | _            -> 0
```

この場所での `i` の最大値は 2 です．1 を足しても `u32` に収まるため，自然数の和が機械上の結果を正確に表します．最大でも 3 で，4 未満です．一般に固定幅の加算では桁あふれで値が折り返すため，[正確な数への翻訳](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/prove/README.md#machine-numbers-and-exact-ones)にはこの確認が必要です．ガードを `i < 4` に緩めると 3 が通り，添字が 4 になります．

## 証明書の再検査 {#replay}

Tono はセッション内の事実から目標を導く手順を証明書として探索し，自ら再検査します．[二つ目の検査器](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/audit/README.md)は独自のコードで同じセッション，目標，証明書を読みます．結論から根拠へとさかのぼり，多項式の係数は選んだ点での値から復元します．

なぜ算術まで別々に実装するのでしょうか．かつて探索と最初の再検査が，和の中の積を展開する処理で同じ誤りを共有していました．両者が認めた式は `2 < 2 * (x * (x + 3) + 1)` です．0 を代入すると `2 < 2` になります．算術を独立に実装すればこの種の誤りを検出できます．ただしソースを誤って翻訳したセッションを読めば，両者の答えがそろっていても元の主張を保証できません．

## 未解決と判定の不一致を分ける {#verdict}

探索の上限に達した問いは未解決です．失敗が許されたエフェクトなら実行時に検査できる場合があります．比較の[反証](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/prove/README.md#answers)には逆の主張の証明に加え，事実が漏れなく表現され，すべてを満たす値があることが必要です．仮定が矛盾していれば両方向を証明できるからです．

Tono が証明を報告すると，[confirmed_by_both](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/prove/search.lyr) は二つ目の検査器に `confirmed` を要求します．`refused` も `unknown` も判定の不一致として記録されます．別の探索が成功しても，その単位の判定は `internal proof` になります．

## カーネルのために項を再構成する {#adapter}

通常の次期方言の検査はこの二つの再検査を使います．[別のアダプタ](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/compiler/dependent/solver/solver.lyr)は変数と仮定を明示的に束縛し，[依存型カーネル](/ja/learn/soundness-kernel/)に渡す項を再構成します．格子の例では `i + 1 ≤ h` の両辺に自然数の幅 `w` を掛け，`j + 1 ≤ w` を加えます．両辺から共通の `w` を消すと `i * w + j + 1 ≤ h * w` です．[規則 11 の再構成](https://github.com/ubugeeei-prod/lyren/blob/main/tono/kernel.md#naturals-in-the-kernel)ではさらに目標の否定を加え，不可能な `1 ≤ 0` を導きます．

`K` は再構成した判断が検査を通ったことを表します．[整数の証明書](https://github.com/ubugeeei-prod/lyren/blob/main/tono/kernel.md#what-the-kernel-lacks)はカーネルに届く前に `U6` になります．E39 は記録領域の不足でも起こります．どちらも命題が偽であることを示しません．

## 演習 — 境界を厳しくする {#exercise}

[スイート 73](https://github.com/ubugeeei-prod/lyren/blob/main/tests/compiler/audit/kernel.lyr) は要求 `P` で確認済みのフレームを取り出し，それぞれに `K` を要求します．`linear_index` で `lo = 3`，`i = 2`，`d = 5` とします．`lo + d ≤ 8` と `i < d` から添字が 4 未満だと言えるでしょうか．

言えません．添字は 5 です．スイートは最後のフレームで証明書を保ったまま 8 を 4 に替え，カーネルがエラーを返すことを求めます．ここで調べたのは特定の主張の変更です．[健全性の認証](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/.x/spec/12-kernel.md#soundness-obligations)には，定理の文，意味論の版，依存関係，検査器のビルド，採用した公理の記録と，対象コンパイラの外での独立した再検査も必要です．
