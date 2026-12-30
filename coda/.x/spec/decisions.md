# Decisions

[Contents](README.md) · [Overview](overview.md) · [Instructions](instructions.md)

Status: proposed unless noted otherwise; replaces chapters 35 and 36. Accepted records bind this proposal until review; settled [extension contracts](extensions.md) win on conflicts ([status](README.md#status)). Numbers are never reused; superseded records live in [decisions-old.md](decisions-old.md).

Legend vs [main][graph]: **Main** (implemented), **Partly** (subset on main, noted in text), **Proposed** (not yet implemented).

## Scope and format

### ADR-001

**Coda is standalone and knows no source language.** *(Main)* Modules, rules and tools run without Lyren or compiler state; front ends lower checked code and state assumptions. Rejected: a thin LLVM/MLIR wrapper (heavy framework dependency, open op set).

### ADR-002

**The name is Coda.** *(Main)* "Plectra" appears only in historical commits/issues, never in format fields, tools or messages. Rejected: keeping both spellings as aliases.

### ADR-038

**A reader refuses what it does not know.** *(Main)* One upstream-assigned version number; unknown versions, fields, types, instructions or endings are refused without skipping or silent conversion. Minor versions and feature lists are gone (ADR-069). Rejected: ignoring unknown parts.

### ADR-039

**A refusal and a trap are different things.** *(Main)* Refusals precede execution with codes (`T1–T14` text, `D1–D10` bytes, `G1–G16` graph, `F3–F16` owned memory; V/T numbers here are legacy labels) and leave no run trace. Traps occur at runtime; their reason is diagnostic only (ADR-071). Rejected: one shared code list.

### ADR-040

**Limits are part of the format.** *(Main)* Every limit has a fixed bound and refusal checked before allocation (no truncation). A tool with lower capacity reports `unsupported size` rather than invalidating the module. Rejected: per-tool limits.

### ADR-069

**The extensions are forms of one exchange format.** *(Main)* Closed format refuses unknown forms until supported. Wire v1 JSON lasted until December 2026, replaced by Wire v2 ([ADR-084](#adr-084)). Rejected: maintaining two permanent formats.

### ADR-084

**Wire v2 replaces JSON on pipes and in artifacts with canonical `.cw` and `.coda` dumps.** *(Approved; partly on main)* Maintainer `wogikaze` [approved it](https://github.com/lyren-lang/lyren/pull/3725#issuecomment-8118319031) at `6c2b085f7`; owner `ubugeeei` has recorded no approval. No tool reads/writes Wire v1 since [phase 5](roadmap.md#4-phased-migration-plan). [Extension contracts](extensions.md) hold for Wire v2; lifts the hold on [ADR-037](decisions-old.md#adr-037). `.coda` has no second verifier, and loader [`const` cells](wire-v2-binary.md#constants-in-a-graph) cost no fuel. [Vectors](../tests/wire-v2.md).

### ADR-075

**Only the features that Lyren needs are a condition.** *(Proposed)* Lyren constructs are required (directly or via lowering); boards/components come later. A form enters Coda only if words/calls/branches lose information needed by machines or passes ([overview](overview.md#3-features)); measurements or counterexamples can move features. Rejected: requiring GC/exceptions Lyren does not use.

## Values and control flow

### ADR-004

**Values are in typed SSA form.** *(Main)* Single definition, fixed type, dominance-checked uses, explicit conversions. Rejected: stack machine (like Wasm) hiding def-use structure.

### ADR-005

**Blocks have inputs, and there are no phi nodes.** *(Main)* Edges pass operands in parallel (read before assigning, allowing direct swaps on self-edges). Rejected: phi nodes.

### ADR-006

**Every block has exactly one ending, and every block is checked.** *(Main)* No fallthrough; block 0 is entry with no incoming edges; unreachable blocks are still verified. Main endings: `return`, `jump`, `switch`, `tail`, `trap`. Proposed: `return_as`, `tail_ref`, `alloc`, `invoke`, `invoke_ref`. Rejected: structured-only control flow.

### ADR-008

**Types are equal if their structure is equal.** *(Proposed)* Two `fn(in) → out` types match when their lists match; no named types or aliases exist. Rejected: nominal types.

### ADR-026

**A function has a list of results.** *(Main)* Calls define one value per result in order; the list is not a first-class value (failures return tag + value). Rejected: tuple value type.

### ADR-027

**Functions can be called through typed references.** *(Proposed)* `ref`, `call_ref`, `tail_ref` are statically typed, non-null, and trap-free; closures pass captures as normal inputs. Rejected: fixed two-word closure layout.

### ADR-028

**Tail calls are endings.** *(Main)* Must match caller result types; calls with trailing cleanup stay ordinary calls (frame reuse in ADR-072). Rejected: loops + ordinary calls only.

### ADR-072

**A tail call inside the internal convention always reuses the frame.** *(Main)* Holds for all signatures regardless of register count; backends unable to guarantee it for foreign conventions refuse the module. Rejected: self-tail-call-only guarantee.

## Meaning of a run

### ADR-010

**No operation is undefined.** *(Main)* No `undef`, `poison`, `freeze`, or producer `notrap` flags; every input yields a result or trap, and unproven claims are refused. Passes rely only on module facts or re-verifiable properties. Rejected: unchecked producer flags.

### ADR-011

**A trap comes before any effect of its instruction and ends the run.** *(Main)* Prior effects persist; traps are uncatchable and run no cleanup (recoverable failures use values/edges). Rejected: catchable traps.

### ADR-070

**Only a zero divisor stops a division, and every shift has a result.** *(Main)* Signed `MIN / -1` yields `MIN` with remainder `0`; shift counts mask modulo width (matching Lyren `quot`/`rem`; floored `div`/`mod` adjusts). Shifts and nonzero divisions hoist freely. Rejected: overshift-to-0 (`x86-64`, `aarch64`, `riscv64`, `loongarch64`, Wasm mask natively; other targets mask explicitly).

### ADR-071

**All traps are one outcome, and the reason is a diagnostic.** *(Proposed)* Resolves upstream [Q4][order]. Trap occurrence and prior effects are observable, not the reason; passes may merge/reorder traps without crossing effects, diverging calls or failure edges. Rejected: mandatory per-target trap codes.

### ADR-073

**A program counts its stack and its budget, and running out is no trap.** *(Partly)* Main has actions; Lyren lowering is proposed. Producers compare `room`, branch to a failure edge if short, else `enter`; images reserve enough stack or fail the build. `spend` is emitted only when requested. Deterministic from module constants. Rejected: querying physical machine stack.

### ADR-034

**Limits on resources are checked against the finished code, and they are no types.** *(Proposed)* Stack bounds are verified after register allocation; unmet required bounds fail the build. Other legacy per-function resource fields (allocations, suspensions) are omitted. Rejected: limits inside function types.

### ADR-076

**Floating-point arithmetic has one NaN result.** *(Proposed)* NaN-producing ops return canonical positive quiet NaN (only high fraction bit set); moves/loads/stores/bitcasts preserve all bits for bit-identical cross-target runs (`x86-64`/Wasm canonicalize when bits are observable). Rejected: leaving canonicalization to front ends.

## Owned memory

Records below apply to owned objects; flat memory in main needs no tokens and orders by instruction position.

### ADR-012

**The order of memory effects and the authority for them are a linear value.** *(Proposed)* `state` is used once per path, threaded through accesses, and erased at runtime; verifier checks order/permissions without alias analysis. Rejected: unchecked function attributes like `readonly`.

### ADR-015

**A join and a merge follow different rules, and neither creates a grant.** *(Proposed)* Branch edges pass the same `state` matching block-listed grants (replacing legacy intersection); `merge` forms the disjoint union of two states. Rejected: union at a join.

### ADR-016

**Authority is divided by bytes or by a declared protocol.** *(Proposed)* `split` partitions by byte range without certificates; `share` restricts to atomic access; lock-protected bytes use a reviewed protocol recorded as an unproved assumption. Rejected: runtime race detection.

### ADR-020

**A pointer belongs to the object that it came from.** *(Proposed)* Each `alloc`/`slot` creates a distinct object even at a reused address; `offset` stays within its object; verifier tracks provenance, range, mode and initialization with zero runtime overhead. Rejected: address-and-bounds-only checking.

### ADR-021

**There is one pointer type, without the type of what it points to.** *(Proposed)* Accesses specify types; legacy address spaces are gone (functions use `ref`, devices use mappings). Pointers compare via `address`; no int-to-ptr op exists. Rejected: typed pointers.

### ADR-025

**Only a function that uses owned memory has a `state` in its signature.** *(Proposed)* Functions without `state` touch no owned objects (may still use flat memory or trap); multiple `state` parameters are allowed (ADR-081). Rejected: universal `state`.

### ADR-032

**The layout of data in memory follows one fixed rule.** *(Proposed)* `layout c` and `layout packed` keep declared field order; plain Lyren records allow deterministic front-end ordering (`24-layout.md`), never changed by backends. Padding is undefined; owned-memory copies read all bytes so producers zero padding or copy per field. Rejected: backend-chosen layouts.

### ADR-035

**Source ownership is checked by the front end, and Coda checks its own tokens.** *(Proposed)* Loans, regions and drop order do not enter Coda; destructors arrive as calls. Coda independently proves liveness, granted ranges, initialization and single `own` consumption. Rejected: trusting front-end claims.

### ADR-056

**A grant covers a range of bytes in one object.** *(Proposed)* Specifies `[start, end)` and mode (`r`, `w`, `rw`, or shared for atomics only). `own` is a separate linear duty; `free` requires `own` plus full write grants for the object. Rejected: whole-object grants.

### ADR-074

**Authority is proved before the run and leaves nothing behind.** *(Proposed)* Unprovable owned accesses are refused; unproven data uses bounds-checked flat memory. The reference interpreter tracks objects only to test the verifier; Lyren excludes runtime tags/tables by default. Rejected: trusting Lyren's checker.

### ADR-081

**A call lends the grants that its signature lists, and keeps the rest.** *(Proposed)* Results name input pointers; `r` ranges may overlap during the call; bounds follow fixed rules without search. Rejected: `split`/`merge` around every call, or lifetimes in types.

### ADR-082

**A function may have several lists of results.** *(Proposed)* `return_as` chooses an outcome and `invoke` branches per outcome so no edge carries an absent `own`. Rejected: nullable/optional `own`.

### ADR-083

**Vectors have 128 bits, and a function names the features it needs.** *(Proposed)* Every target has 128-bit registers; a verifier-checked `feature` test guards wider code. Rejected: scalar-only or opaque foreign feature tests.

## Atomic and device access

### ADR-017

**Every atomic access names its order.** *(Proposed)* Load, store, RMW, CAS and fence are distinct ops with closed order/type/op sets; unsupported orders refuse the module. Rejected: implicit `seq_cst`.

### ADR-018

**Volatile access has its own instructions and needs a declared mapping.** *(Proposed)* Observable, ordered, never merged or dropped even if unused; module declares address, size and widths. Orders nothing across threads. Rejected: address-based heuristics.

## Passes and validation

### ADR-041

**Every pass has a written contract.** *(Partly)* Declares preconditions, guarantees, preserved observations, work budget and failure behavior. Main has [common obligations][passes]; per-pass contracts are proposed. Rejected: test suites alone.

### ADR-042

**A second program checks what a pass did.** *(Partly)* Main re-verifies each pass (reverting on refusal) and checks register choices with a witness. Proposed: an external translation checker reading old/new bodies and an out-of-band proof record; failing a required check publishes nothing. Rejected: final-only validation.

### ADR-043

**The same input gives the same code.** *(Partly)* Passes use declared costs, fixed tie-breaking and work budgets (never wall-clock timeouts publishing alternate code). Main counts work; per-target cost models are proposed. Rejected: PGO profiles (though [optimization.md](optimization.md) asks to revisit).

### ADR-044

**Every pass is known by name, and an unknown one is refused.** *(Main)* Passes require contracts and checks; legacy 11-pass fixed order no longer applies (see [open points](#open-points)). Rejected: plugin passes.

### ADR-059

**Link-time optimization selects bodies and is no pass.** *(Proposed)* Profiles: `dev`, `release`, `size`, `full` (`full` opt-in). Function summaries drive body loading with separate dependency tracking; exports, referenced and registered functions stay. Rejected: whole-program IR pass.

### ADR-054

**The interpreter is the reference, and wrong modules are tests too.** *(Main)* Backends compare against the reference interpreter; every refusal has a test module; refused/trapped/exhausted/unsupported/inconclusive stay distinct. Rejected: Wasm validator as oracle.

### ADR-063

**The lowering from Lyren needs its own evidence.** *(Proposed)* Compared against Lyren's evaluator, checked for deterministic builds, erasure reports, rejected inputs, layout and calls; assumptions never report as proofs. Rejected: embedding Lyren's type system in Coda.

## Place beside Lyren

### ADR-050

**The bootstrap stays independent, and Coda becomes the main backend when it has earned it.** *(Proposed)* B0/C0 stay independent until Coda meets [main-backend conditions](overview.md); reproducible second generation proves determinism, not correctness. Rejected: replacing B0 now.

### ADR-051

**No proof term of Lyren enters a module.** *(Main)* Lyren checks and erases proofs; Coda receives comparisons, tokens or declared assumptions (else runtime checks stay). Certificates wait for a Coda checker. Rejected: shipping Lyren proof terms.

### ADR-053

**Nothing runs before it is verified.** *(Partly)* Main verifies before running, compiling or transforming. Proposed for caches: digests do not prove validity, remote caches are untrusted by default, and imports/device accesses must be declared. Rejected: relying on host sandboxes.

### ADR-045

**A cache is keyed by content, and a hit equals a fresh build.** *(Proposed)* Keys cover module, target, options, tool versions and read summaries; failed updates leave published state intact; active inputs, user outputs, lockfiles and seeds are never evicted. Wire v0 sessions were removed upstream. Rejected: paths/timestamps.

### ADR-046

**The LYRA container wraps a module and does not replace its reader.** *(Proposed)* Code, source maps, evidence and dependencies sit in sibling sections; extracted modules are still verified; evidence never enters executables; IR section holds `.cw` without `0x80 NAMES` ([ADR-084](#adr-084)). Rejected: embedding metadata in the module.

## Targets and calls

### ADR-022

**A freestanding target gets nothing that the module does not declare.** *(Proposed)* No hidden libc, start code, allocator or thread runtime; missing imports refuse before optimization. Rejected: hidden start routines.

### ADR-023

**Internal and foreign calls have separate conventions.** *(Proposed)* Internal `coda` convention evolves across rebuilds; imports/exports pin a stable platform ABI without unwinding. Rejected: one convention for both.

### ADR-048

**Wasm is a target and not the IR.** *(Partly)* Main compiles flat memory, actions, charges and WASI Preview 1 (`compile_wasi`); F0–F5 and Component Model follow. Wasm lacks arbitrary jumps and owned memory. Rejected: Wasm validation as compilation proof.

### ADR-057

**Each artifact says which internal ABI it uses.** *(Proposed)* Version 1 (changes only with physical convention); 42-byte `CABI` record carries ABI version, format version, target digest and extension flags; mismatches are refused. Rejected: compiler revision as ABI version.

### ADR-062

**A foreign view fixes five things.** *(Proposed)* Address, length, owner, writability (read-only by default), and release function (owned views are writable and released once). Mismatched generated C headers are refused; declaration digest is part of the interface. Rejected: writable by default.

### ADR-068

**The identity of a target covers everything that can change code or layout.** *(Proposed)* Covers triple, conventions, features, object/relocation/code models, alignments and loading/unwinding/debug/Wasm/board settings (reconciled with `34-artifacts.md`'s 5-field descriptor). `CABI` extension flags default unset; unknown flags are refused. Rejected: triple-only identity.

### ADR-077

**Linux x86-64 is the first condition among the targets.** *(Proposed)* Bootstrap, tests and Lyren ABI live there. Main already has 7 native targets (`x64_linux`, `aarch64_macos` Supported) sharing register allocation and witness; Wasm Core32 follows. Rejected: requiring all 12 targets at once (ADR-075).

### ADR-078

**Flat memory is a complete memory.** *(Proposed)* Has start data, all widths, `copy`, `fill`, atomics and foreign ranges for the instance lifetime; plain races still have a defined result. Owned memory adds speed and static checks. Rejected: flat memory as a rare fallback or proofs-only memory.

### ADR-079

**An import says where its code is and which bytes it touches.** *(Proposed)* C symbol, syscall, Wasm name or start service; flat ranges pass pointer + length and trap if out of bounds; rest is a reviewed assumption. Linux programs need no libc. Rejected: converting flat addresses to machine words.

### ADR-080

**A thread runs a function of the module with one word.** *(Proposed)* `thread`, `wait` and `wake` are actions (Linux/Wasm share wait/wake); joins/locks/channels are library code; each thread gets its own stack and full `room`. Rejected: starting threads via imports or linear join handles.

## Open points

Token-form open points live in [types.md](types.md) and [memory.md](memory.md).

| Question | State |
| --- | --- |
| Which passes follow, and in which order? (ADR-044) | [optimization.md](optimization.md) needs check, loop and vector passes, each with contract and check first |
| May a profile be an input? (ADR-043) | No until ADR-043 changes; would then enter the cache key |
| Do limits on allocations or work need a field? (ADR-034) | Legacy text had 7 per-function fields; new forms have none |

[graph]: ../../graph/README.md
[order]: ../../optimizations/order.md#questions
[passes]: semantics.md#pass-obligations
