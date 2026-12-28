# Suites of Coda

These suites hold [Coda](../../../coda/README.md) to its rules. Each reads tables
with one case in a line, so most new cases need no code.

| Suite | Program | What it compares |
| --- | --- | --- |
| 2 | [wire/assembled.lyr](wire/assembled.lyr) | What the assembler of the [text of Wire v2](wire/README.md#the-text) makes of texts, or says about them |
| 3 | [graph/verify.lyr](graph/verify.lyr) | The answer of the verifier to each module, and that of the compiler to modules that it does not support |
| 51 | [graph/runs.lyr](graph/runs.lyr) | Runs in the interpreter and in the [engine of the Wasm suite](../wasm/README.md#execution-in-the-reference-engine) with stated answers |
| 52 | [graph/passes.lyr](graph/passes.lyr) | Modules before and after the passes |
| 55 | [machine/replay.lyr](machine/replay.lyr) | The registers, instructions, object files and runs of the lowerer for aarch64 |
| 62 | [lift/replay.lyr](lift/replay.lyr) | Programs of C0 as images and as the modules that the lifter makes of them |
| 64 | [machine/programs.lyr](machine/programs.lyr) | Whole programs on a model of aarch64 and macOS, and the same modules in the interpreter |
| 69, 74, 76 to 79, 87, 88 | [linux/programs.lyr](linux/programs.lyr) | Whole programs for Linux on each processor, and the same modules in the interpreter |
| 90, 91 | [windows/keeping.lyr](windows/keeping.lyr) | The same programs for [Windows](windows/README.md), which another job starts |
| 75 | [next/replay.lyr](next/replay.lyr) | Next-dialect modules lowered directly to Coda by `next_coda`, compared with the evaluator, optimizer, Wasm and native programs |
| 80 | [graph/halves.lyr](graph/halves.lyr) | Modules before and after they lose their words of 64 bits |
| 81 | [board/programs.lyr](board/programs.lyr) | Whole programs for a board without a system, and the same modules in the interpreter |
| 82 | [ownership/replay.lyr](ownership/replay.lyr) | Standalone F2 owned-memory verifier (`F2.01`–`F2.15`), wrong modules, and wrong-verifier mutants |
| 83 | [component/replay.lyr](component/replay.lyr) | Components with the ones of modules that have only what their world reaches, and runs in the engine of the Wasm suite |
| 84 | [api/replay.lyr](api/replay.lyr) | Sources in the full dialect as components of a world, with the ones of sources that have only what it needs |
| 85 | [wire/replay.lyr](wire/replay.lyr) | What the reader of [Wire v2](wire/README.md) says about the frames and tables of modules, and what the tools do with them |
| 86 | [wire/written.lyr](wire/written.lyr) | What the assembler, the printer and the writer of [Wire v2](wire/README.md#the-way-back) make of every module of the graph suites |
| 89 | [graph/remembered.lyr](graph/remembered.lyr) | Modules of the optimizer with a [log of earlier runs](graph/remembered.md) and without one |

The pages of the [graph](graph/README.md), the [machine](machine/README.md), the
[lifter](lift/README.md), [programs for Linux](linux/README.md),
[programs for a board](board/README.md), [components](component/README.md) and
[components of a source](api/README.md) describe their tables. A name in a table is unique,
and a failure prints it. [suite.lyr](suite.lyr) has what the suites share. It
builds a tool from its last file, because [join.sh](../../../.x/join.sh) adds the
modules that it imports. [outcomes.lyr](outcomes.lyr) compares how two forms of
one program end, and [wrapped.lyr](wrapped.lyr) makes programs of runs and compares
them with the interpreter. [stated.lyr](stated.lyr) reads the lines that state an end.
[texts.lyr](texts.lyr) assembles the modules that are texts of Wire v2.

The [scenarios](../../../coda/.x/tests/semantics.jsonl) of the
[execution rules](../../../coda/.x/spec/semantics.md) each have a line with
their name in one of the tables. Those that nothing can run yet stand in
[pending.txt](graph/pending.txt) with the reason. Suite 51 fails if one has no
line at all.

### Lanes

The suites that start whole programs, 64, 69, 74, 76 to 79, 81, 87 and 88, answer up to
3,100 rows each. [lanes.lyr](lanes.lyr) divides these among four processes, or eight in suite 81: the suite builds
its tools once, copies its directory for each lane and starts itself again. Every lane goes
over all tables and answers each fourth or eighth row, so the counts in the output of the lanes
add up to those of the tables. The lines of a lane stand together, and the last ones before
`exit` name the case that failed.

A case outside a table goes through `once` of [suite.lyr](suite.lyr) with a number, or every
lane answers it.

## One format

Every tool gets modules of [Wire v2](../../../coda/graph/wire.md). Those of the tables are
texts, and the tool gets what [the assembler](graph/README.md) makes of them. `dis` stands in
front of `wrap`, which reads and writes the text of a module, and
[roomy.lyr](graph/roomy.lyr) behind it. That is the assembler with the budget of `verify`,
since `asm` refuses the text of a module with 60,000 tests.

[limits.lyr](graph/limits.lyr) and others with [lines.lyr](graph/lines.lyr) write a large
module as a text, and so do the programs that [draw modules](graph/generated.md). The
assembler gives a module one literal for each use, see [the way
back](../../../coda/graph/wire.md#the-way-back). So a line about a limit counts them as Wire
v2 does.

A table whose lines edit a program, as [refused_programs.txt](machine/refused_programs.txt)
does, edits its text. `\n` in the edit is a line break.

Outside of these suites, the [workspace fixture](../../../lyren/build/tests/coda.lyr)
builds the tools as a package, and the
[WASI checks](../../../.x/wasi_tests.lyr) run compiled code in Wasmtime, also all that has
[vecs](../../../.x/lane_tests.lyr). The
[filters of the compiler](../../../lyren/build/tests/coda_tools.lyr) go through
the lifter, the passes and the lowerer, and some of them run in the interpreter.
[polynomial.lyr](polynomial.lyr) writes the module that calls it, byte by byte.
