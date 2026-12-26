# Coda F2 owned-memory verifier, interpreter and lowerer

Standalone verifier (`verify`), reference interpreter (`evaluate`) and Wire v1
lowerer (`lower`) for the proposed F2 owned-memory profile defined in
[ownership.md](../.x/spec/ownership.md), [memory.md](../.x/spec/memory.md),
[instructions.md](../.x/spec/instructions.md#6-owned-memory) and
[types.md](../.x/spec/types.md#31-grants-in-a-type).

Wire v1 readers in [`coda/graph`](../graph/README.md) remain completely
untouched and continue to refuse every F2 form.

## Build and run

```sh
lyr build //coda/ownership:verify --profile release
lyr build //coda/ownership:evaluate --profile release
lyr build //coda/ownership:lower --profile release
.work/release/coda+ownership/verify < tests/compiler/coda/ownership/modules/f2_01_accept.json
{ echo '100 f2_01 42'; cat tests/compiler/coda/ownership/modules/f2_01_accept.json; } | \
  .work/release/coda+ownership/evaluate
.work/release/coda+ownership/lower < tests/compiler/coda/ownership/modules/f2_01_accept.json | \
  .work/release/coda+graph/verify
```

A valid module exits `verify` with status `0` and silent stdout. A refused
module prints one diagnostic line on stdout and exits with status `1`:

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

## Reference interpreter (`//coda/ownership:evaluate`)

`evaluate` reads a single request line followed by a single F2 module JSON and
optional program stdin bytes:

```text
FUEL[/UNITS][@ALLOCS] EXPORT [ARG...]
```

- Always runs the F2 verifier first and refuses invalid modules with `P`/`G`/`F`
  diagnostics before executing.
- Tracks runtime object identity, monotonic generation counters (reusing freed
  `alloc` slots with strictly higher generations), frame-scoped `slot`
  invalidation on frame exit, byte-level initialization bitmaps, exact bounds,
  natural alignment, and little-endian byte storage.
- Optional `/UNITS` limits `spend` units (`exhausted`), and optional `@ALLOCS`
  limits successful `alloc` calls to exercise OOM failure edges deterministically.
- Linear/pointer entry parameters (`state`, `own`, `ptr`) take 0 scalar words on
  the request line; entry `ptr` objects and initial `r`/`rw` bytes are
  synthesized from the export's declared `state`/`own` signature.
- Reports `return <words...>`, `return_as <k> <words...>`, `trap`, `exhausted`,
  `inconclusive fuel`, `inconclusive room`, or `inconclusive import`, plus
  `spent <n>` when `spend` units were consumed.

## Wire v1 lowerer (`//coda/ownership:lower`)

`lower` reads a single F2 module JSON from stdin, verifies it in full via
`rules.module b 0` (refusing invalid modules with their exact `P`/`G`/`F`
diagnostic and exit status `1`, or transformation pairs with `unsupported pair`
and imports with `unsupported imports`), and emits valid Coda Wire v1 JSON on
stdout:

- **Zero-cost linear erasure**: erases every `state` and `own` parameter,
  result and block/edge operand and drops `split`/`merge` completely, densely
  renumbering SSA values in dominance order.
- **Non-escaping scalar `slot` promotion (mem2reg)**: promotes dead,
  single-block and loop/diamond multi-block non-escaping `slot`s accessed at a
  uniform scalar width (`i8`/`i16`/`i32`/`i64`/`f32`/`f64`, with width masking
  for `i8`/`i16`) directly into SSA values and block arguments. Modules whose
  slots all promote away omit `"memory"` completely.
- **Owned-memory flat-memory lowering**: non-promoted `slot`s lower to fixed
  frame offsets allocated once in block 0 via `f2_rt_frame_enter` and reclaimed
  on `return`/`return_as`/`tail`. `alloc`/`free` lower to a free-list + bump
  heap allocator (`f2_rt_alloc`/`f2_rt_free`) above any existing flat memory,
  branching cleanly to the `alloc` OOM edge on shortage and guarding original
  flat-memory operations against reaching runtime pages.
- **Multi-outcome lowering**: `["or", ...]` functions, `return_as`, `invoke`
  and `tail` lower to `(i32 outcome_tag, <per-type pooled result slots...>)`
  plus `switch` on `outcome_tag`.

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
| [rt_state.lyr](rt_state.lyr), [rt_num.lyr](rt_num.lyr) | Runtime arena layout, flat memory/stream/charge actions and Wire v1 integer arithmetic |
| [rt_objs.lyr](rt_objs.lyr) | Runtime object table, monotonic generations, slot reuse, init bitmap and owned ops |
| [rt_req.lyr](rt_req.lyr), [rt_run.lyr](rt_run.lyr) | Request parser, entry object synthesis, function linker and F2 stepping interpreter |
| [lower_plan.lyr](lower_plan.lyr), [lower_rt.lyr](lower_rt.lyr) | Slot promotion analysis, frame layout, outcome pooling and Wire v1 runtime helpers |
| [lower_inst.lyr](lower_inst.lyr), [lower_end.lyr](lower_end.lyr), [lower_emit.lyr](lower_emit.lyr) | F2 instruction, ending and top-level Wire v1 JSON lowering |
| [verify_main.lyr](verify_main.lyr), [eval_main.lyr](eval_main.lyr), [lower_main.lyr](lower_main.lyr) | `//coda/ownership:verify`, `evaluate` and `lower` entry points |

See [Suite 82](../../tests/compiler/coda/ownership/README.md) for all 15
`F2.01`–`F2.15` scenarios, runtime evaluation, lowering and mutant controls.
