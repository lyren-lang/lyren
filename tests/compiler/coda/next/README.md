# Next-dialect lowering to Coda Wire v1

Suite 75 tests [`next_coda`](../../../../lyren/coda/README.md) end-to-end.

1. Every program in [programs.txt](programs.txt) (and its sibling program
   tables, including [float_programs.txt](float_programs.txt),
   [atomic_programs.txt](atomic_programs.txt) and
   [instance_programs.txt](instance_programs.txt)) runs through
   `lsp_parse` (`I`), `lsp_check` (`M`), `lsp_settle` (`C`), `next_coda`, and
   `//coda/graph:verify`. Its `main` value in `//coda/graph:evaluate` is
   compared directly against the Lyren reference evaluator (`next_run` +
   `next_observe`).
2. Every row in [cases.txt](cases.txt) is checked in `//coda/graph:evaluate`, after
   `//coda/graph:optimize` (re-verified with `//coda/graph:verify`), after
   `//coda/graph:halves`, which writes it without an `i64` for processors of 32 bits,
   and in compiled WebAssembly (`//coda/graph:compile` + the Wasm reference engine).
   Every row in [float_cases.txt](float_cases.txt), [ref_cases.txt](ref_cases.txt),
   and [atomic_cases.txt](atomic_cases.txt) runs the same checks except
   `//coda/graph:halves`, which does not support floats, references, or atomic forms.
   The rows of [lane_cases.txt](lane_cases.txt), whose programs compute with
   [vectors](../../../../lyren/elaborate/lanes.md), run in the interpreter, before and after
   `//coda/graph:optimize`, and as native programs for x86-64. The engine knows no vectors, so
   [lane_tests.lyr](../../../../.x/lane_tests.lyr) runs each program as a component in Wasmtime
   and compares its `main`. `lane_wide` has vectors of 256 and 512 bits.
3. Selected cases are wrapped with [`wrap.lyr`](../machine/wrap.lyr), lowered
   to standalone Linux x86-64 binaries with `//coda/targets:x64_linux`, executed
   natively, and compared with `//coda/graph:evaluate`.
4. Every program in [entry_programs.txt](entry_programs.txt) and
   [frame_programs.txt](frame_programs.txt) runs through
   `next_coda` Program mode (`P`), `//coda/graph:verify`, `//coda/graph:optimize` (`all`),
   `//coda/graph:verify`, `//coda/graph:compile_wasi`, and `//coda/targets:x64_linux`,
   executes natively, and compares exact stdout, stderr and exit status against the
   Lyren reference evaluator (`P`), covering normal values, `main : () -> exit`
   entries lowered through the F0 `["start", "exit"]` import, uncaught
   prelude/user failures (`main failed with ...\n` via `send` on stream 2 and
   `stop 1`, which WebAssembly lacks), layouts, and frames with cells, arrays, `mut`
   places and closures. [frames.lyr](frames.lyr) runs 10,000,000 tail calls that pass an
   array and 1,000,000 that make a cell and an array, each in 64 bytes of room, and
   1,000,000 tail calls of a generic function over an array in 192.
   In [`forward_frames`](memory_programs.txt) four cells are live at once.
   Both modes need four 64-byte frames and the answer is 20. Library mode
   needs the last edge to account for the fourth frame. Program mode has
   six rows in the frame graph. With 13 buckets the program entry and the
   row for calls through references share buckets 0 and 1 with `main` and
   `first`. Both lookups must compare the full function id.
   [entry_refusals.lyr](entry_refusals.lyr) holds
   what Program mode refuses. Missing or non-unit `main` entries and non-printable
   results or failure payloads refuse with `unsupported entry@<offset>`, bare `fail`
   and an unsupported host effect refuse with `unsupported effects@<offset>`, and the
   bump heap and a frame in a recursion that is no tail call refuse with
   `unsupported memory@<offset>`: the native runs of `fill` show the end of that memory.
5. Every module in [refusals.txt](refusals.txt) is accepted by `lsp_settle` and
   refused cleanly by `next_coda` with exit 1 and the expected verdict and
   source offset.
6. The `semantics_shift` negative control mutates `next_coda` to drop the
   dynamic shift count guard (`ir_end_switch` -> `ir_end_jump`) and verifies
   that `shift_left 1 32` stops trapping and returns `1` instead, confirming
   that the test detects a missing shift guard.
