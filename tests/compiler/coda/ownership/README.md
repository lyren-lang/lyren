# F2 owned-memory verification, evaluation and lowering suite

[Suite 82](replay.lyr) checks the [rules for owned memory](../../../../coda/graph/owned.md) in
the verifier of the graph, its
[interpreter](../../../../coda/graph/owned.md#in-the-interpreter), the
[lowerer](../../../../coda/ownership/README.md#lowered-to-flat-memory) and the comparison of
[pairs](../../../../coda/ownership/README.md#pairs-of-modules)
against all fifteen scenarios `F2.01` through `F2.15` of
[coda/.x/tests/ownership.md](../../../../coda/.x/tests/ownership.md), plus
execution, OOM, charge, bridge, slot-promotion, heap-reuse and trap controls.

Each line of [cases.txt](cases.txt) has three columns:

```text
NAME | MODULE | ANSWER
```

- `MODULE` names a file under [modules](modules/) without its extension. A valid module is a
  [text of Wire v2](../../../../coda/graph/asm.md). The suite assembles it and makes the
  Wire v1 of that with [`convert`](../../../../coda/graph/wire.md#the-way-back).
- A module that is wrong is a file of Wire v1. `coda_asm`, `coda_dis` and `convert` all refuse
  it, so nothing makes a `.cw` module of it for the other tools.
- `ANSWER` is what `coda/graph:verify` says about the module in either format: `valid` for
  exit status 0 with silent stdout, or an exact refusal line with exit status 1.
- Every `valid` module is also lowered by `//coda/ownership:lower`
  to Wire v1 JSON, verified by `//coda/graph:verify`, optimized by
  `//coda/graph:optimize` and re-verified. Invalid F2 modules are confirmed to
  be refused by `//coda/ownership:lower` with their exact `P`/`G`/`F` code
  before emitting any JSON.

Each line of [pairs.txt](pairs.txt) holds `//coda/ownership:pair` to its answer about two
modules:

```text
NAME | FIRST | SECOND | ANSWER | ANSWER_2
```

- FIRST and SECOND are what stands behind the version in each module.
- The suite passes each pair in all four mixes of the formats. `ANSWER_2` is about a second
  module in Wire v2, where no literal counts in a place. A refusal of one module alone comes
  before that, so such a pair stays in Wire v1.

Each line of [rules.txt](rules.txt) holds the verifier to one rule:

```text
NAME | RESULTS | ARGS | BODY | END | MORE | ANSWER
```

- The suite makes a function `f` of the first columns, whose first block has ARGS,
  BODY and END. MORE has the blocks behind it, and `-` stands for nothing.
- The rows from `loop_pointer` to `tail_one_way` are about joins, splits and tail calls. A
  program could read or free what is not there without each of these rules.
- The rows from `two_names_read` on are programs that would use memory that is gone or was
  never written, each with a control beside it.
- `literal_bound` and `literal_bound_past` have an amount that names a literal, which
  `convert` writes as a number.
- In `factor_large_none` a test shows that the index is 0. In `factor_large_one` it can be
  1, and only a wrong quotient by a factor above 2^31 would say otherwise.
- The rows from `shared_store` on are about
  [shared grants](../../../../coda/graph/owned.md#shared-grants).

Each line of [foreign.txt](foreign.txt) has the same columns and then the list of the
[imports](../../../../coda/graph/owned.md#imports) that `f` can call.

Each line of [runs.txt](runs.txt) has four columns:

```text
NAME | MODULE | REQUEST | ANSWER
```

- Runs every accepted single-module F2 case (`f2_01_accept`–`f2_14_accept`,
  `box_use_accept`), `coda/examples/sum.json`, and dedicated F2 execution and
  lowering modules (`slot` loops, loop-carried promoted `slot`s, escaping `slot`
  frame reclamation, `alloc`/`free` generation reuse, free-list loop reuse and
  OOM edges, overlapping `copy_at`/`fill_at`/`address`, `copy_in`/`copy_out`
  flat-memory bridge, `invoke`/`return_as`/`tail`, `spend`/`enter`/`leave`/`room`,
  stream I/O, fuel exhaustion and explicit traps) through
  `//coda/graph:evaluate`, in both formats.
- Every deterministic scalar-export run without `@ALLOCS` is differentially
  checked against `//coda/ownership:lower` -> `//coda/graph:evaluate` both
  before and after `//coda/graph:optimize`.
- Verifies non-escaping scalar `slot` promotion omits `"memory"`, `load*` and
  `store*` completely (`f2_01_accept`, `f2_03_accept`, `eval_slot_loop`,
  `lower_promote_slot`), while escaping/memory modules keep flat memory.
- Compiles lowered F2 Wire v1 modules with `//coda/graph:compile` (WebAssembly
  reference engine) and `//coda/targets:x64_linux` (native Linux x86-64 binaries
  wrapped with `wrap.lyr`) and confirms exact execution agreement.

[draw.lyr](draw.lyr) writes 1100 modules, each from a number. `main` has two objects and
calls a function whose inputs, body and results are drawn. A simple model steers the draw,
which believes that two names are two objects. So the verifier accepts about a fifth of
the modules, and many of the others are nearly right. An accepted one runs in
`eval_unchecked`, the interpreter without the rules of ownership. No drawn module can reach a `trap`
of its own, so one that traps shows a hole in the verifier. The number in the message is the
input of `draw.lyr` for that module.

An `s` in front of the number adds `share`, `unshare`, atomic access and shared grants in
types. An `e` writes that same module without them: a shared grant is exclusive there and an
atomic access is a plain one. Rules that let a program reach memory which is gone or never
written would do so in both. So of 700 such pairs each second one has to be valid if the
first one is, and both have to run without a trap. [drawn.lyr](drawn.lyr) has the loops for all
drawn modules.

[draw_foreign.lyr](draw_foreign.lyr) does the same for calls of imports. Its `main` opens two
objects, passes two pointers to an import whose types are drawn, and then reads what these say
that it has. The graph judges the module with the imports. An accepted one runs with functions
in their place that end each object whose owner they keep. Without any one of the rules for
[imports](../../../../coda/graph/owned.md#imports) that name an object, some of the 1100
modules trap.

[draw_slots.lyr](draw_slots.lyr) writes 240 modules for the lowerer, whose slots go through a
loop, a branch and an `invoke`. In a third of them each slot can become a value, in another
one some can, and the rest needs a frame. A module and what it is lowered to have to write
and return the same. Four mistakes in the lowerer show in one of these each.

The suite also confirms that `//coda/graph:evaluate` refuses invalid F2
modules before executing them, runs a bypassed-verifier mutant (`eval_unchecked`)
to prove the runtime object table traps directly on generation mismatch,
uninitialized reads, frame-exit `slot` escape, out-of-bounds offsets and
misaligned accesses. Without the refusal of a second use, the rule for two names of the same
bytes, or the comparison of a step, a wrong case is accepted or gets another answer.
