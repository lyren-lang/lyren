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
   [`inst_interleaved`](instance_programs.txt) calls two functions at two
   types each, then repeats all four calls with new values. The answer is 36
   and [the instance check](frames.lyr) requires exactly four specializations.
   [`nominal_slots`](union_programs.txt) calls constructors at positions 7
   and 8, on opposite sides of a byte boundary in the queue flags.
   In [`str_data_slots`](string_programs.txt), a call and a cell make the
   declaration scan use the first word of the table. The empty string,
   `ksg` and `tdo` then hash to slot zero. [The data check](frames.lyr)
   expects one record per string at addresses 4, 8 and 16, with a bump
   cursor of 20. Duplicating a record can still give the right answer, 42.
   [`ref_visits`](ref_programs.txt) puts a record with a function field
   inside a sum, then stores that sum in an array. The
   [P2 scan](../../../../lyren/coda/ref_plan.lyr) has already visited both
   declarations outside memory. Revisiting them for the array lets the
   first handler add 7 to 5.
   In [`ref_domains`](ref_programs.txt), the bounds 2, 256 and 510 share
   a bucket. The functions stored in arrays return 7 and 19. The third
   returns 5. The result 71905 encodes each value in a separate pair
   of digits so a swap changes the answer. [The reference checks](replay.lyr)
   also require `tail_ref` for the third function even if all three
   would give the right answer with tags.
   [`ref_dispatch`](ref_programs.txt) puts a partial application and a
   lambda with domain `fin 256` beside a lambda with domain `fin 65777`.
   The bounds have the same remainder modulo 65521. The first pair
   returns 12 and 3. The last returns a `u64` just above 2³²,
   which earns 8 only if all its bits survive. The result is 1238.
   In [`fn_targets`](closure_programs.txt), declaration 0 and closure
   tag 0 each take two arguments before the last one. Tag 1 takes one.
   All three partial applications share bucket 2. The last calls give
   4, 8 and 7. Ignoring the target flag gives 477. Looking only at the
   newest entry exhausts the table while closing the dispatchers.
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
   and compares its `main`. `lane_wide` has vectors of 256 and 512 bits. `lane_features` asks for
   [AVX2](../../../../lyren/coda/README.md#features-of-the-processor) and gives the same on both ways.
3. Selected cases are wrapped with [`wrap.lyr`](../machine/wrap.lyr), lowered
   to standalone Linux x86-64 binaries with `//coda/targets:x64_linux`, executed
   natively, and compared with `//coda/graph:evaluate`.
4. Every program in [entry_programs.txt](entry_programs.txt),
   [frame_programs.txt](frame_programs.txt) and
   [request_programs.txt](request_programs.txt) runs through
   `next_coda` Program mode (`P`), `//coda/graph:verify`, `//coda/graph:optimize` (`all`),
   `//coda/graph:verify`, `//coda/graph:compile_wasi`, and `//coda/targets:x64_linux`,
   executes natively, and compares exact stdout, stderr and exit status against the
   Lyren reference evaluator (`P`), covering normal values, `main : () -> exit`
   entries lowered through the F0 `["start", "exit"]` import, uncaught
   prelude/user failures (`main failed with ...\n` via `send` on stream 2 and
   `stop 1`, which WebAssembly lacks), layouts, and frames with cells, arrays, `mut`
   places and closures, and boxes, vectors and providers with their drops: at the end of a
   scope, by a new value, by a move in one arm only and by a failure. [frames.lyr](frames.lyr) runs 10,000,000 tail calls that pass an
   array and 1,000,000 that make a cell and an array, each in 64 bytes of room, and
   1,000,000 tail calls of a generic function over an array in 192. It gives a program one
   or two pages of memory, makes and drops 50,000 vectors of 64 elements and 100,000
   boxes there, catches `fail oom`, and sees a push give its element back. With a `next_coda`
   whose `rt_req_free` keeps no block, the same program ends with `main failed with oom`.
   In [`forward_frames`](memory_programs.txt) four cells are live at once.
   Both modes need four 64-byte frames and the answer is 20. Library mode
   needs the last edge to account for the fourth frame. Program mode has
   six rows in the frame graph. With 13 buckets the program entry and the
   row for calls through references share buckets 0 and 1 with `main` and
   `first`. Both lookups must compare the full function id.
   In [`cycle_frames`](memory_programs.txt), only `main` allocates a cell.
   The call from `step` to `hub` forces a frame on both and on `back`,
   which can reach that call and return through `hub`. The caller `outside`
   stays frameless. The generated `deep_frames` program reaches its one
   cell through 512 functions, needs 64 bytes of room and returns 11.
   [entry_refusals.lyr](entry_refusals.lyr) holds
   what Program mode refuses. Missing or non-unit `main` entries and non-printable
   results or failure payloads refuse with `unsupported entry@<offset>`, bare `fail`
   and an unsupported host effect refuse with `unsupported effects@<offset>`, and the
   bump heap (`string`, a recursive sum), a box in a type that holds itself and a frame in a
   recursion that is no tail call refuse with
   `unsupported memory@<offset>`: the native runs of `fill` show the end of that memory.
   In `kept_inner_box`, searching `outer` reaches `nums`, which holds
   itself through a box. The next search starts at `nums` and must visit
   it again. Reusing the first search's marks gives `limit depth` at
   `box nil` instead of the required memory refusal.
5. Every module in [refusals.txt](refusals.txt) is accepted by `lsp_settle` and
   refused cleanly by `next_coda` with exit 1 and the expected verdict and
   source offset.
6. [formats.lyr](formats.lyr) asks `next_coda` for each program above in Wire v2 too and
   compares it with what `//coda/graph:convert` makes of the JSON, byte by byte. Where
   `convert` refuses vectors, `next_coda` has to refuse them as well. The refusals have to
   be the same in both formats, and World mode has to refuse Wire v2. A generated module
   of 420 functions nearly fills the buffer for JSON. It also shows that there is memory
   for the texts of `next_coda`, which come out of the same room as its tables.
7. The `semantics_shift` negative control mutates `next_coda` to drop the
   dynamic shift count guard (`ir_end_switch` -> `ir_end_jump`) and verifies
   that `shift_left 1 32` stops trapping and returns `1` instead, confirming
   that the test detects a missing shift guard.
