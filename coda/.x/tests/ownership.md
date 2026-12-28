# F2 verifier scenarios

[Graph contract](../spec/ownership.md). All fifteen rows below are verified by
[`//coda/graph:verify`](../../graph/owned.md) in
[Suite 82](../../../tests/compiler/coda/ownership/README.md), in both formats. F2.15 is about
two modules, which [`//coda/ownership:pair`](../../ownership/README.md#pairs-of-modules)
compares. Each row starts with fresh state. Read ranges as half-open. The refusal
column changes only the indicated part of the valid case.

## Verified rows

Every row has an accept/refuse pair in
[cases.txt](../../../tests/compiler/coda/ownership/cases.txt) and its two modules under
[modules](../../../tests/compiler/coda/ownership/modules/). F2.15 is in
[pairs.txt](../../../tests/compiler/coda/ownership/pairs.txt).

| ID | Accept | Refuse | Cases |
| --- | --- | --- | --- |
| F2.01 | Store through s0, read through successor s1 | Read through stale s0 | `f2_01_accept`, `f2_01_refuse` (`F3`) |
| F2.02 | Transfer the same owner once on either arm | Send it twice on one edge | `f2_02_accept`, `f2_02_refuse` (`F3`) |
| F2.03 | Both arms initialize byte 0, read after join | Only one arm initializes it | `f2_03_accept`, `f2_03_refuse` (`F6`) |
| F2.04 | Loop carries the latest state as a block argument | Back edge substitutes preheader state after a write | `f2_04_accept`, `f2_04_refuse` (`F3`) |
| F2.05 | Split [0,8) at 4 and merge updated halves | Claim [0,5) and [4,8) are disjoint | `f2_05_accept`, `f2_05_refuse` (`F6`) |
| F2.06 | Merge disjoint grants from independent splits | Use bytes of another object to justify free | `f2_06_accept`, `f2_06_refuse` (`F15`) |
| F2.07 | Pass overlapping read-only call arguments | Pass an overlapping writable argument | `f2_07_accept`, `f2_07_refuse` (`F6`) |
| F2.08 | Reborrow exclusively and resume parent after end | Use parent while child remains live | `f2_08_accept`, `f2_08_refuse` (`F12`) |
| F2.09 | Transfer payload, then initialize source again | Read the moved payload before reinitialization | `f2_09_accept`, `f2_09_refuse` (`F10`) |
| F2.10 | Handle allocation failure with no owner | Release an owner on the failure edge | `f2_10_accept`, `f2_10_refuse` (`G3`) |
| F2.11 | Release then allocate at the same base with fresh authority | Access the second generation with the old authority | `f2_11_accept`, `f2_11_refuse` (`F13`) |
| F2.12 | End slot loan before a tail call | Pass that loan across frame destruction | `f2_12_accept`, `f2_12_refuse` (`F16`) |
| F2.13 | Free once after the final grant ends | Release twice or while a grant survives | `f2_13_accept`, `f2_13_refuse` (`F3`), `f2_13_live_refuse` (`F15`) |
| F2.14 | Dispose one zero-sized payload duty on its owner | Duplicate the duty across two empty partitions | `f2_14_accept`, `f2_14_refuse` (`F3`) |
| F2.15 | Preserve observed call order across independent stores | Reverse two externally visible events on disjoint regions | `f2_15_accept`, `f2_15_refuse` (`F17`) |
