# Checked next-dialect terms in Coda

This filter (`next_coda`) lowers a checked module of the next dialect directly to a module
of [Coda](../../coda/graph/README.md) in [Wire v2](../../coda/graph/wire.md), without
passing through S0 or B0.

Like [`next_module`](../modules/README.md), it reads the marked image produced by
request `M` of [`lsp_check`](../elaborate/README.md) followed by the tree image
from `lsp_parse` (request `I`, or `J` for [JSPI](../build/web/jspi.md#coda)).
Settle type, coverage and proof checks with `lsp_settle` first.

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
cat marked tree | next_coda > module.cw
printf P | cat - marked tree | next_coda > program.cw
coda_dis < module.cw
```

`//coda/graph:coda_dis` prints such a module as [text](../../coda/graph/dis.md).

When stdin starts with `'P'` (Program mode), `next_coda` requires a root `main`
function of `()` returning a printable value type or an
[exit](../.x/spec/30-execution.md#program-entry), renames the user's `main`
internally, and emits only `"main"` (`() -> ()`) as the module's export:

- A normal printable result writes `value <result>\n` to stdout via
  `write` actions and decimal-printing helpers, matching `lyr exec`. An array prints in
  a loop, and the generated wrapper gives `main` the room for its elements, in a result
  or a failure.
- An `exit` result calls the F0 process service `rt_exit` (`start exit`)
  with `0` (`success`) or the `u8` status (`failure code`), without printing a
  value or asking for `memory`.
- A `main` with catchable failures (including prelude failures `zero_divisor`,
  `invalid_shift`, `bounds`, `out_of_range`, `oom`, and printable user failures)
  writes `main failed with <value>\n` to stderr via `send` on stream 2
  (preserving order behind `write`) and ends with `stop 1`.
- A `main` with `io` can write to both streams and read its arguments, see
  [host.md](host.md).

Any missing or non-unit entry, or non-printable result or failure payload,
refuses with `unsupported entry@<offset>`. Bare `fail` or
unsupported effect families refuse with `unsupported effects@<offset>`. A unit whose
cells, arrays, slices, `mut` places and closures all lie in frames runs directly, with
`enter`, `room` and `leave`. Boxes and
vecs come from a heap behind the frames and go back to it when their owner ends, see
[requests.lyr](requests.lyr). A literal without holes is start data and takes nothing from
a heap, so a program can read, compare, log and give it.
Behind the `P` the input may have an `E` for a program that runs on Linux x86-64, an `M` for
one on [macOS](host.md#what-a-failed-write-reports), or an `I` or a `J` for a [command of
WASI](command.md), and then one byte from 1 to 64, the pages of the memory; without it a
program with such a heap has 4096, and one for WASI 1,023. With an `E` or an `M` a program can
[read files and its input](files.md#a-program-for-a-processor).
Recursive drop can use unbounded stack. Programs refuse recursive boxes and vecs.
Libraries never free them. See [owner cycles](owner_cycles.lyr). Programs refuse
both the bump heap (recursive sums, atomics, escaping closures) and non-tail
recursion needing a frame with `unsupported memory@<offset>`. A non-tail recursive
function without a frame of its own keeps a synthetic 8-byte charge and 960 KiB of
room so the native stack bound accepts deep calls beside frame users. Commands have
neither limit. See [stack capacity](../.x/spec/31-cost.md#depth-and-effects).

The flat 1 MiB bump heap traps silently after 262,143 one-word cells even if only
one stays live. Program mode needs reclamation on return as in the S0 generator
and [typed refusal](../.x/spec/25-placement.md#backing-storage). Only the
[host entry](../.x/spec/30-execution.md#program-entry) maps failure to exit.

## Wire v2

The bytes are those that `//coda/graph:optimize` [writes](../../coda/graph/wire.md#the-way-back)
for the same graph, without the optional names. `verify` has not seen the module here. The
[literals](../../coda/graph/wire.md#the-way-back) stand in the operands, so a literal takes
no step of a run.

A module can have 4,095 functions, 512 signatures, 16,384 constants and 65,536 places that
name a constant, a type or a function. More answer `limit steps`. A module within these
limits can still be too large for the
[reader](https://github.com/ubugeeei-prod/lyren/issues/3819).

[wire2_code.lyr](wire2_code.lyr) writes each function as soon as its records are complete.
The numbers of constants, types and functions follow from the order of the whole tables,
so a body leaves gaps for them until the last function is there.

[wire2_write.lyr](wire2_write.lyr) appends the completed bodies after the
originals. The ranges between gaps go through [a copy loop](output.lyr)
for whole words, then up to three bytes, and the caller advances its
cursor once per range. Only a missing byte sets the overflow flag. The
final bodies must still leave room for the small sections.
[Suite 75](../../tests/compiler/coda/next/pairs.lyr) has a module of 507 functions
with 1,017 constants, most of whose numbers take two bytes.

[Constant lookup](wire2.lyr) uses the high 15 bits of the hash for the
first slot. When the halves of a 64-bit value change together, the sum
of the low half and 31 times the high half can stay fixed. Mix in the
high half again to choose an odd increment. On each collision, multiply
the slot by five and add the increment modulo 32,768. This visits every
slot before repeating. At most half are occupied. Check both halves
and the type on a hit and keep the row number from the first insertion.

[wire2_tables.lyr](wire2_tables.lyr) sorts row numbers for names, signatures of
one height and constants. It takes an ascending or descending run at a time and
reverses descending runs. A table already in either order needs one comparison
per adjacent pair. Every run except a possible last singleton has at least two
rows, so halving the bound on runs takes at most 13 splits for 16,384 rows.
Each merge copies the left run into the first half of the constant hash table.
All constants have been interned by then. The rows themselves stay in place.

Names with the same initial byte use the first such name as a pivot. Store
a key in the field that will hold the name number. Its four bytes, most
significant first, are the initial byte, a rank and the first two bytes
after the common prefix with the pivot, padded with zeros. For a prefix
of length `n`, a name at or below the pivot gets rank `n`. A greater name
gets `255 - n` since matching more of the pivot puts it earlier. Stop at
125 matching bytes and give those names rank 125. Names that tie on the
key share the first `n` bytes. Compare their original suffixes from there.
For names and encoded types whole words only establish equality. The first
unequal byte or the end of a shorter prefix decides the order.

## World mode

`printf W | cat - marked tree api.wit | next_coda` makes a module for a component whose
[world](../build/next.md#components) is `api.wit`. The answer has two parts for
[`compile_component`](../../coda/component/README.md#the-world-of-the-source), which reads
`api.wit` between them. First comes a world with all that the source offers, then the
module. [Worlds of a source](world.md) says what is offered and which functions stand around
those of the source.

## Refusals

Any construct outside the supported fragment exits with status 1 and prints one
refusal line (`unsupported <reason>@<offset>`) with no part of a module on stdout.

A partial application is `unsupported memory` if it would hold a value made for a
`ref`, `mut` or `slice` input, as in `add (box 40)`, which it may outlive, or an input
that owns something, which nothing would drop. `lyr build` then uses the S0 generator
where that takes the unit. Library mode has no other way.
So is a loan of a [constant](constants.lyr) that has other words than one address, as a
pair of an array and a number, if a second fill of its place would differ.
A constant array has [a place that lasts](#lent-constants), so `sum table` may hold a
loan of it. One without an array is a value made at the call, so `add five` is refused.

## Lent constants

A program has an array of numbers as start data, if each one is written as a number.
[tables.lyr](tables.lyr) puts its bytes among the texts, so a loan is an address and costs
nothing. For any other constant array, and for all of a library, the first loan fills its
place in static memory, and a word behind the array says so. A loop that reads a table then
costs the same for any length. These are the retired instructions of 2,000,000 turns with `table[n & k]` on an Apple M5 Pro, for a table of
`k + 1` words:

| Words | A fill at each loan | One fill |
| ---: | ---: | ---: |
| 4 | 64 M | 41 M |
| 64 | 599 M | 40 M |
| 256 | 2,139 M | 41 M |

A constant of another type, as a record with an array, is made again at each loan.

## Supported fragment

For a [range-restricted integer conversion](../.x/spec/30-execution.md#operation-preconditions)
with a handler for `out_of_range`, [keep both halves](long_ints.lyr) of a
128-bit operand until the check succeeds. Between signed types the discarded
bits must all copy the new sign. Otherwise only nonnegative values fit, and
all bits beyond the available magnitude must be zero.

| Next dialect | Coda |
| --- | --- |
| `bool` | `i32` (`0` = `false`, `1` = `true`) |
| `()` | zero words |
| `u1`..`u32`, `fin n` | `i32`, zero-extended in high bits |
| `i1`..`i32` | `i32`, sign-extended in high bits |
| `u33`..`u64` | `i64`, zero-extended in high bits |
| `i33`..`i64` | `i64`, sign-extended in high bits |
| `u128`, `i128` | Two `i64`, the low half first. Both use [unsigned magnitude division](long_divide.lyr) for [the four rounding operations](../.x/spec/16-division.md). [Checked and saturating operations](long_bounded.lyr) include both halves in the overflow test. |
| `f32`, `f64` (strict `float 32`, `float 64`; literals, `+`, `-`, `*`, `/`, `<`, `>`, `<=`, `>=`, `f32.round` and `f64.round` on supported integers, `ieee.equal`, `bits.equal`, `bits.{u32,u64,f32,f64}`) | Coda [F1](../../coda/graph/floats.md) `f32` and `f64` (`const`, `fadd`/`fsub`/`fmul`/`fdiv`, `feq`/`flt`/`fle`, `from_u`/`from_s`, `bits`/`from_bits`); flat-memory loads/stores round-trip through `bits`/`from_bits`; Program mode formats finite, subnormal, `-0`, `inf`, `-inf`, and `nan` values matching `lyr exec`. `float 16`, `float 128`, `fast f32`/`fast f64`, and `fma` refuse cleanly |
| `simd t n` for the integers of 8 to 64 bits, `f32` and `f64`, masks and direct comparisons of `simd.count_true` | As many `v128` as the lanes fill, with the [vector forms](../../coda/graph/vectors.md) of Coda, see [below](#vectors-of-lanes) |
| Flat tuples and labeled products `(a, b)`, `(x := a, y := b)` | Concatenated words (multiple inputs/results) |
| Records & `new t` (including constructor clauses `new t with \| ...`) | Flattened field words in declaration order; `new t` without clauses is zero-cost, while `new t with \| ...` lowers each input-head candidate group to an internal Coda function; supports default initializers, field projection `r.x`, also of `new (x : t)`, and record/`new` patterns |
| `option t` | `(i32 tag, <t words>)` (`0` = `none` with zeroed payload, `1` = `some`) |
| `result t e`, `never` | `(i32 tag, <t words>, <e words>)` (`0` = `err`, `1` = `ok`); `never` is 0 words |
| Anonymous sums `(a \| b)` (`inl`, `inr`) | `(i32 tag, <a words>, <b words>)` (`0` = `inl`, `1` = `inr`); pure words, supports nested unions, pattern matching, and Program-mode printing |
| Inline sums (enums, tagged unions, and sums recursing only through `box` or `vec`, monomorphic, mutual & parameterized) | `(i32 tag, <ctor_0 words>, <ctor_1 words>, ...)` with cycle-safe validation through `box`/`vec` handles |
| Recursive sums, also those that hold each other (`sum_handle`, monomorphic & parameterized) | Single `i32` word: odd `tag * 2 + 1` for nullary constructors (zero alloc), 4-byte-aligned flat-memory address `[i32 tag, <payload words...>]` for payload constructors |
| `cell t`, `ref t`, `mut t` (general `mut` places and nested field/index loans) | `cell t` and `mut` local places live in the function's charge-addressed frame (`enter`/`room`/`leave`), stored using Chapter 24 layout (`load8`/`load16`/`load32`/`load64` and matching stores); `ref t` shares `t`'s representation. A function whose result is a `mut t` gives the address of the place. That holds for a sum with nodes too, so an assignment to `later : mut list` in an arm is a store into the node. `match`, a block or a `with` that gives such a loan anywhere else than at the end of a function, and a value that holds one, as `some x`, refuse with `unsupported expression@<offset>` |
| `atomic t` (`t` in `u8`..`i64`), `atomic.new`, `load`, `store`, `swap`, `fetch_{add,sub,and,or,xor,min,max}`, `fence` | Coda [Flat F3](../../coda/graph/atomics.md) atomic forms (`atomic_load`, `atomic_store`, `atomic_rmw`, `atomic_cas`, `fence`); `atomic t` is a single naturally aligned `i32` flat-memory address (8-byte aligned via `heap_alloc8` for `u64`/`i64`); narrow signed (`i8`/`i16`) results are sign-extended; `fetch_min`/`fetch_max` lower to an `atomic_cas` loop with failure order `relaxed`; `atomic.fence` emits `fence` without requesting `"memory"` |
| `box t` (`box e`, `box.init e`, `box p` patterns) | Single `i32` flat-memory address from the power-of-two (`8 * 2^k`) free-list allocator holding `t` in Chapter 24 layout (blocks with `align > 8` request `size + align` and store the raw block start at `aligned - 4`); `box.init` reserves before evaluating `e` and frees the raw block on failure unwind; OOM drops the inner value and raises `fail oom` (or traps if discharged); `box p` destructures owned or borrowed boxes |
| `array t n` (`[a, b]`, `stack.array t n`, `xs[i]`, `xs[i] := e`) | Single `i32` address in the charge-addressed frame holding `n` contiguous elements at their Chapter 24 stride; `stack.array` zeroes its frame slice via `fill` (since reused frames are not zero); bounds checked via `check`; owned inputs copy to the top of the callee's frame (overlap-safe across tail calls, so `turn` runs in one frame), and returned arrays use hidden destination passing, as do arrays in a failure payload |
| `layout c/packed/(align n) t`, `mem.size_of`, `mem.align_of`, `mem.offset_of` | Computed by the shared Chapter 24 layout engine (`extents.lyr`, `layouts.lyr`, `layout.lyr`), including niche-encoded `option` and packed/aligned records |
| `slice t`, `slice t n` (`xs[a..b]`, `mut xs[a..b]`, `slice.len`, `slice.get`, `slice.at`) | Two `i32` words `(ptr, len)`; zero-copy sub-slicing (`ptr + from * stride`, `to - from`), bounds-checked `slice.get` returning `option`, and `slice.at` |
| `vec t`, `provider` (`arena n`, top-level constant `provider`, `vec.empty_in`, `push`, `append`, `pop`, `truncate`, `len`, `capacity`, `view`, `xs[a..b]`, `mut xs[a..b]`) | `vec t` has an inline 16-byte header `[buf_ptr, len, cap, prov_ptr]` in frame storage (or inline in its owning container); `provider` is a 4-byte `[remaining_slots]` counter in frame storage (or an 8-byte `[cached_ptr, counter]` fixed slot for top-level constants); `alloc_error` is 0 words; doubling growth checks the provider and requests the new buffer via `rt_req_alloc` before deducting slots or freeing the old buffer (`rt_req_free`), rolling back to `err (elem, oom)` on either provider or flat-memory OOM; `append` requests room for all items at once in the same way, so a refusal adds none, and `truncate` drops the last item first; zero-byte elements (`fin 1`, single-constructor sums) take 0 buffer bytes; a range is a slice of the buffer as it is once both bounds have run, checked against the length and not the capacity. A provider is the address of its counter, so a function that makes one in its frame and whose result or failure can hold a provider or a function refuses with `unsupported memory@<offset>` |
| Drops & move tracking (`drop x`, scope exit, reassignment, conditional moves, unwind) | Per-type non-recursive `rt_drop_<k>` helpers (0 frame bytes) drop owned non-cyclic `box`/`vec` values and containers in reverse acquisition order at scope exit, reassignment (`mut`/`cell.set`), `drop x`, and failure unwind; conditional moves across `match`/`attempt`/`&&`/`||` promote to a 1-bit frame drop flag; tail calls drop pending live bindings before `tail` (or demote to an ordinary call if an argument borrows a live drop). A part that moves out of a record or a tuple, also out of a `mut` place, leaves the rest with the entry |
| `string`, `str` (literals, raw, multiline, `"a ${x} b"` interpolation, `string.view`, `str.len`, `str.get`, `str.bytes`) | `str` is two `i32` words, where its bytes start and their number, and `string` a single `i32` flat-memory pointer to `[i32 byte_len, u8 bytes...]` (4-byte aligned); plain string literals (and interpolated fragments over 32 bytes) are deduplicated into Coda F0 `"data"` at fixed addresses with zero runtime allocation; a text with holes in Program mode is [an owned block](data.md#texts-that-a-program-joins) that its drop gives back; works inside tuples, records, `option`, `result`, `cell`, `box`, arrays, vecs, and recursive sums. `str.bytes` gives the [same two words](#octets-of-a-text) as a slice |
| Function values & closures (`a -> b`, `\| x -> ...`, captures, partial application, over-application, higher-order calls) | Coda [P2](../../coda/graph/references.md) typed function references (`["fn", [inputs], [results]]`, `["ref", name]`, `["call_ref", ...]`, `["tail_ref", ...]`) for internal SSA function values as `(fn_ref, env_ptr)` pairs (`env = 0` for non-capturing functions so pure modules omit `"memory"`, an env for capturing lambdas and partial applications, in the frame when it cannot escape and in the bump heap otherwise, with each part at its own alignment; a captured array, or a value with a place in it as a record with a cell, is copied there, so a body with `state` or with a letter in its effects refuses it, and so does one whose result may lend it, and an array whose elements do not copy always refuses; a loan of a cell, a vec or an array is its address there, but any other loan is a copy of what it lends, so one with a cell in it refuses with `unsupported memory` wherever it would go to memory, and a partial application whose result may lend an array or a vec of such a copy refuses, too; `cl_trap_<k>` placeholders for `none`/inactive variants, and direct `call_ref`/`tail_ref` dispatch with no `cl_apply_<d>` switch table); falls back seamlessly per arrow type to closed defunctionalization (1-word `i32` odd tag `fn_tag * 2 + 1` or `[fn_tag, <caps...>]` heap env with `cl_apply_<d>` dispatchers) when an arrow type crosses an exported module boundary (forbidden by P2 `G10`), enters memory (`cell`/`box`/`array`/`slice`/`vec`/recursive sum/closure env), moves an array or a cell, or uses mixed/partial indirect arity |
| Frame memory, request heap & flat memory (`"memory"`, `"room"`) | A [core library](../build/web/core.md) adds a page-aligned host buffer (1 MiB by default) after the layout below. Other targets emit memory only when needed. Program-mode and bump-free modules reserve `[0..4100)` for `rt_err`, `[4160..4800)` for the 640-byte request-allocator and constant-provider header, `[4800..4800+room)` for charge-addressed frames (`enter`/`room`/`leave`, reclaimed before every `return` and `tail`), and `[round_up(4800+room, 64)..pages*65536)` for the `8 * 2^k` request heap. The places of lent constants, a multiple of 64 bytes, stand in front of the request header, which moves up by them with all behind it. In Program mode the static strings start at `4160`, and all behind them moves up by the room of the literals in the source, a multiple of 64; mixed bump-heap Library modules keep the bump heap in `[4..1 MiB)`, the 640-byte request header at `[1 MiB..1049216)`, frames above `1049216`, and the request heap behind the frames, as World mode always does; outside of Program mode static strings make one `"data"` segment from `0` with the initial cursor and the deduplicated 4-byte-aligned records |
| `+`, `-`, `*`, `&`, `\|`, `^`, `~` | Arithmetic wraps to the declared width. Binary bitwise operations preserve zero or sign extension. `~` flips just the declared bits for unsigned types and the whole word for signed types. See the [width tests](../../tests/compiler/coda/next/README.md). |
| `checked.{add,sub,mul}`, `overflowing.{add,sub,mul}`, `saturating.{add,sub,mul}` | Exact overflow detection across `u1..u64` and `i1..i64` returning `option t`, `bool`, or clamped `t` |
| `div`, `mod`, `quot`, `rem` | Unsigned `div_u`/`rem_u`; signed `div_s`/`rem_s` with floor adjustment for `div`/`mod` and narrow `INT_MIN / -1` normalization. With a written divisor 2^k, `div` and `mod` of a type with a sign are `shr_s` and `&` |
| `u64 (u128 a * u128 b >> 64)` with two `u64` | `mul_high_u`, and no `u128` in between |
| `<<`, `>>` | Explicit `lt_u count width` -> `switch` -> `trap` guard on every dynamic count (`rule.md` & `semantics_shift`); literal counts `< width` skip the guard. `>>` fills with the sign bit for a signed type, `shr_s`, and with zeros for others, `shr_u` |
| `<`, `>`, `<=`, `>=`, `=`, `decide_bool`, `!` | Signed/unsigned integer comparisons and unsigned byte-wise string comparisons (`rt_str_cmp`) in Coda (`i32` `0`/`1`) |
| `&&`, `\|\|` | Short-circuiting `switch` and join block |
| `match` | Sorted `switch` for unguarded `bool`/`i32` literals and `option`/`result`/sum tags with plain payloads; sequential tests for guards, `i64`/`u64` literals, tuples/records, and nested patterns |
| `log e` | Plain string literals (single-line, multiline, raw) emit direct `write` actions without flat memory, [spelled](spelled.lyr) by the compiler; interpolated and dynamic `string` values call `rt_str_log`, matching `next_observe` (`print_spelled`) + `\n` |
| `print e`, `println e` | As `log e`, with the bytes as they are: direct `write` actions or `rt_str_raw`, then `\n` for `println`. `debug e` writes to the [error output](host.md#the-error-output) in Program mode and refuses with `unsupported expression@<offset>` elsewhere |
| Direct calls, pipelines (`\|>`), tail calls | `call` and `tail` (preserving constant stack for self and mutual recursion, including fallible functions sharing the same failure row in the same order). A loan from a declared function whose inputs are no loans of this frame is none either |
| Catchable `fail e`, prelude failures (`zero_divisor`, `invalid_shift`, `bounds`, `out_of_range`, `oom`), multi-failure rows, `with attempt (e)`, `with (attempt E) (e)`, `let _ := with attempt;`, `x?` | Explicit tagged return values `(i32 tag, <shared columns>)` (`0` = `ok`, `1..K` = failures in canonical order, up to 16), with as many `i32`, `i64`, `f32`, `f64` and function-reference columns as the payload with the most of each needs; `with attempt` builds right-nested anonymous sums for multi-failure rows; `result B E` as data keeps `1` = `ok`, `0` = `err`; what a payload holds in the frame, as an array, a `cell` or the header of a `vec`, is copied into the room of the caller before the frame is left, and the result and the failures share that room; `check`/`trap` stays only where the checker discharged a proof outside the failure row |
| Explicit integer conversions (`u8 x`, `i64 y`, ...) | `wrap`, `extend_u`, `extend_s` or identity, with runtime range checks raising `out_of_range` when `fail out_of_range` is handled |
| Multi-module units | Earlier closed modules lower as mangled internal helpers in one module; only the final module exports `{pub}` and `main` |
| `main : () -> exit` in Program mode (`let exit := ( \| success \| failure u8 )`) | Coda [F0](../../coda/graph/imports.md#services-of-the-process) `["start", "exit"]` import (`rt_exit`) with `success` -> `0` and `failure c` -> `c`; prints no `value ...\n` line, omits `"memory"` when pure/`log`-only, and runs on all six Linux targets and WASI Preview 1 (`compile_wasi`) |
| Generic declarations & reachable-only lowering | Worklist-driven monomorphization from `main` (Program mode) or `{pub}`/`main` roots (Library mode); unreachable declarations are never instantiated or refused. Specializes type parameters, effect row parameters (`e`), compile-time `{n : nat}` index parameters, higher-order/known-callee fallible arguments (also a [partial application](partials.lyr)), and non-growing direct or mutual generic recursion (`gi_<k>`). Each instance gets its own call-graph node (`"room"`) and failure row. A module with such a declaration has the dispatchers `cl_apply` only and no references of P2. Exported `{pub}` generic functions, a type parameter that stands for a `mut` loan, a type of 1024 nodes or more, as repeated calls of a generic function make it, a type function that is not the outermost constructor of its result, and growing polymorphic recursion (`nest a -> nest (a, a)`) refuse with `unsupported generic@<offset>` |
| Effects | Pure, `log`, `state` (including `state r`), `diverge`, `alloc`, `sync`, and any combination of catchable `fail E` (including prelude failures `zero_divisor`, `invalid_shift`, `bounds`, `out_of_range`, `oom`, up to 16 distinct domains per function row). In Program mode also [`io`](host.md) |

Library mode exports the last file’s `{pub}` declarations and any `main`.
[Core requests](../build/web/core.md#compiler-path) take public roots and
add `host_buffer() -> (u32, u32)` for the byte offset and length.
Exports must match `^[a-z][a-z_0-9]{0,95}$`. [The compiler](output.lyr) gives
imported declarations and private names outside that rule a fresh `fn_<index>`.

## Forms for memory

### Choosing a provider

`with (alloc p) (e)` lets `p` serve what `e` requests, also in the functions that it calls,
and puts the surrounding provider back on every exit. A body that may request is for
Program mode, see [providers.md](providers.md).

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

For a 32- or 64-bit `simd.lane` of a `simd.splat` of the same shape,
[the reader](lane_ops.lyr) can take the original value. Through a
`simd.sqrt` made for that read it takes one scalar root. Every lane has
the same result. A root bound earlier can have other readers and stays
a vector. See [lane_orders](../../tests/compiler/coda/next/lane_programs.txt)
for a change of shape and the one-lane root in `env.std.math.sqrt`.

A comparison can use `simd.count_true` directly against another count or a
natural literal that fits in 32 bits, in either order. The count is at most
the number of lanes. [lanes.lyr](lanes.lyr) masks unused bits just as for
`simd.any` and adds pairs of counts until each word has one total.
Returning the `nat` or storing it still needs a representation for exact numbers.

The filter also refuses lanes of `u128`, `f16` and
`fast f32` as `unsupported type`, and an exported function that takes or gives a vec. A
program with vecs goes to WebAssembly, x86-64 and aarch64, since the lowerers for other
processors [do not have them](../../coda/graph/vectors.md#the-other-tools) yet.

On x86-64 a function that has AVX2 joins the two halves of a `simd f32 8` into
[one register](../../coda/arch/x64/README.md#avx2). Everywhere else it does the same with two.

### Octets of a text

`str.bytes s` copies nothing. Its two words are those of the text, so a NUL or a character of
several bytes needs no care, and the empty text gives a slice of length 0. A range of it goes to `simd.load` like one of an array.

The slice is an alias of the text. Equal literals share one record in the start data, and
nothing protects those bytes when a program runs. Three rules keep them as they are:

- The checker refuses a write through a slice without `mut`, also by `simd.store`, and it
  takes no `mut` of `str.bytes s`.
- No helper changes a record after it has filled it.
- Start data stays. World calls and [eligible core exports](../build/web/core.md#temporary-storage-across-calls)
  return temporary storage only when the host cannot reach it through their results.

A program that [joins texts](data.md#texts-that-a-program-joins) counts such a slice as a loan.

### Features of the processor

[`cpu.find avx2`](../elaborate/features.md) is the instruction
[`feature`](../../coda/graph/features.md), whose answer is the tag of the option. The evidence
takes no word. `env.target.find` gives `none`, since no profile promises a feature yet.

Coda wants a test in front of each call of a function that needs a feature. A Lyren program
can keep the evidence in a record, or hand on a function that takes it, so the test may be far
away. Each function with a `has avx2` among its inputs is therefore two in a module:

| Function | What it does |
| --- | --- |
| `fn_has_<name>`, with `"needs":["x86_64.avx2"]` | The work |
| `<name>` | Asks once more and goes to the first one with a tail call. It traps on a `no`, which no checked program sees |

A function that has the feature itself calls the first one. `embed` puts the second one into
its callers, and behind a test the optimizer drops the question. So no loop asks.

A type can hold the evidence through a letter, as in `t -> t`. Then the function for
`t := has avx2` needs the feature as well.

### Flat memory

An `i64` in flat memory takes one `load64` or `store64`, 16-bit values take
`load16`/`store16`, and 8-bit values take `load8`/`store8`. A processor of 32 bits gets
64-bit accesses from [narrow](../../coda/graph/halves.md) in halves. `copy` moves arrays,
texts of more than 32 bytes, and static interpolation fragments over 32 bytes.
On x86-64 it costs about 100 ns if its source was stored just before, so a shorter range
takes loads and stores. `fill` clears a `stack.array`, since a frame is used again and is
not zero then. [Start data](../../coda/graph/data.md) (`"data"`) holds
deduplicated plain string literals and interpolation fragments over 32 bytes.
Library and World modes put the initial bump cursor at address `0`. In Program
mode the records start at `4160`, after the error buffer, with no cursor.
Static literals need no `rt_str_alloc` or runtime stores. A
[board](../../coda/system/README.md#a-board) still refuses `"data"` as
`unsupported data`. These forms are left out:

| Form | Reason |
| --- | --- |
| `copy` in a vec that grows | At most 10 % faster, only on x86-64, and a larger module |

## Files

The [source guide](sources.md) follows [coda.files](coda.files) in binding order,
from the arena and output buffers to the Wire v2 writer.

[properties.lyr](properties.lyr) comes before the builder. It lists what this filter
relies on beyond a form. A node, a builtin, a type or an effect that it does not know is
unsupported, because the functions that dispatch on them refuse the rest. A known form can
still get a new rule: the checker lets its values copy, an element takes no storage, or a
constant names one place. So each such property has a list there, and a form that is not on
it is refused. `lower_expr` takes a value and asks `coda_hands_on`. Only a loan may use
`lower_lent`, which reads an address without a second owner. A value of type `ref` or `mut`
hands on the place that it lends, since a copy would end with its frame. One that moves has
one owner too, but its place can get a new value, and arrays and cells are written where they
are. So what moves out of it, also as a [part](parts.lyr), gets memory from `lower_own_room`.

For a [cell](../.x/spec/21-resources.md), the two reads differ. When the checked
result of `cell.replace` is an array, [lower_cell_write](heap.lyr) saves it in a
fresh frame slot before the store. The caller can take that slot. The address
from `cell.get` still points into the cell, so a value taken there needs a copy.
In [cell_snapshot](../../tests/compiler/coda/next/union_programs.txt) the seven
arrays of 37,449 words use all 1,048,572 bytes available for slots. [One more
word per array](../../tests/compiler/coda/next/refusals.txt) still fails at the
last read. [cell_snapshot_order](../../tests/compiler/coda/next/entry_array_programs.txt)
checks which write the replacement sees through a pipe.

[Suite 75](../../tests/compiler/coda/next/replay.lyr) verifies lowered modules with
`//coda/graph:verify`, evaluates them with `//coda/graph:evaluate`, cross-checks them
against the Lyren reference evaluator, compiles them to WebAssembly and Linux x86-64,
optimizes them, and checks the `semantics_shift` negative control.
