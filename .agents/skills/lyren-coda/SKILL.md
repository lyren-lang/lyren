---
name: lyren-coda
description: Use for standalone Coda IR schema, verification, lowering, optimization, Wasm emission or Coda client interoperability.
---

# Verify Coda IR and emitted code

Start at the repository root. Follow [project instructions](../../../AGENTS.md).

Read the [format](../../../coda/graph/README.md), its
[text](../../../coda/.x/spec/wire-v2-text.md) and the
[execution rules](../../../coda/.x/spec/semantics.md). Keep Coda usable by
another frontend. Distinguish a valid module, a legal optimization, emitted
bytes and runtime behavior. Never infer a verifier result from the backend
accepting input.

After boot on Linux x86-64, see each tool answer. On a Mac, build them as the
[first page](../../../coda/README.md#try-it) shows.

```bash
lyr=$(cat .work/boot-path)
for tool in coda_asm verify evaluate compile optimize; do
  "$lyr" build "//coda/graph:$tool" --profile release
done
P=.work/release/coda+graph
"$P/coda_asm" < coda/examples/sum.coda > "$P/sum.cw"
"$P/verify" < "$P/sum.cw"
{ echo '100 sum 5'; cat "$P/sum.cw"; } | "$P/evaluate"
"$P/compile" < "$P/sum.cw" > "$P/sum.wasm"
"$P/coda_asm" < coda/examples/poly.coda > "$P/poly.cw"
{ echo 'report fold dead'; cat "$P/poly.cw"; } | "$P/optimize"
```

Expect a silent verifier, `return 15` and a report of the passes. Change one operand or
one input in a private copy of the text to see a refusal. `T` stands for the text, `D`
for the bytes of a `.cw` module and `G` for the graph. `unsupported` and `inconclusive`
are no verdict about a module, so keep them apart from a refusal and from a result.

The [suites](../../../tests/compiler/coda/README.md) read tables. Give each new
behavior a line there:

| Change | Line in |
| --- | --- |
| A rule of the format | [cases.txt](../../../tests/compiler/coda/graph/README.md), one valid module and one that the rule refuses |
| A frame or a table of Wire v2 | [cases.txt](../../../tests/compiler/coda/wire/README.md) of suite 85, with a change of a module that breaks only that rule. For a body, graphs.txt there. For the writer, [kept.txt](../../../tests/compiler/coda/wire/README.md#the-way-back) of suite 86, which also takes each module of the graph suites |
| What an instruction does | [runs.txt](../../../tests/compiler/coda/graph/runs.md), whose answers also come from WebAssembly |
| A pass | [passes.txt](../../../tests/compiler/coda/graph/README.md#passes), and its word in the passes that suite 52 compares |
| The choice of registers | [refused.txt](../../../tests/compiler/coda/machine/README.md#wrong-allocators), with a mistake that the witness has to refuse |
| An instruction of aarch64 | [words.txt](../../../tests/compiler/coda/machine/README.md#instructions), and a case of the [model](../../../tests/compiler/coda/machine/processor.lyr) from the manual of the processor |
| An instruction of another processor | [Its table](../../../tests/compiler/coda/machine/README.md#instructions) of code from an assembler, and the [suite](../../../tests/compiler/coda/linux/README.md) that runs its programs |
| The lowering | [wrong.txt](../../../tests/compiler/coda/machine/README.md#wrong-lowerers), with a mistake that a run notices |
| How a program starts, ends, or uses memory and streams | [programs.txt](../../../tests/compiler/coda/machine/README.md#programs), and a mistake in wrong_programs.txt |
| What stays in a [component](../../../coda/component/README.md) | [kept.txt](../../../tests/compiler/coda/component/README.md), with a module that has only that. For a source, [kept.txt](../../../tests/compiler/coda/api/README.md) of suite 84 |
| The [lifter](../../../coda/lift/README.md) | [runs.txt](../../../tests/compiler/coda/lift/README.md#tables), with a program of C0 whose image and module have to agree |

A new file needs a target in the configuration of its
[package](../../../coda/README.md#packages).
The suites join files by their imports and never read it, so build one program
with the driver, `"$lyr" build //coda/targets:aarch64_macos --profile dev`.

CI also sends each filter of the compiler through Coda with
[coda_tools.lyr](../../../lyren/build/tests/coda_tools.lyr). After a change of the
lifter, the passes or the lowerer, look at that step first. It names each filter
that Coda refuses, and each run of a filter or of a drawn program that differs from
what the plain lowerer makes. The tools of the package are made by Coda, too. So
after a wrong result boot with `LYREN_BOOT_DIRECT=1` and run the tool again.

No pull request that changes Coda runs on a Mac by itself. There the job
[mac](../../../.github/CONTRIBUTING.md#a-mac-in-ci) links the filters that Coda
made and compares them and [drawn programs](../../../lyren/build/tests/README.md)
with what the plain lowerer makes. After a change of the passes or the lowerer,
start it for your branch before you merge.

A change of a rule starts in the page of the format and in the execution rules.
Then change every producer, the verifier, the interpreter, the compiler and the
lowerer. An optimization is a [pass](../../../coda/graph/README.md#optimize-a-module)
of its own. It fills the table of stand.lyr and leaves the writing to
rewrite.lyr. Take the next one from the
[order of work](../../../coda/optimizations/order.md). Compare results, traps,
the order of effects and the reachable functions before you measure size or
speed. Keep optional tool comparisons separate from core dependencies.
