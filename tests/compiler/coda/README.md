# Suites of Coda

These suites hold [Coda](../../../coda/README.md) to its rules. Each reads tables
with one case in a line, so most new cases need no code.

| Suite | Program | What it compares |
| --- | --- | --- |
| 3 | [graph/verify.lyr](graph/verify.lyr) | The answer of the verifier to each module, and that of the compiler to modules that it does not support |
| 51 | [graph/runs.lyr](graph/runs.lyr) | Runs in the interpreter and in the [engine of the Wasm suite](../wasm/README.md#execution-in-the-reference-engine) with stated answers |
| 52 | [graph/passes.lyr](graph/passes.lyr) | Modules before and after the passes |
| 55 | [machine/replay.lyr](machine/replay.lyr) | The registers, instructions, object files and runs of the lowerer for aarch64 |
| 62 | [lift/replay.lyr](lift/replay.lyr) | Programs of C0 as images and as the modules that the lifter makes of them |
| 64 | [machine/programs.lyr](machine/programs.lyr) | Whole programs on a model of aarch64 and macOS, and the same modules in the interpreter |
| 69, 74, 76 to 79 | [linux/programs.lyr](linux/programs.lyr) | Whole programs for Linux on each processor, and the same modules in the interpreter |
| 75 | [next/replay.lyr](next/replay.lyr) | Next-dialect modules lowered directly to Wire v1 by `next_coda`, compared with the evaluator, optimizer, Wasm and Linux x86-64 |
| 80 | [graph/halves.lyr](graph/halves.lyr) | Modules before and after they lose their words of 64 bits |
| 81 | [board/programs.lyr](board/programs.lyr) | Whole programs for a board without a system, and the same modules in the interpreter |
| 82 | [ownership/replay.lyr](ownership/replay.lyr) | Standalone F2 owned-memory verifier (`F2.01`–`F2.15`), Wire v1 rejection of every F2 module, and wrong-verifier mutants |
| 83 | [component/replay.lyr](component/replay.lyr) | Components with the ones of modules that have only what their world reaches, and runs in the engine of the Wasm suite |
| 84 | [api/replay.lyr](api/replay.lyr) | Sources in the full dialect as components of a world, with the ones of sources that have only what it needs |
| 85 | [wire/replay.lyr](wire/replay.lyr) | What the reader of [Wire v2](wire/README.md) says about the frames and tables of modules, and what the tools do with them |
| 86 | [wire/written.lyr](wire/written.lyr) | What the writer of [Wire v2](wire/README.md#the-way-back) makes of every module of the graph suites, and what comes back |
| 87 | [wire/assembled.lyr](wire/assembled.lyr) | What the assembler of the [text of Wire v2](wire/README.md#the-text) makes of texts, or says about them |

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

## Both formats

A tool that takes a module answers the same for Wire v1 and [Wire v2](../../../coda/graph/wire.md).
The suites above check this with their own cases. After building its tools, a suite names
those that read a module in `in_both_formats`, and [both.lyr](both.lyr) stands in for each.
It gives the tool its input as it is, and again with the module translated by `convert`,
also in front of what a program reads and of the rest of a lowerer. Of the turns of a
lowerer it compares the program in the end, since a rest names its module. The suite gets the
answer of the first run, so its own expectations stay as they are. A module in an answer
has to be the one of Wire v2 too.
`wrap` is not compared: it writes its answer from the JSON text of a second copy of the
module.

Where the two answers differ, the stand-in finds out why. A fault of the reader or the
writer of Wire v2 is in the answer and in the text of `convert` alike. So `literals` also
needs `moved.lyr`, which knows neither, and is never the reason for another answer of `run`:

| Kind | Meaning | Needs a line |
| --- | --- | --- |
| `literals` | Wire v2 has the answer to the text that `convert` writes of the module. That text has one literal for each use, see [the way back](../../../coda/graph/wire.md#the-way-back). [moved.lyr](wire/moved.lyr) has to make the same text of the module | No |
| `fuel` | A run answers the same with all the fuel there is. A literal of Wire v2 costs none | Yes |
| `room` | The literals take room in the graph, and the module of Wire v2 has too much | Yes |
| `unwritten` | `convert` has no module of Wire v2, and its refusal is not the answer of the tool: the graph has no such profile, or a size is over a limit of the format | Yes |
| `differs` | None of these | Yes |

A line of [formats.txt](formats.txt) is `CASE | TOOLS | KIND | ANSWER`, where ANSWER is the
first line of what the module of Wire v2 gets, `-` for a program. A case with a difference
that has no line fails and prints it. A line can name several tools, and a new one needs a
reason. The `differs` lines have these:

| Cases | Reason |
| --- | --- |
| `text_byte_after` | Something stands behind the module, so both refuse it, each at an offset of its own format |
| `no_bracket`, `number_missing`, `number_more`, `number_too_large` | The refusal of a rest counts from the start of the input, which the shorter module moves |
| `moved_many` | A function would have more literals than [the reader of Wire v2](../../../coda/graph/wire.md#the-way-back) takes, so it stays as it was |
| `halted_waits`, `thread_send_store` | Two threads take other turns, since a literal is no step |
| `priced` | A literal is no instruction, so a module of Wire v2 has less work and fewer bytes of records |
| `far_across`, `far_trap` | riscv64 writes the far jumps of an island in the order of the name numbers, which the two readers give [differently](../../../coda/graph/wire.md#the-graph-of-a-module). Both programs end the same |

Nothing fails for a line that no case uses any more. Suites 74 and 76 to 79 compare only
their own lowerer, since suite 69 gives `run` and `optimize` the same inputs. Suites 85 and
86 give the tools modules of Wire v2 by themselves and do not use the stand-in.

Outside of these suites, the [workspace fixture](../../../lyren/build/tests/coda.lyr)
builds the tools as a package, and the
[WASI checks](../../../.x/wasi_tests.lyr) run compiled code in Wasmtime, also all that has
[vectors](../../../.x/lane_tests.lyr). The
[filters of the compiler](../../../lyren/build/tests/coda_tools.lyr) go through
the lifter, the passes and the lowerer, and some of them run in the interpreter.
[polynomial.lyr](polynomial.lyr) writes the module that calls it, byte by byte.
