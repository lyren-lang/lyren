# External boundaries, profile 1

[34 · Development artifacts and incremental reuse](34-artifacts.md) · [Contents](README.md) · [36 · Foreign interoperability and freestanding systems](36-freestanding.md)

Internal calling conventions stay private and rebuildable. External exports use the [interface record](18-interfaces.md) (subject, symbol, convention, target, layout, failure policy). Symbols are explicit nonempty case-sensitive ASCII C identifiers with only platform object-format decoration. Reject colliding definitions, implicit exports and incompatible imports before linking whenever signatures exist; untyped external symbols need a checked adapter or explicit `unsafe` declaration.

## Native

Native C profile 1 is Linux x86-64, little-endian, System V AMD64 LP64 using the [processor ABI](https://gitlab.com/x86-psABIs/x86-64-ABI) for register/stack classification, alignment and callee-saved state. Allowed types: fixed 8/16/32/64-bit integers, `f32`, `f64`, thin pointers in declared address spaces and nonempty C-layout records thereof (no varargs, implicit closures, untagged unions, bitfields, packed references or uninstantiated generics). Other targets need their own checked profile; a C boundary never authorizes linking `libc` into freestanding builds.

Natural alignment equals scalar byte size; pointers are 8 bytes. Fields lay out in declaration order aligned to their alignment; total size rounds up to max field alignment (reject overflow; verify claimed offsets/sizes). Ignore padding on input and equality, zero padding before exporting serialized bytes, and never treat call padding as serialized data. Exchange Booleans as `u8` validated to `0`/`1`. Validate tags, lengths, alignment, validity, initialization and authority before safe access (no automatic transmutation).

Slices pass as `(ptr, target-sized unsigned element count)`; null is allowed only for empty descriptors and converts to the canonical empty view without dereference (check scaling, overflow and accessible range). Borrowed storage expires at return unless a longer loan is declared. Owning transfers pass context + matching release op on success only (recipient releases once; no implicit allocator matching). Fallible calls return signed `i32` status (`0` = success) and initialize output slots only on success, catching permitted failures in the adapter. No exception, unwind, suspension or cancellation crosses the boundary; reject exports whose reachable effects violate this.

### Native signature agreement

Use one resolved contract across declaration checking, codegen, peer declarations and linking with two projections:

1. **Call layout**: expand arguments in source order (including spans and callbacks), append status output pointer last if needed, then apply target ABI (including indirect record returns; hidden result pointers are not source parameters).
2. **Interface**: compare expanded slots in order after resolving transparent aliases, preserving signedness, pointer depth, pointee identity, access mode, address space, nullability, lifetime, transfer/release duties, span length unit, and callback convention/lifetime (ignoring local names, source offsets and alias spelling).

Known imports and exports must agree on both projections (a peer may spell a span as matching pointer + unsigned element count, carrying span obligations both ways; raw signatures give no range validity without `unsafe` or a checked adapter). Reject conflicting units/permissions even with identical registers. Compare before erasure, across packages and under LTO; changes to either projection invalidate the binding fingerprint with no runtime descriptor or type check. `unsafe` may supply missing facts for untyped peers, never override a known contradiction.

### Pointers and records

Raw data pointers to closed sized objects occupy one address slot (the pointee need not have C layout: `ptr str` points to an opaque text object, not its first byte). Expose private representations as incomplete C types with stable interface identity (peers can round-trip the address, never infer stride, inspect, free or outlive the loan; use an explicit byte span for text; reject pointers needing unrepresented metadata). `ptr u8`, `ptr u32` and `ptr_mut u8` share call layout but have distinct contracts; changing contracts requires a separate adapter establishing range, alignment, validity and authority.

By-value records require explicit [C layout](24-layout.md) recursively (after resolving package layout evidence; plain records fail even if offsets happen to match; reconstruct fields in an explicit C record to adapt).

### Borrowed results

Use [result regions](26-destruction.md#loans-of-results-callbacks-and-failures) (bounds on use, creating no storage and proving no foreign provenance), resolved before erasure with no extra C argument:

```lyren
let env.core.(
  array.(slice),
  mem.(ref),
  num.(u8),
)

let tail : ref {r} (slice u8) -> ref {r} (slice u8) := foreign (
  symbol     := "ly_tail",
  target     := "x86_64-linux-none",
  convention := "sysv64",
  failure    := "infallible",
)
```

Matching C surface: `typedef struct { const uint8_t *data; uint64_t len; } ly_bytes; ly_bytes ly_tail(const uint8_t *data, uint64_t len);`.

1. Borrowed results (including status successes) require an explicit region shared with a compatible input; bare `slice u8 -> slice u8`, unbound result regions, raw pointers and temporary callbacks are rejected (internal functions retain chapter 26 inference).
2. Collect candidate input slots per declared region before caller substitution and compare across peers up to renaming. Shared results borrow all candidates until last use (common region <= every candidate; unrelated inputs release at return). Exclusive results require one exclusive source (reborrowed, suspending parent access); shared results may weaken exclusive loans, never strengthen shared ones.
3. Span results must be subranges of one candidate of identical element type and address space, with live origin evidence (proved on exports; vouched on imports; untrusted addresses need `unsafe`; prefer returning offsets to reconstruct from the retained origin).
4. Validate before forming a Lyren loan: nonempty views check alignment, exact element offset `<= source_len`, `len <= source_len - offset` without wrap, initialization and validity; accept nonnull empty views at valid boundaries including one-past-end; canonicalize `(null, 0)` without pointer arithmetic while keeping static loan obligations.
5. Borrowed `ref str` uses a shared UTF-8 byte span (check scalar boundaries on subviews, validate arbitrary bytes; never expose `mut str` as writable bytes). Writable `mut` inputs require `state r` in the contract if caller storage may be mutated (including on error; omitting it promises no write; describes observable mutation, not a host request).
6. Input spans expand to `(ptr, count)`; returned spans use one natural C record `(ptr, count)` (writable pointer for exclusive); status calls take an output pointer to that record (unread on failure; loan retained only on success; peers cannot retain aliases after return).

### Ownership across a call

`env.core.abi.owned a` is an opaque, noncopyable library owner holding `(ptr, count, context, release)` from the [native profile](#native). It cannot be copied or forged; borrowing subviews preserves release arguments; it keeps storage, context and release code alive; moving requires all loans ended; drop calls release once (suppressing drop never discharges release; fallible/async close needs an explicit protocol; no implicit conversion from `vec`/arena).

```lyren
let env.core.(
  abi.(owned, status),
  num.(u8),
  result.(result),
)

let submit : owned u8 -> result () (status, owned u8) := foreign (
  symbol     := "ly_submit",
  target     := "x86_64-linux-none",
  convention := "sysv64",
  failure    := "status",
)
```

The argument moves once into the call; on success the receiver owns it; on failure the sender retains it (returned in the Lyren error while the old variable stays moved, allowing retry or drop, never both; the peer must neither release nor retain failed inputs and must preserve validity despite authorized writes). For `k` owning inputs, the status error carries `(status, owner_1, ..., owner_k)` in input order (`status` alone for `k = 0`), adding no C slots; exports must prove identity of each returned owner and release duty on every error edge (no same-typed swap or permutation; reject partial transfer without an explicit adapter). Fresh owned results pass the four components in order as a C record (by value or final output pointer), carrying one release duty even at zero length and never initialized on failure.

### Admission and completion

1. **Before entry**: establish exclusivity across writable ranges, output slot and callback captures; check element lengths before stride multiplication; supply liveness/provenance via checked owners or explicit `unsafe`.
2. **During call**: keep backing owners alive and stationary; preserve calls even if results are unused; imported calls never contribute evaluation proofs; list ABI assumptions in trust reports; stop exceptions/panics inside the originating peer.
3. **On return**: at status `0`, validate initialized output before safe use and complete agreed transfers once; on nonzero status, leave output untouched (unread/undropped) and keep ownership with the sender (writes through other `mut` inputs are not rolled back; malformed success violates the contract; never retry or double-transfer).

[Registered callbacks](36-freestanding.md#registered-callbacks) keep their linear owner until admission closes and all invocations finish. See [loan cases](../tests/abi/link/loans.lyr), [signature cases](../tests/abi/link/gaps.lyr) and [peer requirements](36-freestanding.md#one-foreign-contract); peer behavior and `unsafe` assumptions require independent review and replay.

## WebAssembly

Select profiles explicitly. **Core32** uses memory 0, 32-bit offsets, `i32` for integers `<= 32` bits, `i64` for 64 bits and matching float lanes, with signedness-defined extension, narrow-range checks and checked `(offset, length)` spans (offset 0 is valid linear memory; revalidate after growth; never keep host views across reentry). Each function import requires a grant by `(module, name, signature)`; synchronous library profiles also permit one explicit memory grant under [Web hosts](36-freestanding.md#web-hosts) (native imports resolve to linked symbols without grants). **Preview 1** uses explicit `wasm32` preview1 imports and no component types.

**Component profile** uses version-locked WIT worlds, Wasm32, UTF-8 and the [Canonical ABI](https://github.com/WebAssembly/component-model/blob/main/design/mvp/CanonicalABI.md) (pin ABI revision with the world). Validate lifted strings, lists, discriminants, resource identity and borrow scope; require `realloc`/`post-return` when needed; copy retained borrowed data before `post-return`; consume `own` handles once; use WIT `result` for recoverable failures. Bind WASI only by exact full version (rejecting even newer patches; never infer host services from a target) and one family per world: `wasip2` (`0.2`, no async component calls) or `wasip3` (`0.3`, [supported async functions and streams](../../../coda/component/README.md#streams-of-wasi-03)), each patch-pinned. Neither permits `memory64`, mixed families, downgrade to Preview 1 or expanding the granted world via direct emission/adapters.

## Foreign functions

A foreign function has a signature and a `foreign` descriptor body (contextual word, [no import](17-library.md#declared-words), still usable as an ordinary binding; supplies [binding](#binding-and-target-selection) metadata without subject/direction; see [sharing a profile](#sharing-a-binding-profile)):

```lyren
let env.core.(num.(u8, u32), ptr.(ptr, unsafe))

let ly_add : u32 -> u32 -> u32 := foreign (
  symbol     := "ly_add",
  target     := "x86_64-linux-none",
  convention := "sysv64",
  failure    := "infallible",
)

let load : ptr u8 -> u8 / unsafe := foreign (
  symbol     := "ly_load",
  target     := "x86_64-linux-none",
  convention := "sysv64",
  failure    := "infallible",
)
```

1. `foreign` must be the entire body of a typed declaration, or each arm of a static target match (error elsewhere).
2. Inputs and result must fit the target's C signature and effects must match the failure policy (`state r` allowed for declared [writes](#borrowed-results)). The row cannot name host effects or program operations (foreign functions make no requests for [handlers](28-computation.md#handlers-by-clauses); name `unsafe` for unmediated I/O or memory effects).
3. Known contracts check per [native agreement](#native-signature-agreement); `foreign` marks the trust boundary whose author vouches for signature and memory safety (unlike `extern`, which only suggests linkage: cross-package Lyren links checked interfaces without `foreign`, while static hand-written assembly needs `foreign`; `{pub}`, C export bindings and `foreign` are independent; a bodyless `let` declares an [operation](28-computation.md#operations)).
4. Signatures with raw pointer inputs must include `unsafe` (callers discharge via `with unsafe`); any other signature may include it too.
5. Calling a declaration lacking an arm for the build target fails before codegen; uncalled declarations do not.
6. `comptime` and the reference evaluator reject foreign calls (never substituting them).
7. `with unsafe` grants no purity proof: foreign calls execute exactly as often and in source order (never dropped, CSE'd, reordered or evaluated at build time, including in guards and top-level values).
8. Assembly routines may specify `defines := N` (low defined result bits, e.g., `8` for `setb al`); `N` smaller than the result's bit width is a type error (unit needs none; omitted vouches for all bits).

A wrapper may declare an upper-bound row like `io` around `with unsafe (ly_put n)`, propagating `io` to callers, though an enclosing `io` handler will not intercept `ly_put` (to make it testable/interceptable, request a program operation handled by a handler calling `ly_put`).

### Sharing a binding profile

Share descriptor fields via ordinary named products, [spread](02-language.md#labels-spread-and-assignment) and [staging](09-types.md):

```lyren
let env.core.num.(u32)

let sysv := (
  target     := "x86_64-linux-none",
  convention := "sysv64",
  failure    := "infallible",
)

let add : u32 -> u32 -> u32 := foreign (symbol := "ly_add", ..sysv)

let sub : u32 -> u32 -> u32 := foreign (symbol := "ly_sub", ..sysv)
```

Exports can share the same tail after `subject`, `direction` and `symbol`; a plain product alone requests no binding. Metadata fields must be compile-time known (export `subject` is a resolved declaration identity, never evaluated; helpers cannot manufacture bindings at runtime). Apply product order/override rules before validation; `symbol`, `target`, `convention` and `failure` are mandatory (unknown/missing/ambiguous fields fail; check every target arm independently; no ambient defaults). Equivalent inline and shared descriptors produce identical fingerprints, collide identically, record constant dependencies, attribute errors to contributing expressions, and add no runtime cost.

### Native status results

Use `failure := "infallible"` for direct ABI returns and `failure := "status"` for `result T status` (or [recovery product](#ownership-across-a-call) with owning inputs). `env.core.abi.status` is an opaque type in bijection with nonzero `i32` (`from_code : i32 -> option status` returns `none` iff `0`; `code : status -> i32` recovers all bits; no allocator/host; transparent aliases preserve identity; plain `i32` or same-layout user types do not).

```lyren
let env.core.(
  abi.(status),
  num.(u32),
  result.(result),
)

let lookup : u32 -> result u32 status := foreign (
  symbol     := "ly_lookup",
  target     := "x86_64-linux-none",
  convention := "sysv64",
  failure    := "status",
)
```

Matching C: `int32_t ly_lookup(uint32_t key, uint32_t *out);` (unit success omits `out`; other successes need a direct ABI payload or checked span record; reject `defines` since all 32 status bits must be defined). Imports check `status == 0` before reading `out`; exports write `out` before returning `0`, or return the error code leaving `out` untouched ([admission and completion](#admission-and-completion)). No Lyren sum tag crosses; wrappers must handle escaping failures before export and adapt `errno`/sentinels explicitly.

## Binding and target selection

A declaration may have multiple bindings with distinct symbols, unique per `(target, direction, symbol)`:

```lyren
let change_export := (
  subject    := change,
  direction  := "export",
  symbol     := "ly_change",
  target     := "x86_64-linux-none",
  convention := "sysv64",
  failure    := "infallible",
)
```

Match lowered signatures across exports and `foreign` imports per `(symbol, target)`, ignoring local names (different conventions need separate bindings). Board profile `thumbv7m-none-eabi` uses `aapcs32-base` ([board startup](36-freestanding.md)). Emit little-endian ELF64 x86-64 or ELF32 Arm EABI5 (static relocation for default images, relocatable objects for libraries), keeping external symbols intact under full LTO.

Resolve target config before instantiating target-specific code. A runtime branch alone never licenses unavailable instructions: require a checked feature test dominating an isolated implementation, a baseline fallback and a target permitting detection. Retain feature requirements across inlining, cloning and LTO; reject unsupported reachable ops before emission and re-audit imported objects and final code.

### Foreign target arms and callback loans

Static dispatch uses `match env.target.name with` on canonical build target `str` (e.g., `"x64_linux"`), requiring disjoint literal arms and no runtime guards. Each arm's `target` field keeps the C environment key (e.g., `"x86_64-linux-none"`), checked for compatibility with the build target and convention without string-equality comparison. Validate all descriptors, link only the selected one, and fail before emission if a reachable binding is missing.

A parenthesized arrow input in a `foreign` signature declares a synchronous callback lowered to `(fn_ptr, ctx_ptr)` with `ctx_ptr` as the thunk's first parameter. Nested inputs/results must be ABI-safe with pure or `unsafe` row (no failure, unwind, suspension or host request). Captures borrow for the call's dynamic extent; the importer vouches for same-thread, non-overlapping, zero-or-more calls and quiescence before return (reusable captures, no conflicting aliases, never stored or returned; escaping callbacks need an owning registration under [foreign loans](23-provenance.md#three-sources); C functions taking only a bare code pointer cannot accept this pair).

### Code pointers

Foreign code addresses have distinct types naming convention, inputs and result, e.g., `code.entry sysv64 u32 u32` ([library](../../std/next/code.md)). Two types match iff all three agree (use an adapter to convert conventions). Only an `unsafe` op constructs one from an integer (caller vouches the code lives for program duration). Code pointers are neither data pointers (unreadable) nor Lyren functions (uncallable directly).

### Names of targets

Machine-code targets name `<processor>_<system>` (e.g., `aarch64_macos`, `x64_linux`; board targets have no OS and use `board`, e.g., `thumbv7m_board`). Processors govern instructions, registers, endianness and [features](#features-of-the-processor); systems govern startup/exit, syscalls and object format; pair-specific glue lives in one module. [One table](../../build/targets.lyr) defines all names (profiles use constructors in `env.std.build`, plus `native` for the host). A target is *supported* once the toolchain self-hosts reproducibly there; earlier targets are *programs only* and rejected in profiles ([target states](../../../coda/targets/README.md); board support criteria are TBD). Target choice is build-time only.

Binding keys (like `x86_64-linux-none`) name C environments, not build targets. On `aarch64_macos`, use key `aarch64-macos` and convention `aapcs64` (Apple rules, little-endian LP64; cannot select `sysv64` or bind `x64_linux` without a separate arm). The [hosted integer subset](../../coda/README.md#native-calls) requires infallible, non-callback functions using `<= 32,768` bytes of C stack (vouched by declaration author); selecting an environment adds no library to freestanding builds.

On Apple silicon the [slice adapter](../../coda/README.md#native-calls)
also admits slices of `u8` or strict `f32`. A pointer is followed by a `size_t`
element count. The range covers one byte per `u8` and four per `f32`.
The declaration promises at most 1 MiB of C stack including
callees, no callbacks and no access to Lyren memory beyond the borrowed
ranges and their lifetimes. Only mutable slices grant write access.

### Features of the processor

Optional target instructions require `has f` evidence (`feature` constructors in `env.std.cpu`), obtained via ordinary matching:

```lyren
let env.core.array.(slice)
let env.core.mem.(ref)
let env.core.num.(f32)
let env.core.option.(none, some)
let env.std.cpu
let env.std.cpu.(avx2, has)

let sum_avx2 : has avx2 -> ref (slice f32) -> f32 := …

let sum : ref (slice f32) -> f32 :=
  | xs -> match cpu.find avx2 with
    | some proof -> sum_avx2 proof xs
    | none       -> sum_portable xs
```

1. `cpu.find f` queries the runtime CPU and `env.target.find f` queries the build target; both return `option (has f)`.
2. `has f` is unconstructible outside the library, zero-sized, copyable/storable, and grants only `f` and features `f` implies.
3. A profile guaranteeing `f` (e.g., `x64_linux (features := [avx2])`) makes both return `some` with no runtime test; targets without detection answer profile guarantees.
4. `cpu.find` is constant per run (not an effect), refused in `comptime` (unprovable), and returns `none` in the reference evaluator.
5. Functions using feature-gated instructions must take `has f` (enforced even after inlining).

**Native profile 1 wire summary**: single flat data address space (RAM/RO/device permissions); distinct code pointers (no data-pointer cast); spans as `(ptr, len)`; owned spans as `(ptr, len, ctx, nonthrowing void (*release)(ctx, ptr, len))`; callbacks as `(fn, ctx)` with `ctx` first; status results via final nonnull, aligned, writable, exclusive `out` pointer (untouched on failure). No hidden pointer metadata, proofs or dictionaries.

### Portable lane access

`simd.load` and `simd.store` operate on complete typed slices of the stated extent at element alignment (no separate unaligned op or feature token; stronger alignment requires a checked fact), preserving lane order, permissions, initialized range and bounds without overreading adjacent storage (scalar lowering is valid). Instruction-specific ops still require `has f`.

### Lane operations

The following operations complement elementwise `+`, `-`, `*` and float `/`.

| Operation | Inputs | Result |
| --- | --- | --- |
| `simd.min`, `simd.max` | `lanes[A,N]`, `lanes[A,N]` | `lanes[A,N]`, second lane if `<`/`>` else first |
| `simd.sqrt` | `lanes[A,N]` (float) | `lanes[A,N]`, [square root](15-numeric.md#square-root) per lane |
| `simd.lt`, `simd.le` | `lanes[A,N]`, `lanes[A,N]` | `mask[N]`, `false` on NaN |
| `simd.and`, `simd.or` | `mask[N]`, `mask[N]` | `mask[N]` |
| `simd.any`, `simd.all` | `mask[N]` | `bool` |
| `simd.bitmask` | `mask[N]`, `1 ≤ N ≤ 32` | `u32` |
| `&`, `\|`, `^` | Two integer vectors of identical type | Same vector type, bitwise per lane |
| `<<`, `>>` | Integer vector and one scalar `u32` | Same vector type, one common shift count |
| `simd.lane` | literal `< N`, `lanes[A,N]` | `A` |
| `simd.shuffle` | `M` literals `< 2N`, `lanes[A,N]`, `lanes[A,N]` | `lanes[A,M]` (second input indexed from `N`) |
| `simd.bits`, `simd.from_bits` | `lanes[f32\|f64,N]` <-> `lanes[u32\|u64,N]` | Bit-preserving cast |

#### Packing a mask

Evaluate the mask once. Bit `i` of `simd.bitmask m` is one exactly when
lane `i` is true. Lane zero is the least significant bit regardless of
byte order, register width or splitting. Clear all unused high bits.
For example, `[true, false, true]` packs to 5. A true lane 31 alone
packs to 2147483648. Reject a vector in place of a mask and a lane count
outside 1 through 32. Never truncate or choose a result width from context.

#### Integer lane shifts

Evaluate the vector then the count, once each. Apply the same
[precondition](30-execution.md#operation-preconditions) as a scalar
shift, using the width of one element. A proof discharges the one
shared check. Reject a refuted count. Otherwise check once before
shifting and request `fail invalid_shift` on failure. Each active lane
obeys the [scalar bit rules](15-numeric.md#shifts-and-numeric-conversions).
This preserves results and failures when replacing a scalar loop by
vector code, including a single lane.

For eight-bit lanes, shifting by 8 is invalid. Write `v << (n & 7)`
for a count deliberately reduced modulo 8. A target instruction that
masks its count is sufficient only after the source precondition has
been discharged or checked. See the [lane cases](../tests/evaluation/lanes/parts.lyr).
