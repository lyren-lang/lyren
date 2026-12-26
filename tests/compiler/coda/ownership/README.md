# F2 owned-memory verification and evaluation suite

[Suite 82](replay.lyr) verifies both the standalone F2 owned-memory verifier
([`//coda/ownership:verify`](../../../../coda/ownership/README.md)) and
reference interpreter (`//coda/ownership:evaluate`) against all fifteen scenarios
`F2.01` through `F2.15` of
[coda/.x/tests/ownership.md](../../../../coda/.x/tests/ownership.md), plus
execution, OOM, charge, bridge and trap controls.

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

Each line of [runs.txt](runs.txt) has four columns:

```text
NAME | MODULE | REQUEST | ANSWER
```

- Runs every accepted single-module F2 case (`f2_01_accept`–`f2_14_accept`,
  `box_use_accept`), `coda/examples/sum.json`, and dedicated F2 execution
  modules (`slot` loops, `alloc`/`free` generation reuse and OOM edges,
  overlapping `copy_at`/`fill_at`/`address`, `copy_in`/`copy_out` flat-memory
  bridge, `invoke`/`return_as`/`tail`, `spend`/`enter`/`leave`/`room`, stream
  I/O, fuel exhaustion and explicit traps) through `//coda/ownership:evaluate`.

The suite also confirms that `//coda/ownership:evaluate` refuses invalid F2
modules before executing them, runs a bypassed-verifier mutant (`eval_unchecked`)
to prove the runtime object table traps directly on generation mismatch,
uninitialized reads, frame-exit `slot` escape, out-of-bounds offsets and
misaligned accesses, and runs three weakened-verifier mutants (disabling linear
double-use detection, writable call-argument aliasing detection, and observable
event-order comparison).
