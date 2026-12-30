# Coda graphs

A [Coda](../README.md) function is a CFG of blocks whose edges pass block parameters. Below, `@sum` sums `%0` down to `1`: `^1` takes counter `%1` and accumulator `%2`, branches on `0` to return `%2` in `^2`, or updates both in `^3` and jumps back to `^1`.

## Wire v2

Start with [Try it](../README.md#try-it) (same Bash session at repo root; `P` = tools, `D` = examples). Write [text](../.x/spec/wire-v2-text.md) and assemble the [binary module](wire.md):

```bash
cat > "$D/sum.coda" <<'CODA'
coda 2 {
  export @sum
  @sum(%0: i32) → i32 {
  ^0:
    → ^1(%0, 0:i32)
  ^1(%1: i32, %2: i32):
    ? %1 { 0 ↦ ^2, _ ↦ ^3 }
  ^2:
    ← %2
  ^3:
    %3 := %2 + %1
    %4 := %1 + -1:i32
    → ^1(%4, %3)
  }
}
CODA
"$P/coda_asm" < "$D/sum.coda" > "$D/sum.cw"
"$P/verify" < "$D/sum.cw"
"$P/coda_dis" < "$D/sum.cw" > "$D/printed.coda"
cmp "$D/sum.coda" "$D/printed.coda"
```

All four commands succeed silently. [Assembler](asm.md) and [binary reader](wire.md#the-graph-of-a-module) share one graph builder and verifier; [printer](dis.md) emits this spelling (preserving optional names, as in [names.coda](../../tests/compiler/coda/wire/text/names.coda)). Typed literals (e.g., `0:i32`) are unnumbered operands. Values number parameters and results from `0` in text order; blocks follow every dominator. See [execution rules](../.x/spec/semantics.md#execution), [run](#run-a-module), [compile](#compile-a-module), and [optimize](#optimize-a-module).

## Form

Declarations appear in this order (omitting unused kinds; full grammar in [wire-v2-text.md](../.x/spec/wire-v2-text.md)):

```text
coda 2 {
  memory PAGES
  room BYTES
  type #0 := TYPE
  data ADDRESS = x"BYTES"
  imp @NAME = ORIGIN (INPUTS) → RESULTS !REACH
  export @NAME
  @NAME(%0: TYPE, ...) → RESULTS { ^0: ... }
}
```

`memory`/`room` support [actions](#actions), `data` sets [start data](data.md), `imp` declares [imports](imports.md), and `type` names reused types like [signatures](references.md).
- Names match `^[a-z][a-z_0-9]{0,95}$`. Function names are distinct; exports are a non-empty list of distinct module functions.
- Functions return one type, a tuple `→ (i32, i32)`, or `→ ()`, have ≥ 1 block (`^0` takes parameters and forbids incoming edges), and may [require features](features.md).
- Types are `i32`, `i64` (sign-agnostic; ops specify signedness; narrower ints use `i32`), [floats](floats.md) (`f32`, `f64`), [vectors](vectors.md) (`v128`), and [function references](references.md) (`fn(i32) → i32`).

### Values

Values number sequentially from `0` across parameters, `^0` instruction results, `^1` inputs, etc. (calls define one value per result; some actions define none; names may substitute for numbers; explicit numbers must match, `T6`). Operands are earlier visible values (same or dominating block; unreachable blocks see only their own values) or typed literals (`7:i32`, `-1:i64` signed decimal; `0xffffffff:i32` raw hex bits; out-of-range is `T5`).

### Instructions

All operators also have [ASCII aliases](../.x/spec/wire-v2-text.md#4-canonical-unicode-symbols-and-ascii-input-aliases) (e.g., `*` for `×`).

| Instruction | Inputs | Result |
| --- | --- | --- |
| `%r := a + b`, `-`, `×` | Two matching ints | Result mod `2^32` or `2^64` |
| `%r := a mul_high_u b` | Two `i64` | Upper 64 bits of unsigned 128-bit product |
| `%r := a ÷u b`, `remu`, `÷s`, `rems` | Two matching ints | Unsigned or signed (round-to-zero) quotient/remainder |
| `%r := a & b`, `\|`, `⊕` | Two matching ints | Bitwise AND, OR, XOR |
| `%r := a ≪ b`, `≫u`, `≫s` | Two matching ints | Shift by `b mod width` (`≫s` sign-extends) |
| `%r := a = b`, `≠`, `<u`, `<s` | Two matching ints | `i32` (`1` or `0`) |
| `%r := wrap a` / `zext a`, `sext a` | `i64` / `i32` | Low `i32` / zero- or sign-extended `i64` |
| `+.`, `=.`, `f2s.i32` (+13), `splat`, `lane`, `vadd` (+23) | Float / vector operands | [Float](floats.md) and [vector](vectors.md) operations |
| `%r := @f(a, ...)` / `(%f)(a, ...)` | Callee/ref + args | Direct (incl. [import](imports.md)) or indirect call results |
| `%r := &@f` / `cpu(x64.avx2)` | – | Function [reference](references.md) / `i32` (`1` if [feature](features.md) present) |

### Actions

Inputs/results are `i32` except `ld64`/`st64` (`i64`); addresses and counts are unsigned. Memory actions require `memory PAGES` (65,536-byte pages); `enter`/`leave`/`room` require `room BYTES` (`1..2147483647`). See [memory-bounds example](../examples/README.md#memory-bounds).

| Action | Inputs | Result and effect |
| --- | --- | --- |
| `%r := ld8`/`ld16`/`ld32`/`ld64 [a]` | Address | Little-endian 1/2/4/8-byte load (`ld8`/`ld16` zero-extended to `i32`) |
| `st8`/`st16`/`st32`/`st64 [a], b` | Address, word (`i64` for `st64`) | Little-endian 1/2/4/8-byte store |
| `mcpy [a], [b], n` / `mfill [a], b, n` | Addr(s), [byte], count | Snapshot copy / byte fill; all-or-nothing trap (`n = 0` allows `addr == end`) |
| `%r := read` / `write a` | – / word | Next stdin byte (or `-1` EOF) / write low byte to stdout |
| `%r := send s, [a], n` | Stream, addr, count | Write `n` bytes after buffered `write`s; traps OOB (`n = 0` allows `end`); returns bytes sent or `< 0` |
| `chk a` / `stop a` | Word | Trap if `a == 0` / exit with low byte of `a` (producers follow `stop` with `⊥`) |
| `spend n` | `0..2147483647` | Subtract `n` budget units |
| `enter n` / `leave n` / `%r := room` | Bytes / – | Reserve (trap if short), release, or query remaining frame bytes |
| `ald`, `ast`, `armw`, `acas`, `fence`, `ld128`, `st128` | – | [Atomics](atomics.md) and [vector](vectors.md) memory accesses |
| `spawn`, `join`, `wait`, `wake` | – | [Thread](threads.md) lifecycle and futex ops |

Target support: all [Linux](../system/README.md#linux) backends, [aarch64 macOS](../arch/aarch64/README.md), interpreter, and [WASI compilers](#compile-a-module) support `send`/`stop` ([board](../arch/thumbv7m/README.md) and plain `compile` report `unsupported instruction`). Interpreter, Wasm compilers, and all [native lowerers](../machine/README.md#ranges-of-the-memory) support `ld16`/`ld64`/`st16`/`st64`/`mcpy`/`mfill` ([profile F0](../.x/spec/extensions.md#f0); boards lack `i64`, so [narrow](halves.md) splits `ld64`/`st64` into 4-byte accesses).

### Endings

| Ending | Effect |
| --- | --- |
| `← a, ...` / `→ ^b(a, ...)` | Return values / jump to `^b` with block arguments |
| `? a { n ↦ ^b(x), ..., _ ↦ ^c(y) }` | Switch `i32` `a` against ≥ 1 strictly ascending signed cases, else default `_` |
| `⇒ @f(a, ...)` / `⇒ (%r)(a, ...)` | Direct or [reference](references.md) tail call with matching result types |
| `⊥` | Trap |

## Nothing is undefined

Every valid instruction yields one defined result or traps: division traps only on `0` (`INT_MIN ÷s -1 == INT_MIN`, rem `0` per [16-division.md](../../lyren/.x/spec/16-division.md)); shifts wrap counts mod width; OOB memory accesses trap before mutating; in-bounds memory starts zeroed or from [start data](data.md). Stricter source rules (e.g., Lyren [shift/div preconditions](../../lyren/.x/spec/30-execution.md#operation-preconditions)) lower as explicit switches dropped only on checked evidence ([optimizer rule](../optimizations/rule.md#what-every-instruction-does)). Coda encodes no UB flags, poison values, or unreachable claims ([what Coda cannot say](../optimizations/rule.md#what-coda-cannot-say)); passes rely only on module semantics or recheckable facts (none defined yet; unknown facts are refused). Speculation lowers as explicit switches.

## Refusals

Valid modules produce no output; refusals print one line to stdout and exit `1`. Example (`D1@8` on truncated header):

```bash
head -c 8 "$D/sum.cw" | "$P/verify"
```

Decode errors start with `D` ([wire.md](wire.md#answers)), text errors with `T` ([asm.md](asm.md#answers)), and graph errors with `G` (`G2@sum.3.1` = function.block.instruction, ending = last+1). Check order: `G7@data` (start data without memory), [imports](imports.md#refusals), [export references](references.md#refusals), then per function: all edge targets (`G4`), then blocks/instructions in order checking arity, missing memory/room (`G7`), left-to-right operand visibility (`G1`) and types (`G2`), and switch cases (`G5`, then edges).

| Code | Reason |
| --- | --- |
| `G1` / `G2` / `G3` | Undefined/non-dominating operand / type mismatch / wrong arity on return, edge, or call |
| `G4` / `G5` / `G6` | Missing edge target or jump to `^0` / non-ascending switch case / bad tail-call results or import tail call |
| `G7` | Memory op or start data without `memory`, or `enter`/`leave`/`room` without `room` |
| `G9` | > 16,384 values, > 65,535 instructions/block, or excess reference [signatures](references.md#limits) |
| `G10` / `G11` | Reference to import or in export signature / invalid [atomic order](atomics.md#orders) (checked before `G7`) |
| `G12`–`G14` | Invalid [thread](threads.md#refusals) (import, non-void, or with `spend`), [vector](vectors.md#instructions) export (`G13@exports.NAME`), or unguarded/exported [feature-gated](features.md#guarded-functions) function |

**Format limits:** 4,096 functions/names; 65,536 name bytes (+1/name); 4,096 blocks/fn; 65,535 instrs/block; 16,384 values/fn; 1,024 switch cases; 240,000 cells/fn (2-byte cells, [code.lyr](code.lyr); `sum` takes 45); 1,200,000 cells/module; 65,536 memory pages (4 GiB); 16,777,216 start-data bytes.

**Work budget:** Native tools get 5B instruction units per MiB requested. Work = cells + 16×(blocks + imports) + call results + [signatures](references.md#limits). `verify` requests 13 MiB and refuses > 1,900,000 work (counting 1 per 25 [start-data](data.md) bytes) as `unsupported size` (≤ 28,000 units/work). In Dec 2026, the largest repo tool ([generator](../../lyren/generate/README.md), 249,693 records) took 532,000 cells / 808,000 work (642,000 / 992,000 post-passes); [C0's max image](../../lyren/bootstrap/b0/README.md#length) (557,056 records) scales to ~1,430,000 cells / 2,220,000 work. Native lowerers can split across [several runs](../machine/README.md#several-runs).

## Run a module

The [reference interpreter](run.lyr) reads `<fuel>[/<budget>][+<feature>] <export> <inputs...>` (e.g., `100/40 main`, `100+x86_64.avx2 main`; signed decimal inputs; `i64` as low/high halves), then the `.cw` module, then program stdin ([reverse example](../examples/README.md#program-input)). Default budget is `4,294,967,295`. Each instruction/ending costs 1 fuel (constant operands cost 0):

```bash
{ echo '23 sum 5'; cat "$D/sum.cw"; } | "$P/evaluate"   # return 15
{ echo '22 sum 5'; cat "$D/sum.cw"; } | "$P/evaluate"   # inconclusive fuel
```

Program stdout prints first (ending with newline), then answer, then `spent N` if any units were spent:

| Answer | Exit | Meaning |
| --- | --- | --- |
| `return A...` / `return_as K A...` | 0 | Signed results (`i64` as two halves); [multi-outcome](owned.md#in-the-interpreter) |
| `trap` / `stop N` / `race N` / `exhausted` | 0 | Trap / exit status / [thread data race](threads.md#in-the-interpreter) at byte `N` / budget exhausted |
| `inconclusive fuel` | 0 | Out of fuel or interpreter step limit |
| `inconclusive room` | 0 | Frame stack > 342,304 B (16 + 8/value; tail calls reuse frames), code/block-table overflow (> 750,000 B code shares 40,000×6 B table), memory > 216 pages (210 with [vectors](vectors.md#in-the-interpreter), 191 with [owned](owned.md#in-the-interpreter), less with [threads](threads.md#in-the-interpreter)), or start data overflow |
| `inconclusive import` / `stream` | 0 | Foreign [import](imports.md) present / `send` to stream other than 1 |
| `D...`, `P...`, `G...`, `unsupported size` | 1 | Module [refusal](#refusals) (offsets from module start) |
| `malformed request` / `unknown export` / `wrong number of inputs` | 1 | Request error |

`evaluate` requests 15 MiB (max 800,000 work) and caps self-cost at `3,000,000 - 2×work` steps: 1 step normally; `&`/`|`/`⊕` (and `armw`) = 2 (`i32`) or 3 (`i64`); `i64` div = 9; floats = [1–8](floats.md#in-the-interpreter); edge/tail call = `1 + args`; call/ref-call/return = `1 + vals/2`; `send` = `1 + bytes`; `mcpy`/`mfill` = `1 + ceil(bytes/32)`; switch = edge + `ceil(skipped_cases/5)`.

## Compile a module

[compile_main.lyr](compile_main.lyr) verifies and emits WebAssembly 3 (multi-value + tail calls), adding only needed sections:

```bash
"$P/compile" < "$D/sum.cw" > "$D/sum.wasm"
```

- Values live [on stack or in locals](webassembly.md); signed division guards `INT_MIN ÷ -1`; float ops canonicalize [NaNs](floats.md#in-webassembly); `mul_high_u` splits into half-products; [references](references.md#in-webassembly) emit a table; [atomics](atomics.md#in-webassembly) require Wasm threads.
- `memory` defines/exports fixed pages (unless [imported](webassembly.md#imported-memory)), alignment 1, `memory.copy`/`fill`; [start data](data.md) emits active segments (engines cap counts, e.g. 100,000).
- `chk` branches to `unreachable` (some [elided](webassembly.md#checks-that-the-engine-makes)). `read`/`write` import `env.read`/`env.write` (masking `write` to low byte except in WASI/components). `"wasm"` [imports](imports.md#in-webassembly) follow. `room` uses [function params](webassembly.md#room) or a mutable `i32` global (`i32.lt_u`). `spend` uses mutable `i64` budget (`4,294,967,295`) + exported `i32` `__coda_trap_code` (set to `20` before `unreachable`).
- [shape.lyr](shape.lyr) structures blocks into nested `block` (joins) and `loop` (back-edges), omitting unreachable blocks.

Compiler refusals (exit `1`, valid module): `unsupported imports` (non-`"wasm"`), `unsupported instruction` (`spawn`/`join`, plus `send`/`stop` in `compile`), `unsupported memory` (`M` prefix without `memory`), `unsupported loop with two entries`, `unsupported size` (work + start_data/200 > 1,600,000; `compile_wasi`: 520,000; or output sections > 1,048,576 B).

[wasi_main.lyr](wasi_main.lyr) (`//coda/graph:compile_wasi`) compiles `main : () -> ()` to WASI Preview 1 (`_start`, `memory`, module exports; imports `fd_read`/`fd_write`/`proc_exit`; binds F0 `start` [services](imports.md#services-of-the-process) using a [host page](webassembly.md#what-a-host-needs-in-the-memory)). Prefixes: `adapter` (+15 pages), `poll` ([polling program](poll.md)), `front` (reserves [first bytes](webassembly.md#what-a-host-needs-in-the-memory)). Refusals: `unsupported missing main`, `unsupported main signature`, `unsupported memory export`. `read` → `fd_read` (`-1` EOF, traps on error), `send` → `fd_write` (`-5`/`-32` errors), `stop` → `proc_exit` (low byte). [Components](../component/README.md) need no adapter.

## Optimize a module

[optimize_main.lyr](optimize_main.lyr) verifies, runs requested passes, and writes the result in input format (`.cw` → `.cw`). Modes: `write <passes>`, `report <passes>`, `some <passes>` (chunked to [request size](#size-of-a-request)), `all`, `bare`, `small`, `growing`, plus prefixes `wide`, `core`, `memo`, `crew`.
[optimize_main.lyr](optimize_main.lyr) verifies a module, runs passes over it and writes
the result as a module, [in the format](wire.md#the-way-back) of its input: `.cw` for
`.cw`. The first line lists the passes after `write`. With `report` it prints what they
did. With `some` it runs as many of them as [fit](#size-of-a-request).

```bash
{ echo 'write fold dead'; cat "$D/sum.cw"; } | "$P/optimize" > "$D/passed.cw"
cmp "$D/sum.cw" "$D/passed.cw"
{ echo 'report fold dead'; cat "$D/sum.cw"; } | "$P/optimize"   # cells 45 45
```

| Pass | Effect | [Plan](../optimizations/values.md) |
| --- | --- | --- |
| `fold` | Literal eval, identities (`x×1`, `x-x`), [offset cancellation](../../tests/compiler/coda/graph/modules/offsets.coda) `(x±y)∓y`, [rejoined halves](shorter.md#halves-of-a-word), `bits`/`fbits` cancellation, literal switch → jump, [shorter tests](shorter.md) | S1, S2 |
| `dead` | Drops unused non-trapping ops, pure total calls, unused `room`, dead block params | S5, I6 |
| `share` | Dominated CSE fitting [frame limit](tails.md#values-kept-by-sharing), [rem from div](reduction.md#quotient-and-remainder), [reassociated inner sums](shorter.md#sums-of-an-inner-sum) (≤ 3 hash probes/value) | S4 |
| `pure` | Dominated CSE of pure total calls (incl. across actions and multi-result) | S4, I6 |
| `ranges` | Unsigned [bounds & bit facts](bounds.md); folds ops, checks, and switches | S7, S12, C4, K1 |
| `inputs` | Uniform/self-loop block-param elimination (worklist + reverse-round chain collapse); merges [word halves](shorter.md#halves-that-a-block-gets) and [float bits](shorter.md#floats-that-a-block-gets) | C3 |
| `line` | Identical [switch arms](arms.lyr) → jump, 0/1 comparison arms, [`x<y`/`y<x` → `x≠y`](either.lyr), single-pred block merge, empty jump-block elision | C1 |
| `thread` | Jump threading across blocks decided by edge literals ([thread.md](thread.md)) | C5 |
| `charges`, `frames`, `once` | Combine `spend`/`enter`/`leave` (≤ 2,147,483,647) per [charge rules](../.x/spec/semantics.md#charges); [defer/cancel room](frames.md); [hoist loop-invariant test](frames.md#a-question-asked-once) | K5, [L7](../optimizations/loops.md) |
| `loads`, `checks`, `gather` | [Forward/kill stores/loads](checks.md#what-a-load-knows) (`ld16`/`ld64` stay); [elide/merge checks & dead loads](checks.md#one-check-for-two); [merge byte/half loads/stores](checks.md#bytes-that-make-a-word) | [M6](../optimizations/memory.md), K1 |
| `bare` | Replaces [`cpu`](features.md#who-answers) with `0` (alone = `bare` + `all`) | – |
| `fuse`, `plan` | [Fuse adjacent equal-counter loops](fusion.md); `plan` keeps SIMD maps separate | – |
| `hoist`, `ahead`, `seek`, `seek_x64`, `assured` | Hoist invariants/[scaled bases](reduction.md#a-base-that-a-loop-scales)/[demanded literals](assured.md#what-a-loop-demands), sink [rarely read values](reduction.md#a-value-that-few-ways-read), shift [exit counters](reduction.md#a-counter-that-only-stops-the-loop), [reductions](reduction.md); [loop check hoisting](checks.md#checks-in-front-of-a-loop); [8-byte search](reduction.md#a-byte-that-a-loop-looks-for), on x86-64 [16-byte](reduction.md#sixteen-bytes-in-a-vector); [bounds-guarded loop clone](assured.md) | [L2, L3, L5, L13, L14, K1, L7](../optimizations/loops.md) |
| `abreast`, `across`, `vec_a64`, `vec_x64`, `vec_wasm` | [SLP 4-store packs](vectors.md#straight-line-packs), [inner](vectors.md#loops-in-lanes)/[outer](vectors.md#loops-around-others) loop vectorization, [target profiles](vectors.md#target-profiles) (`all lanes`/`bare lanes`) | [V1](../optimizations/loops.md) |
| `fold` | Computes operations on literals. Replaces one that always gives an input or the same number, such as `x × 1` or `x - x`. Cancels [offsets](../../tests/compiler/coda/graph/modules/offsets.coda) in `(x + y) - y` and `(x - y) + y` with either order of the addition, even when the word wraps. Takes away [halves](shorter.md#halves-of-a-word) of a word that meet again, and a [`bits` and an `fbits`](shorter.md#floats-that-a-block-gets) that undo each other. A switch on a literal becomes a jump. Finds tests with a [shorter form](shorter.md) | S1, S2 |
| `dead` | Leaves out instructions, dead calls to proven pure and total functions, a `room` that nobody reads, and inputs of blocks that nothing needs | S5, I6 |
| `share` | Reuses a value if it has the same operation and operands, its block dominates this one and it [fits in the frame](tails.md#values-kept-by-sharing). A [dominating quotient](reduction.md#quotient-and-remainder) can also give a remainder. Takes the number of [an inner sum](shorter.md#sums-of-an-inner-sum) outside, so that sums with one root share it. The order of the operands of `add` and the like does not matter. It compares at most three unequal pairs for each value of the function, so an equal value may stay in a function where many have one hash | S4 |
| `products` | Pair [product halves](vectors.md#target-profiles) for x86-64 | |
| `pure` | Uses the results of an earlier call to the same proven pure and total function with equal operands when its block dominates this one | S4, I6 |
| `ranges` | Finds the least and the greatest number that a value can have, and decides operations, checks and switches by them | S7, S12, C4, K1 |
| `inputs` | Drops an input of a block if every edge gives it the same value or literal. An edge around a loop can also give it back to itself. Two inputs that are the [halves of a word](shorter.md#halves-that-a-block-gets) become one, and the [bits of a float](shorter.md#floats-that-a-block-gets) become the float | C3 |
| `line` | Makes a switch a jump if [all its ways do the same](arms.lyr). If they only differ in a 0 and a 1 that a comparison decides, the comparison itself goes on. Two tests of [`x < y` and `y < x`](either.lyr) with the same way out become one of `x ≠ y`. Joins a block to the only jump that leads to it. Leaves out an empty block that only jumps on | C1 |
| `thread` | Lets an edge pass blocks whose switch the literals of the edge [decide](thread.md) | C5 |
| `charges` | Joins two `spend`, `enter` or `leave` charges of one kind in a block if their sum is at most 2147483647 and nothing between them forbids it, as the [charge rules](../.x/spec/semantics.md#charges) allow | K5 |
| `frames` | Lets charges for room [wait](frames.md) until somebody can tell, and drops those that cancel out or surely find enough | K5 |
| `once` | Asks a question [in front of a loop](frames.md#a-question-asked-once) if its answer is the same in every round | [L7](../optimizations/loops.md) |
| `loads` | Drops a store that the next one covers, makes an input of a load whose word every way in knows, and takes the word of an earlier `st32`, `ld32` or `ld8`, or of an `st8` that is surely a byte, [instead of a load](checks.md#what-a-load-knows) at the same address, if no store and no call can come between. `ld16` and `ld64` stay | [M6](../optimizations/memory.md) |
| `checks` | Drops a check that is there already, and lets [one check stand for several](checks.md#one-check-for-two) of neighbouring addresses. Takes a [load that nobody reads](checks.md#a-load-that-nobody-reads) if a check or an access in front of it shows that it cannot trap. A wider load can keep the trap of the next word | K1 |
| `gather` | Reads [a word that a program takes byte by byte](checks.md#bytes-that-make-a-word) with one load, and [writes one](checks.md#words-that-a-program-writes-byte-by-byte) with one store | |
| `bare` | Answers each [`cpu`](features.md#who-answers) with 0. As the only word of the line it stands for this pass and those of `all` | |
| `fuse`, `plan` | Combine [adjacent loops](fusion.md) with equal counters when their accesses permit it. [Plan](fusion.md#when-to-keep-a-map-separate) can keep a map separate for SIMD | |
| `hoist` | Moves loop-invariant pure, non-trapping computations (and loop-local constants that feed them) out of single-entry natural loops into a ready preheader block, and [the base of a scaled sum](reduction.md#a-base-that-a-loop-scales) with them, moves [a literal](assured.md#what-a-loop-demands) there that a block behind the loop reads too, and lets [a value that few ways read](reduction.md#a-value-that-few-ways-read) go down to them. Shifts [a counter that only stops the loop](reduction.md#a-counter-that-only-stops-the-loop) and also recognises [two integer reductions](reduction.md) | [L2, L3, L5, L13](../optimizations/loops.md) |
| `ahead` | Asks once [in front of a loop](checks.md#checks-in-front-of-a-loop) whether the numbers of all its rounds stay below their limits, and then takes a copy of it without these tests | [L14](../optimizations/loops.md) |
| `abreast`, `across`, `vec_a64`, `vec_x64`, `vec_wasm` | Pack [four straight-line stores](vectors.md#straight-line-packs) or compute a loop [in lanes](vectors.md#loops-in-lanes), or one [around others](vectors.md#loops-around-others), so two or four rounds at once. The [target profiles](vectors.md#target-profiles) of `all lanes` and `bare lanes` also choose how many vectors share a test | [V1](../optimizations/loops.md) |
| `seek` | Lets a loop that looks for a byte ask for [eight of them at a time](reduction.md#a-byte-that-a-loop-looks-for). The loop has to read one byte of the memory a turn and do nothing else | [L13](../optimizations/loops.md) |
| `assured` | Asks [in front of a loop](assured.md) whether all its addresses are inside, and takes a copy of the loop without those checks if they are | [K1, L7](../optimizations/loops.md) |

Every pass drops unreachable blocks (C2) via [stand.lyr](stand.lyr) + [rewrite.lyr](rewrite.lyr) and re-verifies each rewritten function (reverting on refusal, reporting e.g. `dead main refused G1@main.0.0`). Invariants: divisions stay unless divisor is a nonzero literal (repeated dominated divisions may share); calls stay unless [summary.lyr](summary.lyr) proves pure & terminating (no CFG or call/tail-call cycle); actions keep order except elided checks/loads; idle loops stay.

Standard local sequence (after `inline inline loop uncalled`):
```text
line inputs fold share ranges line inputs fold share ranges dead line
```

Default `all` sequence (used by `./x boot` and [`lyr build`](../arch/x64/README.md#programs-of-lyr-build); `small` targets [size](webassembly.md#a-program-that-stays-short), `growing` [imported memory](webassembly.md#imported-memory), `core` [core libraries](webassembly.md#core-libraries)):
```text
ranges halt answers unread inputs inline share thread line absorb uncalled fold share thread line embed inline
uncalled loads given unread wholes fold share ranges dead line absorb uncalled thread line loads checks gather dead
line absorb move uncalled inline move uncalled jumps move uncalled jumps move uncalled fuse inputs share ranges dead thread
loads fold share dead absorb uncalled thread line frames fold given wholes once loads inputs fold share ranges line
checks gather checks dead inputs fold dead hoist ahead seek assured dead share hoist line charges dead uncalled
```

Exit `1` errors: `D...`/`P...`/`G...`, `malformed request` (bad mode/prefix, `write`/`report` after [`memo`](memo.md), `core` with `memo`/`crew`; [`wide`](groups.md#a-wide-request) may precede any mode), `unknown pass`, `unsupported size`. `optimize` requests 15 MiB (more via `wide`), supports incremental [memo logs](memo.md) and parallel [crew](crew.md).

### Size of a request

Max request price is `72,000,000` (32× with [`wide`](groups.md#a-wide-request)): read/verify/write = `31×work + 3×start_data`, each pass = `6–40×work` ([passes.lyr](passes.lyr), `move` [can cost more](tails.md#what-a-move-costs); see [small-function credits](reduction.md#request-size)). Single pass fits up to 1,000,000 work; local sequence 202,000; `all` 39,000. Consecutive local passes fuse in [groups](groups.md) (`report` runs one at a time). With `some`, unfinished work returns `some <remaining passes>\n<module bytes>` (most passes split [between functions](groups.md#a-pass-in-several-requests); oversized single passes return `unsupported size`, skipped by [boot](../../lyren/build/native_darwin.md#a-pass-that-is-too-much)).

### Bounds of numbers

`ranges` tracks per-value [bounds and bit facts](bounds.md) and eliminates decided ops, checks, and switches.

### Passes on calls

| Pass | Effect | Plan |
| --- | --- | --- |
| `inline` | Inlines single-block non-calling `return` leaves (≤ 32 instrs, or ≤ 128 literals/charges, plus pure derived words if no inputs) using pre-pass bodies | [I1](../optimizations/program.md) |
| `given` | Drops unused or constant-across-all-callers params of unreferenced non-exports (chains/rings up to 32,768 module params; also propagates single-export `main` arena-start store→load); re-verifies whole module (`given refused`) | [I3](../optimizations/program.md) |
| `embed`, `spare`, `absorb` | Inlines acyclic multi-block callees (≤ 20 blocks) using pre-pass bodies ([limits](embed.md); `spare` for [short modules](embed.md#a-module-that-stays-short), `absorb` for [small modules](embed.md#small-modules); `all` runs [4×](../../.x/bench/optimizer.md#a-row-with-two-ends--2026-12-26)) | [I1](../optimizations/program.md) |
| `move`, `bring` | Inlines sole call/[tail call](tails.md) or trivial return-only tail calls; `bring` keeps [loop functions](webassembly.md#a-loop-that-stays-a-function) separate | [C9](../optimizations/values.md) |
| `jumps`, `loop` | `jumps`: [polynomial countdown](reduction.md#polynomial-sums) closed form & self tail calls → jumps; `loop`: profitable [Wasm loops](tails.md#loops) | [C9](../optimizations/values.md) |
| `wholes` | Combines split `i64` halves / float-bit args & returns ([wholes.md](wholes.md)) | [I5](../optimizations/program.md) |
| `answers`, `unread` | Substitutes constant [returns](answers.md) at calls / drops unused or constant results | [I3](../optimizations/program.md) |
| `halt` | Terminates blocks with `⊥` after `chk 0` or calls to non-returning functions (≤ 4 passes; excludes self-tail-only loops) | [C2](../optimizations/values.md), [I6](../optimizations/program.md) |
| `uncalled` | Drops functions unreachable from exports via calls and [references](references.md#in-the-passes) | [I7](../optimizations/program.md) |
| `rank` | Moves [hot functions](webassembly.md#one-place-for-many-functions) first when > 120 functions exist | – |

Report counts: calls (`inline`/`embed`/`spare`/`absorb`/`move`/`bring`/`jumps`/`loop`), edges (`thread`), loops (`once`), truncated blocks (`halt`), dropped params/args/loads (`given`), results (`unread`), call answers (`answers`), removed functions (`uncalled`). `too large` enforces ≤ 131,072 cell bytes/fn, ≤ 4,096 blocks/fn, and ≤ 3× module growth per pass.

## Files

See [files.md](files.md) for module layout and targets, and [graph test suites](../../tests/compiler/coda/graph/README.md) for full coverage.
