# Verification

[Contents](README.md) · [Instructions](instructions.md) · [Memory](memory.md) · [Optimization](optimization.md) · [Decisions](decisions.md)

Status: proposed. Defines run semantics, verifier checks, and pass proof obligations, replacing chapters 13 to 16 and section 10 of chapter 36. Main's [execution rules][exec], [refusals][refusals], and [pass obligations][duties] still hold; this specification adds requirements for the [new forms](instructions.md) and notes where main lacks checks.

## 1. Runs

1. A module is verified as a whole before running; a refused module has no run, output, or trap.
2. A run is a sequence of transitions, each executing one instruction or ending, in one total order per thread.
3. All trap conditions are tested before an instruction mutates state (`copy` and `store32` never leave partial writes).
4. Each new object is distinct even if it reuses a previous address.
5. `state` and `own` have no runtime representation, though an interpreter may track them to test the verifier.

### 1.1 How a run ends

| End | Meaning | Answer? |
| --- | --- | --- |
| Return | Outermost function returned its results | Yes |
| Trap | Single outcome; reason is diagnostic ([ADR-071](decisions.md#adr-071)) | Yes |
| *Exhausted* | `spend` found too few units ([ADR-073](decisions.md#adr-073)) | Yes |
| Endless | Non-terminating run; unreportable by tools | Yes (by proof only) |
| Inconclusive | Interpreter gave up (no fuel, no frame room, missing model) | No |
| Refused, unsupported | Verifier or tool did not start the run | No |

An inconclusive run is not evidence of non-termination and never passes a test. A Lyren program failure is a returned value, not a separate run ending.

### 1.2 External inputs

Given identical external answers, a module produces the same behavior:
- the export, inputs, input bytes, arguments, and budget;
- for each `alloc`, whether it succeeds and its returned address;
- foreign function results and memory writes;
- volatile load values and device faults;
- thread scheduling order within the memory model.

[Float contraction](instructions.md#3-floats) is fixed by the module.

Time, host addresses, locale, and randomness are not external answers; a program observes them only via foreign functions.

### 1.3 The reference interpreter

Main's [interpreter][run] defines existing instruction semantics. For new forms it has the following unimplemented duties:

| Subject | Duty |
| --- | --- |
| Objects | Tracks each object's size, liveness, initialized bytes, and grants. An owned-memory violation in a verified module is a verifier bug: report an internal failure, not a trap |
| Addresses | Never reuses addresses, preventing stale pointers from hitting new objects |
| Answers | Supplied by the request or fixed by a rule; identical requests yield identical answers |
| Threads | Order comes from the request; otherwise runnable threads take turns by ascending number (no fairness promised) |
| Foreign functions | Calls the chosen run model, never the host; missing model makes the run inconclusive |
| Fuel | One unit per transition, including copy/fill forms; host cost of long copies is counted in [steps][run] |

## 2. Observable behavior

Passes and lowerings must preserve every observation below:

| Observation | Preserved property |
| --- | --- |
| End | Return, trap (reason may change), *exhausted*, or endless |
| Results | Every bit, including NaN bit patterns |
| Output | All bytes in order, including those written before a trap |
| Units | Total spent; an *exhausted* run may differ by [joined charges][charges] |
| Room | Each comparison with `room` gives the same result, so the same call fails |
| Foreign calls | Callee, inputs, results, order, and readable bytes |
| Requests | Size, alignment, answer, and order of each `alloc` and `free` (pending upstream [Q9](optimization.md)) |
| Volatile access | Address, width, value, and order |
| Shared objects | What another thread can read under the [memory model][l22] |
| Live objects at end | Initialized bytes (uninitialized bytes are not compared) |
| Interface | Export name, inputs, results, convention, and visible layout |

Not observable: trap reason, fuel, wall time, instruction count, unreachable blocks, and unused values.

## 3. Module refinement

Module B may replace module A if both have identical exports and, for identical external answers, every behavior of B is a behavior of A:
- Deterministic behaviors of A remain identical in B.
- B may exhibit fewer thread interleavings than A, without introducing new ones or losing states A always reaches.
- Endless runs stay endless, and terminating runs stay terminating.

### 3.1 Simulation relation

Proof uses a relation between positions in A and B plus a map from A's objects to B's objects. A checker verifies:

| Point | Rule |
| --- | --- |
| Start | Export entries are related with equal inputs |
| Step of A / B | Each step of one side is matched by zero or more steps of the other to related positions with identical observations |
| No standstill | Stuttering steps strictly decrease a natural number, preventing one side from diverging while the other waits |
| End | Both terminate identically with equal results |
| Objects | Bijective map: each object and its image share size, start/end at related steps, and hold equal grants and initialized bytes |

The map compares objects and offsets rather than raw addresses. Because it is bijective with no unpaired objects in A or B, passes cannot eliminate objects (stricter than some optimizations need; see [open points](#10-open-points)). The same relation covers module-to-machine-code lowering, where the [section 6](#6-duties-of-each-pass) witness maps registers and slots back to IR values.

### 3.2 Example

```text
coda 2 {
  export @keep
  @keep(%0: i32, %1: i32) → i32 {
  ^0:
    %2 := %0 ÷u %1
    %3 := %0 + %1
    %4 := %0 + %0
    ← %4
  }
}
```

Values `%2` and `%3` are unused. A pass may drop `%3` (`add` cannot trap) but not `%2`: `keep 5 0` traps, whereas dropping division would return `10`.

## 4. The verifier

### 4.1 Acceptance guarantees

| Proven for every run | Not proven |
| --- | --- |
| Operands are defined before use with matching types | Termination |
| Edges, calls, and returns pass valid values | Absence of traps |
| Each `state` and `own` is used once on every path | Front-end lowering correctness |
| Owned-memory accesses are safe ([memory](memory.md)) | Foreign code and device behavior (declared assumptions) |
| Format and size limits hold | Speed or target fit |

- The verifier decides solely from the module, ignoring front-end marks, pass records, and successful runs.
- Unproven owned-memory claims are **refused** ([ADR-074](decisions.md#adr-074)): false rejections are allowed; unproven accesses are never accepted.
- Runtime-dependent flat-memory and arithmetic faults trap instead of causing refusal.
- Target limitations do not invalidate a module; lowering reports *unsupported* ([section 9.3](#93-decided-by-the-lowering)).

### 4.2 Diagnostics

Valid modules produce no output. Otherwise the verifier prints one deterministic line and stops at the first fault ([graph refusals][refusals]): `D3@19` (module byte offset), `T5@58` (text byte offset), or `G2@sum.3.1` (function, block, instruction). Internal tool failures must not look like refusals.

### 4.3 Check order

Check order fixes the first reported fault. Steps 1–3 belong to the graph; steps 4–5 belong to [owned memory](../../graph/owned.md).

| Step | Checks | Scope |
| --- | --- | --- |
| 1 | Binary bytes: header, sections, numbers, tables, limits (`D1`–`D10`); text: words, numbers, names, lists (`T1`–`T14`) | Byte order |
| 2 | Forward-defined text function names (`T8`) | End of text |
| 3 | Edge targets (`G4`); per instruction: input counts, missing `memory`/`room`, left-to-right operand definitions/types, `switch` cases, then literals (order, width, alignment) | Function, block, and instruction order |
| 4 | Linear use (exactly once) of each `state` and `own` | Per function once all instructions are typed |
| 5 | Owned-memory claims ([section 4.4](#44-claims-about-owned-memory)) | Same function, block, and instruction order |

Unreachable blocks are checked like all others: they see only their own values and must satisfy steps 4 and 5.

### 4.4 Claims about owned memory

Grant structure and transitions live in [memory](memory.md). Per instruction, the verifier checks in order:
1. Object is live.
2. Access range is within the object.
3. Address is aligned.
4. `state` grants the access in the required mode.
5. Bytes are initialized (for reads).
6. Form-specific rules: whole object for `free`, non-overlap for `merge`, declared mapping and width for volatile access.

At calls, edges, and returns, type lists are checked left to right, verifying `from`/`to` order before bytes for each grant. Bound derivation rules are in [memory](memory.md#how-a-bound-is-shown); anything unproven counts as missing. Analysis walks blocks and instructions in fixed order under a fixed work bound (never a wall-clock timeout); hitting the bound leaves the claim missing.

## 5. Pass obligations

### 5.1 Contract

A pass maps a valid module to a module and is untrusted. Each pass specifies before use:

| Part | Contents |
| --- | --- |
| Name and revision | Included in every report and record |
| Rules | Each rewrite and its verifier-decidable or checker-computable conditions |
| Facts | External inputs (target, facts, summaries), all rechecked |
| Evidence | Verification layer from [section 5.2](#52-layers) |
| Limits | Integer bounds on work and code growth |
| Order | Deterministic candidate priority |
| On refusal | *Optional* or *required* ([section 7](#7-when-a-check-fails)) |
| Controls | Invalid rewrites the checker must refuse |

Passes without negative controls are rejected; a checker that never refuses proves nothing.

### 5.2 Layers

| Layer | Proves | Required for | In main |
| --- | --- | --- | --- |
| Verifier | Output is a valid module | Every pass, every time | Yes (per function) |
| Rule proof | Rewrite holds for all inputs and widths | Value rules | No |
| Exhaustive 8-bit check | Same for small widths | New rules prior to proof | Literal [sweep][sweep] |
| Body comparison | B refines A | Passes changing blocks, loops, calls, or memory | No |
| Witness | Values reside where code reads them | Register allocation, moves, machine order | Yes, all 7 native targets ([witness][witness]) |
| Differential runs | Matching outputs on selected inputs | Every pass in CI (finds bugs, proves nothing) | Yes |

Verification alone is insufficient because a pass can transform one valid module into another with different semantics.

### 5.3 Record

Proof- or comparison-checked rewrites emit an external deterministic record ([ADR-042](decisions.md#adr-042)) containing no timestamps, host paths, worker IDs, or randomness:

| Field | Contents |
| --- | --- |
| Input, output | Module digests, function name, signature, and body digests |
| Pass, rule | Name, revision, and parameters |
| Conditions | Every rule condition (including trivial ones) with evidence |
| Relation | Position pairs, object map, and decreasing measure |
| Coverage | Changed and unchanged regions |
| Assumptions | Target, facts, summaries, foreign declarations |
| Limits | Pre/post function bounds and pass work used |
| Checker | Name and revision |
| Verdict | *Accepted*, *refused*, *out of budget*, or *inconclusive* |

### 5.4 Checker

- Shares no rewrite code with the pass.
- Reads both bodies and recomputes every condition; ignores pass claims and stored verdicts.
- Refuses unknown rules, missing conditions, missing coverage, or mismatched revisions.
- Runs under a fixed work bound; hitting it yields *inconclusive* (not acceptance).
- Any change to input, fact, target, checker, or negative name lookup invalidates the record.
- Runs from a pinned build outside the compiler under test.

## 6. Duties of each pass

Universal pass invariants:
- Replaced values keep identical runtime values and types.
- No trap, action, call, or failure edge is added, dropped, or reordered except as permitted by [main][order] and [ADR-071](decisions.md#adr-071); failure edges never merge with traps or other failures.
- Each `state` and `own` remains linear, grants never grow, and source cleanup runs once per path.
- Charges change only per [main rules][charges]; call `room` is never lowered below the producer's request.
- Volatile and atomic accesses keep their order and are never merged, split, or dropped.
- Source locations follow instructions when present and never influence pass decisions.

The **Main** column names [optimizer][optimize] passes (whose own rules win). Limits are per-function defaults that profiles may only lower.

| Old name | Main | Condition | Limits |
| --- | --- | --- | --- |
| `verify` | Before/after each pass | Never mutates the module | Format limits |
| `fold-constants` | `fold` | All operands are literals, non-trapping, computed at type width | 4,096 results, 8 rounds |
| `simplify-arithmetic` | `fold` | Equal for all inputs at width; traps match or are impossible | 8,192 rewrites, 16 rounds |
| `dce` | `dead` | Unused results, non-action, non-trapping; removed calls proven pure and terminating (`summary.lyr`, `I6`); owned loads pass `state` on | 65,536 instructions, 8 rounds |
| `load-elimination` | `loads` (flat memory, M6) | Dominating earlier access reads same object, bytes, and width; no potentially overlapping write, `free`, atomic, or mutating call between; flat-load trap impossible or earlier | 2 accesses back per address, 16,384 per function |
| – | `checks` | Dominating check on same value, or first of two [joined checks](semantics.md#joined-checks) covers both; no trapping or observable op between | Function blocks, 4 additions per address |
| – | `thread` | Literal-bearing edge decides each passed block's switch via `fold`; new block preserves order/computation; passed blocks have no call, atomic, loop start, or post-block live values; literals may hoist to block 0 | 8 blocks and 8 ops per edge, 4× read code, +25% + 256 bytes written |
| – | `frames` | [Level](semantics.md#charges) module; preserves remaining `room` at observable calls, `room` reads, trapping `enter`, and function exits; preserves every `room` query; unchanged if non-observable function keeps its code | Function blocks, 12 rounds; module calls once each direction |
| – | `once` | Loop header switch is loop-invariant, one edge exits loop, no values used past exit; block only computes and reads `room` | 8 instructions, +12.5% + 256 bytes written |
| `block-fusion` | `line` | Single-edge predecessor targeting single-predecessor successor; edge operands replace block inputs simultaneously | 4,096 blocks |
| – | `line` | All switch arms share identical charges in order, have no other observable/trapping ops, and end with the same edge; an `i32` ending with `0` on edge `0` and `1` on the sole other edge may become the tested comparison | 32 instructions and blocks for two arms |
| – | `cases` | Each later test reads the same `i32` value, is the default target of the one before it with no other predecessor and no block inputs, and holds only literals and a comparison read by its own switch; the first case for a number wins, edges keep their arguments, moved literals dominate their readers | 1,024 cases per switch, at least 3 |
| `inline` | `inline` | In-module callee; preserves inputs, results, traps, non-termination, and charges; one call becomes one body copy | 1,024 calls, 65,536 bytes growth, depth 8 |
| `reachability` | All passes (blocks), `uncalled` (functions) | Unreachable from block 0, or unreachable via export, call, or `ref` from live functions | 65,536 blocks or functions |
| `instruction-selection` | 6 processors, 7 targets ([machine][machine]) | Section 3 relation holds per instruction; no added accesses; atomic orders and NaN patterns preserved; missing target ops report *unsupported* | 1,000,000 matches, 8 instructions per IR op |
| `register-allocation` | [Spots][machine] | Accepted by witness | 65,536 slots, 32 rounds |
| `layout-optimization` | – | All branches reach targets; exports, visible layout, and alignment preserved | 1,024 candidates, 100,000 steps |

Main's `share`, `pure`, `ranges`, `inputs`, `charges`, `hoist`, `embed`, `given`, `loop`, and `halt` have no legacy names and obey the common duties. New passes require a contract, check, and controls ([ADR-044](decisions.md#adr-044)); upcoming pass selection is a [decision](optimization.md#7-decisions-that-are-needed).

The register-allocation witness verifies at every point in a function that:
- Operands reside in their assigned register or a previously written slot (slots start empty).
- Simultaneously live values do not share a location, and calls clobber volatile registers.
- Edge and call moves act simultaneously.
- The frame fits all slots, preserves stack alignment, and restores callee-saved registers (`state` and `own` get no location).

Main checks the first three via [`W1`–`W5`][witness], with `W3` verifying callee-saved register tracking in the frame. Witness refusal is always a lowerer bug, never a module fault.

## 7. When a check fails

| Case | Optional pass | Required pass |
| --- | --- | --- |
| Rewrite refused | Keep last checked body; pass continues or stops; report rule and condition | Stop build with pass, rule, and condition |
| *Inconclusive*, unsupported, or checker error | Same as refusal | Stop build |
| Pass hits limit | Keep last checked body; report limit | Stop build |
| Invalid output module | Keep previous function (as in main) | Stop build |
| Missing record or check | Discard rewrite | Stop build |

`verify`, `instruction-selection`, and `register-allocation` are required; others are optional unless a profile requires them. `verify` is never optional, and omitting a required pass is an error.

Results publish atomically only when the module is valid, all required checks pass, every applied optional rewrite is accepted, the interface is unchanged, and final machine code meets its [resource bounds](types.md#7-resource-bounds). Failed builds leave prior outputs, counters, and caches untouched. Cached results must be rechecked by the current checker (keys and storage in [later](later.md)).

## 8. Determinism and cost models

1. Output depends solely on module, target, options, limits, pass order, and tool revisions—never time, addresses, hash order, environment, file order, or worker count.
2. Functions, blocks, instructions, and operands are visited in order; ties break by position, then rule.
3. Parallel work merges in that same deterministic order.
4. Cached outputs and reports match fresh builds byte-for-byte.
5. Timeouts may abort builds but never alter chosen outputs.
6. Measurements and profiles never feed into passes ([ADR-043](decisions.md#adr-043)); humans use them to pick defaults.

Cost-comparing passes tag every value as *exact*, *proved bound*, *estimate*, *measurement*, or *unknown*. Estimates never substitute for bounds, and *unknown* licenses nothing.

| Quantity | Aggregation |
| --- | --- |
| Code and data bytes | Sum (shared helpers counted once) |
| Work, copied bytes, requests | Sum along paths, max across branches, sum across joined threads |
| Stack | Maximum depth per thread; nested call frames add |
| Live heap | Peak: for `a` then `b`, `max(peak(a), delta(a) + peak(b))` |
| Latency | Sum along paths, max across parallel parts |
| Estimated cycles | Tie-breaker only between otherwise equal candidates |

Calls use callee summaries; foreign functions or open references without summaries yield *unknown*. All arithmetic is overflow-free.

### 8.1 Trust boundary

| Trusted | Untrusted |
| --- | --- |
| Verifier, checker, and witness at a pinned revision | Passes and their claims |
| Target descriptions | Producer marks and hints |
| Named foreign function and device declarations (as assumptions) | Cached results or records without fresh checks |
| Hardware running the checker | Sampling, fixed points, or matching builds as proof |

Digests prove byte equality, not correctness. Front-end lowering requires [separate evidence](overview.md#6-evidence) ([ADR-063](decisions.md#adr-063)).

## 9. Legacy verification codes

Legacy codes `V100`–`V819` are retired and mapped below without gaps: `T` ([text](../../graph/asm.md#answers)), `D` ([module](../../graph/wire.md#answers)), and `G` ([graph][refusals]).

### 9.1 Covered by current tool codes

| Old codes | Subject | Replacement |
| --- | --- | --- |
| V100, V107, V108 | Missing module, truncated or trailing text | T3, D1 |
| V400, V403, V404, V418, V501 | Missing block/ending, duplicate ending, missing last edge, fixed-form arity | T3 (no blocks: D7; unknown ending: D6) |
| V301, V305 | Malformed type | T3 (unknown word: T4), D8 |
| V109, V200, V201 | Name bytes, characters, or length | T3/T4, D8 |
| V505 | Literal out of type range | T5 |
| V813 | Number too large | T5 (bytes: D3; count: D7) |
| V101, V102 | Unsupported version | T5, D1 |
| V814 | Unknown extension | T4 (section: D4; op: D6) |
| V202, V203, V205, V207, V208, V211, V213, V511, V519 | Duplicate, undeclared, or wrong-kind name | T7/T8/T13, D8 (export: D10) |
| V807–V809 | Too many inputs or results | T14, D7 |
| V116, V300, V314, V315, V500, V504, V507 | Unknown feature, type, convention, instruction, attribute, or predicate | T4, D6/D8 (valid feature name: `unsupported feature`) |
| V212 | Malformed import | T4/T5/T13, D10 |
| V310, V609, V629 | Non-storable type (`state`, `own`, etc.) | T4, D6 (absent from `W`) |
| V506, V617 | Non-existent conversion | T4/D6 (unknown form), G2 (bad operand) |
| V117, V801, V803–V805, V817 | Size limit exceeded | D7, or `unsupported size` (tool limit) |
| V806 | Too many instructions | G9, or `unsupported size` |
| V407, V409–V411 | Operand without visible definition | G1 |
| V413, V415, V416, V502, V508, V509, V513, V515, V602 | Type mismatch | G2 |
| V412, V512 | Wrong edge/call arity or outcome count | G3 |
| V419 | Invalid return | G3 (count), G2 (type) |
| V600, V601 | Missing or extra `state` | T3 (fixed length), else G3 |
| V402, V406 | Edge to block 0 or missing block | G4 |
| V417 | Duplicate switch case | T10 (pass-produced graph: G5) |
| V514 | Tail call with mismatched results | G6 |

### 9.2 New refusal reasons

Defined in [instructions](instructions.md#9-what-is-refused) (including owned-memory codes):

| Old codes | Reason |
| --- | --- |
| V603–V605, V614 | Linear value used twice or dropped on some path (including double `free`) |
| V606 | Overlapping states at `merge`/call, mismatched edge/return grants, or unordered range |
| V308, V608 | Unproven alignment or non-power-of-two alignment |
| V610 / V611 / V612 / V613 | Unproven: initialized read (V610), in-bounds (V611), granted by `state` (V612), live object (V613) |
| V615 | `free` without full object, wrong pointer, or imported object |
| V618 | Volatile access outside mapping or wrong width |
| V317, V619–V621 | Invalid atomic ordering, type, or operation |
| V643, V725, V732 | [Feature-gated function](vectors.md#4-processor-features) referenced without test or exported |
| V645 (T5, D6) | Out-of-range [vector](vectors.md) lane or byte index |

### 9.3 Decided by the lowering

Modules do not name targets; these are lowering or target-description errors ([machine](machine.md), [Wasm](wasm.md)), not module refusals:
- `V115`, `V319`, `V700`–`V703`, `V708`, `V712`–`V716`, `V719`: target description.
- `V704`, `V705`, `V717`, `V718`, `V735`: calling convention, symbol names, ABI record.
- `V706`, `V711`, `V818`: unsupported target operation or feature.
- `V709`, `V710`: linkage and freestanding restrictions.

### 9.4 Obsolete checks

| Old codes | Subject | Reason removed |
| --- | --- | --- |
| V103–V106, V110–V114, V118, V119 | Container header, sections, flags, binary numbers | Old container [on hold](decisions.md#adr-069) |
| V204, V218, V219, V800 | Named types | Types are written inline |
| V206, V209, V210, V518, V802, V816 | Globals, linkage, constant data | No form; data lives in flat memory |
| V214, V215, V302–V304, V309, V313, V516, V517, V810–V812 | Structs, enums, arrays | Scalarized fields; [layout](types.md) is lowered |
| V306, V307, V607, V707 | Address spaces | Single pointer kind |
| V311, V312, V318, V401, V405, V408, V414, V503, V510 | `multi`, `unit`, `never`, trap codes, entry marks, labels, value names, second input list, result types, `select` | Unexpressible or removed forms |
| V616 | Request size overflow | Oversized `alloc` takes its second edge |
| V622 | Split certificate | `split` needs none |
| V316, V624–V626, V628 | Declared effects, memory profile, `trace` | Replaced by signature, grants, and [summary](optimization.md) |
| V216, V217, V623 | Shared-state protocol declarations | No [form](memory.md#protocols) yet |
| V627, V815 | Function resource contract | `room`/`spend`; other bounds sit [beside the module](types.md#7-resource-bounds) |
| V819 | Reserved | Never reported |

### 9.5 Removed with deferred features

Recorded in [later](later.md); returning features define their own codes: `V630`–`V632` (`effect_rows`), `V633`–`V634` (`handlers`), `V635` (`fail`), `V636`/`V720`/`V727` (`threads`), `V637` (`channels`), `V638` (`async`), `V639`/`V724`/`V726`/`V729` (`exceptions`), `V640`/`V723`/`V728` (`gc`), `V641` (`state_regions`), `V642`/`V721`/`V722`/`V733`/`V739` (`dynamic`), `V644`/`V731`/`V736` (`debug`), `V646` (`wideint`), `V647` (`f128`), `V648` (`fin`), `V649` (`collections`, `mutable_views`), `V650` (`niche`), `V651` (`fastmath`), `V730`/`V738` (`component`), `V734`/`V737` (`board`).

## 10. Open points

| Question | State |
| --- | --- |
| May a pass remove an unobserved object? | Disallowed by current rules, preventing `slot`-to-value promotion; the relation needs unpaired object entries |
| Is an address part of a result? | Old rules allow changing addresses, but `address` exposes them as words; either addresses are external answers (section 1.2) or such programs are non-deterministic |
| Must loop headers declare their grants? | Declaring grants allows a single pass; otherwise analysis must iterate to a fixed point |

[exec]: semantics.md#execution
[order]: semantics.md#traps-and-order
[charges]: semantics.md#charges
[duties]: semantics.md#pass-obligations
[refusals]: ../../graph/README.md#refusals
[run]: ../../graph/README.md#run-a-module
[optimize]: ../../graph/README.md#optimize-a-module
[machine]: ../../machine/README.md#where-values-live
[witness]: ../../machine/README.md#witness
[sweep]: ../../../tests/compiler/coda/graph/README.md#passes
[l22]: ../../../lyren/.x/spec/22-memory.md#operations
