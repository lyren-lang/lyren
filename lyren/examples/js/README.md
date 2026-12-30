# A JavaScript subset with a WebAssembly JIT

Run a program from stdin. The engine interprets statements and compiles hot
expressions into WebAssembly during execution. The same process instantiates
and calls these modules using the repository's
[Lyren reference engine](../../../tests/compiler/wasm/README.md).
That runtime interprets Wasm instructions. There is no native code JIT here
and no claim of a speedup.

The starting point was the guide's [ex-js.lyr](../../../site/guide/examples/ex-js.lyr).
Try [primes.in](primes.in) for nested loops, scoped declarations and early
exits. The 25 primes through 100 sum to 1060 and the largest is 97.
[kernel.in](kernel.in) gives a small module to inspect independently.
Both files are JavaScript source data.

## Build from the repository root

Use Bash for brace expansion. The build needs the wide S0 compiler, a
compatible native B0 lowerer and private scratch space. These commands use
the prepared Apple silicon tool layout. Start with an unused
`.work/js-local` directory. Only the build needs the host tools.

First assemble the shared part of one S0 unit. The file list gives the
exact order. The text filter adds the S0 module boundaries and resolves
the runtime's package prefix. The final closed module joins [bridge.lyr](bridge.lyr)
to the existing decoder and entry runner, excluding the engine's own CLI.
The extraction depends on the declaration names in
[engine.lyr](../../../tests/compiler/wasm/engine/engine.lyr). Check those
boundaries again if that file changes.

```bash
J=lyren/examples/js
E=tests/compiler/wasm/engine
D=$PWD/.work/js-local/run
mkdir -p "$D"
printf 'let env.memory := 15\n' > "$D/core"
awk 'FNR == 1 && NR > 1 { print "let env.module := env." path }
FNR == 1 { path = FILENAME; sub(/\.lyr$/, "", path)
  sub(/^lyren\/examples\//, "", path); gsub("/", ".", path) }
{ sub(/env\.package\./, "env.tests."); print }
END { print "let env.module := env." path }' \
  "$E"/{layout,state,leb,stack,wide,memory,calls,floats,atomics,run,section}.lyr \
  "$J"/{model,lexer,parser,values,wasm,jit,interpreter,driver}.lyr >> "$D/core"
cat "$J/bridge.lyr" >> "$D/core"
sed -n '/^let decode :/,/^let decimal_digits :/{
  /^let decimal_digits :/!p
}' "$E/engine.lyr" >> "$D/core"
printf 'let env.module := env.js.bridge\n' >> "$D/core"
```

Use the [Mac workspace tools](../../build/native_darwin.md#build-a-mac-program)
on PATH. Stop at the first build failure. Finish the unit with one open
entry. Repeat this block with `P=cold`, `P=trace`, `P=dump` and `P=suite`.

```text
P=main
sdk=$(xcrun --sdk macosx --show-sdk-path)
cat "$D/core" "$J/$P.lyr" > "$D/unit"
c0_wide <"$D/unit" >"$D/$P".b0
darwin_arm64 <"$D/$P".b0 >"$D/$P".o
/usr/bin/ld -arch arm64 -platform_version macos 13.0 13.0 \
  -syslibroot "$sdk" -lSystem -o "$D/$P" "$D/$P".o
```

The `unit` file is also the input to `c0_wide` on other hosts. Lower its
B0 output with a backend that supports the 15 MiB memory header.
This standalone example does not change workspace package discovery.

## Run and compare

```bash
"$D/main" <"$J/primes.in" >"$D/primes.out"
cmp "$D/primes.out" "$J/primes.out"
"$D/main" <"$J/kernel.in" >"$D/kernel.out"
cmp "$D/kernel.out" "$J/kernel.out"
"$D/cold" <"$J/primes.in" >"$D/cold.out"
cmp "$D/cold.out" "$D/primes.out"
"$D/trace" <"$J/primes.in"
"$D/main" <"$J/fixtures/guide.in" >"$D/guide.out"
cmp "$D/guide.out" "$J/fixtures/guide.out"
"$D/suite" >"$D/suite.out"
printf 'PASS 51\n' | cmp - "$D/suite.out"
```

The trace prints the three prime results and
`modules=7 calls=887 bailouts=0`. The guide's original input, kept as
[fixtures/guide.in](fixtures/guide.in), prints 5, 13, 35, 63 and 3 on
separate lines. The [suite](suite.lyr) runs each source
twice with separate parses. It compares output bytes and failure status,
checks hand-derived examples and pins compilation, call and bailout counts.
Ten differential cases each exercise an operator over 17 input pairs.
For eight iterations with a condition and two body sites, expect
`(9 - 3) + 2 * (8 - 3) = 16` successful Wasm calls.

S0 drops the return value of main. Check the suite's exact stdout as above.
Program diagnostics also go to stdout. A syntax error prevents execution.
A runtime error preserves prior output and ends that run. The dump entry
prints only the first compiled module, or zero bytes if none compiled.
Use trace to inspect diagnostics separately.

### Inspect a compiled expression

WABT is optional. These commands use the export invocation syntax of 1.0.34.

```bash
"$D/dump" <"$J/kernel.in" >"$D/kernel.wasm"
wasm-validate "$D/kernel.wasm"
wasm2wat "$D/kernel.wasm"
wasm-interp "$D/kernel.wasm" -r run -a i32:6 -a i32:64
wasm-interp "$D/kernel.wasm" -r run -a i32:7 -a i32:64
```

The first hot site in the kernel tests `x * x + 2 * x + 1 < limit`.
The parameters are `x` and `limit` in first-use order. At 6 the square
is 49, so the export returns 1. At 7 the square is 64, so it returns 0.
The module has one function, one i64 scratch local and no imports or memory.

## Supported programs

- Use ASCII names, decimal integer literals, `true`, `false`, parentheses,
  line comments and block comments. Names may include `_` and `$`.
  The engine reserves `console` for `console.log(expression);`.
- Use initialized `let` and `const` bindings, simple assignment and standalone
  postfix `++` or `--`. Statements need semicolons. Blocks reserve names
  before running initializers. Duplicate declarations fail during parsing.
- Write braced `if` with optional braced `else`, `while`, and counted loops
  like `for (let i = 0; i < n; i++) { ... }`. All three clauses are required.
  The update can also be a simple assignment. `continue` runs the update
  and `break` exits the nearest loop.
- From tightest to loosest, use unary `!` and `-`, then `* %`, `+ -`,
  `< <= > >=`, `=== !==`, `&&`, `||`. Logical operators short-circuit and
  return the chosen operand. Strict equality distinguishes booleans and
  numbers. Arithmetic and ordering convert booleans to zero or one.
- Literals range from 0 through 2147483647 without leading zeros. Each
  arithmetic result must fit a signed 32-bit integer. Use `-2147483647 - 1`
  for the minimum. Remainder by zero is an error. Zero has a single
  representation. Floating point, division, strings, arrays, objects,
  functions, automatic semicolon insertion and host access are outside
  this example. It is not an ECMAScript validator.

## Execution path and limits

[lexer.lyr](lexer.lyr) scans one token ahead. [parser.lyr](parser.lyr)
builds the trees in [model.lyr](model.lyr) by precedence climbing.
[interpreter.lyr](interpreter.lyr) owns control flow and fresh scopes.
[values.lyr](values.lyr) checks arithmetic using signs and magnitudes.

On the fourth visit to a binary expression, [jit.lyr](jit.lyr) asks
[wasm.lyr](wasm.lyr) to lower the entire pure numeric tree. A comparison
may be its root. Each distinct name becomes one i32 parameter, up to 16.
The compiler emits signed comparisons, signed remainder, and widened i64
addition, subtraction and multiplication. It checks every narrowing by
sign-extending the low word and trapping on a mismatch. This catches
intermediate overflow even if a later subtraction would cancel it.

The bridge decodes once per compiled site. Each invocation reads the
current bindings and uses the Wasm result directly. A Boolean input, an
unavailable binding or a trap retires the site. Replaying its pure tree
recovers the normal result or diagnostic. Children can still compile
independently. An unexpected decoder or execution failure is an error.
Trace counts installed modules, successful Wasm returns and retirements
after a guard failure or trap. Cold mode allocates no VM pool.

The [driver](driver.lyr) bounds input at 8192 bytes and rejects NUL.
The scanner allows 512 tokens and names of 63 bytes. The parser limits
nonempty statement nesting to 32 levels and checks each operand within
96 tokens of the expression start. Each run has 10000 statement and loop
test steps, 16000 binding allocations, eight module slots and 4096 output
bytes with 12 bytes reserved before each log. The runtime pool uses eight
919552-byte regions. S0 also imposes its own stack, arena and fuel limits.
The engine has no interface to accept Wasm from stdin or to call host
programs. Use trusted examples or an isolated checkout as for other
bootstrap tools.
