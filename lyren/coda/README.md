# Checked next-dialect terms in Coda Wire v1

This filter (`next_coda`) lowers a checked module of the next dialect directly to
[Coda Wire v1](../../coda/graph/README.md) JSON without passing through S0 or B0.

Like [`next_module`](../modules/README.md), it reads the marked image produced by
request `M` of [`lsp_check`](../elaborate/README.md) followed by the tree image
from request `I` of `lsp_parse`. Settle the unit with `lsp_settle` first so all
deferred type, coverage and proof checks have succeeded.

For a unit with `comptime`, the native driver uses the same marks from `M`
and the [valued tree](../interpret/stages.md) from request `K` of `next_run`.
The original group keeps its type mark. The appended literal has none.
[numerals.lyr](numerals.lyr) accepts a checked `u64` group containing a
number, with or without the `u64` prefix. Other staged values still go
through the generator when this filter refuses them.

```bash
printf I | cat - module.lyr > request && lsp_parse < request > tree
printf M | cat - tree > request && lsp_check < request > marked
printf C | cat - marked tree > request && lsp_settle < request # accepted
cat marked tree | next_coda > module.json
printf P | cat - marked tree | next_coda > program.json
```

When stdin starts with `'P'` (Program mode), `next_coda` requires a root `main`
function of `()` returning a printable value type or an
[exit](../.x/spec/30-execution.md#program-entry), renames the user's `main`
internally, and emits only `"main"` (`() -> ()`) as the module's export:

- A normal printable result writes `value <result>\n` to stdout via Wire v1
  `write` actions and decimal-printing helpers, matching `lyr exec`.
- An `exit` result calls the F0 process service `rt_exit` (`["start", "exit"]`)
  with `0` (`success`) or the `u8` status (`failure code`), without printing a
  value or requiring `"memory"`.
- A `main` with catchable failures (including prelude failures `zero_divisor`,
  `invalid_shift`, `bounds`, `out_of_range`, `oom`, and printable user failures)
  writes `main failed with <value>\n` to stderr via Wire v1 `send` on stream 2
  (preserving order behind `write`) and ends with `stop 1`.

Any missing or non-unit entry, or non-printable result or failure payload,
refuses with `unsupported entry@<offset>`. So does a payload with a text or a
float in it, since their printers write to stdout only. Bare `fail` or
unsupported effect families refuse with `unsupported effects@<offset>`. A unit whose
cells, arrays, slices, `mut` places and closures all lie in frames runs directly, with
`"room"`, `enter`, `room` and `leave`. One that needs the bump heap, which never frees
(`box`, `vector`, `string`, a recursive sum, an atomic or a closure that escapes), still
refuses with `unsupported memory@<offset>`, and so does a recursion that is no tail call
and has a frame: how much room it may take is a question of
[issue 3575](https://github.com/ubugeeei-prod/lyren/issues/3575). Host `io` operations such
as `argument` continue refusing cleanly with `unsupported effects@<offset>`, since
`argument` allocates flat-memory `string` values and requires a stderr error contract for
non-UTF-8 arguments. The compiler for WebAssembly has neither `send` nor `stop`, so it
refuses a `main` that may fail.

The allocator of flat memory only moves a cursor through 1 MiB and never frees. The
program traps at the end of that memory, without a word, after 262,143 cells of one
word in all, also when only one of them is in use at a time. Program mode may take
these units once

1. a call that ends gives back what it allocated, as in the S0 generator, and
2. the end of the memory has a name: `fail oom` where the row has it, and a line on
   standard error with a status of its own where it does not, as for a full stack.

## World mode

`printf W | cat - marked tree api.wit | next_coda` makes a module for a component whose
[world](../build/next.md#components) is `api.wit`. The answer has two parts for
[`compile_component`](../../coda/component/README.md#the-world-of-the-source), which reads
`api.wit` between them. First comes a world with all that the source offers, then the module.

- A `{pub}` declaration of the final module is offered if WIT has its types: `bool`, `u8` to
  `u64`, `i8` to `i64`, `f32`, `f64`, `string`, and `str` as an input. A name with an upper
  case letter, a word that starts with a digit, or one of this filter's own prefixes is not.
- An offered function whose name is a word of `api.wit` is a root. The filter lowers a
  function only if a root reaches it, so neither a text nor an unsupported form of another
  function comes into the way. If there is no root, there is no module.
- A function with a string gets a function around it, since a `string` is one address here
  and two words in the Canonical ABI. `cabi_realloc` makes room for the inputs.
- Each `cabi_post_NAME` sets the cursor of the memory back and clears what the call used.
  This is sound because a constant makes its value again at each use, so no address
  outlives a call.

[Suite 84](../../tests/compiler/coda/api/README.md) holds this mode to modules of sources
that have nothing but what a world needs.

## Refusals

Any construct outside the supported fragment exits with status 1 and prints one
refusal line (`unsupported <reason>@<offset>`) with no partial JSON on stdout.

## Supported fragment

| Next dialect | Coda Wire v1 |
| --- | --- |
| `bool` | `i32` (`0` = `false`, `1` = `true`) |
| `()` | zero words |
| `u1`..`u32`, `fin n` | `i32`, zero-extended in high bits |
| `i1`..`i32` | `i32`, sign-extended in high bits |
| `u33`..`u64` | `i64`, zero-extended in high bits |
| `i33`..`i64` | `i64`, sign-extended in high bits |
| `f32`, `f64` (strict `float 32`, `float 64`; literals, `+`, `-`, `*`, `/`, `<`, `>`, `<=`, `>=`, `ieee.equal`, `bits.equal`, `bits.{u32,u64,f32,f64}`) | Coda [F1](../../coda/graph/floats.md) `f32` and `f64` (`const`, `fadd`/`fsub`/`fmul`/`fdiv`, `feq`/`flt`/`fle`, `bits`/`from_bits`); flat-memory loads/stores round-trip through `bits`/`from_bits`; Program mode formats finite, subnormal, `-0`, `inf`, `-inf`, and `nan` values matching `lyr exec`. `float 16`, `float 128`, `fast f32`/`fast f64`, and `fma` refuse cleanly |
| `simd t n` for the integers of 8 to 64 bits, `f32` and `f64`, masks, all operations but `simd.count_true` | As many `v128` as the lanes fill, with the [vector forms](../../coda/graph/vectors.md) of Coda, see [below](#vectors-of-lanes) |
| Flat tuples and labeled products `(a, b)`, `(x := a, y := b)` | Concatenated words (multiple inputs/results) |
| Records & `new t` (including constructor clauses `new t with \| ...`) | Flattened field words in declaration order; `new t` without clauses is zero-cost, while `new t with \| ...` lowers each input-head candidate group to an internal Wire v1 function; supports default initializers, field projection `r.x`, and record/`new` patterns |
| `option t` | `(i32 tag, <t words>)` (`0` = `none` with zeroed payload, `1` = `some`) |
| `result t e`, `never` | `(i32 tag, <t words>, <e words>)` (`0` = `err`, `1` = `ok`); `never` is 0 words |
| Anonymous sums `(a \| b)` (`inl`, `inr`) | `(i32 tag, <a words>, <b words>)` (`0` = `inl`, `1` = `inr`); pure words, supports nested unions, pattern matching, and Program-mode printing |
| Inline sums (enums, tagged unions, and sums recursing only through `box` or `vector`, monomorphic, mutual & parameterized) | `(i32 tag, <ctor_0 words>, <ctor_1 words>, ...)` with cycle-safe validation through `box`/`vector` handles |
| Recursive sums, also those that hold each other (`sum_handle`, monomorphic & parameterized) | Single `i32` word: odd `tag * 2 + 1` for nullary constructors (zero alloc), 4-byte-aligned flat-memory address `[i32 tag, <payload words...>]` for payload constructors |
| `cell t`, `ref t`, `mut t` (general `mut` places and nested field/index loans) | `cell t` and `mut` local places live in the function's charge-addressed frame (`enter`/`room`/`leave`), stored using Chapter 24 layout (`load8`/`load16`/`load32`/`load64` and matching stores); `ref t` shares `t`'s representation. A function whose result is a `mut t` gives the address of the place. `match`, a block or a `with` that gives such a loan anywhere else than at the end of a function, and a value that holds one, as `some x`, refuse with `unsupported expression@<offset>` |
| `atomic t` (`t` in `u8`..`i64`), `atomic.new`, `load`, `store`, `swap`, `fetch_{add,sub,and,or,xor,min,max}`, `fence` | Coda [Flat F3](../../coda/graph/atomics.md) atomic forms (`atomic_load`, `atomic_store`, `atomic_rmw`, `atomic_cas`, `fence`); `atomic t` is a single naturally aligned `i32` flat-memory address (8-byte aligned via `heap_alloc8` for `u64`/`i64`); narrow signed (`i8`/`i16`) results are sign-extended; `fetch_min`/`fetch_max` lower to an `atomic_cas` loop with failure order `relaxed`; `atomic.fence` emits `fence` without requesting `"memory"` |
| `box t` (`box e`, `box.init e`, `box p` patterns) | Single `i32` flat-memory address in the bump heap holding `t` in Chapter 24 layout; `box.init` reserves before evaluating `e`; `box p` patterns unpack and match the boxed payload |
| `array t n` (`[a, b]`, `stack.array t n`, `xs[i]`, `xs[i] := e`) | Single `i32` address in the charge-addressed frame holding `n` contiguous elements at their Chapter 24 stride; `stack.array` zeroes its frame slice via `fill` (since reused frames are not zero); bounds checked via `check`; owned inputs copy to the top of the callee's frame (overlap-safe across tail calls, so `turn` runs in one frame), and returned arrays use hidden destination passing |
| `layout c/packed/(align n) t`, `mem.size_of`, `mem.align_of`, `mem.offset_of` | Computed by the shared Chapter 24 layout engine (`extents.lyr`, `layouts.lyr`, `layout.lyr`), including niche-encoded `option` and packed/aligned records |
| `slice t`, `slice t n` (`xs[a..b]`, `mut xs[a..b]`, `slice.len`, `slice.get`, `slice.at`) | Two `i32` words `(ptr, len)`; zero-copy sub-slicing (`ptr + from * stride`, `to - from`), bounds-checked `slice.get` returning `option`, and `slice.at` |
| `vector t`, `provider` (`arena n`, `vector.empty_in`, `push`, `pop`, `len`, `capacity`, `view`) | `vector t` is a single `i32` header address `[buf_ptr, len, cap, prov_ptr]`; `provider` is a 4-byte `[remaining_slots]` cell; `alloc_error` is 0 words; doubling growth with provider budget checks and `err (elem, oom)` on exhaustion; zero-byte elements (`fin 1`, single-constructor sums) take 0 buffer bytes. A constant that holds a `provider` refuses with `unsupported type@<offset>` |
| `string`, `str` (literals, raw, multiline, `"a ${x} b"` interpolation, `string.view`, `str.len`, `str.get`) | Single `i32` flat-memory pointer to `[i32 byte_len, u8 bytes...]` (4-byte aligned); plain string literals (and interpolated fragments over 32 bytes) are deduplicated into Coda F0 `"data"` at fixed addresses with zero runtime allocation; works inside tuples, records, `option`, `result`, `cell`, `box`, arrays, vectors, and recursive sums |
| Function values & closures (`a -> b`, `\| x -> ...`, captures, partial application, over-application, higher-order calls) | Coda [P2](../../coda/graph/references.md) typed function references (`["fn", [inputs], [results]]`, `["ref", name]`, `["call_ref", ...]`, `["tail_ref", ...]`) for internal SSA function values as `(fn_ref, env_ptr)` pairs (`env = 0` for non-capturing functions so pure modules omit `"memory"`, an env for capturing lambdas and partial applications, in the frame when it cannot escape and in the bump heap otherwise, `cl_trap_<k>` placeholders for `none`/inactive variants, and direct `call_ref`/`tail_ref` dispatch with no `cl_apply_<d>` switch table); falls back seamlessly per arrow type to closed defunctionalization (1-word `i32` odd tag `fn_tag * 2 + 1` or `[fn_tag, <caps...>]` heap env with `cl_apply_<d>` dispatchers) when an arrow type crosses an exported module boundary (forbidden by P2 `G10`), enters memory (`cell`/`box`/`array`/`slice`/`vector`/recursive sum/closure env), moves an array or a cell, or uses mixed/partial indirect arity |
| Frame memory & flat memory (`"memory"`, `"room"`) | Emitted only when needed (zero overhead for pure modules). Frame-only modules place charge-addressed frames above `[0..4100)` (`rt_err`) at address `4112` with exact call-graph `"room"` (`enter`/`room`/`leave`, reclaimed before every `return` and `tail`); mixed bump-heap modules keep the bump heap in `[4..1 MiB)` and place frames above `1 MiB`, as World mode always does; static strings make one `"data"` segment from `0` with the initial cursor and the deduplicated 4-byte-aligned records |
| `+`, `-`, `*`, `&`, `\|`, `^`, `~` | Wrapping Coda ops + width normalization |
| `checked.{add,sub,mul}`, `overflowing.{add,sub,mul}`, `saturating.{add,sub,mul}` | Exact overflow detection across `u1..u64` and `i1..i64` returning `option t`, `bool`, or clamped `t` |
| `div`, `mod`, `quot`, `rem` | Unsigned `div_u`/`rem_u`; signed `div_s`/`rem_s` with floor adjustment for `div`/`mod` and narrow `INT_MIN / -1` normalization |
| `<<`, `>>` | Explicit `lt_u count width` -> `switch` -> `trap` guard on every dynamic count (`rule.md` & `semantics_shift`); literal counts `< width` skip the guard |
| `<`, `>`, `<=`, `>=`, `=`, `decide_bool`, `!` | Signed/unsigned integer comparisons and unsigned byte-wise string comparisons (`rt_str_cmp`) in Coda (`i32` `0`/`1`) |
| `&&`, `\|\|` | Short-circuiting `switch` and join block |
| `match` | Sorted Wire v1 `switch` for unguarded `bool`/`i32` literals and `option`/`result`/sum tags with plain payloads; sequential tests for guards, `i64`/`u64` literals, tuples/records, and nested patterns |
| `log e` | Plain string literals (single-line, multiline, raw) emit direct Wire v1 `write` actions without flat memory; interpolated and dynamic `string` values call `rt_str_log`, matching `next_observe` (`print_spelled`) + `\n` |
| Direct calls, pipelines (`\|>`), tail calls | `call` and `tail` (preserving constant stack for self and mutual recursion, including fallible functions sharing the same failure row in the same order) |
| Catchable `fail e`, prelude failures (`zero_divisor`, `invalid_shift`, `bounds`, `out_of_range`, `oom`), multi-failure rows, `with attempt (e)`, `with (attempt E) (e)`, `let _ := with attempt;`, `x?` | Explicit Wire v1 tagged return values `(i32 tag, <shared columns>)` (`0` = `ok`, `1..K` = failures in canonical order, up to 16), with as many `i32`, `i64`, `f32`, `f64` and function-reference columns as the payload with the most of each needs; `with attempt` builds right-nested anonymous sums for multi-failure rows; `result B E` as data keeps `1` = `ok`, `0` = `err`; `check`/`trap` stays only where the checker discharged a proof outside the failure row |
| Explicit integer conversions (`u8 x`, `i64 y`, ...) | `wrap`, `extend_u`, `extend_s` or identity, with runtime range checks raising `out_of_range` when `fail out_of_range` is handled |
| Multi-module units | Earlier closed modules lower as mangled internal helpers in one Wire v1 module; only the final module exports `{pub}` and `main` |
| `main : () -> exit` in Program mode (`let exit := ( \| success \| failure u8 )`) | Coda [F0](../../coda/graph/imports.md#services-of-the-process) `["start", "exit"]` import (`rt_exit`) with `success` -> `0` and `failure c` -> `c`; prints no `value ...\n` line, omits `"memory"` when pure/`log`-only, and runs on all six Linux targets and WASI Preview 1 (`compile_wasi`) |
| Generic declarations & reachable-only lowering | Worklist-driven monomorphization from `main` (Program mode) or `{pub}`/`main` roots (Library mode); unreachable declarations are never instantiated or refused. Specializes type parameters, effect row parameters (`e`), compile-time `{n : nat}` index parameters, higher-order/known-callee fallible arguments, and non-growing direct or mutual generic recursion (`gi_<k>`). Each instance gets its own call-graph node (`"room"`) and failure row. A module with such a declaration has the dispatchers `cl_apply` only and no references of P2. Exported `{pub}` generic functions, a type parameter that stands for a `mut` loan, a type of 1024 nodes or more, as repeated calls of a generic function make it, and growing polymorphic recursion (`nest a -> nest (a, a)`) refuse with `unsupported generic@<offset>` |
| Effects | Pure, `log`, `state` (including `state r`), `diverge`, `alloc`, `sync`, and any combination of catchable `fail E` (including prelude failures `zero_divisor`, `invalid_shift`, `bounds`, `out_of_range`, `oom`, up to 16 distinct domains per function row) |

All `{pub}` declarations (and `main` if declared) of the final module are exported.
Exported names must satisfy the Wire v1 name rule `^[a-z][a-z_0-9]{0,95}$`. Private
names outside that rule and declarations from imported modules are mangled to
`fn_<index>`.

## Forms for memory

### Choosing a provider

`with (alloc r) (cons (5, rest))` evaluates `r` once. When `rest` is an existing
`box list`, the
[placement rule](../.x/spec/25-placement.md#finite-representation-and-costs)
puts `cons` in line. Even an empty arena suffices, and the list can outlive it.
See [RUN.UNIT.277 and .278](../.x/tests/evaluation/units/boxed_sums.lyr) and
[`boxed_scope` in suite 75](../../tests/compiler/coda/next/memory_programs.txt).

[The lowerer](properties.lyr) checks the whole body, including each payload. It
accepts numbers, truth values, `none`, locals it can pass on directly, tuples,
nullary constructors and inline sum constructors built from those forms.
Other bodies still give `unsupported expression` at `with`. In particular,
`cons (5, box nil)`, a payload constructor of a handle sum and calls that can
allocate need a way to charge the selected provider and report exhaustion.

### Vectors of lanes

A [`simd t n`](../elaborate/lanes.md) is a row of `v128`: one for `simd f32 4`, two for the
256 bits of a `simd f32 8` and four for the 512 of a `simd f32 16`. What stands in the last
one behind lane `n` can be anything, and no result depends on it.

The type of a mask does not say which numbers it comes from, so all masks of `n` lanes have
one form: the widest lanes of which `n` fit into one `v128`, or `i8` for more than 16. A
comparison of one full `v128` gives this form, and any other takes a shuffle. `next_coda`
keeps in mind which comparison a mask comes from, though. `simd.and`, `simd.or`,
`select_lanes`, `simd.any` and `simd.all` in the same function take the lanes as they were
compared, and `dead` drops the shuffle. So only a mask that goes through a call, a loop or
the memory pays for its one form.

| Next dialect | Coda |
| --- | --- |
| `v + w` and so on, `simd.min`, `simd.sqrt`, comparisons | One operation for each `v128` |
| `simd.shuffle` | One `shuffle` if the lanes of a result come from two `v128` at most, or else several |
| `simd.any`, `simd.all` | `vbits`, with the lanes behind the last one masked away |
| `simd.load`, `simd.store` | `load128` and `store128`, since an array lies in flat memory as a `v128` has its lanes. The rest behind the last full one moves lane by lane, so no access reaches past the last element |
| A vector or a mask in a record, a cell, an array or a closure | 16 bytes for each `v128` |
| `xs[at..at + 4]` | A comparison with the length, in front of the access. The passes of Coda drop it where they can show the range, as for `at := x & 60` and an array of 64 |

These are refused: `simd.count_true`, whose `nat` has no form here, lanes of `u128`, `f16` and
`fast f32` as `unsupported type`, and an exported function that takes or gives a vector. A
program with vectors goes to WebAssembly, x86-64 and aarch64, since the lowerers for other
processors [do not have them](../../coda/graph/vectors.md#the-other-tools) yet.

### Flat memory

An `i64` in flat memory takes one `load64` or `store64`, 16-bit values take
`load16`/`store16`, and 8-bit values take `load8`/`store8`. A processor of 32 bits gets
64-bit accesses from [narrow](../../coda/graph/halves.md) in halves. `copy` moves arrays,
texts of more than 32 bytes, and static interpolation fragments over 32 bytes.
On x86-64 it costs about 100 ns if its source was stored just before, so a shorter range
takes loads and stores. `fill` clears a `stack.array`, since a frame is used again and is
not zero then. [Start data](../../coda/graph/data.md) (`"data"`) holds
deduplicated plain string literals (and interpolation fragments over 32 bytes) together
with the initial bump cursor at address `0`, so static-only string modules need no
`rt_str_alloc` or runtime stores (note that a [board](../../coda/system/README.md#a-board)
still refuses `"data"` as `unsupported data`). These forms are left out:

| Form | Reason |
| --- | --- |
| `copy` in a vector that grows | At most 10 % faster, only on x86-64, and a larger module |

## Files

[coda.files](coda.files) lists the sources in binding order:

1. [memory.lyr](memory.lyr) sets the 5 MiB arena budget.
2. [output.lyr](output.lyr) buffers Wire v1 JSON (including `"memory"` and `"room"`)
   and validates/formats names.
3. [subst.lyr](subst.lyr) maintains the active type/index/effect/known-callee
   substitution environment during instance lowering and scans lambda failure rows.
4. [extents.lyr](../compiler/layout/extents.lyr), [layouts.lyr](../elaborate/layouts.lyr),
   [layout.lyr](layout.lyr), [layout_load.lyr](layout_load.lyr), and
   [layout_store.lyr](layout_store.lyr) implement Chapter 24 layout queries
   (`mem.size_of`/`align_of`/`offset_of`, `layout c/packed/(align n)`), niche-encoded
   options, and compact in-memory loads, stores, and overlap-safe copies.
5. [types.lyr](types.lyr) checks and flattens supported types, sums, records and effects.
6. [instances.lyr](instances.lyr) and [inst_match.lyr](inst_match.lyr) implement the
   reachable-only worklist, monomorphic instance interning (`gi_<k>`), call-site
   type/index/effect/known-callee extraction, and growing polymorphic recursion detection.
7. [builder.lyr](builder.lyr) builds per-function SSA/CFG blocks (including `enter`,
   `room`, `leave`, `fill`, `load16`, `store16`).
8. [func_print.lyr](func_print.lyr) renumbers their values and blocks in
   dominance-preserving emission order, and prints Wire v1 JSON.
9. [heap.lyr](heap.lyr) implements the flat-memory bump allocator (including
   8-byte-aligned allocation for 64-bit atomics), `cell`/`box` operations, and
   recursive-sum nodes. [layout.lyr](layout.lyr), [layout_load.lyr](layout_load.lyr) and
   [layout_store.lyr](layout_store.lyr) place values as chapter 24 says, and
   [frames.lyr](frames.lyr), [frame_calls.lyr](frame_calls.lyr), [frame_scan.lyr](frame_scan.lyr) and
   [frame_graph.lyr](frame_graph.lyr) give each function its frame, move owned arrays
   and cells between frames, and find the `"room"` of the whole graph of calls.
   After the last function, use the space for depth-first search to index
   the function ids. Replace each call target with its row once, so the
   search, cycle checks and frame sums all use the same rows.
   [Suite 75](../../tests/compiler/coda/next/README.md) checks forward calls
   whose ids share buckets with the two synthetic rows.
10. [atomics.lyr](atomics.lyr) lowers `atomic t`, `atomic.new`, `load`, `store`,
   `swap`, `fetch_{add,sub,and,or,xor,min,max}` (CAS loop for min/max), and
   `fence` to Wire v1 Flat F3 atomic forms.
11. [data.lyr](data.lyr) interns deduplicated static string records and emits the
   F0 `"data"` segment with the pre-initialized bump cursor at address `0`.
12. [arrays.lyr](arrays.lyr) implements arrays in frames (`[a, b]`,
   `stack.array`), places (`x`, `p.f`, `xs[i]`, assignments), and slices
   (`xs[a..b]`, `slice.len`/`get`/`at`).
13. [vectors.lyr](vectors.lyr) implements arena providers (`arena n`),
    growable vectors (`vector.empty_in`/`push`/`pop`/`len`/`capacity`/`view`),
    and general `len`.
14. [strings.lyr](strings.lyr) lowers plain and interpolated string literals (via
    [text.lyr](../syntax/text.lyr) and [fragments.lyr](../syntax/fragments.lyr)),
    dynamic `log`, string equality/ordering, and `string.view`/`str.len`/`str.get`.
15. [str_rt.lyr](str_rt.lyr) emits on-demand Wire v1 `rt_str_*` helpers for
    allocation, copying (more than 32 bytes with `copy`), decimal formatting, byte comparison, and spelled printing.
16. [err_rt.lyr](err_rt.lyr) emits on-demand Wire v1 `rt_err_*` helpers for
    Program-mode stderr formatting via `send` (stream 2).
17. [numerals.lyr](numerals.lyr) parses 64-bit integer literals and dispatches float literals.
18. [floats.lyr](floats.lyr) lowers strict `f32`/`f64` literals (rounding once via [literals.lyr](../interpret/literals.lyr)), arithmetic, ordering, `ieee.equal`/`bits.equal`, `bits.*`, and conversions to Wire v1 F1 instructions.
19. [lane_ops.lyr](lane_ops.lyr) holds the vector forms as rows of the builder,
    [lanes.lyr](lanes.lyr) lowers operations on [vectors and masks](#vectors-of-lanes), and
    [lane_moves.lyr](lane_moves.lyr) loads, stores and shuffles.
20. [ops.lyr](ops.lyr) lowers arithmetic, bitwise, shift (with guards), division,
    comparison, logical and checked conversion operations.
21. [bounded.lyr](bounded.lyr) lowers `checked`/`overflowing`/`saturating` arithmetic
    and plain-literal `log "..."`.
22. [adts.lyr](adts.lyr) lowers zero fillers, `option`, `result`, sums,
    records (with default initializers), projections and pattern classification.
23. [columns.lyr](columns.lyr) finds the word columns that the result and the
    failures of a function share, and packs and unpacks them.
24. [failures.lyr](failures.lyr) implements canonical failure-row sorting
    and structural type equality.
25. [effects.lyr](effects.lyr) lowers catchable `fail e`, prelude failures,
    multi-failure rows, `with attempt` / `with (attempt E)` / `let _ := with attempt;`,
    `x?`, and tagged-return calling/propagation conventions.
26. [matches.lyr](matches.lyr) lowers patterns and `match` expressions.
27. [closures.lyr](closures.lyr) collects captures and lowers lambdas, first-class
    function references, partial/over-applications, and closure dispatch calls.
28. [closure_emit.lyr](closure_emit.lyr) emits lifted `cl_<id>` closures,
    partial-application wrappers, and `cl_apply_<d>` dispatchers.
29. [refs.lyr](refs.lyr) interns Coda P2 `["fn", ...]` signatures and emits
    `ref` / `call_ref` / `tail_ref` indirect calls, declaration trampolines,
    and `cl_trap_<k>` placeholder functions.
30. [ref_plan.lyr](ref_plan.lyr) runs the pre-pass P2 eligibility analysis over
    exports, flat-memory containers, captures, and curried arities.
31. [loans.lyr](loans.lyr) tells the place that a name of type `mut t` lends from the
    value in it, and [expressions.lyr](expressions.lyr) lowers expressions, sequences,
    `let` bindings, tuples, calls and tail calls.
32. [unions.lyr](unions.lyr) lowers anonymous sums `(a | b)` (`inl`/`inr`),
    copies of values that hold flat-memory arrays, and nominal types with
    constructor clauses.
33. [program_print.lyr](program_print.lyr) checks printable Program-mode types
    and emits CFG/SSA value-printing IR (for stdout and stderr) for scalars (including `f32`/`f64`),
    `string`/`str`, tuples, labeled products, `new t` (including constructor
    clauses), records, record families, `option`, `result`, `(a | b)`, copy sums,
    and prelude failures.
34. [float_rt.lyr](float_rt.lyr) emits on-demand memory-free Wire v1 `rt_f32`
    and `rt_f64` formatting helpers for Program mode.
35. [host.lyr](host.lyr) emits Coda F0 `["start", "exit"]` process service
    imports and the end of a `main : () -> exit` for Program mode.
36. [world.lyr](world.lyr) implements World mode (`W`): what the source offers, the
    functions around those with a string, and the end of a call.
37. [reach.lyr](reach.lyr) finds the roots in the user's world.
38. [program.lyr](program.lyr) implements Program mode (`P`), entry validation,
    stderr failure reporting (`send` + `stop 1`),
    and Wire v1 runtime helper and `main` wrapper emission.
39. [main.lyr](main.lyr) is the filter entry point.

[properties.lyr](properties.lyr) comes before the builder. It lists what this filter
relies on beyond a form. A node, a builtin, a type or an effect that it does not know is
unsupported, because the functions that dispatch on them refuse the rest. A known form can
still get a new rule: the checker lets its values copy, an element takes no storage, or a
constant names one place. So each such property has a list there, and a form that is not on
it is refused. `lower_expr` takes a value and asks `coda_hands_on`. Only a loan may use
`lower_lent`, which reads an address without a second owner.

[Suite 75](../../tests/compiler/coda/next/replay.lyr) verifies lowered modules
with `//coda/graph:verify`, evaluates them with `//coda/graph:evaluate`, cross-checks them
against the Lyren reference evaluator, compiles them to WebAssembly and Linux
x86-64, optimizes them, and checks the `semantics_shift` negative control.
