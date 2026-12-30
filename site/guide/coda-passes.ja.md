# Coda の最適化

Coda は分岐の行き先を逆転させずに比較を消せます．関数を 1 つ選び，`fold` と `dead` による書き換えを追います．次に，`loads` がメモリに書いた 1 バイトを再利用できる条件を調べます．

## 元の分岐を読む {#branch}

最適化パスはモジュールを調べ，その一部を書き換えます．まず [turned.coda](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/modules/turned.coda) の `@is_zero` を読みます．[Coda の中間表現](/ja/learn/coda/)では，`%` は値を，`^` はブロックを表します．

```text
  @is_zero(%0: i32) → i32 {
  ^0:
    %1 := %0 = 0:i32
    ? %1 { 0 ↦ ^1(%0), _ ↦ ^2 }
  ^1(%2: i32):
    %3 := %2 + %2
    ← %3
  ^2:
    ← 7:i32
  }
```

引数は `%0` です．リテラル `0:i32` と比較した結果が `%1` です．分岐で調べるのは**比較の結果**です．

- 入力が 9 なら `%1` は 0（偽）です．`0 ↦ ^1(%0)` に従ってブロック `^1` に 9 を渡します．これを `%2` として受け取り，2 倍して 18 を返します．
- 入力が 0 なら `%1` は 1（真）です．既定の行き先 `_ ↦ ^2` に進み，7 を返します．

## 比較を分岐に任せる {#fold}

`fold` は，この判定を[短く書ける形](https://github.com/lyren-lang/lyren/blob/main/coda/graph/shorter.md)だと見抜きます．分岐の行き先を入れ替えれば，`%0` を直接調べられます．比較の結果を使う命令がなくなるので，次の `dead` で比較と定数のゼロを両方とも消せます．[turned_less.coda](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/modules/turned_less.coda) では次のようになります．

```text
  @is_zero(%0: i32) → i32 {
  ^0:
    ? %0 { 0 ↦ ^1, _ ↦ ^2(%0) }
  ^1:
    ← 7:i32
  ^2(%1: i32):
    %2 := %1 + %1
    ← %2
  }
```

ブロックの番号が振り直されているので，各ブロックの処理を追いましょう．今度はゼロなら `^1` で 7 を返し，それ以外なら `^2` で入力を 2 倍します．元の関数で `? %1` だけを `? %0` に変えると，行き先ごとに引数の型は合っていても，入力 9 で 7，入力 0 で 0 を返してしまいます．

## 変更の記録とモジュールを取り出す {#report}

Linux x86-64 または Apple シリコン搭載の Mac で[ツールの準備手順](https://github.com/lyren-lang/lyren/blob/main/coda/README.md#try-it)に従い，ツールのディレクトリを `P` に設定します．引き続きリポジトリのルートで Bash を使います．Wire v2 のテキスト（`.coda`）を一度アセンブルし，`report` と `write` の両方に同じバイナリ（`.cw`）を渡します．パスの順序は [passes.txt](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/passes.txt) の `turned` と `turned_counted` に合わせます．

```text
M=tests/compiler/coda/graph/modules
D=$(mktemp -d .work/passes.XXXXXXXX)
"$P/coda_asm" < "$M/turned.coda" > "$D/turned.cw"
"$P/verify" < "$D/turned.cw"
{ echo 'report fold dead fold dead'; cat "$D/turned.cw"; } | "$P/optimize"
{ echo 'write fold dead fold dead'; cat "$D/turned.cw"; } |
  "$P/optimize" > "$D/turned_less.cw"
"$P/verify" < "$D/turned_less.cw"
"$P/coda_dis" < "$D/turned_less.cw" | cmp - "$M/turned_less.coda"
```

`report` の出力から `fold is_zero 1` と `dead is_zero 2` を探します．分岐が 1 つ変わり，値が 2 つ消えました．最終行の `cells 492 436` は，処理の前後でグラフ全体が占める領域を 2 バイト単位のセルで数えたものです．実行速度を知るには別途計測が必要です．

`write` の出力は新しいバイナリです．2 回の検証と，逆アセンブルした結果を `turned_less.coda` と照合する `cmp` は，成功すると何も出力しません．アセンブルに失敗したら，出力先のファイルで診断を確認してからやり直します．予想した変更が見当たらなければ，記録に `refused` が出ていないか確かめましょう．[最適化器](https://github.com/lyren-lang/lyren/blob/main/coda/graph/optimize_main.lyr)は書き換えた関数の検証に失敗すると元の関数を残します．

## 分岐の両側で比べる {#compare}

同じシェルで，入力ごとに元のモジュールと `write` の出力を順に実行します．インタプリタは実行条件を 1 行読み，続いてバイナリを読みます．`report` の出力には変更の記録しかありません．

```text
for x in 9 0; do
  for module in turned turned_less; do
    { echo "200 is_zero $x"; cat "$D/$module.cw"; } | "$P/evaluate"
  done
done
```

[runs.txt](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/runs.txt) にあるとおり，`return 18` が 2 回，次に `return 7` が 2 回出ます．この 2 例で行き先の取り違えを検出できます．すべての入力で成り立つ理由を考えるには，入力をゼロとそれ以外に分けます．どちらの場合でも，書き換えの前後で同じ入力に同じ処理を施します．

## 比較の結果を使う別の箇所を探す {#uses}

同じ 2 ファイルで `@one_if_zero` を見比べます．書き換え後の分岐は `? %0 { 0 ↦ ^2(%1), _ ↦ ^1 }` です．入力がゼロなら，`^2(%1)` でブロック `^2` に比較結果を渡します．このブロックは受け取った `%3` をそのまま返すので，呼び出し側が受け取るのは 1 です．

行き先を選ぶのに比較結果はもう要りませんが，戻り値を作るために使っています．記録に `fold one_if_zero 1` があっても，対応する `dead` の行がないのはこのためです．同じパスをもう一度実行しても，この使い道は残ります．

## メモリに書いた 1 バイトを追う {#loads}

[loads.coda](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/modules/loads.coda) と [loads_after.coda](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/modules/loads_after.coda) を開きます．`@forward_byte` は指定されたアドレスに 65 を書き込み，そこから 2 回読みます．途中の `write` は出力に 1 バイトを送り，メモリの内容は変えません．そこで [loads パス](https://github.com/lyren-lang/lyren/blob/main/coda/graph/loads.lyr)は，どちらの読み込みにも 65 を再利用できます．アドレス 0 なら `A` を出力して 130 を返します．

次は `@trunc_byte` です．`st8` に渡す値は 300 ですが，メモリに残るのは下位 1 バイトです．最初に読み出す値は 300 から 256 を引いた 44 です．300 をそのまま 2 回使うと答えが 600 になってしまいます．そこで最初の読み込みを残し，その結果を `%2 := %1 + %1` で 2 回使って 88 を得ます．

```text
"$P/coda_asm" < "$M/loads.coda" > "$D/loads.cw"
{ echo 'report loads'; cat "$D/loads.cw"; } | "$P/optimize"
{ echo 'write loads'; cat "$D/loads.cw"; } | "$P/optimize" > "$D/loads_after.cw"
"$P/coda_dis" < "$D/loads_after.cw" | cmp - "$M/loads_after.coda"
for module in loads loads_after; do
  { echo '100 forward_byte 0'; cat "$D/$module.cw"; } | "$P/evaluate"
  { echo '100 trunc_byte 0'; cat "$D/$module.cw"; } | "$P/evaluate"
done
```

`loads forward_byte 2` と `loads trunc_byte 1` を探してみましょう．このパスは 1 つのブロックの中で，アドレスとアクセス幅が一致する操作を追います．そのブロックからしか入れないブロックには，記録した情報を引き継ぎます．関数を呼び出すとメモリの内容が変わり得るので，それまでに記録した情報を破棄します．

## 課題　結果を使わない読み込みを消す {#exercise}

同じモジュールには 1 ページ分，つまり 65,536 バイトのメモリがあります．`@unused_oob` は引数のアドレスから 4 バイト読み，定数の 7 を返します．`dead` でこの読み込みを消しても安全でしょうか．アドレス 0 と 65536 で試し，さらに 4 バイトを読み切れる最後の開始位置を求めてください．

```text
  @unused_oob(%0: i32) → i32 {
  ^0:
    %1 := ld32 [%0]
    ← 7:i32
  }
```

```text
for address in 0 65536; do
  { echo "100 unused_oob $address"; cat "$D/loads.cw"; } | "$P/evaluate"
done
```

## 解答　トラップする経路を残す {#solution}

アドレス 0 なら `return 7` です．65536 では最初の 1 バイトからページの外に出るので `trap` になります．読み込みを消すと，この呼び出しまで 7 を返してしまいます．[メモリ操作のテスト](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/actions.txt)で両方の結果を確認できます．

最後に使える開始位置は 65532 です．そこから 65535 までの 4 バイトを読みます．開始位置を 1 バイトでも後ろにずらすと，4 バイト目がページの外に出ます．[実行規則](https://github.com/lyren-lang/lyren/blob/main/coda/.x/spec/semantics.md)によれば，結果をどこからも参照しない命令でも実行を止めることがあります．命令を消せるかどうかは，結果を使う箇所の数だけでは決まりません．
