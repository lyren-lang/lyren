# Coda

<p align="center">
  <img src="assets/readme.webp" width="960"
       alt="Coda — Where computation resolves. Blue strings narrow to one bright point and open again in gold.">
</p>

<p align="center">
  <a href="https://lyren.cc/learn/coda/">Guide</a> ·
  <a href="#try-it">Try it</a> ·
  <a href="graph/README.md">Wire v1</a> ·
  <a href="targets/README.md">Targets</a> ·
  <a href=".x/spec/README.md">Specification</a> ·
  <a href="optimizations.md">Optimization plan</a> ·
  <a href="../README.md">Lyren</a>
</p>

**Coda is the intermediate representation behind Lyren.** A program is a graph of
blocks over words and bytes. Check it, run it, optimize it, and turn it into
WebAssembly or a native program for one of seven processors.

Any compiler can write a module, since the format is JSON with
[one closed schema](graph/README.md#form). The tools are written in Lyren and need no
LLVM.

> **Pre-alpha.** [Wire v1](graph/README.md) runs today. [Owned memory](#owned-memory) has
> tools of its own, and [Wire v2](.x/spec/README.md#pages) is approved. The tools
> [read and write a part of it](graph/wire.md).

## A first look

`area` doubles 3 with a call, adds nothing to its input, and multiplies the two:

```json
{"version":1,"exports":["area"],"functions":[
  {"name":"twice","results":["i32"],"blocks":[
    {"args":["i32"],"body":[["add",0,0]],"end":["return",1]}
  ]},
  {"name":"area","results":["i32"],"blocks":[
    {"args":["i32"],"body":[["const","i32",3],["call","twice",1],["const","i32",0],["add",0,3],["mul",4,2]],"end":["return",5]}
  ]}
]}
```

Operands are the numbers of earlier values, counted from the inputs on. The
optimizer puts the call in place, computes what it can and drops the rest:

```json
{"version":1,"exports":["area"],"functions":[
  {"name":"area","results":["i32"],"blocks":[
    {"args":["i32"],"body":[["const","i32",6],["mul",0,1]],"end":["return",2]}
  ]}
]}
```

Both modules give 42 for the input 7. [Try it](#try-it) has the commands.

## What you can rely on

- **Every module is checked.** The verifier names the first thing that is wrong and where.
  `G1@sum.3.0` is an operand that no earlier value gives, in function `sum`, block 3,
  instruction 0.
- **No undefined behaviour.** An access outside of the memory or a division by zero
  [traps](.x/spec/semantics.md). A pass may use a checked fact, never a promise.
- **Passes are checked again.** The verifier reads what each pass wrote and keeps the old
  function if it refuses the new one. That the new one computes the same is what the
  [suites](../tests/compiler/coda/README.md) compare, and most rules on
  words have a [proof for every width](rules/README.md).
- **Registers come with a witness.** A [second check](machine/README.md) goes over the place of
  each value before any machine code is written.
- **Runs are exact.** The interpreter counts each step, so a run that is out of fuel says
  `inconclusive fuel` and never passes for a result.

## What a module can say

| Feature | Runs in |
| --- | --- |
| [Words, calls and memory](graph/README.md#instructions) | The interpreter, WebAssembly and all targets. A board has no `i64` |
| [Floats](graph/floats.md), [references to functions](graph/references.md), [atomic forms](graph/atomics.md) | The interpreter, WebAssembly and all targets but the board |
| [Start data](graph/data.md) | The interpreter, WebAssembly and programs for Linux and macOS |
| [Imports](graph/imports.md), such as [functions of C](system/README.md#functions-of-c) | WebAssembly, Linux and macOS, each with its own kinds |
| [Threads](graph/threads.md) | The interpreter, which also finds races. No compiler has them yet |

The [targets](targets/README.md) are Linux on x86-64, aarch64, riscv64, loongarch64, ppc64le
and s390x, macOS on aarch64, and a board with a Cortex-M3. Lyren builds its own tools on
x86-64 Linux and aarch64 macOS. The others run programs so far.

### Owned memory

The [F2 tools](ownership/README.md) check who owns each byte, before a program runs. They
refuse a use after `free`, a read of bytes that nobody wrote and a leak. What
they accept they can run, or lower to Wire v1. The profile is
[proposed](.x/spec/ownership.md), and the other tools refuse its forms.

## How Lyren uses it

| Way | What comes through | State |
| --- | --- | --- |
| [From an image of C0](lift/README.md) | Every program that C0 compiles, also the tools of Lyren | The way of `./x boot` and of [`lyr build`](../lyren/generate/program.md#through-coda) on Linux. Generated programs became [2.2 to 5.8 times as fast](../.x/bench/performance.md#generated-programs-through-coda--2026-12-25) |
| [From checked Lyren](../lyren/coda/README.md), with `next_coda` | A fragment of the full language, without a stop at S0 and C0 | It grows. Its page says which storage, failures and generic functions it lowers and how the rest is designed. What it refuses takes the way above |

A program that a tool of Coda cannot take is built without it.

## Try it

From the root of the repository, [boot the toolchain](../README.md#get-started) and
build the tools. These programs are for Linux x86-64.

```sh
lyr=$(cat .work/boot-path)
for tool in verify evaluate compile optimize; do
  "$lyr" build "//coda/graph:$tool" --profile release
done
P=.work/release/coda+graph
"$P/verify" < coda/examples/area.json
{ echo '100 area 7'; cat coda/examples/area.json; } | "$P/evaluate"
{ echo all; cat coda/examples/area.json; } | "$P/optimize"
"$P/compile" < coda/examples/sum.json > "$P/sum.wasm"
```

The verifier is silent, since the module is valid. The interpreter may take 100 steps and
prints `return 42`. The optimizer prints the short module from above. `sum.wasm` exports
`sum`, which gives 15 for 5.

A lowerer writes a program that needs no linker:

```sh
"$lyr" build //coda/targets:x64_linux --profile release
.work/release/coda+targets/x64_linux < coda/examples/reverse.json > .work/reverse
chmod +x .work/reverse
printf Coda | .work/reverse
```

It prints `adoC`, and the program has 1,609 bytes.

On a Mac with Apple silicon, build a B0 image and lower it with the tools of
`./x boot`. This works for each target of Coda.

```sh
lyr=$(cat .work/boot-path)
"$lyr" build //coda/graph:evaluate --profile dev
tools=$(dirname "$(cat .work/boot-path)")/workspace-tools
P=.work/dev/coda+graph
"$tools/darwin_arm64" < "$P/evaluate.b0" > "$P/evaluate.o"
cc "$P/evaluate.o" -o "$P/evaluate"
{ echo '100 sum 5'; cat coda/examples/sum.json; } | "$P/evaluate"
```

## Examples

| Module | Contents |
| --- | --- |
| [area.json](examples/area.json) | The two functions of the first look |
| [sum.json](examples/sum.json) | A loop that adds the numbers up to its input |
| [poly.json](examples/poly.json) | x squared plus two. The [WASI checks](../.x/wasi_tests.lyr) run it in Wasmtime for every integer from -32768 through 32767 |
| [reverse.json](examples/reverse.json) | A [program](arch/aarch64/README.md#programs) that writes its input backwards, up to 65,536 bytes |
| [save.json](examples/save.json) | A function of C0 that was [measured](arch/aarch64/README.md#one-function) as machine code |

The [suites](../tests/compiler/coda/README.md) say what is tested and how to
add a case.

## Find your way

| Part | Contents |
| --- | --- |
| [Wire v1](graph/README.md) | The format, its rules, the interpreter, the passes and the compiler to WebAssembly |
| [Execution](.x/spec/semantics.md) | What a module does, and what a pass must preserve |
| [Programs of C0](lift/README.md) | The lifter, which makes a module of a B0 image |
| [Machine code](machine/README.md) | The choice of registers with a witness, for every processor |
| [Processors](arch/README.md) | The instructions of each processor, and measurements |
| [Systems](system/README.md) | How programs start, end and ask for something |
| [Components](component/README.md) | A module as a component of the Component Model, with what its world reaches and no more |
| [Owned memory](ownership/README.md) | The verifier, the interpreter and the lowerer of F2 |
| [Proofs of rules](rules/README.md) | Which rewrites have a proof, and how to check it |
| [Optimizations](optimizations.md) | What exists, what is missing and in which order it comes |
| [Specification](.x/spec/README.md#status) | Which [profiles](.x/spec/extensions.md) are settled and what is still proposed |

## Packages

Each directory is a [package](../lyren/std/build/README.md#nested-packages) with a
`.config.lyr` of its own. After a change the build makes only the tools again that contain
the changed file, and reads only the configuration that changed.

| Package | Depends on | Programs |
| --- | --- | --- |
| `coda/graph` | Nothing | `verify`, `evaluate`, `compile`, `compile_wasi`, `optimize`, `narrow`, `coda_dis`, `coda_asm` |
| `coda/lift` | `graph` | `lift` |
| `coda/component` | `graph` | `compile_component` |
| `coda/machine`, `coda/machine/flagless` | `graph` | |
| `coda/ownership` | Nothing | `verify`, `evaluate`, `lower` |
| `coda/system`, with one package for each system | `graph`, `machine` | |
| `coda/arch`, with one package for each processor | `graph`, `machine`, `system` | |
| `coda/targets` | `graph`, `machine`, `system`, `arch` | One for each [target](targets/README.md), `exports` and `spots` |

`machine` and `system` import modules of the processor, and `machine` some of the system.
These have the same names in each package of `arch` and `system`, and the program in
`targets` chooses [one of them](../lyren/build/packages.md#modules). In every file
`env.package` is `coda`.

[WebAssembly specification](https://webassembly.github.io/spec/core/) · [MLIR](https://mlir.llvm.org/docs/LangRef/) · [Cranelift](https://cranelift.dev/)
