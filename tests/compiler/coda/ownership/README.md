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

- `MODULE` names a file under [modules](modules/) without its extension, a
  [text of Wire v2](../../../../coda/graph/asm.md), which the suite assembles.
- `coda_asm` refuses a wrong module with the same line as `verify`. The other tools get the
  bytes from an assembler that is built without the check.
- `ANSWER` is what `coda/graph:verify` says about the module: `valid` for
  exit status 0 with silent stdout, or an exact refusal line with exit status 1.
- Except for `import_end_accept`, which must get `unsupported imports`, each valid
  module is also lowered by `//coda/ownership:lower` to a text of
  Wire v2, assembled by `//coda/graph:coda_asm`, verified by
  `//coda/graph:verify`, optimized by `//coda/graph:optimize` and re-verified.
  Invalid F2 modules are confirmed to be refused by `//coda/ownership:lower` with
  their exact `P`/`G`/`F` code before it writes any text.

Each line of [pairs.txt](pairs.txt) holds `//coda/ownership:pair` to its answer about two
modules:

```text
NAME | FIRST | SECOND | ANSWER
```

- `FIRST` and `SECOND` name [pairs](pairs/) files without `.coda`. For example,
  [f2_15](pairs/f2_15.coda) and [stores_swapped](pairs/stores_swapped.coda)
  write the same two bytes in the same order while storing them in a different order.
- A field that begins with `export` is the text of a module that is wrong by itself, in the
  form of the rules below.

For each text in [pairs](pairs/) or [rules](rules/), the suite assembles it once
and passes those bytes directly to the tool.
[`coda_dis`](../../../../coda/graph/dis.md) must print the exact file from them. The
event comparison mutant has to miss every F17.

In [rules.txt](rules.txt) and [foreign.txt](foreign.txt), `NAME | valid` checks
[rules/NAME.coda](rules/). A refusal, or a control in a form that `coda_dis` does not print,
has its text in the line:

```text
NAME | ANSWER | MODULE
```

- `MODULE` is what stands between the outer braces, with `; ` between the lines. It goes to the
  end of the line, also over a `|`.
- `ANSWER` is that of `coda_asm`, a rule of the graph or a `T` code for what no text can say.
  An assembler without the check then writes the bytes, and `verify` has to say the same about
  them.
- `ANSWER / OTHER` has the answer for the bytes apart, if they cannot hold the mistake. The
  writer joins equal grants, as in `twice_in_result`, and the reader refuses an alignment of 0
  or 3 as `D8`.
- `alloc_beyond` and `invoke_beyond` of suite 85 have the edges to a block that is not there,
  which are `T8` here.
- `state_empty` and `type_one` have other spellings of an empty state or a
  pointer aligned to one byte.
- The rows from `loop_pointer` to `tail_one_way` are about joins, splits and tail calls. A
  program could read or free what is not there without each of these rules.
- The rows from `two_names_read` on are programs that would use memory that is gone or was
  never written, each with a control beside it.
- `literal_bound` and `literal_bound_past` carry a state with 16 bytes into a block that
  says to have 16 or 24.
- `empty_behind_all` and `empty_in_front` lend the same ranges in two orders. The
  second stands in the table since `coda_dis` sorts grants. In
  `open_end_comes_back` nobody can show that the range lies inside of its object, and it
  comes back as it went.
- In `factor_large_none` a test shows that the index is 0. In `factor_large_one` it can be
  1, and only a wrong quotient by a factor above 2^31 would say otherwise.
- The rows from `shared_store` on are about
  [shared grants](../../../../coda/graph/owned.md#shared-grants).

In [foreign.txt](foreign.txt) a module begins with the
[imports](../../../../coda/graph/owned.md#imports) that `f` can call. In the rows from
`read_back_by_another_name` on, two names stand for one object, or an owner comes from
nowhere. Those from `function_gives_what_the_caller_has` on do the same through a function
around the import, and those from `shared_read_back_to_write` on with shared grants.

Each line of [runs.txt](runs.txt) has four columns:

```text
NAME | MODULE | REQUEST | ANSWER
```

- Runs every accepted single-module F2 case (`f2_01_accept`–`f2_14_accept`,
  `box_use_accept`), `coda/examples/sum.coda`, and dedicated F2 execution and
  lowering modules (`slot` loops, loop-carried promoted `slot`s, escaping `slot`
  frame reclamation, `alloc`/`free` generation reuse, free-list loop reuse and
  OOM edges, overlapping `copy_at`/`fill_at`/`address`, `copy_in`/`copy_out`
  flat-memory bridge, `invoke`/`return_as`/`tail`, `spend`/`enter`/`leave`/`room`,
  stream I/O, fuel exhaustion and explicit traps) through
  `//coda/graph:evaluate`.
- Every deterministic scalar-export run without `@ALLOCS` is differentially
  checked against `//coda/ownership:lower` -> `//coda/graph:evaluate` both
  before and after `//coda/graph:optimize`.
- Verifies non-escaping scalar and disjoint-field aggregate `slot` promotion
  (M1/M2 SROA) omits `memory`, `ld*` and `st*` completely (`f2_01_accept`,
  `f2_03_accept`, `f2_05_accept`, `eval_slot_loop`, `lower_promote_slot`,
  `lower_sroa_fields`), while escaping/overlapping modules (`lower_sroa_overlap`,
  `lower_escape_slot`) keep flat memory, and disjoint in-memory `slot`s share
  frame offsets (`lower_color_disjoint`: 64 B) while simultaneously live `slot`s
  stay separate (`lower_color_live`: 128 B).
- Compiles lowered F2 modules with `//coda/graph:compile` (WebAssembly
  reference engine) and `//coda/targets:x64_linux` (native Linux x86-64 binaries
  wrapped with `wrap.lyr`) and confirms exact execution agreement.

Each drawer here writes ASCII `.coda`. `coda_asm` gives the verdict and the module that runs.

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
in their place that end each object whose owner they keep. Half of the modules make the call
through one more function. Without any one of the rules for
[imports](../../../../coda/graph/owned.md#imports) that name an object, some of the 1100
modules trap.

[draw_trees.lyr](draw_trees.lyr) writes 1200 modules with [trees and nullable
pointers](../../../../coda/graph/roots.md). Each has up to three shapes and builds nodes,
packs them and takes them apart, also in loops and through functions with drawn signatures. Its model is exact. So `coda_asm`
has to accept a module unless its last line is `// slipped`. A slip is one step that is
wrong, such as a tree that is used twice, and the number modulo 16 says at which place of
the drawer. Two in five of the modules with one are valid all the same. Every accepted
module has to come to its end in an interpreter without the rules of ownership, with no
object left.

Each line of [trees.txt](trees.txt) is `NAME | NUMBER | REFUSAL | RUN`: a drawn module
that the verifier refuses, and the trap or the leak that it has if nobody asks. Without
the rule behind the refusal the verifier accepts it, so each line shows that this rule is
needed. No drawn module shows that for some parts of the rules. That the object of a
`pack` has ended or has another size, and that there are grants beside those of the node,
is also found by other rules. A place of a child that was written does no harm in a run.
The interpreter refuses a tree of another shape itself.

[draw_slots.lyr](draw_slots.lyr) writes 240 modules. Their slots
go through a loop, a branch and an `invoke`. In a third of them each slot can
become a value, in another third some can, and the rest need a frame. The suite
checks the exact ASCII text, then compares the runs
before and after lowering. All runs must write and return the same bytes.
Four mistakes in the lowerer each change the result of a selected seed.

The suite also confirms that `//coda/graph:evaluate` refuses invalid F2
modules before executing them, runs a bypassed-verifier mutant (`eval_unchecked`)
to prove the runtime object table traps directly on generation mismatch,
uninitialized reads, frame-exit `slot` escape, out-of-bounds offsets and
misaligned accesses. Without the refusal of a second use, the rule for two names of the same
bytes, or the comparison of a step, a wrong case is accepted or gets another answer.
