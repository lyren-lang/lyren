# 所有権とメモリ安全性

配列に 2 個のボックスが入っています．その一部をスライスとして貸し出し，配列を別の関数に渡します．借りた側が最後に読む位置，所有権が移る位置，後始末をする位置の順序を見て，検査器がこのプログラムを受理するかを判断します．

## 値を使える名前 {#owner}

所有者は値を別の所有者に渡せます．この操作を移動と呼びます．移動後は元の名前でその値を使えません．一方，借用では所有者が後始末の責任を持ったまま，一時的に値を使わせます．[moved_once](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/moved_once.lyr) と [moved_twice](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/moved_twice.lyr) の `work` を比べます．

```lyren
let env.core.num.(u32)

let one := new u32

let shut : one -> u32 :=
  | h -> 1

let work : one -> u32 :=
  | h -> shut h + 1
```

`one` は数を包む所有権付きの値です．`shut` は引数の所有権を受け取る型なので，本体が引数を無視していても，呼び出した時点で `h` を消費します．`work (one 1)` の期待値は 2 です．最後の 1 を `shut h` に替えると，同じ値をもう一度渡すことになります．後者のテストが要求する判定は `rejected ownership` です．単に `new` が未対応で止まった場合は合格しません．

## スライスを最後に読む位置 {#slice}

[配列の例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/array_owner_moved_under_loan.lyr) で，`peek` は `ref (box u32)` を受け取り，中の数を返します．`eat` は配列全体を値で受け取り，2 つの数を足します．`main` の次の部分を追います．

```lyren
let env.core.(mem.(box), num.(u32))

let main :=
  | () ->
    let xs   := [box (u32 1), box 2]
    let part := xs[0..2]
    let n    := eat xs
    n + peek part[0]
```

範囲には両方の要素が含まれます．どちらのボックスも `part` にコピーされていません．最終行で最初のボックスが必要なので，`eat xs` での移動は有効な借用と衝突します．期待する判定は `rejected ownership` です．

[受理を求める対の例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/array_owner_moved_under_loan_twin.lyr) の末尾は `let n := peek part[0];` と `n + eat xs` です．読み出した数の 1 は借用が終わっても使えます．ここで配列を移動でき，和は 1 + (1 + 2) = 4 になります．`part` という名前はまだスコープ内にあります．変わったのは最後に使う位置です．

## 呼び出しをまたぐ借用 {#calls}

関数本体が動き出す前から借用が効く場合があります．[outer_reader](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/destruction/cases/outer_reader.lyr) の `measure stream (close stream)` は，まず `stream` を `measure` に貸します．第 2 引数を計算すると，同じ値が `close` に移ります．これでは呼び出し先が第 1 引数を使うまで借用を保てません．

[スイート 48](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/destruction/README.md) は所有権の規則で拒否したプログラムも，別の検査としてあえて評価器に渡します．[記録された判定](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/destruction/rows.txt#L69) では，検査器の `rejected ownership` と評価器の `invalid 6` がともに 24 行 37 列を指します．評価器は後の読み取りを待たず，移動した時点で止まります．

戻った後まで続く借用もあります．[result_kept_in_cell](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/result_kept_in_cell.lyr) の `make h` は `h` を借りる関数を返します．それを `keep` に渡すと関数がセルに残ります．続く `shut h` が安全かを判断するには，セルの中身まで追う必要があります．検査器の [store_between](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/stores.lyr#L335-L366) は，借用を含む可能性があるだけの引数も調べます．

## 記憶領域の寿命 {#arena}

アリーナは他の値に記憶領域を提供します．[array_owner_leaves_arena](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/array_owner_leaves_arena.lyr) で局所的なアリーナを使うのは 2 個目のボックスだけです．

```lyren
let env.core.(mem.(alloc, arena, box), num.(u32))

let main :=
  | () ->
    let xs :=
      let r     := arena 3
      let short := with alloc r
        box 2
      [box (u32 1), short]
    peek xs[1]
```

配列を外に出すと，`r` の寿命が尽きた後も 2 個目のボックスが残ります．配列はアリーナを所有していません．[対の例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/array_owner_leaves_arena_twin.lyr) はブロック内で読み取り，数の 2 だけを外に出します．[領域の検査](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/regions.md) では，値が自分のアリーナを所有して一緒に移動する場合も区別します．

この例と先ほどのセルの例の期待判定は `refused` です．[スイート 70](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/README.md) は規則による拒否と，関連する機能が未対応の場合をともに認めます．構文解析の失敗，未定義の名前，検査の上限到達では合格しません．未対応で止まった例からは，実装後にどの規則が働くかまでは分かりません．

## 出口ごとに後始末を追う {#cleanup}

ファイルハンドルとバッファを持つレコードを考えます．[部分移動の仕様](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/26-destruction.md) では，デストラクタがハンドルを必要とし，モジュールがバッファの取り出しを許していれば，呼び出し側はバッファを受け取れます．残ったレコードにはハンドルを一度閉じる責任があります．元の両フィールドを破棄すると渡したバッファまで失われ，レコード全体の後始末を省くとファイルが開いたままになります．

[生成器](https://github.com/lyren-lang/lyren/blob/main/lyren/generate/owners.md) が扱えるタプルやレコードでは，分解前の値全体に後始末の項目を 1 つ用意します．[破棄処理](https://github.com/lyren-lang/lyren/blob/main/lyren/generate/owners.lyr#L134-L146) は後ろの要素から進みます．パターンで分解すると各名前が担当部分を引き取り，名前の付かない部分にも後始末の項目が残ります．ガードは借用だけを行うので，条件が偽なら次の枝で値を使えます．

[破棄の記録](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/destruction/rows.txt#L26) では `destruction_reserve` の順序は `file_stream,byte_buffer,file_handle` です．一方，[ネイティブ実行がない例の一覧](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/soundness/evaluated.txt) には `destruction_partial.lyr` が含まれます．評価器の記録だけでは機械語での破棄順序は確かめられません．

## 保証の範囲 {#limits}

[実行時の証明課題](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/12-kernel.md#soundness-obligations) は，型の合うプログラム，妥当な記憶状態，残っている線形義務から出発します．各ステップで型，有効な権限，後始末の責任を保つ必要があります．実行は値を返すか，許された効果を起こすか，規約に従って中断するか，許された場合に発散します．安全なアクセスで行き詰まればこの目標に反します．

バッファ内のアドレスにも[有効な割り当て元と権限](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/23-provenance.md) が必要です．並行実行の[メモリモデル](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/22-memory.md) では，寿命の終了や領域の再利用も，重なる範囲へのアクセスと衝突します．実時間の上で片方が先に終わっても同期関係は生じません．データ競合を排除するにはスケジューラや外部コードについての仮定を明示する必要があります．

ここまでの例が調べるのは個々の経路です．[依存型検査器のカーネル](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/dependent/trusted.md#what-the-kernel-cannot-see) は型に書かれた使用回数を比較し，本体での使用回数の集計は elaborator に委ねます．その判定から `full` dialect の所有権検査や生成された後始末の正しさ全般を導くことはできません．

## 練習問題 — 移動元に新しい値を置く {#exercise}

[移動を 2 回試す例](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/array_owner_slot_dropped_twice.lyr) では，両要素が `none` の配列の添字 1 に `some (box 4)` を書き込みます．`let ys := xs;` の後で `let zs := xs;` と書けるでしょうか．代わりに `xs := [none, some (box 5)];` と代入し，`ys` と `xs` の添字 1 にある数を足すとどうなるでしょうか．

2 回目の移動は拒否されます．最初の移動で，初期化後に加えたボックスも含めて配列全体を渡したからです．代入なら元の場所に新しい配列を置けます．4 は `ys` が，5 は `xs` が所有し，[期待値は 9](https://github.com/lyren-lang/lyren/blob/main/tests/soundness/ownership/array_owner_slot_dropped_twice_twin.lyr) です．記憶状態の変化で以前の証明が使えなくなる例を[コンパイラの正しさ](/ja/learn/soundness-code/) で追います．
