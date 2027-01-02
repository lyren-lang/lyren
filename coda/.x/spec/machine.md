# Native machine code

[Contents](README.md) · [Other native targets](machine-2.md) · [Instructions](instructions.md) · [Memory](memory.md) · [Wasm](wasm.md)

Status: proposed. Specifies `x64_linux` lowering for Coda Wire alpha (F0–F5); with [machine-2.md](machine-2.md) it replaces chapters 18, 19, 22, 23 and native parts of 20. Main already shares [coda/machine][machine] (register allocation, witness, moves) across seven [targets][targets] including [`x64_linux`][x86] and `aarch64_macos`. "Main" marks rules already on main.

## 1. Rules for all native targets

1. Lower only verified modules; target, features and options are explicit inputs (never host-probed), producing byte-identical outputs.
2. Each instruction lowers to a finite sequence preserving result, trap and effect order, touching only its addressed memory and frame. Traps precede instruction effects and may share exits when no observable sits between ([ADR-071](decisions.md#adr-071)).
3. `state` and `own` erase completely. Owned accesses emit no runtime checks/tables/bitmaps ([ADR-074](decisions.md#adr-074)); flat memory keeps bounds checks unless [proven redundant](optimization.md#55-lowering-to-a-target).
4. Never inject libc, allocators or undeclared calls (internal helpers are private). Failed builds publish nothing (atomic rename from temp file).

### 1.1 Pipeline steps

Verify ([verifier](verification.md)) -> Select (fixed regs/flags, checked against interpreter) -> Choose spots (main [witness][witness] W1–W5, extended on x86-64 to clear all fixed/clobbered regs in [section 4](#4-instructions)) -> Build frames (non-overlapping, aligned, saved regs restored) -> Resolve (displacements/relocations fit) -> Write (format-checked).

### 1.2 Targets

Names follow Lyren `<processor>_<system>` ([chapter 35][l35t], [`coda/targets`][targets]). All have 64-bit pointers, 16-byte stack alignment (8 on `s390x_linux`), and little-endian byte order except big-endian `s390x_linux` (flat memory is always little-endian). Wasm is in [wasm.md](wasm.md); [boards](later.md#35-boards-board) and [bare targets](later.md#36-targets-without-an-operating-system) come later; other names are refused.

| Target | Format | C ABI | Max align | Baseline | State |
| --- | --- | --- | ---: | --- | --- |
| `x64_linux` | ELF64 | `sysv64` | 64 | `sse2` | Main; first alpha condition ([ADR-077](decisions.md#adr-077)) |
| `aarch64_macos` / `aarch64_linux` | Mach-O / ELF64 | `aapcs64` | 16 | `neon` | Main; alpha in [machine-2.md](machine-2.md) |
| `riscv64_linux` / `loongarch64_linux` | ELF64 | `lp64d` | 16 | `rv64gc` / `lp64d` | Main; alpha in [machine-2.md](machine-2.md) |
| `ppc64le_linux` / `s390x_linux` | ELF64 (LE / BE) | `elfv2` / `s390x` | 16 | `altivec` / `z13` | Main; alpha in [machine-2.md](machine-2.md) |
| `x64_macos` / `aarch64_windows` | Mach-O / COFF | `sysv64` / `win64` | 64 / 16 | `sse2` / `neon` | [Later step](machine-2.md) |
| `x64_windows` | PE (later COFF) | `win64` | 64 | `sse2` | Main (programs), [machine-2.md](machine-2.md#43-programs) |

### 1.3 Features of the processor

Unknown or unrequested features are refused. Runtime dispatch uses [`feature`](vectors.md#4-processor-features) (`x64.avx2`, `x64.sha` and `aarch64.sha2` exist [so far](../../graph/features.md); no target promises one yet): `sse2` (baseline for section 4), `fma`+`avx` (`vfmadd` for `fma`/`fmuladd`), `sse4.1` (rounding), `bmi2` (non-`cl` shifts), `popcnt`/`lzcnt`/`bmi1` (future [bit-count forms](instructions.md#12-open-points)), `cx16` (unused now, no 16-byte atomic), `sse3`/`ssse3`/`sse4.2`/`avx`/`avx2`/`avx512f`/`avx512bw`/`avx512dq`/`avx512vl` ([vectors](vectors.md#5-lowering)).

## 2. Internal Coda convention (v1)

Private to one build (never used for imports/exports).
- **Registers (Main):** Volatile GPRs `rax rcx rdx rsi rdi r8 r9 r10`; callee-saved `rbx rbp r12 r13`; reserved `r14` (`room`/`R`), `r15` (`budget`/`U`) — free for callee-saved if unused; scratch `r11`; stack `rsp`; volatile floats/vectors `xmm0`–`xmm15` (spill if live across call); a direct call of a private function whose final code is known may keep a value in a volatile register that no returning path changes, including its callees, its tail targets and the moves that pass values; flags never live across calls. No frame pointer in plain functions; functions with `slot`, dynamic stack limit, or >8 passed values use a stack-based thread-local entry frame (never global mutable scratch with `thread` or library exports).
- **Calls & returns:** ≤8 word/`ptr`/`fn` inputs in the 8 volatile GPRs; ≤8 float/`v128` inputs in `xmm0`–`xmm7` independently; results in ≤8 GPRs (`rax` first) + `xmm0`–`xmm1`; multi-outcome index in `rax` first, then outcome results in remaining regs; overflow values use [shared words][calls] in the thread's entry frame (filled right before call/tail/return, emptied right after, so `tail` never grows stack per [ADR-072](decisions.md#adr-072)).
- **Invariants:** `i32` is zero-extended in 64-bit GPRs; `f32` uses low 32 bits; `call_ref` has no null/signature check; `tail` to an import is refused by the verifier (avoids ABI/syscall/`choose`/extension/`FPCR` mismatches). Parallel [moves][moves] break cycles with `r11` or `xchg`.

## 3. Frames and stack

Frame layout (high to low): return address (8) -> saved regs (8 each) -> `slot` objects (aligned; 0-size = 0) -> value slots (8 for scalars, 16 aligned to 16 for `v128`) -> max foreign stack args (+ 32 B for `win64`, 16-aligned) -> padding so `rsp ≡ 0 (mod 16)` at calls (`rsp ≡ 8` at entry).
- Leaf functions without `slot`/spills omit frames. Alignments `A > 16` reserve `A - 16` extra bytes and round up. No red zone. `return`/`tail`/`tail_ref` restore regs and `rsp` (traps do not). Slots are written before read and preserve NaN bits. Frames >4,096 B touch each page top-down; max frame is 1,048,576 B (else refused).
- Modules with `room` reserve stack from charges ([memory.md](memory.md#10-stack-capacity)); Lyren builds fail if any call cycle has neither charge nor bound. Modules without `room` use a checked stack (guard fault or `lea r11, [rsp - size]; cmp r11, [limit]; jb out_of_stack; sub rsp, size` in non-leaf functions).

## 4. Instructions

`d` = result, `a b` = operands, `M` = flat-memory base, `U` = budget, `R` = room, `trap` = shared exit ([5.4](#54-start-and-end-of-a-program)). Two-address ops prefer `d == a` to avoid a move; one operand may be a slot. Immediates are sign-extended 32-bit (wider via `r11`).

### 4.1 Words

| Form | x86-64 | Constraints & notes |
| --- | --- | --- |
| `const` | `mov r32, n`; negative `i64`: `mov r64, simm32` else `movabs` | |
| `add` `sub` `and` `or` `xor` `mul` | Same op (`lea d, [a+b]`/`[a+n]` non-destructive; `imul d, b` / `imul d, a, n`) | |
| `div_u` `rem_u` | `test b,b; jz trap; xor edx,edx; div b` | `a` in `rax`, `rdx` clobbered, `b` neither; quot `rax`, rem `rdx` |
| `div_s` `rem_s` | `test b,b; jz trap; cmp b,-1; je L; cdq/cqo; idiv b` (`L`: `neg eax/rax` quot, `xor edx,edx` rem) | Constant `b != 0` omits zero test; `b != -1` omits `-1` branch |
| `shl` `shr_u` `shr_s` | `shl`/`shr`/`sar` by `cl` or literal mod width | `b` in `rcx`, `d` elsewhere |
| `eq` `ne` `lt_u` `lt_s` | `cmp a,b; sete/setne/setb/setl; movzx` | Single-use `switch`/`check` stays in flags (only `mov`/`lea` between) |
| `wrap`, `extend_u`, `extend_s` | `mov r32, r32` (no-op if `extend_u` same reg); `movsxd` | |

### 4.2 Floats

Shown for `f64` (`f32`: `ss` for `sd`, `movd` for `movq`). Rounding stays nearest-even (no flush-to-zero).

| Form | x86-64 |
| --- | --- |
| `const` / `fadd` `fsub` `fmul` `fdiv` `fsqrt` | `movabs r11`+`movq` or `.rodata` (`xorps` for `0`); `addsd`/`subsd`/`mulsd`/`divsd`/`sqrtsd` |
| `fma` | `vfmadd` with `fma` and `avx`, otherwise an exact private helper |
| `feq` / `flt` / `fle` | `ucomisd a,b; sete; setnp r11b; and; movzx` / `ucomisd b,a; seta/setae; movzx` (NaN -> `0`) |
| `bits` `from_bits` / `widen` `narrow` | `movq` (preserves all bits) / `cvtss2sd`, `cvtsd2ss` + NaN rule |
| `from_s` / `from_u` | `cvtsi2sd`; `i32` unsigned uses zero-extended `r64`; `i64` with top bit 1 converts `(a>>1)\|(a&1)` and doubles |
| `to_s` `to_u` | Range traps (`ucomisd` + `jbe`/`jb`, rejecting NaN), then `cvttsd2si` |

- **Canonical NaN ([ADR-076](decisions.md#adr-076)):** After arithmetic/`widen`/`narrow`, `ucomisd d,d; jnp` replaces NaN with `0x7fc00000`/`0x7ff8000000000000`. Omitted only when feeding exclusively scalar float ops/comparisons; required before `bits`, stores, calls, returns, and `v128` bit-observing ops (`splat`, `set_lane`, `vbits`, bitwise, `shuffle`, `store128`).
- **Float-to-int bounds (trap outside):** `i32 to_s` (`f64`: `-2147483649 < a < 2^31`, `f32`: `-2^31 <= a < 2^31`, 32-bit); `i64 to_s` (`-2^63 <= a < 2^63`, 64-bit); `i32 to_u` (`-1 < a < 2^32`, 64-bit low half); `i64 to_u` (`-1 < a < 2^64`, subtract `2^63` and flip top bit if `>= 2^63`).

### 4.3 Flat memory, streams and charges

Static `x64_linux` programs on main use a fixed flat-memory base with 4 GiB + 16 MiB unmapped guard pages (SIGSEGV on 64 KiB altstack) and 64 KiB stream buffers (`coda/arch/x64/README.md`). Where explicit checks apply (e.g., `ET_REL` or >255-page shared layouts):
- `loadW`/`storeW` (`8..128`): `mov r11d, size - w; cmp a, r11d; ja trap` (literal `size`, `1 <= pages <= 65536`, fits `r11d`), then `[M + a]` (`movzx` for `i8`/`i16`, `mov`/`movdqu` for `i32`/`i64`/`v128`). Constant addresses check at compile time; if `a < L` (from comparison or `load8`/`load16`/`rem_u`/`and`/`shr_u`/`mul`/`shl` by literal) and `L + D <= 2^32`, `[M + a + D]` folds `D`.
- `copy`/`fill`: 64-bit unsigned `a + n <= size` (`movabs r11, size` if `size >= 2^31`), `ja trap`, then `copy_at`/`fill_at`.
- Atomics: bounds check + `test a, w - 1; jnz trap` + [4.5](#45-atomic-and-volatile-access). Imports: exact unsigned `flat` range checks, `M + a`, flush output buffer, then [5.2](#52-conventions-at-a-c-boundary) call or `syscall`.
- `read`/`write`: private buffered helper (64 KiB `x64_linux`, 16 KiB `aarch64`). `check`: `test a,a; jz trap`. `spend`: 64-bit `sub U, n; jb exhausted`. `enter`/`leave`: 32-bit `sub R, n; jb trap` / `add R, n`. `room`: `mov d, R`.

### 4.4 Owned memory

`slot`: `lea d, [rsp + k]`. `free`: no-op for `slot`; release import for `alloc`. `offset`: `add` or folded displacement. `address`/`split`/`merge`: at most a move. `load_at`/`store_at`: `movzx`/`mov`/`movss`/`movsd` (all alignments allowed). `copy_at` (`rdi=to, rsi=from, rcx=n`, all clobbered): backward (`std; rep movsb; cld` or loop) if unsigned `to - from < n`, else `rep movsb` (`n=0` no-op). `fill_at` (`rdi=p, rax=a, rcx=n`): `rep stosb` (`n=0` no-op). `alloc`: allocator import, null -> edge 2.

### 4.5 Atomic and volatile access

`_at` forms omit flat checks; aligned ≤8 B loads/stores are single accesses (x86-64 loads are acquire, stores release; narrow old words zero-extend):

| Form | x86-64 |
| --- | --- |
| `atomic_load` (all) / `atomic_store` (`relaxed`/`release`) | `mov` / `movzx`; `mov` |
| `atomic_store` `seq_cst` / `atomic_rmw` `xchg` | `xchg` (modifies `a`; returns old word) |
| `atomic_rmw` `add` / `sub` | `lock xadd` (negated `a` for `sub`) |
| `and` `or` `xor` `min_*` `max_*` | `lock cmpxchg` loop (`rax` old, `r11` new), or `lock and` etc. if old unused |
| `atomic_cas` | `lock cmpxchg [p], b; sete; movzx` (`rax` expected/old; `p`/`b` not `rax`) |
| `fence` `seq_cst` / other `fence`, `share`, `unshare` | `mfence` / no-op (compiler barrier for `fence`) |
| `volatile_load` / `volatile_store` | Single exact-width `mov`, never folded |

Linux threads (programs only; refused in `ET_REL` objects since libc would not track them):
- `thread`: private helper runs `mmap(9)` for stack + `mprotect(10)` `PROT_NONE` bottom guard (+ per-thread `sigaltstack` if SIGSEGV trapping), `clone(56, 0x50f00)`, initializes thread-local entry frame (`entry_frame`, `[limit]`, `passed`, `aside`), `M` and `R`, calls `f`, then `munmap(11)` + `exit(60)` without touching stack in between.
- `wait`: `futex(202, FUTEX_WAIT_PRIVATE=128)` with stack `timespec` from `i64` ns (`NULL` if `t < 0`); `-11` -> `1`, `-110` -> `2`, else `0`.
- `wake`: `futex(202, FUTEX_WAKE_PRIVATE=129)` with `n` clamped to `INT32_MAX` (`2^31 - 1`).
- `read`/`write`: lock stream buffer in library images and modules using `thread`.

### 4.6 Calls, endings & encoding quirks

- **Calls/endings:** `call` (moves + 32-bit rel `call`), `ref` (`lea d, [rip+f]`), `call_ref` (`call r`), `return`/`return_as` (moves, epilogue, `ret`; `return_as` sets `rax`), `invoke`/`invoke_ref` (call + `switch` on `rax` + per-edge moves; `choose` import tests result directly), `tail`/`tail_ref` (moves, epilogue, `jmp f`/`jmp target`; keep `tail_ref` target out of `r11` or use `xchg`), `jump` (moves + `jmp` if non-adjacent; self-loop preserved), `switch` (`cmp`/`je`, binary tree, or bounds-checked `.rodata` table), `trap` (`jmp trap`). Fixed-reg ops (`shl`, `div`, `cmpxchg`, string ops) inform spot selection.
- **Encoding:** `rsp`/`r12` base needs SIB; `rbp`/`r13` base needs displacement (even 0); low byte of `rsp`/`rbp`/`rsi`/`rdi` needs REX; 8/16-bit results preserve upper bits while 32-bit clears them; relative jumps are 8/32-bit from instruction end.

## 5. Linux on x86-64

### 5.1 Outputs

Static `ET_EXEC` (no loader/libc/host linker) and `ET_REL` object (for a C linker); `small` code model (code/data within 2 GiB). PIE/shared libraries belong to [later.md](later.md).

### 5.2 Conventions at a C boundary

Two export forms: (1) main's `uint32_t name(const uint64_t *inputs, uint64_t *results)` (no imports; returns `0` ok, `1` trap, `2` out of room); (2) [declared signature](host.md#32-exports-with-a-signature) (`c` = `sysv64` [psABI][psabi]; image-constant flat base needs no arg).
- **`sysv64` (for types [Lyren permits][l35]):** Int/ptr/fn in `rdi rsi rdx rcx r8 r9` then stack; `f32`/`f64` in `xmm0`–`xmm7` then stack; ≤16 B records split into 1–2 eightbytes (float-only -> `xmm`, else GPR; all stack if registers insufficient); >16 B records copied aligned ≥8 on stack; ≤16 B results in `rax`/`rdx` and `xmm0`/`xmm1`; >16 B result uses caller buffer in `rdi` returned in `rax`; caller cleans stack; callee saves `rbx rbp r12–r15 rsp`; `rsp ≡ 0 (mod 16)` before call; `DF=0`, `mxcsr` control kept; narrow ints use low bits (receiver extends); `bool` byte checked against `0`/`1`.
- **Permitted vs refused:** Permitted: `i8`/`i16`/`i32`/`i64`, `f32`/`f64`, thin ptrs, foreign fn ptrs, nonempty records thereof. Refused: other int widths, `f16`/`f128`, sums, by-value arrays, empty records, unions, bitfields, packed records, varargs, `coda` convention.
- **Multi-param conventions ([ADR-062](decisions.md#adr-062), no hidden params, `state`/`own` erased, mismatched C header refused, no unwinding/trap-as-status):** Slice/bytes `(ptr, len)` (lent until return; null only if `len==0`; read-only unless declared); owned bytes `(ptr, len, ctx, void release(void*, void*, size_t))` (released once with original ptr/len); callback `(fn, ctx)` (`ctx` first; live during call or until unregistered); fallible result (`int32_t` status, `0` = ok, out-ptr last, untouched on error).

### 5.3 Objects

ELF64 header: magic `7f 45 4c 46 02 01 01 00` + 8 zeros; `e_machine=62`, `e_version=1`, `e_flags=0`, `e_ehsize=64`; program has `e_type=2`, `e_entry=start`, `e_phoff=64`, `e_phentsize=56`, `e_phnum=3`, `e_sh*=0`; object has `e_type=1`, `e_entry=0`, `e_ph*=0`, `e_shoff` 8-aligned after last section, `e_shentsize=64`, `e_shnum=13`, `e_shstrndx=7`.

Fixed 13 sections in every `ET_REL` (zero padding; string tables start with `\0`, deduplicated):

| Idx | Name | Type | Flags | Align | Ent | Link, Info |
| ---: | --- | ---: | ---: | ---: | ---: | --- |
| 0 | | 0 | 0 | 0 | 0 | |
| 1 / 2 / 3 / 4 | `.text` / `.rodata` / `.data` / `.bss` | 1 / 1 / 1 / 8 | 6 / 2 / 3 / 3 | 16 | 0 | |
| 5 / 6 / 7 | `.symtab` / `.strtab` / `.shstrtab` | 2 / 3 / 3 | 0 | 8 / 1 / 1 | 24 / 0 / 0 | `6, first_global` / — / — |
| 8 / 9 / 10 | `.rela.text` / `.rela.rodata` / `.rela.data` | 4 | 64 | 8 | 24 | `5, 1` / `5, 2` / `5, 3` |
| 11 / 12 | `.coda.abi` / `.note.GNU-stack` (empty, NX) | 1 | 0 | 1 | 0 | |

`.rodata` holds switch tables, constants and compact `data` ranges. Flat memory lives in `.bss` (<2 GiB in `small` model, never serialized whole into `.data`); non-empty `data` is copied from `.rodata` via `.init_array` or atomic once-init.
- **Symbols (24 B, ordered):** empty -> `STT_FILE` (`0xfff1`, local) -> sections (`type=3`, local) & private funcs (`STT_FUNC=2`, hidden `2`, `.Lcoda.` prefix on public collision) -> exports (global `1`, `type=2`, default `0`; duplicate public refused) -> imports (global, `type=2`, shndx/val/size `0`). Function size spans first to past last byte.
- **Relocations (24 B, sorted by offset, symbol, type):** `R_X86_64_64` (1, `S+A`), `PC32` (2, `S+A-P` s32), `PLT32` (4, `S+A-P` s32 static), `32` (10, `S+A` u32), `32S` (11, `S+A` s32), `PC64` (24, `S+A-P`); `A=-4` for trailing PC-rel field; intra-`.text` calls need none. Linker also reads types `0, 12, 13, 14, 15` and refuses all others.

### 5.4 Start and end of a program

Single export `main` with no inputs ([main][programs]; optional [status](host.md#5-programs)). Kernel enters with `argc` at `[rsp]`, `argv` after; start code saves args, sets stack, clears buffers, copies [start data](host.md#12-data) from `.rodata` to flat memory, calls `main` using raw syscalls (`rdi rsi rdx r10 r8 r9`; kernel clobbers `rax rcx r11`; `-4095..-1` = error): `read(0)`, `write(1)`, `rt_sigaction(13)` (ignore `SIGPIPE`), `exit_group(231)` (followed by `ud2`). Exit status (flushing output first): `0` / `main` status, `1` trap/stream error/exhausted budget, `2` stack full.

### 5.5 Layout of a program

Follows `coda/system/linux/object.lyr` (4,096-aligned, `p_paddr == p_vaddr`, `offset ≡ vaddr mod 4096`; segments shift up if code reaches stack base; zero-filled tail beyond `.data`):
- `0`: `PT_LOAD` (`1`), RX (`5`), offset `0`, vaddr `0x400000` (headers, `.text`, `.rodata`).
- `1`: `PT_LOAD` (`1`), RW (`6`), next page, vaddr `0x10000000` (unmapped guard below; empty in file; stack + stream buffers + altstack; sized by charges in M2, or [caller-stated](../../machine/README.md#the-size-of-the-stack) / 8 MiB default with 32 KiB exit reserve).
- `2`: `PT_LOAD` (`1`), RW (`6`), next page, behind seg 1 + guard gap (`.data`, `.bss`, flat memory + trailing guard pages).
- `3`: `PT_GNU_STACK` (`0x6474e551`), RW (`6`), zeros (non-executable stack).

### 5.6 Linking

Import-free modules need no linker; otherwise self-link or pass `ET_REL` to host linker. Inputs order deterministically by SHA-256 then position; one strong def (else first weak); undefined symbols error (no implicit library search); type/size/align must match; reachability GC from start/exports/refs/relocs; never merge identical functions/data (C address identity); out-of-range relocs error on `x64_linux` (`riscv64_linux` uses `islands.lyr` or `R_RISCV_CALL_PLT`); refuse target/feature/`CABI` mismatches, unknown relocs/sections, `SHN_COMMON`, `STT_GNU_IFUNC`.

### 5.7 Identity of an object

`.coda.abi` holds 42 bytes ([ADR-057](decisions.md#adr-057); absent in static `ET_EXEC`): `0..3` `CABI`, `4..5` record v1 / internal ABI v1, `6..7` format v1 / 0, `8..39` SHA-256 of newline-delimited 33-field target identity (target, C ABI, `little`/`big`, ptr width, ASCII-sorted comma features, internal ABI ver, obj/reloc/code models, stack/max align, freestanding, dynamic, loader, symver, unwind, gc, debug, feature dispatch, Wasm profile, 4 component + 9 board fields; decimals, `true`/`false`, `none`), `40..41` LE extension flags (`0` now; future extensions define `CABX`).

## 6. Limits and refusals

Limits: slots/lists/work per [main][spots]; image 64 MiB; frame 1 MiB; call stack args 64 KiB; `slot` objects/frame 65,536; move-cycle 64; linker sections 4,096; symbols 65,536; relocations 1,000,000 (lower tool limits refuse cleanly). Legacy refusal codes: `V700`/`V703` unknown target/feature, `V704` unsupported ABI, `V705` invalid foreign sig, `V706` unlowerable form/missing import, `V711` missing target feature, `V717` duplicate symbol, `V718` ABI/target mismatch, `V813` reloc overflow, `V815` limit.

## 7. Open points

| Question | State |
| --- | --- |
| `ET_REL` regs for `M` and `entry_frame` | Main uses `r14`/`r15` (`room`/`budget`) and fixed flat base; `ET_REL` needs `M`/`entry_frame` (`rbp`/`rbx`) without starving callee-saved regs |
| Float scratch register | Needed in 4.2 for bounds/cycles; suggested `xmm15` |
| Private stream helpers | On x86-64 syscalls clobber `rcx`/`r11`, so helpers must save more than on aarch64 |
| `CABI` vs `34-artifacts.md` | Section 5.7 hashes 33 fields vs 5-field container descriptor; reconcile before freezing ABI v1 |
| Device faults / allocator / main-entry floats | No Linux signal handler for `volatile_*` traps; `alloc`/`free` import sig unspecified; `uint64_t` float bit carrying unspecified |

[machine]: ../../machine/README.md
[targets]: ../../targets/README.md
[x86]: ../../arch/x64/README.md
[witness]: ../../machine/README.md#witness
[calls]: ../../arch/aarch64/README.md#calls-and-frames
[moves]: ../../machine/README.md#moves
[programs]: ../../targets/README.md#programs
[spots]: ../../machine/README.md#print-the-spots
[psabi]: https://gitlab.com/x86-psABIs/x86-64-ABI
[l35]: ../../../lyren/.x/spec/35-abi.md#native
[l35t]: ../../../lyren/.x/spec/35-abi.md#names-of-targets
