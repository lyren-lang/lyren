# Checked next-dialect terms in Coda Wire v1

This filter (`next_coda`) lowers a checked module of the next dialect directly to
[Coda Wire v1](../../coda/graph/README.md) JSON without passing through S0 or B0.

Like [`next_module`](../modules/README.md), it reads the marked image produced by
request `M` of [`lsp_check`](../elaborate/README.md) followed by the tree image
from request `I` of `lsp_parse`. Settle the unit with `lsp_settle` first so all
deferred type, coverage and proof checks have succeeded.

```bash
printf I | cat - module.lyr > request && lsp_parse < request > tree
printf M | cat - tree > request && lsp_check < request > marked
printf C | cat - marked tree > request && lsp_settle < request # accepted
cat marked tree | next_coda > module.json
printf P | cat - marked tree | next_coda > program.json
```

When stdin starts with `'P'` (Program mode), `next_coda` requires a root `main`
function of `()` returning a supported value type, renames the user's `main`
internally, and emits only `"main"` (`() -> ()`) as the module's export. When
`main` returns an [exit](../.x/spec/30-execution.md#program-entry)
(`let exit := ( | success | failure u8 )`), Program mode emits the portable F0
process service import `rt_exit` (`["start", "exit"]`), calls user's `main`,
and exits with `0` for `success` or the `u8` status for `failure c` with no
`value ...\n` output (and no `"memory"` field for pure/log-only units). For any
other printable result type, it wraps `main` with Wire v1 `write` actions and
decimal-printing helpers so the compiled binary prints the exact
`value <result>\n` format of `lyr exec`. Any missing or non-unit entry refuses
with `unsupported entry@<offset>`. A `main`
that may fail refuses with `unsupported effects@<offset>`: a failure is a trap
here, and the program would end without the `main failed with zero_divisor` of the
evaluator. A unit that needs flat memory refuses with `unsupported memory@<offset>`.
Host `io` operations such as `argument` continue refusing cleanly with
`unsupported effects@<offset>`, since `argument` allocates flat-memory `string`
values and requires a stderr error contract for non-UTF-8 arguments.

The allocator of flat memory only moves a cursor through 1 MiB and never frees. The
program traps at the end of that memory, without a word, after 262,143 cells of one
word in all, also when only one of them is in use at a time. Program mode may take
these units once

1. a call that ends gives back what it allocated, as in the S0 generator, and
2. the end of the memory has a name: `fail oom` where the row has it, and a line on
   standard error with a status of its own where it does not, as for a full stack.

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
| Flat tuples and labeled products `(a, b)`, `(x := a, y := b)` | Concatenated words (multiple inputs/results) |
| Records & `new t` (including constructor clauses `new t with \| ...`) | Flattened field words in declaration order; `new t` without clauses is zero-cost, while `new t with \| ...` lowers each input-head candidate group to an internal Wire v1 function; supports default initializers, field projection `r.x`, and record/`new` patterns |
| `option t` | `(i32 tag, <t words>)` (`0` = `none` with zeroed payload, `1` = `some`) |
| `result t e`, `never` | `(i32 tag, <t words>, <e words>)` (`0` = `err`, `1` = `ok`); `never` is 0 words |
| Anonymous sums `(a \| b)` (`inl`, `inr`) | `(i32 tag, <a words>, <b words>)` (`0` = `inl`, `1` = `inr`); pure words, supports nested unions, pattern matching, and Program-mode printing |
| Inline sums (enums, tagged unions, and sums recursing only through `box` or `vector`, monomorphic, mutual & parameterized) | `(i32 tag, <ctor_0 words>, <ctor_1 words>, ...)` with cycle-safe validation through `box`/`vector` handles |
| Recursive sums, also those that hold each other (`sum_handle`, monomorphic & parameterized) | Single `i32` word: odd `tag * 2 + 1` for nullary constructors (zero alloc), 4-byte-aligned flat-memory address `[i32 tag, <payload words...>]` for payload constructors |
| `cell t`, `ref t`, `mut (cell/atomic/box/recursive sum/array/slice/vector)` | `cell t` is a single `i32` flat-memory address holding flattened `t`; `cell.get`/`cell.set`/`cell.replace` lower to `load32`/`store32`, and to `load64`/`store64` for an `i64`; `ref t` shares `t`'s representation |
| `atomic t` (`t` in `u8`..`i64`), `atomic.new`, `load`, `store`, `swap`, `fetch_{add,sub,and,or,xor,min,max}`, `fence` | Coda [Flat F3](../../coda/graph/atomics.md) atomic forms (`atomic_load`, `atomic_store`, `atomic_rmw`, `atomic_cas`, `fence`); `atomic t` is a single naturally aligned `i32` flat-memory address (8-byte aligned via `heap_alloc8` for `u64`/`i64`); narrow signed (`i8`/`i16`) results are sign-extended; `fetch_min`/`fetch_max` lower to an `atomic_cas` loop with failure order `relaxed`; `atomic.fence` emits `fence` without requesting `"memory"` |
| `box t` (`box e`, `box.init e`, `box p` patterns) | Single `i32` flat-memory address holding flattened `t`; `box.init` reserves before evaluating `e`; `box p` patterns unpack and match the boxed payload |
| `array t n` (`[a, b]`, `stack.array t n`, `xs[i]`, `xs[i] := e`) | Single `i32` flat-memory address holding `n` contiguous flattened elements; `stack.array` allocates zero-initialized flat memory, and one that the memory cannot hold refuses with `unsupported memory@<offset>`; bounds checked via `check`; taking a copyable `array t n` by value allocates fresh flat memory and copies its words, more than 32 bytes with `copy`, and so does each array in a taken option, result, tuple, record or sum and in an element |
| `slice t`, `slice t n` (`xs[a..b]`, `mut xs[a..b]`, `slice.len`, `slice.get`, `slice.at`) | Two `i32` words `(ptr, len)`; zero-copy sub-slicing (`ptr + from * stride`, `to - from`), bounds-checked `slice.get` returning `option`, and `slice.at` |
| `vector t`, `provider` (`arena n`, `vector.empty_in`, `push`, `pop`, `len`, `capacity`, `view`) | `vector t` is a single `i32` header address `[buf_ptr, len, cap, prov_ptr]`; `provider` is a 4-byte `[remaining_slots]` cell; `alloc_error` is 0 words; doubling growth with provider budget checks and `err (elem, oom)` on exhaustion. A constant that holds a `provider` and a push of an element type with one value but words of its own (`fin 1`, `array t 0`, a sum with one constructor) refuse with `unsupported type@<offset>` |
| `string`, `str` (literals, raw, multiline, `"a ${x} b"` interpolation, `string.view`, `str.len`, `str.get`) | Single `i32` flat-memory pointer to `[i32 byte_len, u8 bytes...]` (4-byte aligned); plain string literals (and interpolated fragments over 32 bytes) are deduplicated into Coda F0 `"data"` at fixed addresses with zero runtime allocation; works inside tuples, records, `option`, `result`, `cell`, `box`, arrays, vectors, and recursive sums |
| Function values & closures (`a -> b`, `\| x -> ...`, captures, partial application, over-application, higher-order calls) | Coda [P2](../../coda/graph/references.md) typed function references (`["fn", [inputs], [results]]`, `["ref", name]`, `["call_ref", ...]`, `["tail_ref", ...]`) for internal SSA function values as `(fn_ref, env_ptr)` pairs (`env = 0` for non-capturing functions so pure modules omit `"memory"`, flat-memory env for capturing lambdas and partial applications, `cl_trap_<k>` placeholders for `none`/inactive variants, and direct `call_ref`/`tail_ref` dispatch with no `cl_apply_<d>` switch table); falls back seamlessly per arrow type to closed defunctionalization (1-word `i32` odd tag `fn_tag * 2 + 1` or `[fn_tag, <caps...>]` heap env with `cl_apply_<d>` dispatchers) when an arrow type crosses an exported module boundary (forbidden by P2 `G10`), enters flat memory (`cell`/`box`/`array`/`slice`/`vector`/recursive sum/closure env), or uses mixed/partial indirect arity |
| Flat memory (`"memory": 16`, F0 `"data"`) | Emitted only when the module executes loads/stores, static strings, or string helpers (zero overhead for pure modules); bump cursor offset from `4` at address `0` with `lt_u` + `check` bounds guard; when static strings are interned, `"data"` emits one segment starting at `0` holding the initial cursor offset followed by the deduplicated 4-byte-aligned string records |
| `+`, `-`, `*`, `&`, `\|`, `^`, `~` | Wrapping Coda ops + width normalization |
| `checked.{add,sub,mul}`, `overflowing.{add,sub,mul}`, `saturating.{add,sub,mul}` | Exact overflow detection across `u1..u64` and `i1..i64` returning `option t`, `bool`, or clamped `t` |
| `div`, `mod`, `quot`, `rem` | Unsigned `div_u`/`rem_u`; signed `div_s`/`rem_s` with floor adjustment for `div`/`mod` and narrow `INT_MIN / -1` normalization |
| `<<`, `>>` | Explicit `lt_u count width` -> `switch` -> `trap` guard on every dynamic count (`rule.md` & `semantics_shift`); literal counts `< width` skip the guard |
| `<`, `>`, `<=`, `>=`, `=`, `decide_bool`, `!` | Signed/unsigned integer comparisons and unsigned byte-wise string comparisons (`rt_str_cmp`) in Coda (`i32` `0`/`1`) |
| `&&`, `\|\|` | Short-circuiting `switch` and join block |
| `match` | Sorted Wire v1 `switch` for unguarded `bool`/`i32` literals and `option`/`result`/sum tags with plain payloads; sequential tests for guards, `i64`/`u64` literals, tuples/records, and nested patterns |
| `log e` | Plain string literals (single-line, multiline, raw) emit direct Wire v1 `write` actions without flat memory; interpolated and dynamic `string` values call `rt_str_log`, matching `next_observe` (`print_spelled`) + `\n` |
| Direct calls, pipelines (`\|>`), tail calls | `call` and `tail` (preserving constant stack for self and mutual recursion, including fallible functions sharing the same failure row in the same order) |
| Catchable `fail e`, `with attempt (e)`, `with (attempt E) (e)`, `let _ := with attempt;`, `x?` | Explicit Wire v1 tagged return values and edges: `(i32 tag, <B>, <E>)` with `1` = ok / `0` = err for single-failure functions, and `(i32 tag, <B>, <E_0>, ..., <E_{k-1}>)` with `0` = ok / `1..k` = err for multi-failure functions (up to 16 distinct payload types); `with attempt` over multiple failures injects into the canonical right-nested `(E1 \| (E2 \| ...))` sum, while `with (attempt E)` catches only `E` and propagates other failures outward — never traps for catchable user failures |
| Explicit integer conversions (`u8 x`, `i64 y`, ...) | `wrap`, `extend_u`, `extend_s` or identity |
| Multi-module units | Earlier closed modules lower as mangled internal helpers in one Wire v1 module; only the final module exports `{pub}` and `main` |
| `main : () -> exit` in Program mode (`let exit := ( \| success \| failure u8 )`) | Coda [F0](../../coda/graph/imports.md#services-of-the-process) `["start", "exit"]` import (`rt_exit`) with `success` -> `0` and `failure c` -> `c`; prints no `value ...\n` line, omits `"memory"` when pure/`log`-only, and runs on all six Linux targets and WASI Preview 1 (`compile_wasi`) |
| Effects | Pure, `log`, `state` (including `state r`), `diverge`, `alloc`, `sync`, single- and multi-payload catchable `fail E_1, ..., fail E_k` (up to 16 distinct supported payload types), and built-in trap failures `fail zero_divisor`, `fail invalid_shift`, `fail bounds`, `fail oom` (any uncaught `fail` on `main` is refused in Program mode; catching built-in trap failures with `attempt` is refused) |

All `{pub}` declarations (and `main` if declared) of the final module are exported.
Exported names must satisfy the Wire v1 name rule `^[a-z][a-z_0-9]{0,95}$`. Private
names outside that rule and declarations from imported modules are mangled to
`fn_<index>`.

## Forms for memory

An `i64` in flat memory takes one `load64` or `store64`. A processor of 32 bits gets
them from [narrow](../../coda/graph/halves.md) in halves. `copy` moves arrays of plain
words, texts of more than 32 bytes, and static interpolation fragments over 32 bytes.
On x86-64 it costs about 100 ns if its source was stored just before, so a shorter range
takes loads and stores. [Start data](../../coda/graph/data.md) (`"data"`) holds
deduplicated plain string literals (and interpolation fragments over 32 bytes) together
with the initial bump cursor at address `0`, so static-only string modules need no
`rt_str_alloc` or runtime stores (note that a [board](../../coda/system/README.md#a-board)
still refuses `"data"` as `unsupported data`). These forms are left out:

| Form | Reason |
| --- | --- |
| `copy` in a vector that grows | At most 10 % faster, only on x86-64, and a larger module |
| `fill` | Nothing to fill. New memory is zero, since none is used twice |

## Files

[coda.files](coda.files) lists the sources in binding order:

1. [memory.lyr](memory.lyr) sets the 4 MiB arena budget.
2. [output.lyr](output.lyr) buffers Wire v1 JSON and validates/formats names.
3. [types.lyr](types.lyr) checks and flattens supported types, sums, records and effects.
4. [builder.lyr](builder.lyr) builds per-function SSA/CFG blocks.
5. [func_print.lyr](func_print.lyr) renumbers their values and blocks in
   dominance-preserving emission order, and prints Wire v1 JSON.
6. [heap.lyr](heap.lyr) implements the flat-memory bump allocator (including
   8-byte-aligned allocation for 64-bit atomics), multi-word loads and stores of
   8, 32 and 64 bits, `cell`/`box` operations, and recursive-sum nodes.
7. [atomics.lyr](atomics.lyr) lowers `atomic t`, `atomic.new`, `load`, `store`,
   `swap`, `fetch_{add,sub,and,or,xor,min,max}` (CAS loop for min/max), and
   `fence` to Wire v1 Flat F3 atomic forms.
8. [data.lyr](data.lyr) interns deduplicated static string records and emits the
   F0 `"data"` segment with the pre-initialized bump cursor at address `0`.
9. [arrays.lyr](arrays.lyr) implements flat-memory arrays (`[a, b]`,
   `stack.array`), indexing/writes (`xs[i]`, `xs[i] := e`), and slices
   (`xs[a..b]`, `slice.len`/`get`/`at`).
10. [vectors.lyr](vectors.lyr) implements arena providers (`arena n`),
    growable vectors (`vector.empty_in`/`push`/`pop`/`len`/`capacity`/`view`),
    and general `len`.
11. [strings.lyr](strings.lyr) lowers plain and interpolated string literals (via
    [text.lyr](../syntax/text.lyr) and [fragments.lyr](../syntax/fragments.lyr)),
    dynamic `log`, string equality/ordering, and `string.view`/`str.len`/`str.get`.
12. [str_rt.lyr](str_rt.lyr) emits on-demand Wire v1 `rt_str_*` helpers for
    allocation, copying (more than 32 bytes with `copy`), decimal formatting, byte comparison, and spelled printing.
13. [numerals.lyr](numerals.lyr) parses 64-bit integer literals and dispatches float literals.
14. [floats.lyr](floats.lyr) lowers strict `f32`/`f64` literals (rounding once via [literals.lyr](../interpret/literals.lyr)), arithmetic, ordering, `ieee.equal`/`bits.equal`, `bits.*`, and conversions to Wire v1 F1 instructions.
15. [ops.lyr](ops.lyr) lowers arithmetic, bitwise, shift (with guards), division,
    comparison, logical and conversion operations.
16. [bounded.lyr](bounded.lyr) lowers `checked`/`overflowing`/`saturating` arithmetic
    and plain-literal `log "..."`.
17. [adts.lyr](adts.lyr) lowers zero fillers, `option`, `result`, sums,
    records (with default initializers), projections and pattern classification.
18. [effects_rows.lyr](effects_rows.lyr) validates and collects catchable
    multi-failure rows, checks `(E1 | E2)` union membership, and implements
    structural type equality.
19. [effects.lyr](effects.lyr) lowers single- and multi-payload catchable
    `fail e`, `with attempt` / `with (attempt E)` / `let _ := with attempt;`,
    `x?`, and tagged-return calling/propagation conventions.
20. [matches.lyr](matches.lyr) lowers patterns and `match` expressions.
21. [closures.lyr](closures.lyr) collects captures and lowers lambdas, first-class
    function references, partial/over-applications, and closure dispatch calls.
22. [closure_emit.lyr](closure_emit.lyr) emits lifted `cl_<id>` closures,
    partial-application wrappers, and `cl_apply_<d>` dispatchers.
23. [refs.lyr](refs.lyr) interns Coda P2 `["fn", ...]` signatures and emits
    `ref` / `call_ref` / `tail_ref` indirect calls, declaration trampolines,
    and `cl_trap_<k>` placeholder functions.
24. [ref_plan.lyr](ref_plan.lyr) runs the pre-pass P2 eligibility analysis over
    exports, flat-memory containers, captures, and curried arities.
25. [expressions.lyr](expressions.lyr) lowers expressions, sequences, `let`
    bindings, tuples, calls and tail calls.
26. [unions.lyr](unions.lyr) lowers anonymous sums `(a | b)` (`inl`/`inr`),
    copies of values that hold flat-memory arrays, and nominal types with
    constructor clauses.
27. [program_print.lyr](program_print.lyr) checks printable Program-mode types
    and emits CFG/SSA value-printing IR for scalars (including `f32`/`f64`),
    `string`/`str`, tuples, labeled products, `new t` (including constructor
    clauses), records, record families, `option`, `result`, `(a | b)`, and copy
    sums.
28. [float_rt.lyr](float_rt.lyr) emits on-demand memory-free Wire v1 `rt_f32`
    and `rt_f64` formatting helpers for Program mode.
29. [host.lyr](host.lyr) emits Coda F0 `["start", "exit"]` process service
    imports and the `main : () -> exit` wrapper body for Program mode.
30. [program.lyr](program.lyr) implements Program mode (`P`), entry validation,
    and Wire v1 runtime helper and `main` wrapper emission.
31. [main.lyr](main.lyr) is the filter entry point.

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
