# アリーナを見積もる

ボックスを二つ受け取って，中身を一度も読まない関数を動かします．四つの枠から始めて，いくつまで減らせるか試しましょう．最後に，枠をいくら増やしても解消しないエラーの原因を探ります．

## 二つのボックスを渡す {#run}

`full` dialect で書かれた [arenas.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/arenas.lyr) を開きます．このチェックアウトからビルドしたドライバを用意して，リポジトリのルートで `lyr run --interpret lyren/compiler/examples/next/arenas.lyr` を実行します．元の例と比べられるように，同じ場所に複製を作り，そちらで実験しましょう．

```lyren
let env.core.(mem.(alloc, arena, box), num.(u32))

let main :=
  | () ->
    let scratch := arena 4
    with alloc scratch
      let first  := box 1
      let second := box 2
      count first second

let count : box u32 -> box u32 -> u32 :=
  | a b -> 2
```

[実行記録](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/transcript.txt) では最後に `value 2` が出て，終了コードは 0 です．ソースの一番下にある `2` に注目してください．これが答えを決める定数です．複製の `box 2` を `box 9` に変え，実行する前に結果を予想してみましょう．`count` の本体は `a` も `b` も読まないので，結果はやはり 2 です．この戻り値からは，使った記憶領域の量は分かりません．

## 確保のたびに枠を一つ消す {#slots}

紙に `scratch` 用の四角を四つ描きます．[参照評価器](https://github.com/lyren-lang/lyren/blob/main/lyren/interpret/storage.md) では，`arena 4` が用意するのは四つの枠です．この例のボックスは一つにつき一枠を使い，`u32` の値を所有します．4 の単位は枠です．ボックスの個数に整数のバイト数を掛けても，ここで指定する容量は求まりません．

`with alloc scratch` は，その下に一段下げて書いた処理が記憶領域を要求したときの供給元を選びます．`box 1` で一枠，`box 2` でもう一枠を消しましょう．関数が定数を返す時点では，二つの引数がどちらも作られています．空きは二枠です．外に持ち出すのは数値だけなので，結果を使うためにボックスを残す必要はありません．

## 最初に失敗する要求を探す {#limit}

ボックスの中身を元に戻し，`arena 4` だけを `arena 2` に変えて複製を実行します．ちょうど二つとも収まります．容量を一枠にすると，最初のボックスで使い切り，二つ目の確保で `oom` が起きます．`count` は答えを返せません．容量がゼロなら最初の要求で失敗します．

[記憶領域のテスト](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/units/storage.lyr) の `full_arena` で予想を確かめましょう．手掛かりは `after` というログが残っていないことです．このテストは `attempt` で失敗を受け止めるので，外側の計算は最後まで進みます．それでもログが空なのは，二つ目の確保を終えていないためです．満杯になったときに自動でヒープへ切り替わることはありません．

## 同じアリーナをもう一度使う {#reuse}

今度は二組のボックスを順番に処理するとします．最初の呼び出しが終わってボックスが破棄されたところで，紙に線を引いてください．この評価器では，使用済みの枠は 1 つも元に戻りません．中身を破棄しても，確保した二枠は使用済みのままです．同じアリーナから次の一組を確保すると，合計で四枠使います．

[同じテスト集](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/units/storage.lyr) の `spent_slot` を追うと，一枠だけのハンドラを別々の `with` で二度使っています．記録されるのは `first` だけです．`with` を出ると以前の供給元に戻りますが，再び入っても容量は復活しません．供給元をコピーしても，元と同じ枠を共有します．

## ボックスがアリーナより長く残る理由を調べる {#lifetime}

`lyr check lyren/compiler/examples/next/reject/arenas.lyr` を実行します．[拒否される例](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/reject/arenas.lyr) が `scratch` に要求するのは一枠だけで，容量は足りています．どの変数が先に役目を終えるか，束縛を下から上へ読んでみましょう．

```lyren
let env.core.(mem.(alloc, arena, box, cell), num.(u32))

let main :=
  | () ->
    let kept    := box (u32 0) |> cell
    let scratch := arena 4
    with alloc scratch
      box 1 |> cell.set kept
    u32 1
```

先に作ったセル `kept` は，後から作ったアリーナが消えた後も残ります．書き込みを許すと，セルの中には解放済みのアリーナを指すボックスが残ります．`with` の結果は `()` だけですが，書き込み自体は起きます．最後に `u32 1` を返しても取り消せません．検査器は 9 行目の `with` を N30 で指し，終了コード 1 を返します．[領域の規則](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/regions.md) と最初の例を見比べてください．個数を残す目的なら，内側でボックスを使い終え，得られた数値を保存します．

## 演習　最後に残るログを予想する {#exercise}

ボックスの中身を作る式が `payload` とログを出してから 1 を返します．毎回新しい容量 0 のアリーナを使い，確保の外側で失敗を受け止めます．`box` と `box.init` のどちらにログが残るでしょうか．一枠空いていた場合も考えてください．

答えは[評価のテスト](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/units/storage.lyr) の `strict_payload` と `reserved_first` で確かめられます．通常の `box` は中身を先に計算するので，その後の確保に失敗してもログが残ります．`box.init` は先に枠を要求するので，失敗すればログを出す式には進みません．一枠あれば，どちらもログを出してボックスを完成できます．成功する場合だけを試すと，この順序の違いを見落とします．
