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
| 75 | [next/replay.lyr](next/replay.lyr) | Next-dialect modules lowered directly to Coda by `next_coda`, compared with the evaluator, optimizer, Wasm and Linux x86-64 |
| 80 | [graph/halves.lyr](graph/halves.lyr) | Modules before and after they lose their words of 64 bits |
| 81 | [board/programs.lyr](board/programs.lyr) | Whole programs for a board without a system, and the same modules in the interpreter |
| 82 | [ownership/replay.lyr](ownership/replay.lyr) | Standalone F2 owned-memory verifier (`F2.01`–`F2.15`), Wire v1 rejection of every F2 module, and wrong-verifier mutants |
| 83 | [component/replay.lyr](component/replay.lyr) | Components with the ones of modules that have only what their world reaches, and runs in the engine of the Wasm suite |
| 84 | [api/replay.lyr](api/replay.lyr) | Sources in the full dialect as components of a world, with the ones of sources that have only what it needs |
| 85 | [wire/replay.lyr](wire/replay.lyr) | What the reader of [Wire v2](wire/README.md) says about the frames and tables of modules, and what the tools do with them |
| 86 | [wire/written.lyr](wire/written.lyr) | What the assembler, the printer and the writer of [Wire v2](wire/README.md#the-way-back) make of every module of the graph suites, and what comes back from Wire v1 |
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

## Both formats

The modules of the tables are texts of [Wire v2](../../../coda/graph/wire.md), and each tool
gets what [the assembler](graph/README.md) makes of them. Only the programs that write a
large or a drawn module still give Wire v1. A tool has to answer the same for both formats
of these. After building its tools, a suite names those that read a module in
`in_both_formats`, and [both.lyr](both.lyr) stands in for each. It gives the tool its input
as it is, and a module of Wire v1 again as `convert` translates it, also in front of what a
program reads and of the rest of a lowerer. Of the turns of a lowerer it compares the
program in the end, since a rest names its module. So a turn in the middle that takes the
last rest of the same module translates nothing. The suite gets the answer of the first
run, so its own expectations stay as they are. A module in an answer has to be the one of
Wire v2 too.

`wrap` is not compared: it reads and writes the text of a module. `dis` stands in front of
it and [roomy.lyr](graph/roomy.lyr) behind it, so the program of a run is always a module of
Wire v2. That is the assembler with the budget of `verify`, since `asm` refuses the text of
a module with 60,000 tests.

A table whose lines edit a program, as [refused_programs.txt](machine/refused_programs.txt)
does, edits this text. `\n` in the edit is a line break. `json OLD => NEW` edits the JSON of
the program instead, for a mistake that no text can hold.

Where the two answers differ, the stand-in finds out why. A fault of the reader or the
writer of Wire v2 is in the answer and in the text of `convert` alike. So `literals` also
needs `moved.lyr`, which knows neither, and is never the reason for another answer of `run`:

| Kind | Meaning | Needs a line |
| --- | --- | --- |
| `literals` | Wire v2 has the answer to the text that `convert` writes of the module. That text has one literal for each use, see [the way back](../../../coda/graph/wire.md#the-way-back). [moved.lyr](wire/moved.lyr) has to make the same text of the module | No |
| `later` | The passes [stop in the middle](../../../coda/graph/groups.md#a-pass-in-several-requests) for both texts, but at another place, since a literal is work in Wire v1. The next request goes on in both | No |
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
| `moved_many` | A function would have more literals than [the reader of Wire v2](../../../coda/graph/wire.md#the-way-back) takes, so it stays as it was |

Nothing fails for a line that no case uses any more. Suites 62, 75 and 84 have only modules
of Wire v2, since `lift` and `next_coda` write nothing else. Suites 74, 76 to 79 and 88 compare only
their own lowerer, since suites 69 and 87 give `run` and `optimize` the same inputs. Suites
85 and 86 give the tools modules of Wire v2 by themselves and do not use the stand-in.

Outside of these suites, the [workspace fixture](../../../lyren/build/tests/coda.lyr)
builds the tools as a package, and the
[WASI checks](../../../.x/wasi_tests.lyr) run compiled code in Wasmtime, also all that has
[vecs](../../../.x/lane_tests.lyr). The
[filters of the compiler](../../../lyren/build/tests/coda_tools.lyr) go through
the lifter, the passes and the lowerer, and some of them run in the interpreter.
[polynomial.lyr](polynomial.lyr) writes the module that calls it, byte by byte.
