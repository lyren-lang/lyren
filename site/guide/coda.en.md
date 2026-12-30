# Coda IR

Follow a loop that adds the numbers from 5 down to 1. Each time the loop starts another round, a jump tells us which number to add next and how much we have so far.

## Read a module from the outside in {#module}

Coda is an intermediate representation (IR) that a compiler can hand to a verifier, an interpreter or a code generator. You can also write a module by hand. Here is [sum.coda](https://github.com/lyren-lang/lyren/blob/main/coda/examples/sum.coda) in [Wire v2 text](https://github.com/lyren-lang/lyren/blob/main/coda/.x/spec/wire-v2-text.md).

```text
coda 2 {
  export @sum
  @sum(%0: i32) → i32 {
  ^0:
    → ^1(%0, 0:i32)
  ^1(%1: i32, %2: i32):
    ? %1 { 0 ↦ ^2, _ ↦ ^3 }
  ^2:
    ← %2
  ^3:
    %3 := %2 + %1
    %4 := %1 + -1:i32
    → ^1(%4, %3)
  }
}
```

Start with `export @sum`. A caller can ask for the function `sum`. Its signature takes one 32-bit word, `%0`, and promises one 32-bit word in return. Execution starts at block `^0`. In this example each block ends with a jump, a branch or a return.

## Number the values {#values}

The prefixes tell you what the numbers mean. A caret names a block and a percent sign names a value. Parameters and instruction results share one sequence of value numbers across the function. A typed literal such as `0:i32` takes no number of its own.

Read `→ ^1(%0, 0:i32)` as a jump to block `^1` with two arguments. The block binds them in order to `%1`, the remaining number, and `%2`, the running total. For input 5 they start at 5 and 0.

The branch `? %1 { 0 ↦ ^2, _ ↦ ^3 }` tests the remaining number. Zero selects `^2`. The underscore selects `^3` for every other value.

## Follow the edge back {#loop}

With 5 remaining, we enter `^3`. The first addition puts 0 + 5 in `%3`. The second adds `-1:i32` to 5, giving 4 in `%4`. The jump `→ ^1(%4, %3)` passes the new count first and the new total second.

Write down the pair `(%1, %2)` each time you enter `^1`.

```text
(5, 0) -> (4, 5) -> (3, 9) -> (2, 12) -> (1, 14) -> (0, 15)
```

The final branch takes us to `^2`, where `← %2` returns 15. Every path from the entry to `^2` passes through `^1`. We say that `^1` dominates `^2`. That is why the total from the latest visit to `^1` is visible here.

## Verify and run the loop {#run}

Follow [Try it](https://github.com/lyren-lang/lyren/blob/main/coda/README.md#try-it) to build `coda_asm`, `verify` and `evaluate` on Linux x86-64 or Apple silicon. Keep the same Bash session at the repository root with `P` set to the directory of those tools.

The assembler checks the text and writes a binary Wire v2 module (`.cw`). If assembly fails, read the diagnostic in the redirected file and fix the text before continuing.

```text
D=$(mktemp -d .work/coda.XXXXXXXX)
"$P/coda_asm" < coda/examples/sum.coda > "$D/sum.cw"
"$P/verify" < "$D/sum.cw"
{ echo '23 sum 5'; cat "$D/sum.cw"; } | "$P/evaluate"
{ echo '22 sum 5'; cat "$D/sum.cw"; } | "$P/evaluate"
```

The verifier succeeds silently. The interpreter reads one line giving the fuel allowance, export name and argument, followed by the binary module. The first run prints `return 15`. The second prints `inconclusive fuel`.

Count one [unit of fuel](https://github.com/lyren-lang/lyren/blob/main/coda/.x/spec/semantics.md#fuel) for each instruction and each block ending. The entry jump costs one. Each of five rounds costs four for the branch, two additions and the jump back. The literals are operands, so they cost no extra fuel. The last branch and return bring the cost to `1 + 5 × 4 + 2 = 23`. At 22 the total is already 15, but the interpreter cannot take the return step.

## Diagnose a missing value {#visibility}

See what happens if you return the last addition directly. Try input zero, then change the return in the text on its way to the assembler. Run these commands in the [same session](#run).

```text
{ echo '3 sum 0'; cat "$D/sum.cw"; } | "$P/evaluate"
sed 's/← %2/← %3/' coda/examples/sum.coda | "$P/coda_asm"
```

The original gives `return 0`. The path `^0 → ^1 → ^2` skips `^3`, so there is no `%3` to return. Even if you listed the two blocks in the opposite order, the path would still skip the addition. Passing the total through `^1` supplies a value on every path.

For the edited text the [assembler](https://github.com/lyren-lang/lyren/blob/main/coda/graph/asm.md#answers) stops at the first problem. It prints `T8@147` and exits with status 1. At byte offset 147 in this file, counting from zero, the return refers to `%3` before its definition.

## Exercise — swap two inputs {#swap}

In [moves.coda](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/modules/moves.coda), `@swap` enters `^1` with a count and the pair 1 and 2. The block receives the pair in `%2` and `%3`. The decremented count is `%4`. Read the jump back and predict the pair after one round and after two.

```text
→ ^1(%4, %3, %2)
```

Use the tools and directory from [the loop example](#run) to check both predictions.

```text
M=tests/compiler/coda/graph/modules/moves.coda
"$P/coda_asm" < "$M" > "$D/moves.cw"
"$P/verify" < "$D/moves.cw"
{ echo '100 swap 1'; cat "$D/moves.cw"; } | "$P/evaluate"
{ echo '100 swap 2'; cat "$D/moves.cw"; } | "$P/evaluate"
```

## Solution — read both values first {#solution}

The [execution rules](https://github.com/lyren-lang/lyren/blob/main/coda/.x/spec/semantics.md#execution) take all the arguments of an edge before binding any destination input. The first jump back takes the old 2 and the old 1. The second reverses them again. The [interpreter cases](https://github.com/lyren-lang/lyren/blob/main/tests/compiler/coda/graph/runs.txt) expect `return 2 1` and `return 1 2`.

If you get two copies of 2 on paper, you overwrote `%2` before reading it. A compiler moving these values between registers has to avoid the same mistake. In [Coda optimization](/learn/coda-passes/), follow a rewrite that changes which edge carries an argument.
