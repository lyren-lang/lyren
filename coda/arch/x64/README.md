# x86-64

Lowers a [Coda module](../../graph/README.md) with `main` to a static [Linux](../../system/README.md#linux) or [Windows](#windows) executable, using [shared machine](../../machine/README.md) register allocation and witnessing. [Bootstrap](#the-tools-of-a-boot) builds `lyr` filters this way:

```sh
for tool in lift:lift graph:optimize targets:x64_linux; do
  lyr build "//coda/$tool" --profile release
done
P=.work/release/coda
"$P+lift/lift" < tool.b0 > tool.cw
{ echo all; cat tool.cw; } | "$P+graph/optimize" | "$P+targets/x64_linux" > tool
chmod +x tool
```

Large tools require [multiple requests](../../graph/README.md#size-of-a-request) to `optimize`. Output, I/O, and [exit behavior](../../system/README.md#how-a-program-ends) match the interpreter. Beyond filters, `lift` accepts [processes](../../lift/README.md#processes) that only write streams and exit with a status, refusing other syscalls.

## The tools of a boot

On Linux, `./x boot` builds compilers, checkers, formatters, and other filters via Coda ([pack.lyr](../../../.x/pack.lyr)) in three stages (since `optimize` on itself dominates work):
1. `filter` builds slow `lift` and `x64_linux`.
2. Those build unoptimized `lift`, `optimize`, and `x64_linux` (using 1/3 the instructions of slow `optimize`).
3. Those build all three with all passes, installed under `coda`.

Filters share the [queue](../../../lyren/bootstrap/b0/native/README.md#coda-in-a-boot) with stage 3 (earlier ones use stage 2). Refused filters fall back to `filter` with a message; syscall-using programs like `lyr` use their own linker. Modules pass from [lift](../../lift/README.md#wire-v2) in [Wire v2](../../graph/wire.md) (also on macOS); stages 1–2 rely on literal [table addresses](../../graph/wire.md#places-in-a-boot) for speed.

To isolate Coda bugs, rebuild all tools with `filter` and compare ([comparison tests](../../../lyren/build/tests/README.md)):

```sh
LYREN_BOOT_DIRECT=1 ./x boot
```

| Lowerer answer | Meaning |
| --- | --- |
| `P...`, `G...` | Module [refusal](../../graph/README.md#refusals) |
| `W...` | [Witness](../../machine/README.md#witness) rejected register assignment |
| `unsupported exports` | Export other than `main`, or `main` has inputs/results |
| `unsupported size` | Code exceeds space limit, or function passes > 488 values |

## Programs of lyr build

`lyr build FILE` uses this pipeline for full-dialect units (including [generated programs](../../../lyren/generate/program.md#through-coda)) when a profile sets `optimize := true` and backend `native` or `x64_linux ()` (e.g., `--profile release`):

```sh
lyr build //tono:solver --profile release
```

[optimize.lyr](../../../lyren/build/optimize.lyr) runs `lift` → `optimize` → `x64_linux`, falling back to `lower` on refusal with a notice (e.g., when a 1,100-element list exceeds the lifter's [stack depth](../../lift/README.md#answers)):

```text
   Plain  //app:main  lift unsupported record 1273
   Built  /home/user/demo/.work/release/app/main  221763 bytes
```

With `lyr --ai`: `{"plain":"lift unsupported record 1273"}`. Unlike `lower` (which writes byte-by-byte), Coda buffers stdout until input read, exit, or buffer full—omit `optimize` when another process streams incremental progress.

## Registers

| Registers | Use |
| --- | --- |
| `rax`, `rcx`, `rdx`, `r8`, `r9`, `r10`, `rsi`, `rdi` | Values, call inputs/results in this order (caller-saved) |
| `rbx`, `rbp`, `r12`, `r13` | Values live across calls (callee-saved) |
| `xmm0`–`xmm13` | [Floats and vectors](#floats-and-vectors), call inputs/results in this order (caller-saved) |
| `r11`, `xmm14`, `xmm15` | Per-operation scratch |
| `r14`, `r15` | Remaining `room` and `units` (`r15` is an extra callee-saved register when units are unused, as in `lyr build`) |

Operands may live in slots or immediates (word literals need no register; float and vector literals sit [behind functions](#large-literals)). Destructive ops move operand 1 into the destination if needed. Variable shifts require `cl`; division and `mul_high_u` require `rax`/`rdx` ([spot selection](../../machine/README.md#how-a-spot-is-chosen) allocates `rax`/`rdx` last in functions using them).

- **Fixed-reg tracking & products:** [products.lyr](products.lyr) tracks liveness in `rax`/`rcx`/`rdx` across blocks to avoid dead saves, fuses adjacent 64-bit `mul`/`mul_high_u` on equal operands into one `mul`, and restores a wrapping `i32` sum in `rax`/`rdx` via 32-bit `lea` if both inputs survive in other registers ([across_product](../../../tests/compiler/coda/graph/modules/bounded.coda)).
- **Division, zero-extension & flags:** [quotients.lyr](quotients.lyr) turns literal word division into 64-bit magic multiplication + remainder. `i32` values are zero-extended in registers and slots: [zeros.lyr](zeros.lyr) elides `extend_u`, `shr_u ≥ 32` elides `wrap`, a constant mask with a zero upper half also elides `wrap` when the result stays in the same register, and 8/16/32-bit `and` masks become zero-extending moves. [forms.lyr](forms.lyr) omits `test` before zero checks/switches/divisions after `add`/`sub`/`and`/`or`/`xor`/`inc`/`dec` (shifts by 0, `mul`, `lea`, `movzx` do not set `ZF`).
- **32-bit moves & memory-operand fusion:** [values.lyr](values.lyr)/[moves.lyr](moves.lyr) use 32-bit loads for `i32` (saving REX on low regs; [marks.lyr](../../graph/marks.lyr) stores the `i32` tag in the vector lane-mask bits; cycle-breaking temps and slot stores copy all 8 bytes). [fused.lyr](fused.lyr) folds a single-use load into `add`/`sub`(RHS)/`and`/`or`/`xor` across up to 3 independent word ops/literals (fused `mul` counts as 2; division/remainder/actions stop search) while preserving [actions.lyr](actions.lyr) distance, bounds, and fault behavior.

## Floats and vectors

[Floats](../../graph/floats.md) and [vectors](../../graph/vectors.md) live in `xmm` registers or [slots](../../machine/README.md#where-values-live) (2 words per vector; `f32` upper bits unspecified; baseline SSE2). Values live across calls spill to slots; unaligned vector slots load into a register before use.

- **MXCSR, NaNs & conversions:** Startup runs `ldmxcsr` (round-to-nearest, keep subnormals, unmask nothing; Linux restores it on exit). [C functions](../../system/README.md#functions-of-c) use C runtime MXCSR, take first 8 floats in `xmm0`–`xmm7` (rest on stack), and return in `xmm0`. Where [NaN bits are observable](../../graph/vectors.md#one-nan), self-comparison canonicalizes NaNs (float repair lives [behind the function](behind.lyr) off the fast path). `cmpsd` avoids `ucomisd`'s NaN-equal quirk; float-to-int checks range before trapping (`cvttsd2si` returns `INT_MIN` on overflow); unsigned 64-bit int-to-float halves high-bit values with sticky rounding bit and doubles.
- **Multi-instruction SSE2 vector ops:**

| Operation | Lowering |
| --- | --- |
| `vmul` (`i8`, `i32`) | Odd/even lane products recombined |
| `vmul`, `vlt_s`, `vlt_u` (`i64`) | Scalar word ops lane by lane |
| `vshr_s` (`i64`) | `vshr_u` with sign bit flipped before and after |
| `i8` shifts | 16-bit shifts on separated low/high bytes |
| `vlt_u` (other) | `pcmpgtd` with flipped sign bits or saturating `psubus` |
| `veq` (`i64`) | Compare both 32-bit halves |
| `vselect` | `w xor ((v xor w) and m)` |
| 4-byte `shuffle` | 1–3 of `shufps`/`pshufd`/`unpcklps` ([shuffles.lyr](shuffles.lyr)) |
| Contiguous 16-byte `shuffle` | `vpalignr` (AVX), else two byte shifts + `por` |
| Other `shuffle` | Longest contiguous chunks via memory (no SSSE3 `pshufb`) |

### Words that are the bits of a float

An integer word used only via `from_bits`/`bits` [lives in a float register](../../machine/README.md#words-that-are-bits-of-floats): 64/32-bit accesses become `movsd`/`movss` (`f32` stores write 4 bytes), `bits`/`from_bits` become float moves or no-ops, and pending NaN repairs run before `bits`. [lower.lyr](lower.lyr) records register classes before [distances.lyr](distances.lyr) reuses type tables; [needs.lyr](../../machine/needs.lyr) computes cross-block liveness so [carried.lyr](../../machine/carried.lyr) can keep cross-call float-bit words in integer callee-saves instead of spilling (while [marks.lyr](../../graph/marks.lyr) still separates `i32`/`i64`).

### Large literals

PC-relative loads read float and non-immediate 64-bit word literals from a deduplicated pool [behind the function](behind.lyr) (up to 64 entries; excess fall back to `r11`; zero uses register zeroing). This works at any address including linked binaries and previously saved 2 instructions / 15 bytes per float literal. `feq` literals load into a register first because `cmpsd`/`cmpss` appends an immediate byte after the displacement.

Vector literals stand there too, in front of the numbers and at multiples of 16, as an
SSE2 instruction demands of an operand in memory. [Wire v2](../../graph/wire.md) repeats a
literal in front of each use, also in a loop. To make one in a register took `mov`, `movd`
and `pshufd` on every turn. Now `pcmpeqb xmm0, [rip + x]` reads it where it is needed:

- An operand of a vector operation gets no spot if it is such a literal (`reads_vectors` in
  [forms.lyr](forms.lyr)). This holds for the first 128 in a function. Any more get a
  register.
- A literal that also goes to an edge, a call or the memory has a register, and one `movups`
  fills it ([literals.lyr](literals.lyr)). These can take rows until there are 128, so each
  operand without a register finds one of the 256. Later ones are made from two words.
- Zeros and ones come into a register with one `xorps` or `pcmpeqd` and take no row for it.
- `cmpps` and `cmppd` load the literal first, since they end in a byte like `cmpss`.
- A function with [AVX2](#avx2) keeps the register, where one operand can fill both halves of
  a `ymm`.

The literals stay in the loop instead of moving to registers in front of it. A short string
leaves after one turn and would pay for all of them.

### AVX2

Functions requiring [`x86_64.avx2`](../../graph/features.md) emit AVX; others stay SSE2. Modules using `feature` probe once at [startup](cpu.lyr) (`cpuid` leaf 7 + `xgetbv` OS YMM support) and cache the flag (`linked` does too; C libraries return 0).

- **3-operand VEX ([vex.lyr](vex.lyr)):** Eliminates most operand copies and relaxes memory alignment.
- **256-bit `ymm` pairs ([joins.lyr](joins.lyr), [pairs.lyr](../../machine/pairs.lyr)):** Adjacent vector ops (as from Lyren `simd f32 8`) fuse into one `ymm` op and one register-allocation pair, starting from two loads (even non-adjacent) through all ops except `i8`/`i64` `vmul`, `i64` `vlt_u`, and byte `shuffle`. Operands from literals, `splat`, or loads fill both halves natively; other halves assemble inline only when paired inputs equal or exceed assemblies (except `vsqrt`/`vdiv`). Values crossing edges, calls, or references stay split (e.g., 8-lane loop sums stay 2 `xmm`s). Adjacent stores 16 bytes apart fuse; spilled pairs use adjacent slots written by one 256-bit store (split stores hurt store-forwarding and slowed the plane engine 11–15%).
- **Shifts by a number:** The assembler writes a literal for each use, so each of two shifts has its own count, and the second count stands between them. Literals may, and two with the same bits are one count. The pair is then one `vpsrld ymm, ymm, imm8` (or `vpslld`, `vpsrlq`, `vpsraw` and so on) that leaves its operand in place. Counts that differ stay two shifts. A shift by a number of one `xmm` has the same form.
- **Exit transition:** Functions with pairs emit `vzeroupper` before calls and returns to avoid SSE2 transition stalls.

| Scene, one step | SSE2 | AVX2 |
| --- | ---: | ---: |
| [Plane](../../../lyren/examples/realworld/physics/README.md#speed-as-a-native-program), 820 boxes in a pyramid | 0.190 ms | 0.169 ms |
| Plane, 5,050 boxes in a pyramid | 1.598 ms | 1.512 ms |
| Plane, 5,000 bodies in a pile | 1.463 ms | 1.414 ms |

Per-body scattered loads (4 loads + 8 shuffles, only half pairing) and 2–3 address instructions per array element cap the AVX2 gain.

## References

[References](../../graph/references.md#on-a-processor) use PC-relative `lea`. Direct calls go through the holding register or slot unless argument moves overwrite it or `tail_ref` epilogue restores/destroys it; in those cases [references.lyr](references.lyr) stashes the address in a fixed [layout](layout.lyr) slot shared with `floats`.

## Atomic forms

Plain `mov` gives `acquire` loads and `release` stores; `lock` instructions and `xchg` provide total order ([atomics.lyr](atomics.lyr)):
- `seq_cst` store uses `xchg`; subtraction negates and uses `lock xadd`; value-returning `and`/`or`/`xor` loop on `lock cmpxchg`.
- `cmpxchg` stashes live `rax` (and `rdx` if `r11` holds the address) in fixed [layout](layout.lyr) slots.
- Only `seq_cst` fences emit `mfence`; lowerer never reorders accesses across fences. `test` checks alignment first; out-of-bounds words fault like [any access](#memory).

## Memory

Program segments sit at [fixed addresses](layout.lyr) with unmapped guards below the stack and for 4 GiB + 16 MiB after memory start. Normal accesses emit no bounds or stack checks: out-of-bounds faults run a [Linux signal handler](linux.lyr) on an alternate stack that traps (stack overflow faults only occur without [`room`](../../system/README.md#linux)). Literal addresses are checked at lowering (addresses `≥ 2^31` load via a register).

### Constant offsets

[compute.lyr](compute.lyr) lowers in-place `±1` to `inc`/`dec` (saves immediate byte; preserves carry, so carry-testing arithmetic keeps `add`/`sub`; out-of-place sums use `lea`).

### Scaled sums

`add x (mul y 4)` is one `lea` when the product stands in the same block.
Only a single-use address with a bound can fold a shared scale, and only
before the next call. Otherwise, when a bounds check still needs the product,
keeping its input alive for a separate `lea` can cost a copy or a spill.
The [kept_counting case](../../../tests/compiler/coda/graph/modules/kept_counting.coda)
keeps five products over a call while the fuel counter occupies r15.
The factor can be 2, 4 or 8, also as a shift. [scales.lyr](scales.lyr) finds these sums. An
array of words has one for each element with a computed index. This took 6 % to 8 % off
the time of the [engine for the plane](../../../lyren/examples/realworld/physics/README.md).

For an address with one reader, [distances.lyr](distances.lyr) checks that
neither scaling the index nor adding the base can wrap an i32. A limit on
the result alone would allow a large index that wrapped back into memory.
After allocation, [actions.lyr](actions.lyr) looks up to four instructions
ahead in the block. If the inputs stay in their registers, the access takes
the base, index and scale directly. A fixed table needs only the scaled
index and displacement. The access keeps its original fault and fuel point.
The [bounded cases](../../../tests/compiler/coda/graph/modules/bounded.coda)
exercise both forms, wrapping arithmetic and the last bytes of memory.

In the same pass, [rotations.lyr](../../machine/rotations.lyr) folds single-use same-block/same-width `or (shl x a) (shr_u x b)` where `(a + b) mod width == 0` into `ror` (by `b`; count 1 drops immediate byte).

### Comparison sums

[scales.lyr](scales.lyr) fuses adjacent single-use `add x (lt_u y z)` or `add x (eq y 0)` (`y <u 1`) into `cmp` + `adc x, 0` when `y` is in a register/slot and `x` is non-literal (zeroing would clobber carry).

### Distances

Accesses fold literal offsets `D` into addressing (`load8 (add p D)`) via [distances.lyr](distances.lyr) when `p + D < 2^32` (preventing `i32` wraparound):
- Proven by a dominating `check`/`switch` (`p < L` with `L + D ≤ 2^32`), a prior access at `p` (so `p < mem_size`, covering subsequent record fields), a [last-address guard](../../machine/spans.lyr), or value bounds (byte `≤ 255`, halfword `≤ 65,535`, unsigned div/rem, masks, right shifts, non-wrapping sums/products, or [uppers.lyr](../../machine/uppers.lyr) loop-aware bounds; see [rounds.coda](../../../tests/compiler/coda/graph/modules/rounds.coda)).
- [zeros.lyr](zeros.lyr) allows wide-sum operands to already be 32-bit words. Dead sums are omitted; if a sum's only extra user is an eliminated [access-covered check](#checks-that-an-access-makes), distances re-run without it.

### Checks that an access makes

[covers.lyr](covers.lyr) elides `check (s < L)` when an access at `s + D` of width `W` within the next 12 instructions (4 literals count as 1) has `L + D + W > mem_size`, guaranteeing a trap via guard-page fault (4 GiB + 16 MiB on Linux; 4 GiB + 128 KiB on [Windows](#windows) with `D ≤ 65,535`). Intervening stores are allowed (modules with threads are excluded); calls, charges, I/O, and atomics block elision. [lift](../../lift/README.md) places full-dialect heap memory at the end so size checks match this pattern.

## Wide accesses and ranges

Unaligned 2- and 8-byte accesses fault atomically even if only the last byte is out of bounds; non-immediate 64-bit stores go through a register to avoid split half-writes.

[ranges.lyr](ranges.lyr) implements `copy` and `fill` (preserving all registers, taking operands from `send`'s three slots) with upfront 64-bit end checks so out-of-bounds traps modify zero bytes:
- `copy` handles overlapping forward destinations backward. Runs `≥ 32` bytes move 32 bytes/iter via two 128-bit scratch registers (aligning stores to 16 bytes from the second store); short tails/ranges (`8..31` bytes as 4 overlapping words from both ends; `< 8` in 1–2 pieces) avoid branchy loops (2.4 ns vs 7.2 ns on random 8–31-byte copies).
- `copy` uses `rep movsb` only for `≥ 1,024` bytes unless target lies `< 64` bytes before source (where byte-at-a-time fallback took 2,061 ns vs 101 ns for 8,192 bytes). `fill` always uses string instructions.

## Units

Programs get 312,500,000 units per memory page (minimum 16 pages). [debts.lyr](debts.lyr) defers `spend` payments until calls, tail calls, I/O, or edges to blocks with different debt (unreferenced functions may return with known debt).

Subtracted payments branch with `jl` to the handler, chaining via short `jl` to earlier direct jumps or a 5-byte jump placed in the 32-byte function alignment padding ([lower.lyr](lower.lyr)) so at most 2 jumps reach the handler. Trapping ops with debt route through post-function stubs (up to 64 cached, loading debt into `r11d` and sharing short jumps; overflow stubs sit inline behind checks) so exhaustion takes precedence over traps; faulting accesses look up debt in a post-code address table.

## Stream bytes

[streams.lyr](streams.lyr) provides shared routines for `send` and `stop` that flush buffered output first. `send` passes operands via [three fixed slots](layout.lyr), preserves all registers except the result, and bounds-checks the memory range before the syscall.

## Streaks

Where a block transfers multiple stream bytes with only pure compute between them, [streaks.lyr](streaks.lyr)/[bursts.lyr](bursts.lyr) emit a fast path paying all units and checking buffer space/bytes once, falling back to byte-by-byte code on miss to preserve exact trap/EOF positions. Packed 4-byte (`a + 256b + 65536c + 16777216d`) and 2-byte reads/writes fuse into single word/halfword buffer accesses (16 bytes input→memory drops from 184 to 44 instructions).

## Room

[rooms.lyr](rooms.lyr) defers updating `r14` for `enter`/`leave` until calls, `room` reads, or returns (assuming balanced functions, as in C0; otherwise updated eagerly). Leaf functions never touch `r14`; `enter` checks bounds only if a higher bound wasn't already checked on the path, merging subtraction when a call or `room` follows.

## Workers

Modules may import synthetic `linux` syscall numbers answered in-process (all return `i64`; mismatched inputs or C imports yield `unsupported imports`; other archs pass through to Linux):

| Number | Inputs | Answer |
| --- | --- | --- |
| `2048` | Shared offset, word | Atomic swap; returns old word |
| `2049` / `2051` | Shared offset, range, len | `0`; copies range to / from shared memory |
| `2050` | Shared offset | Reads shared word |
| `2052` | File+1 or `0`, live memory bytes | `0` in new worker; worker ID `1..16` or error in main thread |
| `2053` | Worker ID, range, len | Status (low) + total result length (high half) |
| `2054` | Range, len | Exits worker with result and status 0 (error in main thread) |
| `2055` | None | Exit status of main thread (`0` until its final wait) |

A *worker* ([workers.lyr](workers.lyr)) clones stack, state, and non-zero memory pages (using `/proc/self/pagemap` when readable) at a fixed `FS`-relative offset (differs from `spawn` [threads](../../graph/threads.md#workers); [copies.lyr](copies.lyr) adds a 1-byte `FS` prefix only in worker-using binaries). Each worker reserves 5 GB of virtual address space (`ulimit -v` applies; out-of-bounds faults exit the worker with status 1). Main waits for all workers before exit; workers close their file; `fork` (57) works only on main (child has no workers); closed fds 0–2 map to `/dev/null` at startup. Shared memory is 8 MiB on demand (out-of-bounds or unaligned traps; swaps synchronize prior writes). A 16 MiB program spawns and joins a worker in [~0.1 ms](../../../.x/bench/workers.md).

## Places of code

- **32-byte function alignment ([lower.lyr](lower.lyr)):** Avoids decoded-icache layout cliffs (a 72-byte shrink previously slowed downstream code 5%) at 2–3% code-size cost ([measurements](../../../.x/bench/optimizer.md#where-functions-begin--2026-12-27)).
- **Short conditional branches:** Uses 2-byte displacement when a function has no late NaN repairs and an edge has ≤ 3 moves (≤ 4 steps with a cycle × 24 B + 13 B units + 7 B room + 5 B jump = 121 ≤ 127 B); otherwise 4-byte.
- **Loop-header tail duplication:** On a back-edge with no moves or room changes to a pure two-way `switch` header (≤ 1 fused comparison, ≤ 8 unspotted literals, no fuel charges), repeats the test inline when exit moves + NaN repairs ≤ 8.

## Short branches

A jump or a conditional branch backwards takes two bytes if it reaches its target. One
forward to a block has to choose before that block has a place. So the lowerer writes a
function with more than one block [twice](shorts.lyr), as the lowerers for riscv64 do with
[theirs](../../machine/README.md#branches). The first time it keeps where the blocks stand.
The second time a branch forward takes two bytes, instead of five or six, if the first
time shows that the block is near enough.

That is safe because no instruction is longer the second time, so two places are never
further apart. A branch backwards can only get shorter then. A choice by distance that does
not hold for this takes its longest form while measuring: a jump to a handler of [units](#units)
goes through the jump of an earlier branch only the second time, since a jump that was near
the first time can be far from another one the second time. The first time also leaves no
row in the table of debts, no address for a linker and no call waiting for a function. The
byte of a short branch is checked when its target gets a place, so a mistake here ends the
lowerer with `unsupported size` and writes no wrong jump.

The distance is counted from what stood before the branch in its own block, so it is off
only by what got shorter between the branch and its target. Branches forward to other places,
such as those around moves, to the stubs of traps and to the repairs of NaNs, keep their form.

## Measurements

Best of 31 runs on a shared VM comparing [compact Linux lowerer](../../../lyren/compiler/backends/native/README.md#compact-linux-programs) vs Coda + passes (identical output bytes):

| Program and input | Instructions | With Coda | Time | With Coda |
| --- | ---: | ---: | ---: | ---: |
| C0 compiles itself | 102.0 M | 21.8 M | 7.8 ms | 3.0 ms |
| [Tono](../../../tono/README.md), 292 client sessions | 339.0 M | 69.2 M | 26.7 ms | 6.8 ms |
| Tono, goals with bounds | 28.2 M | 6.4 M | 2.5 ms | 1.0 ms |
| Tono, wrapping integers | 122.4 M | 25.0 M | 8.9 ms | 2.7 ms |

Streaks later saved another 6% instructions on C0 and 2–6% on Tono. C0 code shrank from 261 KB to 112 KB (~12% instructions still charge units, 6% check room; empty startup/exit takes 0.1 ms).

## Windows

Function bodies match [Linux](../../system/README.md#linux); only runtime wrappers differ ([Windows](../../system/README.md#windows), tested by [suites 90–91](../../../tests/compiler/coda/windows/README.md) in CI):
- [windows.lyr](windows.lyr) allocates memory and calls `ReadFile`/`WriteFile`, saving Windows volatile regs (`rdx`, `r8`–`r10`, `xmm0`–`xmm5`, and upper `ymm` halves when [AVX2](#avx2) is both needed and present) that Linux syscalls preserve.
- [exceptions.lyr](exceptions.lyr) redirects the fault context register record.
- [win64.lyr](win64.lyr) passes the first 4 args in `rcx`/`rdx`/`r8`/`r9` (or `xmm0`–`xmm3`) and the rest above 32-byte shadow space.

## Files

Variant lists: [x64_linux.files](../../targets/x64_linux.files), [x64_windows.files](../../targets/x64_windows.files). Verified against interpreter by [suite 69](../../../tests/compiler/coda/linux/README.md).

| File(s) | Contents |
| --- | --- |
| [bank.lyr](bank.lyr), [frame.lyr](frame.lyr), [layout.lyr](layout.lyr), [values.lyr](values.lyr), [moves.lyr](moves.lyr) | Register bank, frames, memory layout, operand locations, parallel moves |
| [encoder.lyr](encoder.lyr), [branches.lyr](branches.lyr), [lower.lyr](lower.lyr) | Instruction/branch encoding, function/block/edge lowering |
| [forms.lyr](forms.lyr), [compute.lyr](compute.lyr), [quotients.lyr](quotients.lyr), [products.lyr](products.lyr), [zeros.lyr](zeros.lyr) | Power-of-two rewrites, ALU/cmp, magic division, `rax`/`rcx`/`rdx` + `mul` fusion, `extend_u` elision |
| [distances.lyr](distances.lyr), [scales.lyr](scales.lyr), [covers.lyr](covers.lyr), [fused.lyr](fused.lyr) | [Addressing distances](#distances), [scaled sums](#scaled-sums)/rotations, [access-covered checks](#checks-that-an-access-makes), load fusion |
| [behind.lyr](behind.lyr), [literals.lyr](literals.lyr), [early.lyr](early.lyr) | [Large literals](#large-literals)/NaN repairs behind functions; vector literals; loop float literal hoisting (`flt`/`fle`) |
| [cpu.lyr](cpu.lyr), [joins.lyr](joins.lyr), [vex.lyr](vex.lyr), [wides.lyr](wides.lyr), [packed.lyr](packed.lyr), [floats.lyr](floats.lyr), [vectors.lyr](vectors.lyr), [shuffles.lyr](shuffles.lyr) | [AVX2](#avx2) detection, `ymm` pairing, VEX, SSE2/float/vector/shuffle lowering |
| [references.lyr](references.lyr), [atomics.lyr](atomics.lyr), [actions.lyr](actions.lyr), [ranges.lyr](ranges.lyr) | Indirect calls, [atomics](#atomic-forms), memory/I/O/check/charge actions, `copy`/`fill` |
| [debts.lyr](debts.lyr), [rooms.lyr](rooms.lyr), [streaks.lyr](streaks.lyr), [bursts.lyr](bursts.lyr), [streams.lyr](streams.lyr) | Deferred units/room, byte streaks, I/O buffers and `send`/`stop` |
| [linux.lyr](linux.lyr), [copies.lyr](copies.lyr), [workers.lyr](workers.lyr), [linked.lyr](linked.lyr) | Linux header/faults, [workers](#workers), C-linked startup/calls |
| [bridges.lyr](bridges.lyr), [services.lyr](services.lyr), [crossing.lyr](crossing.lyr), [start_data.lyr](start_data.lyr) | [Import](../../system/README.md#imports)/[C](../../system/README.md#functions-of-c) bridges, process services, [start data](../../system/README.md#start-data) copy |
| [windows.lyr](windows.lyr), [exceptions.lyr](exceptions.lyr), [win64.lyr](win64.lyr) | [Windows](#windows) startup/I/O, fault handler, Win64 call bridge |
| [bank.lyr](bank.lyr) | Which registers there are, and what each is for |
| [forms.lyr](forms.lyr) | Operations that a power of two turns into another one |
| [encoder.lyr](encoder.lyr) | The instructions as bytes |
| [quotients.lyr](quotients.lyr) | Quotients of a word and a literal without a division |
| [products.lyr](products.lyr) | Live tracking for rax/rcx/rdx and fused 64-bit `mul`/`mul_high_u` |
| [branches.lyr](branches.lyr) | Branches, and how one gets its distance |
| [layout.lyr](layout.lyr) | How a program divides its memory |
| [debts.lyr](debts.lyr) | Units that the code has not paid yet |
| [rooms.lyr](rooms.lyr) | Room that the code has not subtracted yet |
| [frame.lyr](frame.lyr) | The part of the stack that a function uses |
| [values.lyr](values.lyr) | Where an instruction finds its operands |
| [behind.lyr](behind.lyr) | [Numbers](#large-literals) and repairs of NaNs behind the code of a function |
| [early.lyr](early.lyr) | Non-zero float literals of call-free loops that `flt`/`fle` read in a register |
| [zeros.lyr](zeros.lyr) | Operations that read a word where a longer one is asked for |
| [distances.lyr](distances.lyr), [scales.lyr](scales.lyr) | Accesses that add a literal to their [address](#distances), [scaled sums](#scaled-sums) and rotations |
| [covers.lyr](covers.lyr) | Checks that an [access](#checks-that-an-access-makes) makes as well |
| [cpu.lyr](cpu.lyr) | Which [features](#avx2) the processor has |
| [joins.lyr](joins.lyr), [vex.lyr](vex.lyr) | Two vectors in one register, and the instructions of AVX |
| [moves.lyr](moves.lyr) | Moves that happen at once |
| [compute.lyr](compute.lyr) | Operations and comparisons |
| [wides.lyr](wides.lyr) | Where an instruction finds a float or a vector, and how one gets the NaN of Coda |
| [packed.lyr](packed.lyr) | The instructions of SSE2 on vectors |
| [floats.lyr](floats.lyr) | Operations on floats |
| [vectors.lyr](vectors.lyr), [shuffles.lyr](shuffles.lyr) | Those on vectors |
| [references.lyr](references.lyr) | The address of a function, and where a call through one finds it |
| [atomics.lyr](atomics.lyr) | [Atomic forms](#atomic-forms) |
| [actions.lyr](actions.lyr) | Memory, streams, checks and charges |
| [streaks.lyr](streaks.lyr) | Several bytes in a row: which instructions belong together, and which of them are left out |
| [bursts.lyr](bursts.lyr) | The code for them |
| [lower.lyr](lower.lyr) | The functions: their blocks, calls and edges |
| [handover.lyr](handover.lyr) | The values that a call or a return passes, and those that a function takes |
| [shorts.lyr](shorts.lyr) | The [short form](#short-branches) of a branch forward to a block |
| [ranges.lyr](ranges.lyr) | The routines that copy and fill a range of the memory |
| [streams.lyr](streams.lyr) | The buffers for input and output, and what sends bytes and stops. As long as the buffer has a next byte or room for one, no call is needed, see [actions.lyr](actions.lyr) |
| [linux.lyr](linux.lyr) | What Linux has to know about the processor, and the handler for faults |
| [copies.lyr](copies.lyr), [workers.lyr](workers.lyr) | The numbers of [workers](#workers), what they change for the code around them, and their routines |
| [bridges.lyr](bridges.lyr), [services.lyr](services.lyr) | How a program calls an [import](../../system/README.md#imports), and what a service of the process does |
| [crossing.lyr](crossing.lyr), [start_data.lyr](start_data.lyr) | What the bridges to any foreign function share, and the copy of the [start data](../../system/README.md#start-data) |
| [windows.lyr](windows.lyr), [exceptions.lyr](exceptions.lyr), [win64.lyr](win64.lyr) | What [Windows](#windows) has to know about the processor, the handler for faults, and the call of a function there |
| [linked.lyr](linked.lyr) | How a program that a linker completes starts, calls a [function of C](../../system/README.md#functions-of-c) and ends |

[Suite 69](../../../tests/compiler/coda/linux/README.md) starts such programs and
compares them with the interpreter.
