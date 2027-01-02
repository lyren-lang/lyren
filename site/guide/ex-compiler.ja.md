# 証明付きコンパイラ

小さな算術式の言語をスタックマシンの命令列に変換します．引き算の左右が同じ値になるときに，左右を入れ替えて検査を通せるか試してみましょう．

:::hint xが2のときに答えが一致すれば十分？
`x 2 -`も`2 x -`も答えは0です．記号のままスタックに積んで，どちらを先に取り出したか覚えておくとどうでしょうか．
:::

式をスタック命令に変換し，計算結果が保たれることの証明を読みます．[プロジェクトを開く](https://github.com/lyren-lang/lyren/tree/main/lyren/examples/compiler)

```lyren
let env.core.(
  array.(slice, vec),
  bool.(bool, false, true),
  effect.(attempt, diverge, fail, log, state),
  failure.(oom),
  io.(print, println),
  mem.(alloc, arena, mut, ref),
  num.(u8, u32),
  option.(none, some),
  result.(err, ok),
  text.(bytes, str, string),
)

let input := """
  4 - * + x 2 3 5
  2 - x 2 | 2 x -
  7 + 1 * x 3 | 1 x 3 * +
  0 - 0 1 | 0 -
  3 + x
  7 ! + 1 * x 3 | x 3 * 1 +
  """

// The tree has a unique prefix spelling. Carry its direct value and the
// code for the chosen traversal together as we finish each subtree.
let plan := (
  form  : string,
  value : u32,
  code  : string,
  peak  : u32,
)

let main :=
  | () -> example input

let example : str -> () / state, alloc, fail oom, log, diverge :=
  | text -> sessions (str.bytes text) 0 6

let sessions : bytes -> u32 -> u32 -> () / state, alloc, fail oom, log, diverge :=
  | data start left when 0 < left ∧ start < slice.len data -> (
    let room := arena 4294967295;
    let line : vec u8 := mut (vec.empty_in room ());
    let next := collect data start line;
    let n    := vec.len line;
    match n with
      | 0 -> sessions data next left
      | _ -> (
        match n with
          | 64 -> println "line too long"
          | _  -> match with (attempt string) (session (vec.view line)) with
            | err message -> println message
            | ok _        -> ();
        sessions data next (left - 1)
      )
  )
  | _ _ _ -> ()

// Keep one extra byte to mark overflow and drain the rest of that line.
let collect : bytes -> u32 -> mut (vec u8) -> u32 / state, alloc, fail oom :=
  | data i line when i < slice.len data -> (
    match data[i] with
      | 10 when vec.len line = 0 -> collect data (i + 1) line
      | 10 -> i + 1
      | 9  -> collect data (i + 1) line
      | 13 -> collect data (i + 1) line
      | 32 -> collect data (i + 1) line
      | b  -> (
        match vec.len line with
          | 64 -> ()
          | _  -> push b line;
        collect data (i + 1) line
      )
  )
  | _ i _ -> i

let push : a -> mut (vec a) -> () / state, alloc, fail oom :=
  | item out -> match vec.push item out with
    | ok _  -> ()
    | err _ -> fail (oom ())

let session : bytes -> () / state, alloc, fail oom, fail string, log, diverge :=
  | src when 0 < slice.len src ∧ digit src[0] -> (
    let x   := u32 src[0] - 48;
    let opt := match slice.get 1 src with
      | some 33 -> true
      | _       -> false;
    let offset := match opt with
      | true  -> 2
      | false -> 1;
    let stop := separator src offset;
    let next := span src offset stop 1;
    match next with
      | _ when next < stop -> fail "trailing source"
      | _ -> (
        let room := arena 4294967295;
        let stack : vec plan := mut (vec.empty_in room ());
        let e := compile src offset next x opt stack;
        print "emit ${string.view e.code} ";
        check e x (str.bytes (string.view e.code)) opt e.peak;
        match stop with
          | _ when stop + 1 ≤ slice.len src -> (
            print "test ";
            check e x src[stop + 1..slice.len src] opt 0
          )
          | _                               -> ()
      )
  )
  | _                                         -> fail "expected digit for x"

let digit : u8 -> bool :=
  | b when 48 ≤ b ∧ b ≤ 57 -> true
  | _                      -> false

let separator : bytes -> u32 -> u32 :=
  | src i when i < slice.len src -> (
    match src[i] with
      | 124 -> i
      | _   -> separator src (i + 1)
  )
  | _ i -> i

// Count unfilled operand slots. Stop as soon as one complete tree ends,
// even when an invalid byte follows it.
let span : bytes -> u32 -> u32 -> u32 -> u32 / fail string :=
  | _ i _ 0 -> i
  | src i stop slots when i < stop ∧ i < slice.len src -> (
    match src[i] with
      | b when operand  b -> span src (i + 1) stop (slots - 1)
      | b when operator b -> span src (i + 1) stop (slots + 1)
      | _                 -> fail "bad expression"
  )
  | _ _ _ _ -> fail "bad expression"

let operand : u8 -> bool :=
  | 120 -> true
  | b   -> digit b

let operator : u8 -> bool :=
  | 43 -> true
  | 45 -> true
  | 42 -> true
  | _  -> false

// Read prefix backwards. The left child now comes off the stack first.
let compile :
  bytes -> u32 -> u32 -> u32 -> bool -> mut (vec plan) ->
    plan / state, alloc, fail oom, fail string :=
  | src start i x opt stack when start < i ∧ i ≤ slice.len src -> (
    let mark := glyph src[i - 1];
    let item := match src[i - 1] with
      | b when operand b -> (
        let label := "${string.view mark}";
        plan (form := label, value := value b x, code := mark, peak := 1)
      )
      | op -> (
        let l := pop stack;
        let r := pop stack;
        schedule op (string.view mark) l r opt
      );
    push item stack;
    compile src start (i - 1) x opt stack
  )
  | _ _ _ _ _ stack -> pop stack

let glyph : u8 -> string / fail string, alloc, fail oom :=
  | b -> (
    let one := [b];
    match str.from_utf8 one[0..1] with
      | ok letter -> "${letter}"
      | err _     -> fail "bad opcode"
  )

// Keep ties stable. Subtraction always preserves the operand order.
let schedule : u8 -> str -> ref plan -> ref plan -> bool -> plan / alloc, fail oom :=
  | op mark l r opt -> (
    let a := string.view l.code;
    let b := string.view r.code;
    let p := l.peak;
    let q := r.peak;
    let (code, peak) := match (opt, op) with
      | (true, 43) when p < q -> ("${b}${a}${mark}", q)
      | (true, 42) when p < q -> ("${b}${a}${mark}", q)
      | _ when q < p          -> ("${a}${b}${mark}", p)
      | _                     -> ("${a}${b}${mark}", q + 1);
    let form := branch op mark (string.view l.form) (string.view r.form) opt;
    plan (form := form, value := combine op l.value r.value, code := code, peak := peak)
  )

// Normalize the two children by spelling, independently of their costs.
let branch : u8 -> str -> str -> str -> bool -> string / alloc, fail oom :=
  | op mark l r opt -> match (opt, op) with
    | (true, 43) -> sorted mark l r
    | (true, 42) -> sorted mark l r
    | _          -> "${mark}${l}${r}"

let sorted : str -> str -> str -> string / alloc, fail oom :=
  | mark l r -> match compare (str.bytes l) (str.bytes r) 0 with
    | 2 -> "${mark}${r}${l}"
    | _ -> "${mark}${l}${r}"

let compare : bytes -> bytes -> u32 -> u32 :=
  | a b i when i < slice.len a ∧ i < slice.len b -> (
    match a[i] with
      | c when c < b[i] -> 1
      | c when b[i] < c -> 2
      | _               -> compare a b (i + 1)
  )
  | a b _ when slice.len a < slice.len b -> 1
  | a b _ when slice.len b < slice.len a -> 2
  | _ _ _ -> 0

let check :
  ref plan -> u32 -> bytes -> bool -> u32 ->
    () / state, log, alloc, fail oom, fail string, diverge :=
  | e x code opt cost -> (
    let room := arena 4294967295;
    let trees : vec string := mut (vec.empty_in room ());
    match with (attempt string) (replay code 0 opt trees 0) with
      | err reason -> println "reject ${reason}"
      | ok (root, peak) -> (
        let source  := str.bytes (string.view e.form);
        let rebuilt := str.bytes (string.view root);
        match compare source rebuilt 0 with
          | 0 -> (
            match cost with
              | 0 -> run e x code peak
              | _ when cost = peak -> run e x code peak
              | _                  -> println "cost mismatch"
          )
          | _ -> println "reject different tree"
      )
  )

// Rebuild a tree and measure the peak without knowing x or the source.
let replay :
  bytes -> u32 -> bool -> mut (vec string) -> u32 ->
    (string, u32) / state, alloc, fail oom, fail string, diverge :=
  | code i opt stack peak when i < slice.len code -> (
    match code[i] with
      | b when operand b    -> push (glyph b) stack
      | op when operator op -> (
        let r    := pop stack;
        let l    := pop stack;
        let mark := glyph op;
        let form := branch op (string.view mark) (string.view l) (string.view r) opt;
        push form stack
      )
      | _                   -> fail "bad opcode";
    let depth := vec.len stack;
    match peak with
      | _ when peak < depth -> replay code (i + 1) opt stack depth
      | _                   -> replay code (i + 1) opt stack peak
  )
  | _ _ _ stack peak -> match vec.len stack with
    | 0 -> fail "empty"
    | 1 -> (pop stack, peak)
    | _ -> fail "extra values"

let pop : mut (vec a) -> a / state, fail string :=
  | stack -> match vec.pop stack with
    | none      -> fail "underflow"
    | some item -> item

let run :
  ref plan -> u32 -> bytes -> u32 ->
    () / state, alloc, fail oom, fail string, log, diverge :=
  | e x code peak -> (
    let room := arena 4294967295;
    let stack : vec u32 := mut (vec.empty_in room ());
    let result := execute code 0 x stack peak;
    match result with
      | _ when result = e.value -> println "ok peak=${peak} value=${result}"
      | _                       -> println "machine mismatch"
  )

// Only checked code reaches this machine. Count words, not byte offsets.
let execute :
  bytes -> u32 -> u32 -> mut (vec u32) -> u32 ->
    u32 / state, alloc, fail oom, fail string, diverge :=
  | code i x stack peak when i < slice.len code -> (
    let n := match code[i] with
      | b when operand b -> value b x
      | op -> (
        let r := pop stack;
        let l := pop stack;
        combine op l r
      );
    match vec.len stack with
      | d when d < peak -> push n stack
      | _               -> fail "cost mismatch";
    execute code (i + 1) x stack peak
  )
  | _ _ _ stack _ -> pop stack

let value : u8 -> u32 -> u32 :=
  | 120 x -> x
  | b _   -> u32 b - 48

let combine : u8 -> u32 -> u32 -> u32 :=
  | 43 l r -> l + r
  | 45 l r -> l - r
  | _ l r  -> l * r

```

:::play ex-compiler
Playground で開く
:::

## 実行する {#run}

`full` dialectのLyrenプログラムにある複数行の文字列`input`を編集します．空行を除き最大6行まで読み，各行は1桁の`x`の値，前置記法の式（葉は1桁の数字か`x`，2項演算子は`+`，`-`，`*`），任意の`|`と自作の命令列の順に書きます．空白・タブ・復帰文字は無視され，先頭の数字や区切り記号を含めて1行63バイトまで書けます．既定の`input`の出力は次のとおりです．

```text
emit x2+3*5- ok peak=2 value=13
emit x2- ok peak=2 value=0
test reject different tree
emit 1x3*+ ok peak=3 value=22
test ok peak=3 value=22
emit 01- ok peak=2 value=4294967295
test reject underflow
bad expression
emit x3*1+ ok peak=2 value=22
test ok peak=2 value=22
```

`emit`はコンパイラの出力，`test`は`|`以降の命令列を個別に検査した結果です．4行目では符号なし減算が2^32を法として折り返し，自作命令列は値が1個しかないところで引こうとして失敗します．5行目の式は右の子が欠けています．

## 先に積んだ値を追う {#stack}

3行目の`+ 1 * x 3`では，`span`が未入力オペランド数を1から数えます．演算子は1増やし（1つ埋めて2つ開く），葉は1減らすため，残数は2，1，2，1，0と進みます．途中で0になれば余分な記号があり，末尾で正なら式が不足しています．後ろから走査する`compile`は3，次に`x`の計画を積み，`*`で左の子`x`・右の子3を取り出して`(form := "*x3", value := 21, code := "x3*", peak := 2)`を作ります．

葉はプッシュ1命令，枝は左の子・右の子・演算子の順に出力します（マシンは右の値を先にポップします）．先頭を左に書くと，`x = 7`の`1x3*+`は`1 -> [1]`，`x -> [7, 1]`，`3 -> [3, 7, 1]`，`* -> [21, 1]`，`+ -> [22]`と遷移します．掛け算の間も`1`が残るため，空スタックを前提とした証明ではこの手順を扱えません．

## 命令列を後置記法の式として実行する {#postfix}

[後置記法の計算](/ja/playground/?example=full/postfix)を開き，`input`を`"1 7 3 * +\n10 2-\n7 2/"`に変えると（`x`を`7`に置換），1行目は`22`，2行目は`8`（演算子で数の読み取りを終え，先頭を右オペランドにする），3行目は末尾改行なしでも整数除算の`3`を出します．`"1 2 0 / 3 +\n4"`ではゼロ除算で`1`を捨て行末まで読み飛ばし，次の行で`4`を出します．数は空白区切りで10桁に達すると行エラーになり，`u32`演算の`0 1 -`は`4294967295`です．

## コンパイラの正しさを証明する {#proof}

任意の32ビット符号なし整数`x`を固定します．有限の式木`e`の2^32を法とする評価値を`V(e)`，通常モードの命令列を`C(e)`，連結を`++`，スタック`S`へのプッシュを`v :: S`とします（空スタックのポップは失敗）．葉は1バイトで，枝を後ろから読むと右・左の部分木の順に処理され，帰納法の仮定から上に`C(l)`と`C(r)`が並び，演算子が`C(l) ++ C(r) ++ [op]`にまとめます（1節点1バイトで前置記法と同長）．

**主張．** 任意の式木`e`と初期スタック`S`に対し，`C(e)`の実行は成功してちょうど`V(e) :: S`を残し，最大深さは`length(S) + H(e)`です．ここで`H(leaf) = 1`，`H(op(l,r)) = max(H(l), 1 + H(r))`とします．

**証明．** 葉は1命令で値を積み，元の`S`に触れず深さを1増やします．枝`op(l,r)`では左右の子に任意の初期スタックで主張が成り立つと仮定すると，`C(l)`で`V(l) :: S`（増分最大`H(l)`），続く`C(r)`で`V(r) :: V(l) :: S`（増分最大`1 + H(r)`）になり，最後の`op`が両方を取り出して`(V(l) op V(r)) :: S = V(e) :: S`を積み深さを1減らします．構造帰納法で証明が完了し，`S = []`で結果が1個残ります．

## 変換結果を検査する {#check}

`replay`は空の木スタックから葉と演算子（先頭を右の子，次を左の子）を復元し，未知命令・値不足・終了時深さ1以外を拒否します．通常モードでは`compare`が前置記法文字列の完全一致を調べます（アリティ固定のため一意）．正常に読んだ先頭部分では常に，スタックの木を**底から順に**コンパイルして連結した列が既読部分と一致します（葉は1バイト追加，演算子は`C(l) ++ C(r)`を`C(op(l,r))`に置換）．命令数の帰納法から，最後に元の木だけが残れば命令列全体が`C(e)`と一致し，すべての`x`に定理が適用できます．

木スタックと数値スタックの深さ変化は同一です．検査を通った命令列だけが`execute`に渡り，プッシュごとに`replay`の上限を確認し，最終値を計画の値と照合します．ここでの帰納法は紙上の証明であり，`full` dialectのプログラムは個々の変換を実行時に検査します（パーサ，検査器，ネイティブ実装の検証は別の課題です）．

## 別の木を試す {#try}

`7 + 1 * x 3 | x 3 * 1 +`を試します．自作の命令列を実行した場合の値と最大深さ，および検査の成否を予想してみましょう．

:::answer 答えを確認する
値は22，最大深さは2です（掛け算を終えてから`1`を積むため）．足し算の左右の子が入れ替わったため，検査結果は`test reject different tree`です．この最適化を認めるには，加法の交換法則で入れ替えを正当化する規則が必要です．
:::

## 深い部分木から先に実行する {#schedule}

3行目と6行目はどちらも`x = 7`の`1 + (x * 3)`です．先頭数字の後に`!`を付けると最大深さを最小化し，`1`を保持する`1x3*+`（深さ3）から`x3*1+`（深さ2，命令数は同じ5個）に変わります．

左右の子の最小深さを`p`，`q`とすると，左先行は`max(p, 1 + q)`，右先行は`max(q, 1 + p)`です．`p = q`ならどちらでも1ワード増え，異なる場合は交換可能な演算（`+`，`*`）なら深い方を先にすると追加ワードが要りません（同深さと`-`は元の順序を維持）．各節点を1回実行し片方の子を終えてからもう片方に進む計画の範囲では，両式が単調で許容順をすべて比べるため葉からの帰納法で最適です（結合法則による組み替えや再計算は対象外）．

## 書き換えを独立に検査する {#commute}

`schedule`に頼らず左右交換を検証するため，`!`モードでは元の式と復元式の双方で`branch`が部分木を前置記法の標準形にします．`+`と`*`では子の文字列をバイト順に並べ，`-`は左を先に保つため，`1x3*+`と`x3*1+`はともに`+*3x1`になります．`compare`はコスト予測を使わず文字列全体を照合し，帰納法から葉と演算子が一致し交換は2^32を法として可換な`+`と`*`に限られるため，すべての`x`で値が保たれます（括弧の付け替えは通らない場合があります）．

コンパイラ出力は予測深さと実測深さの一致も確認しますが，`|`以降の候補は許された書き換えなら深さが大きくても受理して実測値を表示します．`7 ! + 1 * x 3 | 1 x 3 * +`（深さ3で受理，コンパイラは深さ2），`2 ! - x 2 | 2 x -`（両者0でも拒否），`9 ! + 1 + 2 + 3 x | 1 2 + 3 x + +`（値15だが左右交換だけでは鎖状の木を釣り合った木にできず拒否）を試してください．

## 定理を Lyren で検査する {#kernel}

[依存型で書いたモデル](https://github.com/lyren-lang/lyren/blob/main/tests/dependent/stack_compiler.lyr)をリポジトリルートから`lyr check --dependent tests/dependent/stack_compiler.lyr`で検査できます．`run_compiled`は任意の初期スタック`s`から後続命令なしで`e`をコンパイルして実行すると，`s`の上に値が1つ積まれて成功することを，値の型や葉・演算子の解釈について量化して述べます（引き算の交換法則は不要）．

枝の証明では`correct`で後続命令列`k`を導入し（`k`のアンダーフローも含め両辺が一致），`compile (branch (op, l, r)) k = compile l (compile r (apply_op (op, k)))`を用います．`for_branch`は左の仮定を右の子・演算子・`k`に，右の仮定を左の結果が積まれた状態に適用し，`chain`でつないで2回のポップを元の順序の演算に簡約します．

[却下される例](https://github.com/lyren-lang/lyren/blob/main/tests/dependent/reject/stack_compiler.lyr)は左右を逆にした主張を加え，[証明のテスト](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/evidence/library.lyr)は`correct`適用位置での拒否を確認します（補題`exchange`が交換法則の前提を明示）．モデルは帰納的な命令列とスタックを使い，バイト位置や可変メモリとの対応は別の課題です．[実行テスト](https://github.com/lyren-lang/lyren/blob/main/site/tests/compiler_project.lyr)は葉3個の2通りの括り方，3演算子，葉`{x, 0, 2}`，`x ∈ {0, 2, 9}`の両モード計2,916件と個別30件で実際の命令列・深さ・値を照合します．カーネルが検査するのはモデルの定理で，最適化の最小性は前の節の紙上証明です．

## 参照資料 {#sources}

:::sources
[Lyren · Arithmetic](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/14-data.md#arithmetic)
:::
