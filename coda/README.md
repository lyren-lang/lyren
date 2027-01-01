# Coda

<p align="center">
  <img src="assets/readme.webp" width="960"
       alt="Coda — Where computation resolves. Blue strings narrow to one bright point and open again in gold.">
</p>

<p align="center">
  <a href="https://lyren.cc/learn/coda/">Guide</a> ·
  <a href="#try-it">Try it</a> ·
  <a href="graph/README.md">Wire v2</a> ·
  <a href="targets/README.md">Targets</a> ·
  <a href=".x/spec/README.md">Specification</a> ·
  <a href="optimizations.md">Optimization plan</a> ·
  <a href="../README.md">Lyren</a>
</p>

**Coda is the intermediate representation behind Lyren.** A program is a graph of
blocks over words and bytes. Check it, run it, optimize it, and turn it into
WebAssembly or a native program for one of seven processors. Pure functions
on 32-bit values can also become a [Vulkan compute shader](spirv/README.md).
The tools are written in Lyren and need no LLVM.

For a first module, write [Wire v2 text](.x/spec/wire-v2-text.md) (`.coda`).
The [assembler](graph/asm.md) checks it and writes the
[canonical binary](.x/spec/wire-v2-binary.md) (`.cw`). Pass those bytes between
programs or save them for later. Inside a process, work on the graph directly.
Use the [disassembler](graph/dis.md) to inspect a module or make a test case.

> **Pre-alpha.** See [Wire v2 in the graph](graph/wire.md) for the profiles the
> tools support.

## A first look

`area` calls `twice` on 3, adds zero to its own input and multiplies the two
results. `@` names a function, `^` a block and `%` a value. Each function
here takes one input, `%0`. The arrow `←` returns a value.

Run the examples in one Bash session at the root of a
[trusted checkout](../.x/setup.md). After `./x boot --jobs 2`, make a private
directory under `.work` and write the module there.

```bash
D=$(mktemp -d .work/coda.XXXXXXXX)
cat > "$D/area.coda" <<'CODA'
coda 2 {
  export @area
  @twice(%0: i32) → i32 {
  ^0:
    %1 := %0 + %0
    ← %1
  }
  @area(%0: i32) → i32 {
  ^0:
    %1 := @twice(3:i32)
    %2 := %0 + 0:i32
    %3 := %2 × %1
    ← %3
  }
}
CODA
```

[Try it](#try-it) to see why the optimizer can replace the entire body of
`area` with one multiplication and a return.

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
| [Start data](graph/data.md) | The interpreter, WebAssembly and all programs, also those for a board |
| [Imports](graph/imports.md), such as [functions of C](system/README.md#functions-of-c) | WebAssembly, Linux, macOS and Windows, each with its own kinds |
| [Threads](graph/threads.md) | The interpreter, which also finds races, and programs for macOS and for Linux on x86-64 |

The [targets](targets/README.md) are Linux on x86-64, aarch64, riscv64, loongarch64, ppc64le
and s390x, macOS on aarch64, Windows on x86-64, and a board with a Cortex-M3. Lyren builds its own tools on
x86-64 Linux and aarch64 macOS, and [packs them](../.x/setup.md#on-linux-aarch64) for aarch64 Linux.
The others run programs so far.

### Owned memory

The [F2 tools](ownership/README.md) check who owns each byte, before a program runs. They
refuse a use after `free`, a read of bytes that nobody wrote and a leak. What
they accept they can lower to flat memory. The profile is
[proposed](.x/spec/ownership.md). `verify` of the graph has [the same
rules](graph/owned.md) for both formats, and `evaluate` runs such a module. `verify`
also decides about [trees and nullable pointers](graph/roots.md) in Wire v2, and `evaluate`,
`coda_dis` and `coda_asm` have them. The tools that
change or compile a graph refuse all of these forms.

## How Lyren uses it

| Way | What comes through | State |
| --- | --- | --- |
| [From an image of C0](lift/README.md) | Every program that C0 compiles, also the tools of Lyren and `lyr` itself | The way of `./x boot` and of [`lyr build`](../lyren/generate/program.md#through-coda) on Linux. Generated programs became [2.2 to 5.8 times as fast](../.x/bench/performance.md#generated-programs-through-coda--2026-12-25) |
| [From checked Lyren](../lyren/coda/README.md), with `next_coda` | A fragment of the full language, without a stop at S0 and C0 | It grows. Its page says which storage, failures and generic functions it lowers and how the rest is designed. What it refuses takes the way above |

A program that a tool of Coda cannot take is built without it.

## Try it

Start with [the module above](#a-first-look). Build the tools once for your
host. Keep `D`, `P` and `tools` for the [graph](graph/README.md) and
[example](examples/README.md) pages.

On **Linux x86-64**, the release profile builds executables.

```bash
lyr=$(cat .work/boot-path)
tools=$(dirname "$lyr")/workspace-tools
P=.work/release/coda+graph
for tool in coda_asm coda_dis verify evaluate optimize compile convert; do
  "$lyr" build "//coda/graph:$tool" --profile release
done
```

On **macOS with Apple silicon**, build B0 images and link them with the
Command Line Tools for Xcode.

```bash
lyr=$(cat .work/boot-path)
tools=$(dirname "$lyr")/workspace-tools
P=.work/dev/coda+graph
for tool in coda_asm coda_dis verify evaluate optimize compile convert; do
  "$lyr" build "//coda/graph:$tool" --profile dev
  "$tools/darwin_arm64" < "$P/$tool.b0" > "$P/$tool.o"
  cc "$P/$tool.o" -o "$P/$tool"
done
```

On either host, assemble once. The verifier reads the bytes silently.
The interpreter takes a line with the fuel, export and input before the module.

```bash
"$P/coda_asm" < "$D/area.coda" > "$D/area.cw"
"$P/verify" < "$D/area.cw"
{ echo '100 area 7'; cat "$D/area.cw"; } | "$P/evaluate"
```

Expect `return 42`. If assembly fails, read the
[diagnostic](graph/asm.md#answers) in the redirected file, fix the text
and assemble again before continuing.

The optimizer writes another binary module. Inspect it, run it with the same
input and compile it to WebAssembly.

```bash
{ echo all; cat "$D/area.cw"; } | "$P/optimize" > "$D/short.cw"
"$P/coda_dis" < "$D/short.cw"
{ echo '100 area 7'; cat "$D/short.cw"; } | "$P/evaluate"
"$P/compile" < "$D/short.cw" > "$D/area.wasm"
```

The optimizer inlines `twice`, folds `3 + 3` to `6:i32` and drops the addition
of zero. The interpreter again prints `return 42`. Here is the complete
disassembly.

```text
coda 2 {
  export @area
  @area(%0: i32) → i32 {
  ^0:
    %1 := %0 × 6:i32
    ← %1
  }
}
```

### A native program

[This loop](../tests/compiler/coda/wire/text/names.coda) has a `main` with no
inputs or results. Each trip through `^loop` writes a byte. Check that the
names survive assembly and disassembly.

```bash
source_file=tests/compiler/coda/wire/text/names.coda
"$P/coda_asm" < "$source_file" > "$D/letters.cw"
"$P/coda_dis" < "$D/letters.cw" > "$D/letters.coda"
cmp "$source_file" "$D/letters.coda"
```

Use the [lowerer](targets/README.md#programs) from the boot. For Linux x86-64
it writes a complete program.

```bash
"$tools/x64_linux" < "$D/letters.cw" > "$D/letters"
chmod +x "$D/letters"
```

For macOS on Apple silicon it writes an object file.

```bash
"$tools/aarch64_macos" < "$D/letters.cw" > "$D/letters.o"
cc "$D/letters.o" -o "$D/letters"
```

On the matching host, run `"$D/letters"`. It prints `ABC` without a newline.

## Examples

- [Sum a sequence](graph/README.md) with block inputs, check the exact fuel
  cost and compare the bytes before and after two passes.
- [Run a polynomial](../.x/wasi/README.md) in Wasmtime from its [Wire v2 source](examples/poly.coda).
- [Read and write memory](examples/README.md#memory-bounds) at the last byte of a page.
- [Run the examples](examples/README.md) that reverse input and share work among
  threads. The [suites](../tests/compiler/coda/README.md) explain how to add a case.

## Find your way

| Part | Contents |
| --- | --- |
| [Coda graphs](graph/README.md) | Wire v2, the interpreter, the passes and the compiler to WebAssembly |
| [Execution](.x/spec/semantics.md) | What a module does, and what a pass must preserve |
| [Programs of C0](lift/README.md) | The lifter, which makes a module of a B0 image |
| [Machine code](machine/README.md) | The choice of registers with a witness, for every processor |
| [Processors](arch/README.md) | The instructions of each processor, and measurements |
| [Systems](system/README.md) | How programs start, end and ask for something |
| [Components](component/README.md) | A module as a component of the Component Model, with what its world reaches and no more |
| [SPIR-V](spirv/README.md) | Map or fuse functions over typed buffers and [grids](spirv/README.md#grids) in a Vulkan compute shader |
| [Owned memory](ownership/README.md) | The lowerer of F2, and an older verifier |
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
| [`coda/grad`](grad/README.md), a prototype | Nothing | `grad_flatten`, `grad_derive`, `grad_settle`, with the profile `native` |
| `coda/component` | `graph` | `compile_component` |
| `coda/spirv` | `graph` | `compile_spirv` |
| `coda/machine`, `coda/machine/flagless` | `graph` | |
| `coda/ownership` | `graph` | `lower`, `pair` |
| `coda/system`, with one package for each system | `graph`, `machine` | |
| `coda/arch`, with one package for each processor | `graph`, `machine`, `system` | |
| `coda/targets` | `graph`, `machine`, `system`, `arch` | One for each [target](targets/README.md), `exports` and `spots` |

`machine` and `system` import modules of the processor, and `machine` some of the system.
These have the same names in each package of `arch` and `system`, and the program in
`targets` chooses [one of them](../lyren/build/packages.md#modules). In every file
`env.package` is `coda`.

[WebAssembly specification](https://webassembly.github.io/spec/core/) · [MLIR](https://mlir.llvm.org/docs/LangRef/) · [Cranelift](https://cranelift.dev/)
