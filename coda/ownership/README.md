# Coda F2 owned-memory verifier

Standalone verifier for the proposed F2 owned-memory profile defined in
[ownership.md](../.x/spec/ownership.md), [memory.md](../.x/spec/memory.md),
[instructions.md](../.x/spec/instructions.md#6-owned-memory) and
[types.md](../.x/spec/types.md#31-grants-in-a-type).

Wire v1 readers in [`coda/graph`](../graph/README.md) remain completely
untouched and continue to refuse every F2 form.

## Build and run

```sh
lyr build //coda/ownership:verify --profile release
.work/release/coda+ownership/verify < tests/compiler/coda/ownership/modules/f2_01_accept.json
```

A valid module exits with status `0` and silent stdout. A refused module prints
one diagnostic line on stdout and exits with status `1`:

- `P<n>@<offset>`: JSON syntax, schema, spelling or size-limit refusal.
- `G<n>@<fn>.<block>.<inst>`: CFG, dominance, type, arity, switch or outcome refusal.
- `F<n>@<fn>.<block>.<inst>`: F2 ownership, linearity, grant, bounds or event refusal.

| Code | Reason |
| --- | --- |
| `F1` | Deterministic work or table limit exceeded (inconclusive; blocks emission) |
| `F3` | Linear `state` or `own` used twice on a path (stale state, duplicate edge arg, double free, outer linear value consumed in loop) |
| `F4` | Linear `state` or `own` never consumed on a path |
| `F6` | Grant mismatch: overlapping `merge`, overlapping writable call args, invalid range order (`from > to` or `> 2^63-1`), or join/return losing a grant or initialization fact |
| `F8` | Alignment literal is not a power of two, or pointer alignment is weaker than required |
| `F10` | Read of uninitialized or moved-out (`w`) bytes |
| `F11` | Access or split range not proved inside the object bounds (or offset arithmetic may wrap) |
| `F12` | Access, split or call range not granted by the current `state` (wrong object, missing bytes, suspended parent grant, or writing through `r`) |
| `F13` | Object not proved live (use after `free` or stale generation pointer) |
| `F15` | Invalid `free` (partial grants, surviving split grant, wrong/non-zero pointer, cross-object bytes, or foreign/import object) |
| `F16` | Local `slot` escapes its function, crosses `tail` frame destruction, or is re-entered while live |
| `F17` | Externally visible event order (`write`, `read`, calls, `alloc`, `free`, `check`/`trap`) not preserved across a `before`/`after` transformation pair |

## Transformation pair mode (`F2.15`)

To verify that a transformation preserves observable event order across
independent state edges while rechecking the transformed graph, pass:

```json
{"version":1,"before":{...},"after":{...}}
```

Both `before` and `after` are verified in full as F2 modules, exports are
matched, and per-function observable event sequences are compared in program
order.

## Files

| File | Role |
| --- | --- |
| [places.lyr](places.lyr), [cells.lyr](cells.lyr) | Arena layout and little-endian memory helpers |
| [num64.lyr](num64.lyr) | Checked signed 64-bit arithmetic and power-of-two alignment helpers |
| [words.lyr](words.lyr), [text.lyr](text.lyr), [names.lyr](names.lyr) | Closed-schema vocabulary, streaming JSON tokenizer and name table |
| [types.lyr](types.lyr), [code.lyr](code.lyr), [read_inst.lyr](read_inst.lyr), [reader.lyr](reader.lyr) | F2 type/grant descriptors, IR cell layout and module/pair JSON reader |
| [flow.lyr](flow.lyr), [status.lyr](status.lyr), [check_end.lyr](check_end.lyr), [check.lyr](check.lyr) | Block survey, RPO, dominators and structural/type/outcome checks (`G1`–`G9`) |
| [exprs.lyr](exprs.lyr), [bounds.lyr](bounds.lyr) | Checked symbolic linear sums and bounded difference-constraint solver |
| [objects.lyr](objects.lyr), [grants.lyr](grants.lyr), [loans.lyr](loans.lyr) | Objects, generations, grant sets, `split`/`merge`, access checks and call loans |
| [paths.lyr](paths.lyr), [endings.lyr](endings.lyr), [rules.lyr](rules.lyr) | Linear token availability, CFG joins/loops, branch facts, endings and instruction rules |
| [events.lyr](events.lyr) | Observable event extraction and comparison for transformation pairs (`F2.15`) |
| [verify_main.lyr](verify_main.lyr) | `//coda/ownership:verify` entry point |

See [Suite 82](../../tests/compiler/coda/ownership/README.md) for all 15
`F2.01`–`F2.15` scenarios and mutant controls.
