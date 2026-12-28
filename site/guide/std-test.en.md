# Tests

This page tests a function that writes `2 apples`, shows the report for a wrong answer and lets the computer choose the inputs.

## Write a test {#write}

Save this as `plural.lyr`.

```lyren full
let env.core.(num.(u32), text.(str, string))
let env.std.testing.(expect, it, suite)

let main :=
  | () -> with suite
    with it "leaves one thing alone"
      expect (plural 1 "apple") "1 apple"
    with it "adds an s to several things"
      expect (plural 2 "apple") "2 apples"
      expect (plural 0 "apple") "0 apples"

let plural : u32 -> str -> string :=
  | 1 word -> "1 ${word}"
  | n word -> "${n} ${word}s"
```

```sh
lyr test plural.lyr
```

```text
ok leaves one thing alone
ok adds an s to several things
2 passed
```

`suite` runs the cases below it. `it` gives a case its title, and `expect` compares what the function gives with what you want. Both are texts. Write another value into a text, such as `"${n}"`.

## Read the report {#wrong}

This program has one more case.

```lyren full
let env.core.(num.(u32), text.(str, string))
let env.std.testing.(expect, it, suite)

let main :=
  | () -> with suite
    with it "leaves one thing alone"
      expect (plural 1 "apple") "1 apple"
    with it "adds an s to several things"
      expect (plural 2 "apple") "2 apples"
      expect (plural 0 "apple") "0 apples"
    with it "knows words that end in x"
      expect (plural 2 "box") "2 boxes"

let plural : u32 -> str -> string :=
  | 1 word -> "1 ${word}"
  | n word -> "${n} ${word}s"
```

```sh
lyr test boxes.lyr
```

```text
ok leaves one thing alone
ok adds an s to several things
FAIL knows words that end in x
  expected 2 boxes, found 2 boxs
2 passed, 1 failed
lyr: Test failed.
```

The report shows both texts, and the other cases still run. The command ends with the status 1, so a script or a CI job stops there.

## Test a failure {#failure}

A function with `fail` in its type can leave without an answer. `attempt` makes a [result](/learn/std-option/) of that, and the test looks at its reason.

```lyren full
let env.core.(
  arith.(div),
  effect.(attempt, fail),
  num.(u32),
  result.(err, ok),
  text.(string),
)
let env.std.testing.(expect, it, suite)

let main :=
  | () -> with suite
    with it "shares ten apples"
      expect (told 5) "2 for each"
    with it "refuses to share with nobody"
      expect (told 0) "nobody is here"

let told : u32 -> string :=
  | people -> match with (attempt string) (share 10 people) with
    | ok each    -> "${each} for each"
    | err reason -> reason

let share : u32 -> u32 -> u32 / fail string :=
  | _ 0           -> fail "nobody is here"
  | apples people -> div apples people
```

```text
ok shares ten apples
ok refuses to share with nobody
2 passed
```

## Try random inputs {#random}

`each 1000` runs a check a thousand times. `up_to` draws the numbers for it.

```lyren full
let env.core.(arith.(div), num.(u64))
let env.std.(testing.(it, missed, suite), testing.sample.(draw, each, up_to))

let main :=
  | () -> with suite
    with it "the middle of two numbers lies between them"
      each 1000 between

let between : () -> () / draw, missed :=
  | () ->
    let a := up_to greatest
    let b := a + up_to (greatest - a)
    match middle a b with
      | n when a ≤ n ∧ n ≤ b -> ()
      | n -> missed ("${n}", "one from ${a} to ${b}")

let greatest : u64 := 0xffffffffffffffff

let middle : u64 -> u64 -> u64 :=
  | a b -> div (a + b) 2
```

```sh
lyr test middle.lyr
```

```text
FAIL the middle of two numbers lies between them
  sample 1 of 1000 drew 9223372036854775808, 0
  expected one from 9223372036854775808 to 9223372036854775808, found 0
0 passed, 1 failed
lyr: Test failed.
```

The sum `a + b` can be too large for a `u64`. The report shows a small example of the mistake. With `a + div (b - a) 2` the test passes.

## Find what no test runs {#coverage}

This program tests only one of the two lines of `plural`.

```lyren full
let env.core.(num.(u32), text.(str, string))
let env.std.testing.(expect, it, suite)

let main :=
  | () -> with suite
    with it "adds an s to several things"
      expect (plural 2 "apple") "2 apples"

let plural : u32 -> str -> string :=
  | 1 word -> "1 ${word}"
  | n word -> "${n} ${word}s"
```

```sh
lyr test --coverage gaps.lyr
```

```text
ok adds an s to several things
1 passed
missed branch plural gaps.lyr:10:3
file 1 of 2 gaps.lyr
functions 1 of 1 (100%)
branches 1 of 2 (50%)
```

`missed branch` names the line and the column that no case has reached. `lyr test --mutate` goes further: it changes the program a little and tells you which changes no test notices.

## Functions for tests {#functions}

| Name | Type | What it does |
| --- | --- | --- |
| `testing.suite` | `(() -> () / (ended, e)) -> exit / log, e` | Runs the cases and prints the report |
| `testing.it` | `string -> (() -> () / (missed, note, e)) -> () / log, ended, e` | One case with its title |
| `testing.expect` | `string -> string -> () / missed` | Compares two texts |
| `sample.each` | `u32 -> (() -> () / (missed, note, draw, e)) -> () / missed, note, alloc, diverge, e` | Runs a check with so many random inputs |
| `sample.up_to` | `u64 -> u64 / draw` | A number from 0 to a limit |
| `sample.between` | `i64 -> i64 -> i64 / draw` | A number between two limits |
| `sample.flag` | `() -> bool / draw` | `true` or `false` |
| `sample.index` | `u32 -> u32 / draw` | A place in so many items |
| `sample.text` | `u32 -> string / draw, alloc, fail oom, diverge` | A text of at most so many characters |

:::sources
[env.std.testing](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/std/next/testing.md) · [env.std.testing.sample](https://github.com/ubugeeei-prod/lyren/blob/main/lyren/std/next/sample.md)
:::
