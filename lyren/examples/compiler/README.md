# A typed expression compiler

Give the compiler a value for `x`, a colon and one expression on stdin.
For example, `7: x * (2 + 3)` produces

```text
raw    peak 3   x  push u32 2  push u32 3  add  mul  halt
folded peak 2   x  push u32 5  mul  halt
result u32 35
```

The first run has 7, 2 and 3 on the stack just before addition. The second
pushes 5 directly. Both programs still fetch `x` at run time. The driver
checks both results against a direct evaluation of the original tree.

## Assemble and run

Use the repository root as the working directory. Each of the first four
files ends with an [S0 module header](../../.x/spec/s0/modules.md)
that closes its definitions. Concatenate them in this order and append
exactly one entry point. The proof is a separate dependent unit.

```text
mkdir -p .work/expr
src=lyren/examples/compiler
out=.work/expr
cat "$src/model.lyr" "$src/parser.lyr" "$src/optimizer.lyr" \
    "$src/machine.lyr" > "$out/core"
cat "$out/core" "$src/main.lyr" > "$out/app.lyr"
cat "$out/core" "$src/spec.lyr" > "$out/tests.lyr"
```

The next commands use the [wide C0](../../bootstrap/c0/core/README.md)
and the [Apple silicon lowerer](../../build/native_darwin.md) on PATH.
Both are native filters available in the workspace tools of a Mac boot.
Stop on a failed command. The lowerer produces an object for the system linker.

```text
c0_wide < "$out/app.lyr" > "$out/app.b0"
c0_wide < "$out/tests.lyr" > "$out/tests.b0"
darwin_arm64 < "$out/app.b0" > "$out/app.o"
darwin_arm64 < "$out/tests.b0" > "$out/tests.o"
sdk=$(xcrun --sdk macosx --show-sdk-path)
/usr/bin/ld -arch arm64 -platform_version macos 13.0 13.0 \
  -syslibroot "$sdk" -lSystem -o "$out/app" "$out/app.o"
/usr/bin/ld -arch arm64 -platform_version macos 13.0 13.0 \
  -syslibroot "$sdk" -lSystem -o "$out/tests" "$out/tests.o"
printf '7: x * (2 + 3)\n' | "$out/app"
printf '0: x * true\n' | "$out/app"
"$out/tests"
```

The second request prints `error at byte 5: wrong operand types`.
Source errors are ordinary output. S0 discards the result of `main`.
The [test entry](spec.lyr) prints `compiler tests passed` on success.
On failure it prints the case and traps. It checks values, inferred types,
peak depths, instruction order, reuse at two bindings, diagnostic positions
and malformed code, including both ways a binary operation can underflow.

## Source language

The driver reads through EOF with a limit of 512 bytes including whitespace.
Space, tab, CR and LF separate tokens. Offsets start at zero. The binding
and numeric literals are unsigned decimal words from 0 through 4294967295.
The parser reports the first digit that would overflow. Arithmetic wraps
modulo 2^32. Parentheses group expressions up to 64 levels deep.

Atoms are `x`, a numeric literal, `true`, `false` or a parenthesized expression.
Operators associate to the left. In descending order of precedence they are

| Operator | Both operands | Result |
| --- | --- | --- |
| `*` | u32 | u32 |
| `+`, `-` | u32 | u32 |
| `<` | u32 | bool |
| `==` | same type | bool |
| `&&` | bool | bool |
| `\|\|` | bool | bool |

Both operands are evaluated. The language has no effects or short circuiting.
For example, `1: true || x` fails at the operator because `x` is numeric.

## Follow one program

1. [parser.lyr](parser.lyr) uses precedence climbing. Each parsed part
   carries its tree, inferred type and the next unread byte. A binary node
   needs a valid [operator signature](model.lyr) before it enters the tree.
2. [optimizer.lyr](optimizer.lyr) classifies each subtree as a known value
   or a residual tree. Two known children become one literal. Otherwise
   the operator stays in place with both optimized children in source order.
3. [machine.lyr](machine.lyr) compiles a tree with a continuation. A binary
   node puts the left program before the right program and the operator.
   The machine pops right first. It checks types and stack depth and
   requires exactly one value at halt.
4. [main.lyr](main.lyr) displays the original and optimized programs.
   Peak counts live stack values. It excludes the instruction stream.

## Check the semantic proof

Build the standalone [dependent checker](../../compiler/dependent/README.md)
and put it on PATH as `dependent`, as in
[its build steps](../../compiler/dependent/README.md#build-the-standalone-checker).
From the repository root, check the proof alone, then append a claim that
folding may swap two known operands.

```text
src=lyren/examples/compiler
dependent < "$src/correctness.lyr"
cat "$src/correctness.lyr" tests/dependent/reject/swapped_fold.lyr | dependent
sed 's/known (f op v w)/known (f op w v)/' "$src/correctness.lyr" | dependent
```

The first check exits zero silently. The second must fail with E38 at the
call to `step_sound`. A table that returns its first argument distinguishes
the two orders. The [evidence suite](../../../tests/compiler/evidence/library.lyr)
checks both cases. The last command changes the folding rule itself and
must fail with E37.

[correctness.lyr](correctness.lyr) extends the continuation argument of
[stack_compiler.lyr](../../../tests/dependent/stack_compiler.lyr) with typed
values, a separate input instruction and a proof for constant folding.

* `preserves` proves that evaluating the restored result of folding gives
  the original value for every binding. The local lemma `step_sound` splits
  on what each child knows. It needs no commutativity assumption.
* `correct` proves that running compiled code on any stack with any suffix
  equals running that suffix with the tree's value pushed onto the stack.
  Both sides can underflow in the suffix.
* `optimized_run` composes the proofs at halt. The result is exactly the
  original stack with the original tree's value on top.

The proof quantifies over any total operator table shared by all three
semantics. The model uses the same constructors as the executable. It omits
type rejection, peak accounting and the final stack-size check. The proof
does not verify the parser, type rules, arithmetic implementation, translation
from the model to S0 or native code generation. The executable tests cover
concrete cases across those boundaries.
