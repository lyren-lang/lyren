# A JavaScript engine

Run a small JavaScript program inside a full Lyren program. Start with a bill
that doubles the daily charge on days three and four. The interpreter turns
the program into rows of statements and then steps through them.

:::hint Which rate will the last line print?
Find the two declarations of `rate`. Draw a box around the braces that enclose
the second one. Where is the final call to `console.log`?
:::

For a version with a JIT, compare its generated WebAssembly with the interpreter.
[Open the project](https://github.com/lyren-lang/lyren/tree/main/lyren/examples/js)

```lyren
let env.core.(
  array.(slice, vec),
  bool.(bool, false, true),
  effect.(attempt, diverge, fail, log, state),
  failure.(oom),
  mem.(alloc, arena, mut, ref),
  num.(u32),
  option.(none, option, some),
  result.(err, ok),
  text.(bytes, str, string),
)

let env.std.(io.(println), text)

let input := """
  let rate = 3;
  let total = 0;
  let day = 1;
  while (day < 5) {
    let cost = 2 + day * rate;
    if (day < 3) {
      total = total + cost;
    } else {
      let rate = 2;
      total = total + cost * rate;
    }
    console.log(total);
    day = day + 1;
  }
  console.log(rate);
  """

let term := (
  | number u32
  | variable string
  | binary u32
)

let action := (
  | declare string
  | assign string
  | print
  | block
  | branch
  | otherwise
  | loop
  | close u32
)

// Only a loop closes with a backward jump.
let row := (act : action, first : u32, stop : u32, after : u32)

let plan := (
  start : u32,
  at : u32,
  kind : u32,
  count : u32,
  rows : vec row,
  terms : vec term,
  opens : vec u32,
  ops : vec u32,
)

let main :=
  | () -> match with (attempt string) (interpret ()) with
    | err message -> println message
    | ok _ -> ()

let interpret : () -> () / state, alloc, fail oom, fail string, diverge, log :=
  | () -> (
    validate (str.bytes input) 0;
    let room := arena 4294967295;
    let source := plan (
      start := 0, at := 0, kind := 0, count := 0,
      rows := vec.empty_in room (),
      terms := vec.empty_in room (),
      opens := vec.empty_in room (),
      ops := vec.empty_in room (),
    );
    let s := mut source;
    advance s;
    sequence s;
    let initial := vm (
      locals := vec.empty_in room (),
      values := vec.empty_in room (),
      steps := 512, lines := 100,
    );
    let m := mut initial;
    reserve s m 0;
    run s m 0
  )

let validate : bytes -> u32 -> () / fail string :=
  | data i when i < slice.len data -> (
    match data[i] with
      | 0 -> fail "NUL in input"
      | _ when i = 2048 -> fail "Input too long"
      | _ -> validate data (i + 1)
  )
  | _ _ -> ()

let advance : mut plan -> () / state, fail string :=
  | s -> (
    let (start, end, tag) := token s.at;
    s.start := start;
    s.at := end;
    s.kind := tag;
    match tag with
      | 0 -> ()
      | _ when s.count = 192 -> fail "Too many tokens"
      | _ -> (s.count := s.count + 1; ())
  )

let token : u32 -> (u32, u32, u32) :=
  | at -> (
    let data := str.bytes input;
    let i := skip data at;
    match slice.get i data with
      | none -> (i, i, 0)
      | some b -> match u32 b with
        | c when digit c -> (i, scan data (i + 1) false, 256)
        | c when letter c -> (
          let end := scan data (i + 1) true;
          (i, end, keyword (part i end))
        )
        | c -> (i, i + 1, c)
  )

let skip : bytes -> u32 -> u32 :=
  | data i when i < slice.len data -> (
    match data[i] with
      | 32 -> skip data (i + 1)
      | 9 -> skip data (i + 1)
      | 10 -> skip data (i + 1)
      | 13 -> skip data (i + 1)
      | _ -> i
  )
  | _ i -> i

let digit : u32 -> bool :=
  | c -> 48 ≤ c ∧ c ≤ 57

let scan : bytes -> u32 -> bool -> u32 :=
  | data i word when i < slice.len data -> (
    let c := u32 data[i];
    match digit c ∨ (word ∧ letter c) with
      | true -> scan data (i + 1) word
      | false -> i
  )
  | _ i _ -> i

let letter : u32 -> bool :=
  | 95 -> true
  | c -> (65 ≤ c ∧ c ≤ 90) ∨ (97 ≤ c ∧ c ≤ 122)

let part : u32 -> u32 -> str :=
  | start end -> match str.slice start end input with
    | ok value -> value
    | err _ -> ""

let keyword : str -> u32 :=
  | "let" -> 258
  | "if" -> 259
  | "else" -> 260
  | "while" -> 261
  | "console" -> 262
  | _ -> 257

let sequence : mut plan -> () / state, alloc, fail oom, fail string, diverge :=
  | s -> match s.kind with
    | 0 when vec.len s.opens = 0 -> ()
    | 0 -> fail (syntax s)
    | 125 -> (finish s; sequence s)
    | _ -> (
      let first := vec.len s.terms;
      let act := statement s;
      add_row s act first;
      sequence s
    )

let finish : mut plan -> () / state, alloc, fail oom, fail string :=
  | s -> match vec.pop s.opens with
    | none -> fail (syntax s)
    | some i when i < vec.len s.rows -> (
      let next := vec.len s.rows + 1;
      let (target, arm) := match ref s.rows[i].act with
        | loop -> (i, false)
        | branch -> (next, true)
        | _ -> (next, false);
      s.rows[i].after := next;
      advance s;
      let first := vec.len s.terms;
      add_row s (close target) first;
      match (arm, s.kind) with
        | (true, 260) -> (
          advance s;
          expect s 123;
          push (vec.len s.rows) s.opens;
          add_row s otherwise first
        )
        | _ -> ()
    )
    | _ -> fail (syntax s)

let add_row : mut plan -> action -> u32 -> () / state, alloc, fail oom :=
  | s act first -> (
    let stop := vec.len s.terms;
    let after := vec.len s.rows + 1;
    push (row (act := act, first := first, stop := stop, after := after)) s.rows
  )

let push : a -> mut (vec a) -> () / state, alloc, fail oom :=
  | r out -> match vec.push r out with
    | ok _ -> ()
    | err _ -> fail (oom ())

let statement : mut plan -> action / state, alloc, fail oom, fail string, diverge :=
  | s -> match s.kind with
    | 123 -> (advance s; push (vec.len s.rows) s.opens; block)
    | 257 -> binding s false
    | 258 -> (advance s; binding s true)
    | 259 -> (condition s; branch)
    | 261 -> (condition s; loop)
    | 262 -> (
      advance s;
      expect s 46;
      match spelling s with
        | "log" -> advance s
        | _ -> fail (syntax s);
      expect s 40;
      parse s true;
      expect s 41;
      expect s 59;
      print
    )
    | _ -> fail (syntax s)

let binding :
  mut plan -> bool -> action / state, alloc, fail oom, fail string, diverge :=
  | s fresh -> (
    let name := identifier s;
    expect s 61;
    parse s true;
    expect s 59;
    match fresh with
      | true -> declare name
      | false -> assign name
  )

let condition : mut plan -> () / state, alloc, fail oom, fail string, diverge :=
  | s -> (
    advance s;
    expect s 40;
    parse s true;
    expect s 41;
    expect s 123;
    push (vec.len s.rows) s.opens
  )

let parse : mut plan -> bool -> () / state, alloc, fail oom, fail string, diverge :=
  | s need -> match (need, s.kind) with
    | (true, 40) -> (push 40 s.ops; advance s; parse s true)
    | (true, 256) -> (
      let n := integer (str.bytes (spelling s)) 0 0;
      push (number n) s.terms;
      advance s;
      parse s false
    )
    | (true, 257) -> (
      let name := identifier s;
      push (variable name) s.terms;
      parse s false
    )
    | (true, _) -> fail (syntax s)
    | (false, op) when 0 < rank op -> (
      drain s (rank op);
      push op s.ops;
      advance s;
      parse s true
    )
    | _ -> (
      drain s 1;
      match vec.pop s.ops with
        | none -> ()
        | some _ -> (expect s 41; parse s false)
    )

let expect : mut plan -> u32 -> () / state, fail string, alloc, fail oom :=
  | s tag -> match s.kind with
    | t when t = tag -> advance s
    | _ -> fail (syntax s)

let syntax : ref plan -> string / alloc, fail oom :=
  | s -> "Syntax error at byte ${s.start}"

let spelling : ref plan -> str :=
  | s -> part s.start s.at

let identifier : mut plan -> string / state, fail string, alloc, fail oom :=
  | s -> (
    let name := "${spelling s}";
    expect s 257;
    name
  )

let rank : u32 -> u32 :=
  | 60 -> 1
  | 43 -> 2
  | 45 -> 2
  | 42 -> 3
  | _ -> 0

let integer : bytes -> u32 -> u32 -> u32 :=
  | data i n when i < slice.len data -> integer data (i + 1) (10 * n + u32 data[i] - 48)
  | _ _ n -> n

let drain : mut plan -> u32 -> () / state, alloc, fail oom, diverge :=
  | s limit -> match vec.pop s.ops with
    | none -> ()
    | some op when rank op < limit -> push op s.ops
    | some op -> (push (binary op) s.terms; drain s limit)

let cell := (key : string, value : option u32)

let vm := (locals : vec cell, values : vec u32, steps : u32, lines : u32)

// Reserve all names in this scope before its first statement runs.
let reserve :
  ref plan -> mut vm -> u32 -> () / state, alloc, fail oom, diverge :=
  | s m i when i < vec.len s.rows -> (
    let after := s.rows[i].after;
    match ref s.rows[i].act with
      | close _ -> ()
      | declare name -> (
        let key := "${string.view name}";
        push (cell (key := key, value := none)) m.locals;
        reserve s m after
      )
      | _ -> reserve s m after
  )
  | _ _ _ -> ()

let run :
  ref plan -> mut vm -> u32 ->
    () / state, log, alloc, fail oom, fail string, diverge :=
  | s m i when i < vec.len s.rows -> (
    let next := execute s m i s.rows[i];
    run s m next
  )
  | _ _ _ -> ()

let execute :
  ref plan -> mut vm -> u32 -> ref row ->
    u32 / state, log, alloc, fail oom, fail string, diverge :=
  | s m i r -> match ref r.act with
    | close target -> (leave m; resume s (u32 target))
    | otherwise -> enter s m (i + 1)
    | act -> (
      step m;
      match act with
        | declare name -> bind s m r (string.view name) true
        | assign name -> bind s m r (string.view name) false
        | print -> (
          let value := compute s m r r.first 0;
          emit m value;
          r.after
        )
        | block -> enter s m (i + 1)
        | _ -> match compute s m r r.first 0 with
          | 0 -> r.after
          | _ -> enter s m (i + 1)
    )

let step : mut vm -> () / state, fail string :=
  | m -> match m.steps with
    | 0 -> fail "Step limit"
    | _ -> (m.steps := m.steps - 1; ())

let enter :
  ref plan -> mut vm -> u32 -> u32 / state, alloc, fail oom, diverge :=
  | s m i -> (
    push (cell (key := "", value := none)) m.locals;
    reserve s m i;
    i
  )

// Empty keys mark block boundaries.
let leave : mut vm -> () / state, diverge :=
  | m -> match vec.pop m.locals with
    | none -> ()
    | some local -> match string.view local.key with
      | "" -> ()
      | _ -> leave m

let resume : ref plan -> u32 -> u32 :=
  | s i when i < vec.len s.rows -> (
    match ref s.rows[i].act with
      | otherwise -> s.rows[i].after
      | _ -> i
  )
  | _ i -> i

let bind :
  ref plan -> mut vm -> ref row -> str -> bool ->
    u32 / state, alloc, fail oom, fail string, diverge :=
  | s m r name fresh -> (
    let (i, old) := lookup m name (vec.len m.locals);
    match (fresh, old) with
      | (true, some _) -> fail "Duplicate declaration"
      | (false, none) -> fail "Uninitialized name"
      | _ -> ();
    let value := compute s m r r.first 0;
    match i with
      | n when n < vec.len m.locals -> (m.locals[n].value := some value; ())
      | _ -> fail "Unknown name";
    r.after
  )

let lookup : ref vm -> str -> u32 -> (u32, option u32) / fail string :=
  | m name n when 0 < n ∧ n ≤ vec.len m.locals -> (
    match text.equal (string.view m.locals[n - 1].key) name with
      | true -> (n - 1, m.locals[n - 1].value)
      | false -> lookup m name (n - 1)
  )
  | _ _ _ -> fail "Unknown name"

let emit : mut vm -> u32 -> () / state, log, fail string, alloc, fail oom :=
  | m value -> match m.lines with
    | 0 -> fail "Output limit"
    | _ -> (
      m.lines := m.lines - 1;
      println "${value}"
    )

let compute :
  ref plan -> mut vm -> ref row -> u32 -> u32 ->
    u32 / state, alloc, fail oom, fail string, diverge :=
  | s m r i top when i < r.stop ∧ i < vec.len s.terms -> (
    match ref s.terms[i] with
      | binary _ -> ()
      | _ when r.first < i -> push top m.values
      | _ -> ();
    let value := match ref s.terms[i] with
      | binary op -> apply (u32 op) (take m) top
      | number n -> u32 n
      | variable name -> read m (string.view name);
    compute s m r (i + 1) value
  )
  | _ _ r i top when i = r.stop -> top
  | _ _ _ _ _ -> fail "Missing operand"

let read : ref vm -> str -> u32 / fail string :=
  | m key -> match lookup m key (vec.len m.locals) with
    | (_, none) -> fail "Uninitialized name"
    | (_, some n) -> n

let take : mut vm -> u32 / state, fail string :=
  | m -> match vec.pop m.values with
    | none -> fail "Missing operand"
    | some n -> n

let apply : u32 -> u32 -> u32 -> u32 :=
  | 43 a b -> a + b
  | 45 a b -> a - b
  | 42 a b -> a * b
  | _ a b when a < b -> 1
  | _ _ _ -> 0

```

:::play ex-js
Open in Playground
:::

## Run it {#run}

Edit the multiline string `input` above to try another program. Running the default bill prints:

```text
5
13
35
63
3
```

The first four lines are daily running totals and the last is the outer `rate`. On day three, `cost` is already `2 + 3 * 3 = 11` before entering `else`, where the local `rate = 2` doubles it (`13 + 22 = 35`).

## Read one token at a time {#tokens}

`advance` skips spaces, tabs, and line breaks, reads runs of digits as decimal integers, and reads identifiers starting with an ASCII letter or `_` followed by letters, `_`, or digits. `keyword` checks the whole name (`let` starts a declaration; `letter` is an identifier). The lexer keeps one token ready (e.g., `day < 5` yields identifier, byte 60 for `<`, integer), and the parser calls `spelling` for the slice `start..at` before advancing.

## Turn expressions into postfix terms {#grammar}

Quoted braces belong to the input; `*` means zero or more repetitions, `?` means optional:

```text
program   = statement*
block     = "{" statement* "}"
statement = "let" name "=" expr ";" | name "=" expr ";"
          | "console" "." "log" "(" expr ")" ";"
          | "if" "(" expr ")" block ("else" block)?
          | "while" "(" expr ")" block | block
expr      = sum ("<" sum)*
sum       = product (("+" | "-") product)*
product   = atom ("*" atom)*
atom      = integer | name | "(" expr ")"
```

For `2 + day * rate`, operands go straight to `terms` while operators wait on `ops`; `*` outranks `+`, so `;` drains `ops` in reverse to emit `2 day rate * +`. `compute` holds the current operand in `top` and pushes earlier tops onto `values`: before `*`, `values` is `[2, day]` and `top` is `rate`; `*` pops `day` as left operand, then `+` pops `2`, leaving the sum in `top` with an empty stack.

Each incoming operator drains operators of equal or higher precedence first, making subtraction left-associative (`console.log(20 - 5 - 2);` prints `13`), while `(` holds earlier operators until `)`. Both `if` arms parse before execution: `if (0) { console.log(2 + ); }` reports a 0-based byte-offset syntax error even in a skipped arm.

## Follow a binding {#scope}

`reserve` pre-allocates a `none` cell for every `let` in the current block, skipping nested blocks via `after`. `enter` pushes a marker and reserves cells; `lookup` searches backwards (so `total` hits the outer cell); `leave` pops through the marker, hiding inner `rate`. Executing `let` stores `some value`, so `let x = 7; { console.log(x); let x = 9; }` fails with `Uninitialized name` because the inner cell already shadows the outer one.

A loop closes by jumping back to its test (reading the updated `day`); other blocks continue to the next row, with `resume` skipping any trailing `else`. A false condition jumps past the closing brace directly to `else` when present.

## Change the bill {#experiment}

In `input`, change only `let rate = 2;` to `rate = 2;`. Predict the first changed line and the final `rate`.

:::answer Check your answer
The fourth line becomes `55` and the last `2`. Day three still adds 22 (its `cost` was computed before the assignment), while the assignment updates the outer `rate`, so day four computes `2 + 4 * 2 = 10` and adds 20 to 35.
:::

## Know the limits {#limits}

Numbers are unsigned 32-bit integers wrapping modulo 2^32; `<` yields `1` or `0` (only `0` is false). Reserved words are `let`, `if`, `else`, `while`, and `console`; only built-in one-argument `console.log` is callable (no strings, objects, functions, comments, or automatic semicolons). Unknown names fail, duplicate declarations fail when the second executes, and hard caps apply: 2048 input bytes, 192 tokens, 512 statement steps (each loop test costs one step, even with an empty body), and 100 output lines.

## Sources {#sources}

:::sources
[Lyren · Arithmetic](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/14-data.md#arithmetic)
:::
