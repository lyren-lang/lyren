# 二つのタスクを待つ

二つの数をそれぞれ二乗し，結果を足します．タスクが出力する文字列と，呼び出し側に返す数値を分けて記録しましょう．次に，結果を待つ順番を入れ替えて，どこに違いが現れるかを確かめます．

## 仕事の内容から読む {#work}

`full` dialect の [tasks.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/tasks.lyr) を開きます．上半分を隠して，最後の宣言から読んでみましょう．

```lyren full
let env.core.(
  effect.(fail, log),
  failure.(oom),
  mem.(alloc),
  num.(u32),
  text.(string),
)
let env.std.io.(println)

let work : string -> u32 -> u32 / log, alloc, fail oom :=
  | name n ->
    println "${name} works"
    n * n
```

紙に呼び出しごとの行を作ります．`work "left" 3` の行には文字列 `left works` と数値 9 を書きます．`work "right" 4` の行には `right works` と 16 が入ります．型の斜線の後にある `log` は，計算に伴う効果です．最後の式が `u32` の戻り値を決めます．メッセージから数字を読み取る手間はなく，返ってきた値をそのまま足せます．

## 二つの計算をスコープに渡す {#scope}

```lyren full
let env.core.task.(future, scope, spawn)

let main :=
  | () -> with scope
    let left  := spawn (future (work "left"  3))
    let right := spawn (future (work "right" 4))
    left.await + right.await
```

括弧の内側から順に読みます．`future` は後で実行する計算を保存します．この時点ではまだメッセージは出ません．`spawn` はその計算を周囲のスコープに渡し，タスクを返します．同じワーカーで実行されることもあります．先ほどの紙に，結果を受け取るための名前として `left` と `right` を書き加えます．

本体の最後の行を追いましょう．それぞれの `.await` が，対応するタスクの数値を取り出します．9 と 16 を足して，スコープの外へ 25 を渡します．結果を使わないタスクがあっても，スコープはその仕事が終わるまで待ちます．

## メッセージの順番を確かめる {#trace}

このリビジョンのドライバを使い，リポジトリのルートで `lyr run --interpret lyren/compiler/examples/next/tasks.lyr` を実行します．出力の三行を[実行記録](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/transcript.txt) と比べてください．`left works`，`right works`，`value 25` の順で，終了コードは 0 です．

複製を作り，和を `right.await + left.await` に変えてみましょう．[参照評価器](https://github.com/lyren-lang/lyren/blob/main/lyren/interpret/ownership.md) では，タスクを登録した後も本体の処理が進みます．待機中のタスクに対して結果を求めると，同じスコープで待機しているタスクが登録順に動きます．今回は途中で休止する仕事がありません．右の結果を先に求めても，最初のログは左です．この記録だけでは並列実行による速度の差は分かりません．

## 演習　二つの結果を見分ける {#order}

足し算では左右を取り違えても同じ答えになります．[scope_value](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/units/tasks.lyr) で，9 を返すタスクと 4 を返すタスクを探してください．二つ目の結果を先に `least` に入れます．`first.await - least` はいくつでしょうか．

答えは 5 です．先に 4 を受け取っても，次に待つ一つ目のタスクからは 9 が得られます．続いて同じファイルの `scope_order` を追います．名前を使って待つのは二つ目だけです．記録は `body`，`a`，`b`，`end` の順です．一つ目のタスクを指す名前を残さなくても，その仕事は実行されます．

## スコープを出てしまうタスクを直す {#escape}

`lyr check lyren/compiler/examples/next/reject/tasks.lyr` を実行します．[拒否される例](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/reject/tasks.lyr) では，スコープのブロックがどこで終わるかに注目してください．

```lyren
let env.core.(num.(u32), task.(future, scope, spawn))

let main :=
  | () ->
    let job := with scope
      spawn (future (u32 1))
    job.await
```

このままではスコープがタスク自体を返してしまいます．検査器は 7 行目の `with` を N30 で指し，終了コード 1 を返します．先ほどの `main` に倣い，`job` の束縛と `job.await` を同じスコープの内側に入れましょう．境界を越える値は数値の 1 になります．スコープを出た直後に `await` するのでは，すでに手遅れです．

## 演習　タスクの失敗を受け止める {#failure}

[failed_task](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/units/tasks.lyr) では，一つ目が 1 を返し，二つ目が `err 9` を伝え，三つ目がハンドルを持っています．本体が待つのは一つ目だけです．外側の `attempt` の結果と，三つ目の仕事が始まるかを予想しましょう．

評価器は二つ目の失敗でスコープを終了します．待機中の三つ目は開始せず，取り込んでいたハンドルを破棄します．外側の結果は `err 9` です．[検査規則](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/rules.md) ではタスクの失敗はスコープの効果に含まれます．スコープ内で `await` の式だけを `with attempt` で囲んでも，この失敗は捕捉できません．個別の仕事の結果として失敗を受け取りたい場合は，その仕事の `future` の中に `with attempt` を置きます．
