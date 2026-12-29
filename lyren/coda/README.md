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
Behind the `P` the input may have an `M` for a program that runs on
[macOS](host.md#what-a-failed-write-reports), or an `I` or a `J` for a [command of
WASI](command.md), and then one byte from 1 to 64, the pages of the memory; without it a
program with such a heap has 4096, and one for WASI 1,023.
The drop of a type
that holds itself, such as a list of boxes, would call itself for each link and need any
amount of stack. So a program with such a box or vec refuses, and a library never
frees one, see [owner_cycles.lyr](owner_cycles.lyr). A program that needs the
bump heap, which never frees (a recursive sum, an atomic or a closure that escapes), still
refuses with `unsupported memory@<offset>`, and so does a recursion that is no tail call
and has a frame: how much room it may take is a question of
[issue 3575](https://github.com/ubugeeei-prod/lyren/issues/3575). A command has neither limit.

The allocator of flat memory only moves a cursor through 1 MiB and never frees. The
program traps at the end of that memory, without a word, after 262,143 cells of one
word in all, also when only one of them is in use at a time. Program mode may take
these units once

1. a call that ends gives back what it allocated, as in the S0 generator, and
2. the end of the memory has a name: `fail oom` where the row has it, and a line on
   standard error with a status of its own where it does not, as for a full stack.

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

| Next dialect | Coda |
| --- | --- |
| `bool` | `i32` (`0` = `false`, `1` = `true`) |
| `()` | zero words |
| `u1`..`u32`, `fin n` | `i32`, zero-extended in high bits |
| `i1`..`i32` | `i32`, sign-extended in high bits |
| `u33`..`u64` | `i64`, zero-extended in high bits |
| `i33`..`i64` | `i64`, sign-extended in high bits |
| `u128`, `i128` | Two `i64`, the low half first. The division of an `i128` and the checked operations of both refuse |
| `f32`, `f64` (strict `float 32`, `float 64`; literals, `+`, `-`, `*`, `/`, `<`, `>`, `<=`, `>=`, `f32.round` and `f64.round` on supported integers, `ieee.equal`, `bits.equal`, `bits.{u32,u64,f32,f64}`) | Coda [F1](../../coda/graph/floats.md) `f32` and `f64` (`const`, `fadd`/`fsub`/`fmul`/`fdiv`, `feq`/`flt`/`fle`, `from_u`/`from_s`, `bits`/`from_bits`); flat-memory loads/stores round-trip through `bits`/`from_bits`; Program mode formats finite, subnormal, `-0`, `inf`, `-inf`, and `nan` values matching `lyr exec`. `float 16`, `float 128`, `fast f32`/`fast f64`, and `fma` refuse cleanly |
| `simd t n` for the integers of 8 to 64 bits, `f32` and `f64`, masks, all operations but `simd.count_true` | As many `v128` as the lanes fill, with the [vector forms](../../coda/graph/vectors.md) of Coda, see [below](#vectors-of-lanes) |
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

Library mode exports the last file’s `{pub}` declarations and any `main`. [Request B](../build/web/core.md#compiler-path) takes public roots and adds `host_buffer() -> (u32, u32)` for the byte offset and length.
Exported names must satisfy the name rule `^[a-z][a-z_0-9]{0,95}$`. Private
names outside that rule and declarations from imported modules are mangled to
`fn_<index>`. On the first request for a generated name, [planning](main.lyr)
reserves reachable numbers from declarations spelled `fn_` followed by
one to nine decimal digits, including leading zeros. Each declaration
can reserve one number and request one name. Constructors use the same
cursor. Even with a request just past their limit, the first 2,305 bytes
of the fresh text buffer suffice for [the marks](output.lyr). The cursor
skips each reserved number at most once. Planning ends before Library,
Program or World mode starts writing at offset zero.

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

These are refused: `simd.count_true`, whose `nat` has no form here, lanes of `u128`, `f16` and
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
- No record goes back while the program can reach it. The start data stays, and the bump heap
  frees nothing before the end of a call in World mode, whose results hold no slice.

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

[coda.files](coda.files) lists the sources in binding order:

1. [memory.lyr](memory.lyr) sets the 10 MiB arena budget.
2. [output.lyr](output.lyr) keeps what the module needs, such as its pages of memory and
   the room for frames, and validates and buffers names.
3. [subst.lyr](subst.lyr) scans lambda failure rows and substitutes types, indices,
   effects and known callees per instance, even for [marks](../elaborate/marked.lyr).
4. [extents.lyr](../compiler/layout/extents.lyr), [layouts.lyr](../elaborate/layouts.lyr),
   [layout.lyr](layout.lyr), [layout_load.lyr](layout_load.lyr), and
   [layout_store.lyr](layout_store.lyr) implement Chapter 24 layout queries
   (`mem.size_of`/`align_of`/`offset_of`, `layout c/packed/(align n)`), niche-encoded
   options, and compact in-memory loads, stores, and overlap-safe copies.
5. [types.lyr](types.lyr) checks and flattens supported types, sums, records and effects.
   Record counts and signatures share a tail walk after checking the first
   field. Fixed scalars contribute one typed word and units contribute none.
   Validation behind handles or arrows discards the count. Avoid quadratic
   P2 width checks on plain arrows with an empty tag table by testing the
   [condition](ref_plan.lyr) once. Still charge four frames per arrow and
   check effects and scalars in order. Other width queries can settle open
   bounds in tag comparisons or allocate fields in depth queries.
6. [instances.lyr](instances.lyr) and [inst_match.lyr](inst_match.lyr) implement the
   reachable-only worklist, monomorphic instance interning (`gi_<k>`), call-site
   type/index/effect/known-callee extraction, and growing polymorphic recursion detection.
   [applied.lyr](applied.lyr) guesses which constructor `f` stands for in `f a` from the
   outermost type of an input, and then compares the type of the instance with the one
   that the checker noted at the call. `{f := (| _ -> option u8)}` makes another type
   than the guess `option`, so such a call refuses with `unsupported generic`.
   When summing structural sizes, fold numeric indices and nominal owners
   into the bucket key in binding order. An array in the first binding
   contributes its length. Skip later lengths because settling another
   index can allocate. Other types contribute zero. Equal types may have
   different addresses. Then fold each known callee's target id.
   For a word `a + 1031*b + 1031²*c` with `a` and `b` below 1,031, take
   `32*key + a + b³ + c` modulo 1,031. Cubing permutes these residues
   because 3 and 1,030 are coprime. It separates strides of 1,031 without
   cancelling the low digit at stride 1,030. The sum fits in a word.
   A pair of values below 32 fits without collisions, and a fixed suffix
   preserves distinct residues. Add the declaration to 31 times the key
   modulo 1,031. Compare full keys in insertion order so the first matching
   row keeps its id. A miss gives the empty link to fill once the depth
   and pool checks pass.
   The 32 constructor flags per declaration take four bytes.
   Each module gets a fresh arena. [S0 allocation](../.x/spec/s0/README.md)
   gives every link, queue flag and counter its initial zero.
7. [builder.lyr](builder.lyr) builds per-function SSA/CFG blocks (including `enter`,
   `room`, `leave`, `fill`, `load16`, `store16`).
   [value_lists.lyr](value_lists.lyr) reserves each prefix. Links in prefixes
   of at least three words let the last one collect all values in linear time.
   The tables above the builder in `f` survive `ir_reset`. In the
   [closure](closures.lyr), [frame](frames.lyr), [P2](refs.lyr) and
   [instance](instances.lyr) regions, each `_pos` counts bytes from
   the start of its region. Add the region base to get an address in `f`.
   The next region starts at the current base plus the region's byte count. C0 evaluates
   [computed values](../.x/spec/s0/README.md#computed-values) at each use. A local sum
   of table sizes lets the optimizer fold it without following every table address.
8. [wire2_code.lyr](wire2_code.lyr) renumbers their values and blocks in
   dominance-preserving emission order, and writes their bodies. Before that
   [wire2_unused.lyr](wire2_unused.lyr) takes out each instruction that only makes a value
   and whose value nobody reads. The last case of a `match` over all constructors is the
   default of its `switch`, so no block with a `trap` stands behind it.
9. [requests.lyr](requests.lyr) implements the free-list heap of boxes and vecs
   (`rt_req_alloc`, `rt_req_free`, `rt_req_class`), blocks of a wider alignment, and
   the pages of the module. In a program for a processor `rt_req_grow` lets the last block
   of a vec grow where it is, unless a free one has the new size.
10. [drops.lyr](drops.lyr) and [drop_emit.lyr](drop_emit.lyr) keep the owners of a function,
   the flags of those that only one arm moves, `box p` patterns and the drops of a failure,
   and emit one `rt_drop_<k>` for each type. An entry stands for a whole value, and
   [parts.lyr](parts.lyr) keeps a mask of the fields that have moved out of it. An element
   that owns requests and moves out of an array refuses with `unsupported memory@<offset>`.
   A name that lost its value keeps its entry, since an assignment can fill the place again,
   also in one arm of a `match` only. `lower_lent` drops at the end of the scope what is
   made for a loan, also [an owner that ends
   earlier](../elaborate/loans.md#owners-without-a-name), since no drop here prints.
   [owned_types.lyr](owned_types.lyr) finds the types that own,
   [nodes.lyr](nodes.lyr) has the nodes of a [command](command.md#nodes) and
   [owner_cycles.lyr](owner_cycles.lyr) finds the types that hold themselves. Each
   declaration starts at most one search per module. Keep its answer in two bits. Every four
   declarations share a visit mask and the index of the last root to touch it. A new root
   ignores the old mask, so each search pays only for the parts it reaches. A type can lead
   to a cycle without belonging to it. Only cache the answer for the root.
11. [heap.lyr](heap.lyr) implements the flat-memory bump allocator (including 8-byte-aligned
   allocation for 64-bit atomics), `cell`/`box` operations, and recursive-sum nodes.
   [layout.lyr](layout.lyr), [layout_load.lyr](layout_load.lyr) and
   [layout_store.lyr](layout_store.lyr) place values as chapter 24 says, and
   [frames.lyr](frames.lyr), [frame_calls.lyr](frame_calls.lyr),
   [frame_scan.lyr](frame_scan.lyr) and [frame_graph.lyr](frame_graph.lyr) give each
   function its frame, move owned arrays and cells between frames, and find the `"room"` of
   the whole graph of calls. When a library or world uses frames, the tree scan marks each
   strongly connected component that contains a non-tail call between its members. Every
   member can reach that call and return along graph edges. No closed walk can leave the
   component. The scan borrows the heads, edges and search stack of the later Wire graph.
   Only the flags survive. A name from another module leads the scan into its whole
   declaration. It goes there once and copies the edges for each later use, unless that one
   lies deeper or they pass the limit. Both searches store the parent and next edge in the
   table so a long path uses constant host stack space. After the last function, use the
   space for depth-first search to index the function ids. Replace each call target with its
   row once, so the search, cycle checks and frame sums all use the same rows. [Suite
   75](../../tests/compiler/coda/next/README.md) checks intersecting cycles, a deep chain
   and forward calls whose ids share buckets with the two synthetic rows.
12. [atomics.lyr](atomics.lyr) lowers `atomic t`, `atomic.new`, `load`, `store`,
   `swap`, `fetch_{add,sub,and,or,xor,min,max}` (CAS loop for min/max), and
   `fence` to Flat F3 atomic forms.
13. [data.lyr](data.lyr) interns deduplicated static string records and emits the
   F0 `data` segment. [data.md](data.md) tells how it finds a record and where the
   records stand in each mode.
14. [arrays.lyr](arrays.lyr) implements arrays in frames (`[a, b]`,
   `stack.array`), places (`x`, `p.f`, `xs[i]`, assignments), and slices
   (`xs[a..b]`, `slice.len`/`get`/`at`). [exchanges.lyr](exchanges.lyr) lowers
   `mem.replace` and `mem.swap` for the same places.
15. [vecs.lyr](vecs.lyr) implements arena providers (`arena n`),
    growable vecs (`vec.empty_in`/`push`/`append`/`pop`/`truncate`/`len`/`capacity`/`view`),
    and general `len`. [vec_turns.lyr](vec_turns.lyr) has `vec.turn` and `vec.pour`, and
    [providers.lyr](providers.lyr) selects the provider of a `box`.
16. [strings.lyr](strings.lyr) lowers plain and interpolated string literals (via
    [text.lyr](../syntax/text.lyr) and [fragments.lyr](../syntax/fragments.lyr)),
    dynamic `log`, string equality/ordering, and
    `string.view`/`str.len`/`str.get`/`str.bytes`. [text_rt.lyr](text_rt.lyr) has `str.slice`
    and `str.from_utf8`.
17. [str_rt.lyr](str_rt.lyr) emits on-demand `rt_str_*` helpers for
    allocation, copying (more than 32 bytes with `copy`), decimal formatting, byte comparison, and spelled printing.
18. [err_rt.lyr](err_rt.lyr) emits on-demand `rt_err_*` helpers for
    Program-mode stderr formatting via `send` (stream 2). [aside.lyr](aside.lyr) lowers
    `debug` and gives the printers for stdout a twin that writes there.
    [command.lyr](command.lyr) has the output of a command, and [files.md](files.md) names
    the parts for its files.
19. [numerals.lyr](numerals.lyr) parses 64-bit integer literals and dispatches float literals.
20. [floats.lyr](floats.lyr) lowers strict `f32`/`f64` literals (rounding once via [literals.lyr](../interpret/literals.lyr)), arithmetic, ordering, `ieee.equal`/`bits.equal`, `bits.*`, and conversions to F1 instructions.
    The [rounding members](../syntax/rounding_members.lyr) select the same integer
    conversion as a bare cast. The checker permits a wider input for `round`. Convert
    directly to the requested precision, since a step through `f64` can turn an integer
    above a tie into the tie itself. See
    [float_round](../../tests/compiler/coda/next/float_programs.txt).
21. [lane_ops.lyr](lane_ops.lyr) holds the vector forms as rows of the builder,
    [lanes.lyr](lanes.lyr) lowers operations on [vectors and masks](#vectors-of-lanes), and
    [lane_moves.lyr](lane_moves.lyr) loads, stores and shuffles. [features.lyr](features.lyr)
    lowers the [tests for a processor](#features-of-the-processor).
22. [ops.lyr](ops.lyr) lowers arithmetic, bitwise, shift (with guards), division,
    comparison, logical and checked conversion operations. [products.lyr](products.lyr) has
    the upper half of a product and the division by a power of two,
    [long_ints.lyr](long_ints.lyr) `u128` and `i128`, and [long_divide.lyr](long_divide.lyr)
    the division of a `u128`.
23. [bounded.lyr](bounded.lyr) lowers `checked`/`overflowing`/`saturating` arithmetic
    and plain-literal `log "..."`, whose text [spelled.lyr](spelled.lyr) spells.
24. [adts.lyr](adts.lyr) lowers zero fillers, options, results, sums, records
    and patterns. Defaults reuse earlier scalar bindings until the first changes.
    Projections count fixed scalar words directly after the first depth check.
25. [columns.lyr](columns.lyr) borrows the value number table to count words by
    kind for the result and each failure. It keeps the largest count of each kind
    and takes consecutive columns in field order for packing and unpacking.
26. [failures.lyr](failures.lyr) implements canonical failure-row sorting
    and structural type equality.
27. [effects.lyr](effects.lyr) lowers catchable `fail e`, prelude failures,
    multi-failure rows, `with attempt` / `with (attempt E)` / `let _ := with attempt;`,
    `x?`, and tagged-return calling/propagation conventions.
28. [matches.lyr](matches.lyr) lowers patterns and `match` expressions.
    [arm_names.lyr](arm_names.lyr) lets the name of a clause mean an input that lends.
    [match_cases.lyr](match_cases.lyr) merges the two halves of a switch
    in signed word order. Each half keeps the first arm of each key. On a tie across halves
    the earlier arm is on the left. Adjacent halves already in strict order need no copying.
    Each ordering of n rows takes O(n log n) work and at most ten splits along a path for
    1,024 keys. If a switch or the stack of nested switches fills up, compact duplicate keys
    before checking room for the next arm. Merges use at most 8 KiB of the value number
    table. The writer assigns those numbers only after lowering the function.
29. [closures.lyr](closures.lyr) collects captures and lowers lambdas, first-class
    function references, partial/over-applications, and closure dispatch calls.
    [partials.lyr](partials.lyr) has the known partial applications that can fail, and
    [type_walks.lyr](type_walks.lyr) finds the types that can hold a closure or a loan.
    [captures.lyr](captures.lyr) marks the sole clause and all its descendants
    on the first local reference. Every further membership test in this scan
    takes two word reads. The [P2 plan](ref_plan.lyr) clears the clause
    mark on entry and still visits every outside reference. Lowering marks
    each outside binder on first use, so the capture list stays in source
    order. Use a fresh tag for each instance of the same lambda, including
    the [two nested lambdas](../../tests/compiler/coda/next/instance_programs.txt)
    in `inst_captures`. Scanning a clause with N nodes and R local references
    now takes O(N + R) work for membership and duplicate checks. Each nested
    lambda has its own scan.
    Registration searches a chain of tags by declaration id, lambda and
    enclosing instance, or partial target and supplied arity. A target can
    be a declaration or a tag with the same number. Check the full key on
    every hit. [`fn_targets`](../../tests/compiler/coda/next/closure_programs.txt)
    exercises both targets in one bucket. Each new entry takes the next tag
    and goes at the head of its chain. Each dispatcher stores its argument
    count and arrow key in two halfwords. The [node limit](../syntax/arena.lyr)
    bounds the number of explicit arguments. A call through a returned
    function takes only the remaining arguments. The saved word per
    dispatcher leaves room for the heads and links.
    Dispatcher registration also has an index. Two halfwords in a closure
    entry hold either the start and count of its captures or the number of
    arguments supplied and the target flag of a partial application. Each
    row now takes 28 bytes. The last 2 KiB of the original 16 KiB hold 512
    heads and 512 links without moving the capture table.
    For a known key, take the high nine bits of its product with 40503
    modulo 65536, add 31 times the argument count and reduce modulo 511.
    This spreads consecutive keys and strides such as 512. Keep each chain
    in insertion order. A matching key and arity still require the full
    type comparison. An unknown key needs the original ordered scan.
    Registering one sets a flag in slot zero so every subsequent search
    also takes that path. [`ref_registry`](../../tests/compiler/coda/next/ref_programs.txt)
    exercises two keys in one bucket and two different types under one key.
30. [closure_emit.lyr](closure_emit.lyr) emits lifted `cl_<id>` closures,
    partial-application wrappers, and `cl_apply_<d>` dispatchers.
    Closing and emitting dispatchers both visit entries in tag order.
    Each dispatcher keeps a key for its arrow type. Each closure
    keeps its key or an exclusion flag beside the fallible-lambda flag.
    The [P2 plan](ref_plan.lyr) is fixed by then. Reuse a decision only
    when it spent no checker steps and allocated no types. Open bounds
    and matching keys still require a full comparison. The
    [collision test](../../tests/compiler/coda/next/ref_programs.txt)
    pairs closures with different result widths under one key.
    Once all lambdas have been lowered, [dispatch.lyr](dispatch.lyr)
    reuses 6 KiB of the capture table for chains in ascending tag order.
    With at least eight entries and eight dispatchers, the first dispatcher
    in each round can index the tags present when its walk began. A missing
    entry key disables the index. A dispatcher without a key scans all tags.
    For a known key, visit its chain and then every tag added since that
    snapshot up to the start of this walk. Rebuild after the prefix grows.
    Up to 512 keys fit in 1,024 slots. Triangular offsets visit every slot
    modulo 1,024, even when several keys start at the same slot.
31. [refs.lyr](refs.lyr) interns Coda P2 `fn` signatures and emits
    `ref` / `call_ref` / `tail_ref` indirect calls, declaration trampolines,
    and `cl_trap_<k>` placeholder functions.
    [Wire v2](wire2_code.lyr) interns every function in the same table.
    Each row holds the start of its inputs and two 16-bit counts. The
    8,192-code pool bounds both counts. Copy the results immediately after
    the inputs so [type ordering](wire2_tables.lyr) can visit both at once.
    The 512 rows leave 4 KiB for 1,024 slots in the original 8 KiB.
    Use the high ten bits of the hash as the first slot and probe by
    triangular offsets. Each occupied slot stores the other 22 bits and
    the row number plus one. Check both lengths and both lists on a match.
    Only a miss can consume a row or type codes, even at either limit.
    The [collision case](../../tests/compiler/coda/next/ref_programs.txt)
    exercises two different callbacks with the same hash.
32. [ref_plan.lyr](ref_plan.lyr) runs the pre-pass P2 eligibility analysis over
    exports, flat-memory containers, captures, and curried arities.
    Outside flat memory, a prefix of plain inputs cannot move a frame
    or contain another function. Find the first arrow that needs a frame
    check once. Repeat that check for each skipped input because looking
    up fields can allocate types. Mark the whole arrow at each step when
    the call moves an array or a cell. A function stored in memory still
    needs a tag even if all its inputs and its result are plain.
    When [measuring signature depth](refs.lyr), count a curried arrow
    once. Its inputs and result all have the same remaining depth budget.
    The visit table uses two bits per declaration. Scanning a nominal type
    or a sum outside flat memory cannot rule out another visit inside it,
    where a stored function needs a tag. Set the bit before following fields
    or constructors. Keep the first 512 distinct pairs and continue walking
    uncached pairs in the same order after that.
    The separate table of 512 arrows that need tags and the dispatchers
    use [the same filter](refs.lyr). Skip at most 16 plain inputs
    whose comparison cannot spend checker steps. Stop at the first
    other input or the result. Group nominal types and sums by declaration,
    arrays and finite integers by closed bound. For other fixed results
    use the number of inputs. The depth cap bounds the work of computing
    a key. Every possible match still needs a full type comparison.
    In the table, slot zero holds the prefix length and slot one holds
    the chain for key one. For other keys, subtract two and divide by 254.
    The remainder selects one of the other 254 buckets. The quotient
    `q` is its hint. For `q` from 1 to 63, adding `q` to the remainder
    modulo 254 gives a second choice with hint `q + 63`. For a fixed
    remainder the 63 nonzero quotients have distinct second choices.
    Take the first bucket whose chain is empty or starts with the
    corresponding hint. If both heads belong to other keys, search
    the first bucket and append there on a miss.
    A live head stays put until the prefix covers every chain, so a repeat
    finds the same bucket. A bucket and hint recover the key in either
    position. Pack the hint above the nine-bit row, then add one to
    reserve zero. The largest link is `126 * 512 + 511 + 1 = 65024`.
    Each bucket lists the first row of each key. Rows with the same
    key form their own list in insertion order. A type address in
    [the marked image](../elaborate/marks.lyr) fits in 20 bits. The
    remaining bits of each word hold the next row plus one, or zero.
    The [planner](ref_plan.lyr) masks off those bits even on a full scan.
    Settling an open bound can spend checker steps, so search every row
    for an unclassified arrow and always check the prefix through the last
    such row first. The remaining chains keep insertion order.
33. [loans.lyr](loans.lyr) tells the place that a name or a call of type `mut t` lends
    from the value in it, reads the value for a use or for a closure, moves arrays and
    cells out of a place, and
    [expressions.lyr](expressions.lyr) lowers expressions, sequences, `let` bindings,
    tuples and calls. [known_callees.lyr](known_callees.lyr) has names for what can fail.
34. [unions.lyr](unions.lyr) lowers anonymous sums `(a | b)` (`inl`/`inr`),
    copies of values that hold flat-memory arrays, and nominal types with
    constructor clauses.
35. [program_print.lyr](program_print.lyr) checks printable Program-mode types
    and emits CFG/SSA value-printing IR (for stdout and stderr) for scalars (including `f32`/`f64`),
    `string`/`str`, tuples, labeled products, `new t` (including constructor
    clauses), records, record families, `option`, `result`, `(a | b)`, copy sums,
    and prelude failures.
36. [float_rt.lyr](float_rt.lyr) emits on-demand memory-free `rt_f32`
    and `rt_f64` formatting helpers for Program mode.
37. [host.lyr](host.lyr) emits the imports of a program and lowers operations of the host
    and the end of a `main : () -> exit`. The functions behind them are in
    [host_rt.lyr](host_rt.lyr) and [arguments_rt.lyr](arguments_rt.lyr), see [host.md](host.md).
38. [world.lyr](world.lyr) implements World mode (`W`): what the source offers, the
    functions around those with a string, and the end of a call.
    [world_border.lyr](world_border.lyr) builds these functions from the same records as
    all others.
39. [reach.lyr](reach.lyr) finds the roots in the user's world.
40. [program.lyr](program.lyr) implements Program mode (`P`), entry validation,
    stderr failure reporting (`send` + `stop 1`),
    and the choice of runtime helpers and the `main` wrapper.
41. [main.lyr](main.lyr) routes request `B` to [core_library.lyr](core_library.lyr).
42. [int_rt.lyr](int_rt.lyr) emits on-demand helpers that print integers and truth values.
43. [wire2.lyr](wire2.lyr) holds the tables of a module in [Wire v2](#wire-v2),
    [wire2_code.lyr](wire2_code.lyr) writes the bodies,
    [wire2_lanes.lyr](wire2_lanes.lyr) what [lane_ops.lyr](lane_ops.lyr) and
    [features.lyr](features.lyr) put into them,
    [wire2_tables.lyr](wire2_tables.lyr) puts names, types and constants in order, and
    [wire2_write.lyr](wire2_write.lyr) fills the gaps and writes the sections. A new
    operation of [builder.lyr](builder.lyr) needs a line in `wire2_code.lyr`, or in
    `wire2_lanes.lyr` if it is about vectors.

[properties.lyr](properties.lyr) comes before the builder. It lists what this filter
relies on beyond a form. A node, a builtin, a type or an effect that it does not know is
unsupported, because the functions that dispatch on them refuse the rest. A known form can
still get a new rule: the checker lets its values copy, an element takes no storage, or a
constant names one place. So each such property has a list there, and a form that is not on
it is refused. `lower_expr` takes a value and asks `coda_hands_on`. Only a loan may use
`lower_lent`, which reads an address without a second owner. A value of type `ref` or `mut`
hands on the place that it lends, since a copy would end with its frame. One that moves has one
owner too, but its place can get a new value, and arrays and cells are written where they
are. So `lower_moves_array` gives what moves out of such a place memory of its own.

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
