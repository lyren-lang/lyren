# バッファを反転する

最初の 1 行から最大 16 バイトを読み，同じバッファの中で順序を反転します．1 文字が 1 バイトに収まる ASCII で試しましょう．

:::hint 動かない文字はどれ？
5 文字の単語で最初と最後を交換し，次に 2 文字目と 4 文字目を交換します．どの文字が残るでしょうか．
:::

```lyren
let env.core.(
  array.(array, slice),
  effect.(fail, log, state),
  failure.(oom),
  mem.(alloc, mut),
  num.(u8, u32),
  option.(none, some),
  result.(err, ok),
  text.(bytes, str),
)

let env.std.(encoding.hex, io.(println))

let main :=
  | () -> (
    let buf := mut [u8 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    let n   := fill (str.bytes "straw\n") buf 0;
    reverse buf 0 n;
    show buf[0..16] n
  )

let fill : bytes -> mut (array u8 16) -> u32 -> u32 / state :=
  | input buf i when i < 16 -> (
    match slice.get i input with
      | none    -> i
      | some 10 -> i
      | some b  -> (
        buf[i] := u8 b;
        fill input buf (i + 1)
      )
  )
  | _ _ i -> i

let reverse : mut (array u8 16) -> u32 -> u32 -> () / state :=
  | buf lo hi when 1 < hi ∧ lo < hi - 1 ∧ hi ≤ 16 -> (
    let last  := hi - 1;
    let saved := buf[lo];
    buf[lo] := buf[last];
    buf[last] := saved;
    reverse buf (lo + 1) (hi - 1)
  )
  | _ _ _ -> ()

let show : bytes -> u32 -> () / log, alloc, fail oom :=
  | data n when n ≤ slice.len data -> (
    let result := data[0..n];
    match str.from_utf8 result with
      | ok line -> println "${line}"
      | err _   -> println (hex.encode hex.upper result)
  )
  | _ _ -> println "invalid length"

```

:::play ex-buffer
Playground で開く
:::

## 実行する {#section-1}

`main` の文字列が `"straw\n"` なら，出力は `warts` と改行です．中央の `r` は動きません．入力が空なら改行だけが出ます．

## 両端から内側へ進む {#section-2}

`fill` が返す 5 は，最後のバイトの一つ先を指す `hi` の初期値です．`lo` の値を取っておいてから，そこに `hi - 1` の値を書き込みます．次の呼び出しでは交換済みの両端を除きます．残りが 2 バイト未満になれば，`show` が同じバッファの先頭から `n` バイトを順に読みます．

このプログラムが並べ替えるのはバイトです．`"é"` を試しましょう．UTF-8 の 2 バイト `C3 A9` が `A9 C3` になり，UTF-8 の文字列として読めなくなります．その場合はバイト列を十六進数で `A9C3` と表示します．

## バッファをいっぱいにする {#section-3}

文字列を `"abcdefghijklmnopq"` に変えましょう．先頭に出るのは `q` と `p` のどちらでしょうか．

:::answer 答えを確認する
出力は `ponmlkjihgfedcba` と改行です．添字 15 に入るのは `p` です．添字が 16 になると容量の上限に達するため，`fill` は `q` を読む前に終了します．
:::

`"0123456789abcdeé"` も試しましょう．最初の 15 バイトを入れると，`é` に使えるのは残り 1 バイトです．`C3` だけが収まるので，逆順にした先頭の 2 バイトは `C3 65` です．出力は `C3656463626139383736353433323130` になります．

## 参照資料 {#section-4}

:::sources
[Lyren · Indexing](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md#indexing)
:::
