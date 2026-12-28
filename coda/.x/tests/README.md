# Coda acceptance scenarios

[Wire v2 vectors](wire-v2.md) · [F2 verifier scenarios](ownership.md) · [Extension scenarios](extensions.md)

The [rule index](../spec/index.json) selects ten existing obligations from
[execution and validation](../spec/semantics.md). The IDs below point into
[semantics.jsonl](semantics.jsonl). These are observations to check.
A row alone does not establish implementation or test coverage.

| Rule | Scope | Scenario ID |
| --- | --- | --- |
| C001 | Scalar execution | `semantics_max` |
| C002 | Execution budget | `semantics_fuel` |
| C003 | Execution budget | `semantics_fuel_ok` |
| C004 | Graph | `semantics_swap` |
| C005 | Graph | `semantics_dom` |
| C006 | Memory | `semantics_token` |
| C007 | Passes | `semantics_dead` |
| C008 | Memory | `semantics_guard` |
| C009 | Passes | `semantics_target` |
| C010 | Passes | `semantics_spill` |

Scalar cases exercise the core word contract. [semantics.jsonl](semantics.jsonl)
contains 15 scenarios (10 indexed in [index.json](../spec/index.json)). Graph, memory
and pass rows also describe target requirements. Use the
[stage contracts](../spec/contracts.md) to select an implementation.

## Refused modules

[refusals.jsonl](refusals.jsonl) is a record of the first design, with one module of Wire v1
for each reason of a refusal. No tool reads these modules any more. The
[fields](../spec/later.md#8-refused-modules) are explained in the specification, and the
[tables](../spec/instructions.md#9-what-is-refused) have the codes of today.

`memory_too_large` asks for one page beyond the [Wire limit](../spec/semantics.md#actions).
In [suite 3](../../../tests/compiler/coda/graph/cases.txt), `memory_most` accepts
65,536 pages and `memory_many` refuses 65,537. These cases run the verifier
without allocating the memory of the program.
