# F2 owned-memory verification suite

[Suite 82](replay.lyr) verifies the standalone F2 owned-memory verifier
([`//coda/ownership:verify`](../../../../coda/ownership/README.md)) against all
fifteen scenarios `F2.01` through `F2.15` of
[coda/.x/tests/ownership.md](../../../../coda/.x/tests/ownership.md), plus extra
grant-coverage and multi-outcome controls.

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

The suite also checks that `coda/examples/sum.json` is accepted by both
verifiers, and builds three mutated copies of `coda/ownership:verify` (disabling
linear double-use detection, writable call-argument aliasing detection, and
observable event-order comparison) to prove that `f2_01_refuse`, `f2_07_refuse`
and `f2_15_refuse` catch each weakened rule.
