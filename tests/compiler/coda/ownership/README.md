# F2 owned-memory verification, evaluation and lowering suite

[Suite 82](replay.lyr) verifies the standalone F2 owned-memory verifier
([`//coda/ownership:verify`](../../../../coda/ownership/README.md)), reference
interpreter (`//coda/ownership:evaluate`) and Wire v1 lowerer
(`//coda/ownership:lower`) against all fifteen scenarios `F2.01` through
`F2.15` of [coda/.x/tests/ownership.md](../../../../coda/.x/tests/ownership.md),
plus execution, OOM, charge, bridge, slot-promotion, heap-reuse and trap
controls.

Each line of [cases.txt](cases.txt) has four columns:

```text
NAME | MODULE | EXPECT_OWN | EXPECT_GRAPH
```

- `MODULE` names a JSON file under [modules](modules/) without `.json`.
- `EXPECT_OWN` is the exact answer expected from `coda/ownership:verify`
  (`valid` for exit status 0 with silent stdout, or an exact refusal line with
  exit status 1).
- `EXPECT_GRAPH` is the exact refusal expected from Wire v1
  `coda/graph:verify`, ensuring Wire v1 readers continue to reject every F2 form.
- Every `valid` single-module case is also lowered by `//coda/ownership:lower`
  to Wire v1 JSON, verified by `//coda/graph:verify`, optimized by
  `//coda/graph:optimize` and re-verified. Invalid F2 modules are confirmed to
  be refused by `//coda/ownership:lower` with their exact `P`/`G`/`F` code
  before emitting any JSON.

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
  `//coda/ownership:evaluate`.
- Every deterministic scalar-export run without `@ALLOCS` is differentially
  checked against `//coda/ownership:lower` -> `//coda/graph:evaluate` both
  before and after `//coda/graph:optimize`.
- Verifies non-escaping scalar `slot` promotion omits `"memory"`, `load*` and
  `store*` completely (`f2_01_accept`, `f2_03_accept`, `eval_slot_loop`,
  `lower_promote_slot`), while escaping/memory modules keep flat memory.
- Compiles lowered F2 Wire v1 modules with `//coda/graph:compile` (WebAssembly
  reference engine) and `//coda/targets:x64_linux` (native Linux x86-64 binaries
  wrapped with `wrap.lyr`) and confirms exact execution agreement.

The suite also confirms that `//coda/ownership:evaluate` refuses invalid F2
modules before executing them, runs a bypassed-verifier mutant (`eval_unchecked`)
to prove the runtime object table traps directly on generation mismatch,
uninitialized reads, frame-exit `slot` escape, out-of-bounds offsets and
misaligned accesses, and runs three weakened-verifier mutants (disabling linear
double-use detection, writable call-argument aliasing detection, and observable
event-order comparison).
