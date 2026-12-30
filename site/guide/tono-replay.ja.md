# Tono の証明の再検査

`i < n` の証明に使える前提は，その場で `i` と `n` について何がわかっているかで決まります．保存した証明が今の問いに答えているか，一段ずつ再検査します．

## 証明書と一緒に問いを残す {#session}

[Tono のソルバ](/ja/learn/tono/)で扱った自然数の例を使います．[セッションの例](https://github.com/lyren-lang/lyren/blob/main/tono/README.md#calling-tono-from-a-checker)では，クライアントは `i`，`n` の順に変数を宣言し，前提 `i + 1 < n` に識別子 7 を付けます．証明したいのは項 5 の `i < n` です．

探索に成功したら，結果から証明書の長さを読み，その語数だけ証明書をコピーします．新しいセッションでシグネチャ，バージョン，宣言，前提，目標の項を元どおりに用意します．最後の探索命令を再検査の命令に置き換えます．ここで `L` は証明書の語数です．

```text
11 5 14 4096 0
12 5 L ...certificate words...
```

上の行が置き換える前，下の行が置き換えた後です．[セッションの読み取り処理](https://github.com/lyren-lang/lyren/blob/main/tono/session.lyr)は 12 の後に目標と長さを読みます．この例で探索のステップ数を長さとして渡すと，証明書が途中で切れてしまいます．応答の先頭には応答全体の語数があります．その後に続くレコードの中に，再検査の成功を表す `12 0` があるか確かめます．

## 二つのノードを紙の上で確かめる {#nodes}

[証明書の先頭](https://github.com/lyren-lang/lyren/blob/main/tono/README.md#certificates)には，形式のバージョン，シグネチャの識別子とバージョン，ノード数が並びます．続く二つのノードを読みやすく書き下すと，次のようになります．

```text
0   rule 1   fact 7             i + 1 < n
1   rule 2   node 0, weight 1   i < n
```

規則 1 では，今のスコープから識別子 7 の前提を探し，命題が 1 語ずつ一致するか確かめます．規則 2 では不等式を係数の並びに直して比べます．自然数について `x < y` が成り立つのは，`y - x - 1` が 0 以上のときです．紙の上で負の係数も使い，前提と目標をこの形で書いてみます．

```text
premise   n - i - 2
goal      n - i - 1
residue   (n - i - 1) - 1 * (n - i - 2) = 1
```

[線形結合の規則](https://github.com/lyren-lang/lyren/blob/main/tono/problem/bounds.lyr)では，目標の式から各前提の式に重みを掛けたものを引きます．ここでは変数が消えて 1 が残ります．前提の式が 0 以上なら，目標の式も必ず 0 以上です．推論の向きを逆にすると −1 が残り，検査を通りません．

## 一度に一か所だけ変える {#refusals}

[テスト用のクライアント](https://github.com/lyren-lang/lyren/blob/main/tests/solver/phases.lyr)は，証明書を保ったままセッションを変えたり，セッションを保ったままノードを書き換えたりします．[結果の記録](https://github.com/lyren-lang/lyren/blob/main/tests/solver/report.txt)を見比べましょう．

```text
wrong_goal invalid 6 pass
escaped invalid 4 pass
cycle invalid 2 pass
forged invalid 3 pass
```

`wrong_goal` では二つのノードがどちらも検査を通ります．ところが今の目標は `n < i` です．[最後の照合](https://github.com/lyren-lang/lyren/blob/main/tono/replay/replay.lyr)で結論との違いが見つかり，判定は 6 になります．`escaped` では前提を登録したスコープをすでに抜けています．最初の前提を引用するところで検査が止まり，判定は 4 です．

ノード 1 が自分自身を参照すると，先行するノードを使うという条件に反するので 2 になります．規則の番号を未知の番号に変えると 3 です．ここでの数値は拒否の理由を表します．どれも期待どおりに拒否できたのでテストは成功です．証明書に誤りがあっても，再検査の途中で証明を探し直すことはありません．

## 探索を止めて再検査を試す {#try}

リポジトリのルートで Bash から次の 2 行を実行し，テストの入力と期待する結果を見比べます．実行ファイルが手元になくても試せます．

```text
sed -n '11,15p' tests/elaboration/solver.jsonl
sed -n '11,15p' tests/solver/report.txt
```

結果の先頭は `explicit checked 0 pass` です．クライアントは段階 A で証明書を入手します．段階 B では規則のマスクと予算をともに 0 にして探索を依頼し，続けて保存しておいた証明書を再検査に渡します．[テストの判定処理](https://github.com/lyren-lang/lyren/blob/main/tests/solver/judge.lyr)は，探索の答えが不明のままで，再検査には成功することを求めます．ここでの 0 は再検査の判定です．

`.work/client` と `.work/solver` が手元にあれば，[クライアントの実行手順](https://github.com/lyren-lang/lyren/blob/main/tests/solver/README.md#phases)で実際に試せます．段階 R には A，B の順でバイナリの出力を渡します．[ネイティブのテスト](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/solver/README.md)は各段階の入力に `adjacent.jsonl` も連結します．報告全体を照合するときは，どの段階でもこのファイルを加えてください．

## 場合分けで使える仮定を追う {#cases}

[adjacent.jsonl](https://github.com/lyren-lang/lyren/blob/main/tests/solver/adjacent.jsonl) で `join` を探します．前提は `m <= a or m <= b` と `a < n` と `b < n` です．目標は `m < n` です．

左の場合は一時的に `m <= a` と仮定して `a < n` とつなぎます．右の場合は `m <= b` と仮定して `b < n` を使います．一時的な仮定を導入するのが規則 9 です．規則 12 は元の選言と，同じ目標を導く二つの証明を受け取ります．左の仮定を解消できるのは左の証明の中だけで，右の仮定も右の証明の中でしか解消できません．

`join_crossed` では二つの証明を入れ替えます．どちらの結論も `m < n` のままですが，それぞれ反対側の仮定に依存しています．結果は `join_crossed invalid 8 pass` です．最後の行だけを比べていたら，仮定が残っていることを見逃してしまいます．

## どの検査を通ったかを見分ける {#limits}

Tono は証明を返す前に自分でも再検査します．別のセッションで再検査すれば前提の変化を検出できますが，Tono の探索と再検査は算術のコードを共有しています．[Lyren の独立した検査器の解説](https://github.com/lyren-lang/lyren/blob/main/lyren/audit/README.md)には，かつて両方が見逃した誤りが載っています．`2 < 2 * (x * (x + 3) + 1)` の `x` に 0 を入れてみてください．両辺とも 2 になります．

`full` モードの[証明器](https://github.com/lyren-lang/lyren/blob/main/lyren/prove/search.lyr)は，独自の数の表現と項の読み取り処理を持つ検査器でも `confirmed` が得られることを求めます．ただし，呼び出し側が元のプログラムを正しく問題に翻訳したかどうかは，どちらの再検査からもわかりません．

[カーネルへのアダプタ](https://github.com/lyren-lang/lyren/blob/main/tono/kernel.md)は証明項を組み立て，依存型の検査器に元の目標と照合させます．[カーネルの検査記録](https://github.com/lyren-lang/lyren/blob/main/tests/solver/kernel.txt)で `K` は受理，`U` はカーネルを呼ぶ前の拒否を表します．自然数の不等式は再構成できますが，整数を扱うソート 7 に対応する項はまだありません．

## 練習問題　上限を一つ取り除く {#exercise}

[場合分けの例](#cases)から `b < n` を取り除き，選言と `a < n` だけを残します．どちらの場合に証明が行き詰まるでしょうか．0 と 1 だけで反例を作り，`join_gap` の結果が `open` と `invalid` のどちらになるか予想してください．

## 解答　右側で上限に届く値を選ぶ {#solution}

`a = 0`，`m = b = n = 1` とします．選言の左側は成り立ちませんが，右側は `1 <= 1` なので成り立ちます．残した上限も `0 < 1` で満たしています．ところが目標は `1 < 1` になり，成り立ちません．

今回は前提を減らして新しく証明を求めたので，結果は `join_gap open 40 pass` です．一方，`join_crossed` では前提はそろっていて，渡した証明の組み立て方に誤りがありました．こちらが `invalid` になるのはそのためです．
