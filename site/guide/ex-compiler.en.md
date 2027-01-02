# A compiler with a proof

Compile a small arithmetic language to a stack machine. Try to fool the checker by swapping the operands of a subtraction when both have the same value.

:::hint Can two programs agree at x = 2 and still differ?
Both `x 2 -` and `2 x -` give zero. Imagine pushing the symbols themselves onto the stack and keeping track of which one came off first.
:::

Trace an expression to stack instructions and inspect the correctness proof.
[Open the project](https://github.com/lyren-lang/lyren/tree/main/lyren/examples/compiler)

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
Open in Playground
:::

## Run it {#run}

Edit the multiline string `input` in the full Lyren program. Each of up to six nonempty lines starts with a single digit for `x`, followed by one prefix expression (leaves are digits or `x`; binary operators are `+`, `-`, and `*`), and an optional `|` with candidate machine code. Spaces, tabs, and carriage returns are ignored; each line holds at most 63 other bytes including the leading digit and separator. Exact output for the default `input`:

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

`emit` shows the compiler's code; `test` checks the code after `|` separately. Line 4 wraps unsigned subtraction modulo 2^32, and its candidate underflows with only one word on the stack; line 5 lacks its right child.

## Follow a saved operand {#stack}

On line 3 (`+ 1 * x 3`), `span` tracks open operand slots starting from 1: an operator adds 1 (fills one slot, opens two) and a leaf subtracts 1, giving counts 2, 1, 2, 1, 0. Hitting 0 early indicates trailing source; ending positive indicates an incomplete expression. Scanning backwards, `compile` pushes plans for `3` then `x`, pops `x` (left) and `3` (right) at `*`, and builds plan `(form := "*x3", value := 21, code := "x3*", peak := 2)`.

A leaf emits one push; a branch emits left child, right child, then operator (the machine pops the right operand first). With stack top on the left, `1x3*+` at `x = 7` evolves as `1 -> [1]`, `x -> [7, 1]`, `3 -> [3, 7, 1]`, `* -> [21, 1]`, `+ -> [22]`. Multiplication preserves the saved `1`, so a proof assuming an empty initial stack cannot cover this step.

## Run the instructions as a postfix expression {#postfix}

Open [Postfix expressions](/playground/?example=full/postfix) and set `input` to `"1 7 3 * +\n10 2-\n7 2/"` (`x` substituted by `7`): the lines print `22`, `8` (operator ends the pending number and pops the right operand from stack top), and `3` (integer division works without a final newline). Trying `"1 2 0 / 3 +\n4"` discards the saved `1` and skips the rest of the first line on division by zero, then prints `4`. Spaces separate numbers, a tenth digit rejects the line, and `u32` arithmetic wraps `0 1 -` to `4294967295`.

## Prove the compiler correct {#proof}

Fix any word `x`. Let `V(e)` evaluate finite tree `e` modulo 2^32, `C(e)` denote its default-mode instruction sequence, `++` concatenation, and `v :: S` pushing `v` onto stack `S` (popping an empty stack fails). A leaf emits one byte; scanning a prefix branch backwards visits the right subtree then the left, leaving `C(l)` above `C(r)` by induction, which the operator combines into `C(l) ++ C(r) ++ [op]` (one byte per node, matching prefix length).

**Claim.** For every tree `e` and initial stack `S`, running `C(e)` succeeds, leaves `V(e) :: S`, and peaks at `length(S) + H(e)`, where `H(leaf) = 1` and `H(op(l,r)) = max(H(l), 1 + H(r))`.

**Proof.** For a leaf, one push adds 1 to depth without underflow or touching `S`. For `op(l,r)`, assume both claims for `l` and `r` on every stack: `C(l)` yields `V(l) :: S` (peak `H(l)` above `S`), then `C(r)` on that stack yields `V(r) :: V(l) :: S` (peak `1 + H(r)` above `S`), and `op` pops both to leave `(V(l) op V(r)) :: S = V(e) :: S` while reducing depth by 1. Structural induction completes the proof; setting `S = []` yields a single result.

## Check a translation {#check}

`replay` reconstructs prefix-string trees on an empty stack (push creates a leaf; operator pops right then left), rejecting unknown opcodes, underflow, or final depth != 1. In default mode, `compare` requires exact equality with the source; fixed arities make prefix spelling unambiguous. After every valid prefix, concatenating `C(t)` for stack trees **bottom to top** equals that prefix (push appends one byte; operator replaces `C(l) ++ C(r)` with `C(op(l,r))`). By induction on prefix length, a single matching tree certifies that the stream equals `C(e)` for every `x`.

Symbolic and numeric execution share identical depth transitions. Only accepted code reaches `execute`, which checks depth against `replay`'s peak before every push and verifies the final result against the plan for the given `x`. These inductions are mathematical proofs; the full Lyren program validates individual translations at runtime, and no proof kernel has verified the parser, checker, or native implementation.

## Try a different tree {#try}

Run `7 + 1 * x 3 | x 3 * 1 +`. Predict its value, peak, and whether the checker accepts it.

:::answer Check your answer
It would compute 22 with a peak of two words, finishing the multiplication before pushing `1`. The checker reports `test reject different tree` because the addition's children swapped; admitting this optimization requires a commutativity rule.
:::

## Schedule the deeper subtree first {#schedule}

Lines 3 and 6 both compute `1 + (x * 3)` at `x = 7`. Adding `!` after the digit minimizes peak depth: instead of holding `1` across `x * 3` (peak 3), the compiler emits `x3*1+` (peak 2, still 5 instructions).

With child peaks `p` and `q`, left-first costs `max(p, 1 + q)` and right-first costs `max(q, 1 + p)`. Equal peaks cost one extra word either way; otherwise evaluating the deeper child first saves a word when the operator commutes (`+`, `*`). Ties and `-` keep source order. Bottom-up induction shows this is optimal among single-evaluation plans that finish one child before starting the other (both formulas are monotone, and all permitted orders are compared; reassociation and recomputation are outside this space).

## Check a rewrite independently {#commute}

To verify swaps without trusting `schedule`, `!` mode gives both source and replay a canonical prefix spelling: `branch` sorts child spellings by bytes for `+` and `*`, keeping left-first order for `-` (both `1x3*+` and `x3*1+` yield `+*3x1`). `compare` checks full strings, ignoring scheduler costs. By tree induction, leaves and operators match with swaps restricted to `+` and `*` (commutative modulo 2^32), preserving value for every `x`; reassociation still fails.

Compiler output also checks predicted vs measured peak, whereas a candidate after `|` passes with its measured peak even if higher. Try `7 ! + 1 * x 3 | 1 x 3 * +` (passes, peak 3 vs compiler's 2), `2 ! - x 2 | 2 x -` (still fails despite both yielding 0), and `9 ! + 1 + 2 + 3 x | 1 2 + 3 x + +` (value 15, rejected because swaps cannot turn a chain into a balanced tree).

## Check the theorem in Lyren {#kernel}

Open the [dependent model](https://github.com/lyren-lang/lyren/blob/main/tests/dependent/stack_compiler.lyr) and check it with `lyr check --dependent tests/dependent/stack_compiler.lyr`. In `run_compiled`, compiling `e` with no trailing instructions from any stack `s` succeeds with one new value above `s`, quantified over value type and leaf/operator interpretations (subtraction need not commute).

To prove the branch case, `correct` generalizes to a continuation `k` (even when `k` underflows): executing `compile e k` equals pushing `e`'s value then running `k`, with `compile (branch (op, l, r)) k = compile l (compile r (apply_op (op, k)))`. In `for_branch`, instantiating the left hypothesis with `r`, `op`, and `k` and the right hypothesis with the left result pushed meets at one state; `chain` composes them and the two pops apply `op` in order.

The [negative case](https://github.com/lyren-lang/lyren/blob/main/tests/dependent/reject/stack_compiler.lyr) reverses operands and [the evidence suite](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/evidence/library.lyr) expects rejection at `correct`; lemma `exchange` makes the commutativity premise explicit. The model uses inductive code and stacks (linking to byte offsets and mutable storage is separate); the [executable suite](https://github.com/lyren-lang/lyren/blob/main/site/tests/compiler_project.lyr) runs 2,916 generated cases (both 3-leaf groupings, 3 operators per node, leaves in `{x, 0, 2}`, `x` in `{0, 2, 9}`, both modes) plus 30 focused checks comparing bytes, peak, and value. The kernel verifies the model theorem; the optimizer's minimality proof above is on paper.

## Sources {#sources}

:::sources
[Lyren · Arithmetic](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/14-data.md#arithmetic)
:::
