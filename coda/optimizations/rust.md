# Rust MIR and the handoff to LLVM

Where should Lyren try an optimization from Rust? For
[#3829](https://github.com/lyren-lang/lyren/issues/3829), consider a slice
of two items from an array of five. The producer knows which length to use.
If only an address reaches Coda, the optimizer needs evidence connecting it
to that particular view. Without it the bounds check stays.

## What the list counts

Rust 1.98.1 at `48a229ceaefd4985c50990b14116b6d856af0985` lists **43 sites**
in [`run_optimization_passes`][mir]. To recount, follow the entries of the
slice given to `pm::run_passes` in order, one per `&` inside the slice.
The first column gives the line in `lib.rs`. Keep the phase suffixes and
both visits to `MultipleReturnTerminators`. The [earlier lowering][lower]
already elaborates drops. [`MentionedItems`][caller] runs separately.

A site means a place in the list. The [caller][caller] can bypass it for
constructors, erroneous bodies and a bare unreachable entry. The function
passes `Suppressed` or `Allowed` according to the body's code generation
attributes. Six `o1` entries wrap their pass in `WithMinOptLevel(1, …)`.
The last two entries are off by default. Other entries can have their own
conditions. Neither the list nor `-C opt-level=3` establishes which passes
ran or changed a particular body.

The tables use the existing [plan](../optimizations.md#how-to-read-a-row) numbers for
[values, control flow and checks](values.md), [memory](memory.md),
[whole programs](program.md), [loops and vectors](loops.md) and
[checked facts](facts.md). Each number identifies the closest question for
Coda. Checks, preparation and presentation have no separate optimization
credit. The plan totals stay the same.

The evidence column names a narrower [graph pass](../graph/README.md#optimize-a-module),
a [pass on calls](../graph/README.md#passes-on-calls), a case in
[suite 52](../../tests/compiler/coda/graph/passes.txt) or a gap. The final
column proposes a test for Lyren or Coda. These are design checks, with
no claim of a run or a speed gain.

## Before and through inlining

[Lines 721–735][early] put checks before simplification. Rust's reasons
for inserting a check do not license assuming its success here. In particular,
[linear memory](../graph/README.md#nothing-is-undefined) and
[owned memory](../graph/owned.md) have different access rules.

| Line | MIR site | Plan and precondition | Evidence or gap | Candidate test |
| --- | --- | --- | --- | --- |
| 721 | `CheckAlignment` | M20, K1. Prove alignment of base plus offset for this access. | [Ownership verification](../graph/owned.md#rules-of-ownership) precedes the [interpreter check](../graph/owned.md#in-the-interpreter). | Require alignment four on an eight-byte slot aligned to four. Accept offset 0. Refuse offset 1 with verifier code `F8`. |
| 722 | `CheckNull` | K4. Distinguish a reference from a numeric offset. | K4 has no subject for a non-null reference. | Read byte zero of a nonempty linear memory and then the first byte past its end. Only the latter traps. |
| 723 | `CheckEnums` | F8, F15. Validate a foreign tag before relying on exhaustiveness. | [Layout witnesses](../../lyren/compiler/layout/README.md) alone cannot validate incoming bytes. | Decode both legal tags and a spare code. Reject the spare before reading a payload. |
| 728 | `LowerSliceLenCalls` | I19, F4. Identify the operation and the exact live view. Preserve evaluation of the receiver. | A raw address lacks the view length. | Slice two items from five. Expect length two and failure at index two. |
| 731 | `InstSimplify::BeforeInline` | S2, F6. A trivial copy must have no observable call or ownership effect. | `fold` handles word identities. A clone needs a separate law. | Remove a word identity but keep a clone that logs once. |
| 733 | `ForceInline` | I1. Even a required expansion needs a verified body, matching arguments and exits. | `inline` has size and shape limits. No force contract follows. | Request expansion of a leaf and a recursive body. Refuse unbounded expansion. |
| 735 | `Inline` | I1, I6. Preserve argument order, charges and every exit within a growth budget. | `inline` and [`embed`](../graph/embed.md) accept different shapes. | Inline a diamond with a write on one arm and a trap on the other. Observe only the chosen arm. |

## After inlining

[Lines 740–762][cleanup] revisit the graph for opportunities exposed by
inlining. A reachable trap still matters even when no value returns.
[Coda switches](../graph/README.md#endings) always have a default.

| Line | MIR site | Plan and precondition | Evidence or gap | Candidate test |
| --- | --- | --- | --- | --- |
| 740 | `RemoveStorageMarkers` | M11, F12. Discard lifetime information only after its last consumer. | A frame charge can affect `room`. | Read `room` between `enter` and `leave` and check the smaller value. |
| 742 | `RemoveZsts` | F3, F8. Zero storage permits erasing a representation only if identity and effects survive. | Erased proofs cover a different case. | Construct a field of size zero with a logging initializer. Keep the log. |
| 743 | `RemoveUnneededDrops` | M13, F6. Prove no live cleanup duty on this path. | [Partial moves](../../lyren/elaborate/owned_paths.md) need field information. | Move one field and fail. Drop each remaining owner once. |
| 746 | `UnreachableEnumBranching` | F15, C2. Exclude an arm by the checked set of inhabited payloads. | A word switch carries no proof of a closed sum. | Instantiate a payload with an empty type and then a singleton. Keep the second arm in the latter case. |
| 747 | `UnreachablePropagation` | C2, I6. Remove only the continuation of a proven non-returning path. | `halt` ends a block after a known failing check. | Write A, check zero, write B. Expect A and a trap. |
| 748 | `o1(SimplifyCfg::AfterUnreachableEnumBranching)` | C1, C3. Forward the arguments of each surviving edge. | `line` bypasses empty jumps. | Delete one impossible arm. Two remaining edges carrying 3 and 4 must still differ. |
| 749 | `MultipleReturnTerminators` | C8. Duplicate a return only with the right incoming tuple and cleanup. | The plan leaves general tail duplication open. | Return (x, y) and (y, x) through a join. Check both orders. |
| 753 | `InstSimplify::AfterSimplifyCfg` | S2. Recheck operand identity after joining blocks. | `fold` cancels equal word operands. | Fold x − x after a join, but retain the difference of two independent reads. |
| 762 | `o1(SimplifyConstCondition::AfterInstSimplify)` | S1, C2. A known false precondition must still take its specified failure path. | `fold` decides literal switches. Coda has no unchecked assumption. | Lower a Lyren shift by the word width. Expect failure even though the raw shift masks the count. |

## Values and branches

[Lines 763–779][values] put the first dead store pass before value numbering.
A dead result, a dead store and an access that cannot trap need separate
arguments. The [order of traps and effects](rule.md#order-of-traps-and-effects)
applies to all three.

| Line | MIR site | Plan and precondition | Evidence or gap | Candidate test |
| --- | --- | --- | --- | --- |
| 763 | `ReferencePropagation` | F2, M19. Follow the same live origin, interval and permission across every use. | [`loads`](../graph/checks.md) forwards some equal addresses. A loan needs more. | Forward a read through a stable loan. End the loan, write and reborrow. Expect the new value. |
| 764 | `ScalarReplacementOfAggregates` | M2. Account for whole-object uses, escaping addresses and field cleanup. | General splitting remains open in M2. | Split a local pair read by field. Pass its address to an opaque writer and observe both updated fields. |
| 765 | `SimplifyLocals::BeforeConstProp` | S5. Separate the unused binding from any effects of its producer. | `dead` keeps observable actions. | Ignore a sum and the result of the first byte read. The next read must get the second byte. |
| 766 | `DeadStoreElimination::Initial` | M7. Require full overwrite on every path before observation and a safe first access. | `dead` on values gives no such proof. | Store a word, then overwrite one byte. Read back the other three. |
| 767 | `GVN` | S4. Reuse a dominating result with equal operation, type, operands and relevant state. | `share` handles expressions. `actions` keeps loads across a store distinct. | Share a sum below its definition. A sum on only one incoming arm cannot serve the join. |
| 768 | `SimplifyLocals::AfterGVN` | S5. Count uses on outgoing edges after replacing duplicates. | `fused` runs `dead` after `share` and `ranges`. | Keep the representative used only as a jump argument and remove the redundant sum. |
| 771 | `SsaRangePropagation` | S7, C4. Use facts only where they hold for that version of the value. | [`ranges`](../graph/bounds.md) and `known` cover comparisons with literals. | Decide x < 9 under unsigned x < 8. At a join also admitting 10, keep the test. |
| 772 | `MatchBranchSimplification` | C1, S13. Compare edge arguments and actions as well as destinations. | `line` recognizes equal arms and some boolean results. | Collapse equal arms. Change one result or add a write on one arm and preserve the distinction. |
| 773 | `DataflowConstProp` | S1, C3. Every feasible incoming definition must agree. | `inputs` handles equal literals at a block. | Feed 7 twice at a join. Add a back edge carrying 8 and check that the value now varies. |
| 774 | `SingleUseConsts` | S1. Substitute a literal only at its actual use with the same width and bits. | `fold` consumes literals. A single use alone says nothing about effects. | Substitute a high-bit word in a signed comparison. Keep a single-use `read` in place. |
| 775 | `o1(SimplifyConstCondition::AfterConstProp)` | S1, C2. Keep evaluation before the chosen edge. | `fused` includes a switch decided by `fold`. | Write a byte before a constant switch. Skip only the untaken trap. |
| 776 | `JumpThreading` | C5. Prove the decision per incoming edge and preserve intervening actions. | [`thread`](../graph/thread.md) follows literal arguments under a budget. | Thread through `spend 5`. With four units expect exhaustion, with five the chosen result. |
| 777 | `EarlyOtherwiseBranch` | C4, C6. An earlier mismatch must decide the fallback without forcing a later access. | General factoring of nested matches needs a safety proof. | Compare two tags. When the first already selects the default, skip a trapping second read. |
| 778 | `SimplifyComparisonIntegral` | S2, C6. Match width, signedness and the default edge. | `turned` covers switches on comparisons with zero. | Switch directly on a word tested for zero. Try 0, 1 and the high bit alone. |
| 779 | `o1(SimplifyConstCondition::Final)` | C4, C2. Recheck the predicate on all remaining paths after threading. | `ranges` can decide switches. | Thread one known edge into a join with an unknown edge. Run the latter with both outcomes. |

## Preparing for code generation

[Lines 780–794][late] include work on the form of the graph. The last two
are about the order in a listing. Neither is a reason to claim a gain in
[machine code](machine.md).

| Line | MIR site | Plan and precondition | Evidence or gap | Candidate test |
| --- | --- | --- | --- | --- |
| 780 | `o1(RemoveNoopLandingPads)` | F14, C1. Bypass only a handler that forwards the same failure and owns no cleanup. | [Outcome edges](../graph/owned.md#rules-of-the-graph) give a comparison point for unwinding. | Forward an error unchanged. Add a logging destructor and require its output before the handler. |
| 781 | `o1(SimplifyCfg::Final)` | C1. Preserve actions and edge arguments when joining blocks. | `chain` exercises `line`. | Collapse an empty chain to a return. Put `spend` midway and require the same charge. |
| 783 | `StripDebugInfo` | Outside the plan. Preserve required source locations. | Debug information is excluded by the [plan](../optimizations.md#sources). | Compare a one-block listing with and without optional detail. Check required locations in both. |
| 784 | `CopyProp` | C3, M1. The original value must still reach every use. | `inputs` removes some redundant parameters. | Pass the same value through both arms. Change one arm and check the join still selects it. |
| 785 | `DeadStoreElimination::Final` | M7. Recompute observations after copies change. Include calls, failures and other threads. | Load forwarding gives no proof of an unobserved store. | Overwrite a private word twice. Insert a call that reads it between stores and require the first value. |
| 786 | `DestinationPropagation` | M9, M10. The destination must be available without overlap or visible partial writes. | M10 records a narrower [generator](../../lyren/generate/lowering.md) case. | Build a pair in place. Fail on the second field where the handler observes the old pair. Keep the old contents. |
| 787 | `SimplifyLocals::Final` | S5, I6. Require an unused result and a total, effect-free producer. | `dead` consults [summaries](../graph/summary.lyr). | Drop an unused pure leaf call. Replace it by a call that can trap and retain the trap. |
| 788 | `MultipleReturnTerminators` | C8. After propagation, recheck the values and duties at every exit. | Same gap as line 749, now after local cleanup. | Copy the result through a temporary before a shared return. Preserve one release on each path after removing the copy. |
| 789 | `EnumSizeOpt { discrepancy: 128 }` | F8, M9. Prove the active payload extent and which bytes may be read or observed. | The Rust parameter supplies no Coda layout proof. | Move a small and a large variant. Check that the small move never reads uninitialized padding. |
| 791 | `CriticalCallEdges` | C1, F14. Split an edge only with the same outcome, state and arguments. | Call preparation. An `invoke` has a distinct edge for each outcome. | Send two calls to one handler. Place cleanup on only one incoming edge and check both failures. |
| 793 | `ReorderBasicBlocks` | Outside the plan. Keep the entry fixed and remap every target. | G15 concerns machine layout, a different purpose. | Renumber a loop and its default exit. Check the back edge and zero-trip result. |
| 794 | `ReorderLocals` | Outside the plan. Rename definitions and uses together. | G8 concerns register allocation, a different purpose. | Renumber two live values of one type and check their difference in both orders. |

## Full link-time optimization

After MIR, rustc's LLVM backend works on LLVM IR. Follow
[`LLVMRustOptimize`][options] in `PassWrapper.cpp` at the same Rust revision.
For LLVM use upstream [`llvmorg-22.1.8`][full] as a separate reference.
This identifies the builders under comparison. The exact LLVM build, patches
and flags of a measured binary would need independent confirmation.

1. With default pipelines enabled, the [stage switch][stage] sends both
   `PreLinkFatLTO` and `PreLinkThinLTO` at nonzero levels to
   [`buildThinLTOPreLinkDefaultPipeline`][pre]. LLVM also defines
   [`buildLTOPreLinkDefaultPipeline`][other], but this switch never selects
   it. At O0 the wrapper uses `buildO0DefaultPipeline` before linking.
2. For `PreLinkFatLTO`, if the requested [bitcode buffer][writer] still
   needs filling, the wrapper schedules `BitcodeWriterPass`. The module
   travels without a ThinLTO summary.
3. At `FatLTO` the wrapper calls `buildLTODefaultPipeline(OptLevel, nullptr)`
   even at O0. The null argument is the export summary. `ThinLTO` selects
   `buildThinLTODefaultPipeline`. `PreLinkNoLTO` without a buffer at nonzero
   levels uses the per-module pipeline. An optimization level alone does
   not select full LTO.
4. [`NoPrepopulatePasses`][extras] bypasses the default builders. Callbacks
   and explicitly requested passes can still contribute before the wrapper
   [runs the module pass manager][run].

The full builder has early returns at [O0][full] and [O1][o1]. Follow these
selected sites on the longer path when deciding where to try a change.

| LLVM site | Coda question | Candidate test |
| --- | --- | --- |
| [Argument promotion, SROA and IPSCCP][ipa] at speed level above one | I5, M2, I3. Can every caller supply the same constant or a live readable field? `given` handles the common number case. | Pass 7 from two callers. Change one to 8 or let the function escape and keep the input. |
| [Inlining and global deletion][inline] | I11, I1, I7. `embed` and `uncalled` see a module. Importing bodies also needs an accurate account of external uses. | Inline a private leaf. Keep an exported copy and a target reached only through a reference. |
| [LICM, either GVN, copy and store passes][memory] | L2, S4, M9, M7. `hoist` can move pure, non-trapping work. Prove safety on entry before moving an access. | Run a loop zero times with an invalid address. No load may trap. Run it once and expect the trap. |
| [Unrolling and vector work][loops] | L5, V1, V2. Respect bounds, overlap and operation order. [Loop vectorization][lv] takes tuning options and [SLP][slp] has its own gate. | Try one lane fewer and one more than a vector at the end of memory. Compare an overlapping destination with the scalar order. |

## First experiment

Pair lines 766 and 785 with M7. In a private, in-bounds
word, store 1 and then 2 and read back 2. Require the first store to go
only with a proof of complete overwrite before any observation. Add a
read feeding `write` between them and require byte 1 before result 2.
Start with the [pass cases](../../tests/compiler/coda/graph/README.md#passes)
and check the rewritten graph as well as both runs. Follow the
[validation rule](rule.md#how-a-pass-is-validated) before
[measuring](order.md#measurements). An inconclusive run supplies no evidence.

[lower]: https://github.com/rust-lang/rust/blob/48a229ceaefd4985c50990b14116b6d856af0985/compiler/rustc_mir_transform/src/lib.rs#L652-L676
[mir]: https://github.com/rust-lang/rust/blob/48a229ceaefd4985c50990b14116b6d856af0985/compiler/rustc_mir_transform/src/lib.rs#L701-L799
[caller]: https://github.com/rust-lang/rust/blob/48a229ceaefd4985c50990b14116b6d856af0985/compiler/rustc_mir_transform/src/lib.rs#L801-L848
[early]: https://github.com/rust-lang/rust/blob/48a229ceaefd4985c50990b14116b6d856af0985/compiler/rustc_mir_transform/src/lib.rs#L721-L735
[cleanup]: https://github.com/rust-lang/rust/blob/48a229ceaefd4985c50990b14116b6d856af0985/compiler/rustc_mir_transform/src/lib.rs#L740-L762
[values]: https://github.com/rust-lang/rust/blob/48a229ceaefd4985c50990b14116b6d856af0985/compiler/rustc_mir_transform/src/lib.rs#L763-L779
[late]: https://github.com/rust-lang/rust/blob/48a229ceaefd4985c50990b14116b6d856af0985/compiler/rustc_mir_transform/src/lib.rs#L780-L794
[options]: https://github.com/rust-lang/rust/blob/48a229ceaefd4985c50990b14116b6d856af0985/compiler/rustc_llvm/llvm-wrapper/PassWrapper.cpp#L603-L630
[stage]: https://github.com/rust-lang/rust/blob/48a229ceaefd4985c50990b14116b6d856af0985/compiler/rustc_llvm/llvm-wrapper/PassWrapper.cpp#L853-L906
[extras]: https://github.com/rust-lang/rust/blob/48a229ceaefd4985c50990b14116b6d856af0985/compiler/rustc_llvm/llvm-wrapper/PassWrapper.cpp#L907-L923
[writer]: https://github.com/rust-lang/rust/blob/48a229ceaefd4985c50990b14116b6d856af0985/compiler/rustc_llvm/llvm-wrapper/PassWrapper.cpp#L925-L943
[run]: https://github.com/rust-lang/rust/blob/48a229ceaefd4985c50990b14116b6d856af0985/compiler/rustc_llvm/llvm-wrapper/PassWrapper.cpp#L984-L990
[pre]: https://github.com/llvm/llvm-project/blob/llvmorg-22.1.8/llvm/lib/Passes/PassBuilderPipelines.cpp#L1802-L1832
[other]: https://github.com/llvm/llvm-project/blob/llvmorg-22.1.8/llvm/lib/Passes/PassBuilderPipelines.cpp#L1936-L1941
[full]: https://github.com/llvm/llvm-project/blob/llvmorg-22.1.8/llvm/lib/Passes/PassBuilderPipelines.cpp#L1943-L1982
[ipa]: https://github.com/llvm/llvm-project/blob/llvmorg-22.1.8/llvm/lib/Passes/PassBuilderPipelines.cpp#L2005-L2035
[o1]: https://github.com/llvm/llvm-project/blob/llvmorg-22.1.8/llvm/lib/Passes/PassBuilderPipelines.cpp#L2051-L2073
[inline]: https://github.com/llvm/llvm-project/blob/llvmorg-22.1.8/llvm/lib/Passes/PassBuilderPipelines.cpp#L2112-L2139
[memory]: https://github.com/llvm/llvm-project/blob/llvmorg-22.1.8/llvm/lib/Passes/PassBuilderPipelines.cpp#L2197-L2214
[loops]: https://github.com/llvm/llvm-project/blob/llvmorg-22.1.8/llvm/lib/Passes/PassBuilderPipelines.cpp#L2226-L2238
[lv]: https://github.com/llvm/llvm-project/blob/llvmorg-22.1.8/llvm/lib/Passes/PassBuilderPipelines.cpp#L1317-L1324
[slp]: https://github.com/llvm/llvm-project/blob/llvmorg-22.1.8/llvm/lib/Passes/PassBuilderPipelines.cpp#L1412-L1417
