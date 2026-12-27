# Contributing to Lyren

Start with one observable behavior. The [language specification](../lyren/.x/spec/)
describes the target. The bootstrap, dependent checker and next-dialect
checker support different fragments. A rule can have a passing reference
test and still be missing from the compiler.

Check [roles and review](CONTRIBUTING.md#roles-and-review) before choosing
scope and [how to land changes](CONTRIBUTING.md#commit-and-merge-policy)
before publishing. Leave [reproducible decisions](CONTRIBUTING.md#keep-decisions-reproducible)
in the checkout so the next person can continue without chat history.

For coverage work, follow the [conformance loop](../.agents/skills/lyren-conformance/SKILL.md).
For the [progress dashboard](../.x/progress/README.md), run `./x progress` to
refresh the JSON. Add `--github` for linked issue titles and states. Use
`./x tui` in a terminal or `./x dashboard` for offline HTML. The counts are
recorded claims. Check the replay for what actually ran.

## Choose a workflow

The [project guide](../AGENTS.md#select-the-work) links the same workflows
for humans and agents. Select one by task, then use the current handoff
below for the next unblocked change. For example, start a literal fix with
`$lyren-frontend` and verify the corpus separately with `$lyren-corpus`.
The instructions live in the repository under `.agents/skills/`.

## First session

1. Read the [setup and trust notes](../.x/setup.md).
   With Nix, use [the root flake](../.x/setup.md#with-nix) to install `lyr` or
   `./x dev` to enter the development shell.
   In a trusted checkout run `./x boot`, then `./x std_tests`. Use
   `./x check` for the workspace group. It does not run every corpus adapter.
2. Pick a row below. Check the open pull requests, the
   [open issues](https://github.com/ubugeeei-prod/lyren/issues) and recent
   changes before editing a shared file. Open a draft early, so that others
   see which behavior and paths you are taking. Work on a separate row if
   someone already owns the next step.
3. Reproduce the gap before changing expectations. Keep a positive and a
   negative control. Follow the [review guide](CONTRIBUTING.md) and
   [evidence policy](ENGINEERING.md#keep-the-expected-result-independent).
4. Update the affected row in the same change. Record the command, actual
   observation, remaining gap and next unblocked step. Link the issue or
   commit for active work. Keep personal assignments in the coordination
   thread so this page stays useful after a handoff.

## Current handoff

Observed on 25 December 2026 at `0a8ec7748`. Main moves every few minutes, so
repeat an observation before you build on it. Each guide lists its gaps,
usually under *Not yet*. The last column names steps that no pull request
covered at that time. Look for new ones first, for example with
`gh pr list --search "feat(generate)"`.

| Area | Runs on main | Free next step |
| --- | --- | --- |
| [Next-dialect checker](../lyren/elaborate/) | Type parameters, sums, records, products, options, results, clauses by pattern under a signature, [arrays](../lyren/elaborate/arrays.md), [slices](../lyren/elaborate/slices.md), [vectors](../lyren/elaborate/vectors.md), cells, futures, effect rows, guards, pipelines and closed [modules](../lyren/elaborate/modules.md), with moves, loans and regions. A [polymorphic callback](../lyren/elaborate/declarations.md#polymorphic-inputs) can take `option a` with a loan for `a`. The checker is one unit for the [wide compiler](../lyren/bootstrap/c0/core/README.md#units-with-more-tokens), which reads 1,572,863 bytes and 327,678 tokens and emits 455,000 [instructions](../lyren/bootstrap/b0/README.md#length) | The type of an input that only its calls tell, unsupported `binder` today, with the pending cases of [INF.RANK](../lyren/.x/tests/inference/rank/conflicts.lyr). A loan for a bare input `a` of a polymorphic callback, still [unsupported `region`](../tests/compiler/judgments/cases/rank_lent.lyr). Clauses by pattern without a signature or as an argument, unsupported `binder` today, since nothing gives their input a type. Recursion without a written signature, unsupported `recursion` today |
| [Evaluator](../lyren/interpret/) | What the checker accepts, apart from its [gaps](../lyren/interpret/README.md#not-yet). [RUN.UNIT.315–317](../lyren/.x/tests/evaluation/units/passed_places.lyr) exercise patterns on scalar loans in options. Request `D` gives `(8, 0)` and `true`. [EFF.FAIL.349–352](../lyren/.x/tests/effects/failure/selected.lyr) distinguish widths through aliases of `option`. [MEM.OWN.358–366](../lyren/.x/tests/ownership/owners/temporary_calls.lyr) check cleanup after immediate calls. [RUN.PROG.142–144, 314, 375–381 and 398–403](../lyren/.x/tests/evaluation/programs/endings.lyr) cover local destructors, linear patterns, moves, effects and failure. [RUN.PROG.382–397](../lyren/.x/tests/evaluation/programs/owned_inputs.lyr) cover ownership transfer and typed failures before and after the move. [RUN.PROG.404–415](../lyren/.x/tests/evaluation/programs/owned_paths.lyr) check linear payloads, returned owners, branches and [reserved fields](../lyren/elaborate/owned_paths.md). [EFF.FAIL.380, 382 and 388–391](../lyren/.x/tests/effects/failure/deferred.lyr) check typed failures and [cleanup before a non-resuming handler](../lyren/elaborate/results.md#delayed-cleanup). [RUN.UNIT.331–342](../lyren/.x/tests/evaluation/units/cancellation.lyr) check the order of cleanup on cancellation, resumption and sibling failure. [RUN.UNIT.343–357](../lyren/.x/tests/evaluation/units/owned_collections.lyr) check [array and vector cleanup](../lyren/elaborate/owned_paths.md#array-elements), including a refused push | The generator still reports `unsupported input` for exclusive scalar loans in options. A selector cannot recover the type of `none` from the value. [Destructors](../lyren/elaborate/declarations.md#destructors) after more general partial moves or with [suspending cleanup](../lyren/elaborate/results.md#delayed-cleanup) ([#3114](https://github.com/ubugeeei-prod/lyren/issues/3114)), and what [handlers](../lyren/elaborate/handlers.md) of a program do not take yet, as a box that goes to one |
| [Generator](../lyren/generate/) | Integers of 8, 16, 32 and 64 bits, bools, texts, options, [sums](../lyren/generate/sums.md) and records at any types, boxes and cells with their drops, `f32` and `f64`, arrays and slices, arenas, `attempt`, generic functions and function values, also [kept in a sum, a record or an array](../lyren/generate/stored.md). [lyr build](../lyren/build/next.md#native-programs) makes a native program of a unit. [Suite 41](../tests/compiler/placement/) checks the verdict for a short image or table and misaligned node offsets | Loans of a record that owns a box and functions with an owner of their own in a sum, a record or an array, all unsupported today. Functions of more than 25 steps, which reach the limit on depth |
| [Shared owners](../lyren/elaborate/sharing.md) | The checker follows [worker transfer](../lyren/.x/tests/ownership/sharing/workers.lyr) and [guards across waits](../lyren/.x/tests/ownership/sharing/transfers.lyr). The single-worker evaluator runs [strong and weak counts](../lyren/.x/tests/ownership/sharing/counts.lyr) through failure, fork and cancellation. [Payload views](../lyren/.x/tests/ownership/sharing/views.lyr) let a child update a refined atomic cell or a [mutex](../lyren/.x/tests/ownership/sharing/guards.lyr) through an `arc`. [Native workers](../lyren/generate/counts.md#workers) share counts across direct captures, including one box or nested `arc`. [Declared destructors](../lyren/.x/tests/ownership/sharing/cleanup.lyr) run on the last strong release or a refused request. The checker tracks `log` on strong transfers. A child can [log on release](../tests/compiler/program/count_logs.lyr) even if a [sibling fails](../tests/compiler/program/count_cancel.lyr). [Local races](../lyren/.x/tests/ownership/sharing/races.lyr) release losers before delivering the winning handle. [Local joins](../lyren/.x/tests/ownership/sharing/joins.lyr) release held results on failure and cancellation, including [tuples, boxes, options and results](../lyren/.x/tests/ownership/sharing/contents.lyr). An [attempt](../lyren/.x/tests/ownership/sharing/attempts.lyr) preserves handles still live at the failing step. [Native mutexes](../lyren/generate/counts.md#local-mutexes) move cells and handles, release guards on each exit and poison a written mutex on failure. Workers share [plain mutexes](../lyren/generate/counts.md#shared-mutexes) by [loan](../tests/compiler/program/mutex_tasks.lyr) or [through an `arc`](../tests/compiler/program/shared_mutex.lyr). `mutex.lock` waits on the worker. [Recovery](../lyren/elaborate/mutexes.md#recovery) keeps the mutex locked through a declared check and [publishes the result](../tests/compiler/program/mutex_repair.lyr) to other workers. [Reader-writer locks](../lyren/elaborate/mutexes.md#reader-writer-locks) admit [concurrent readers and exclusive writers](../tests/compiler/program/rw_tasks.lyr). | Deeper ownership, destructor effects beyond `log`, owned results from forked tasks, shared atomic cells, parking waiters, [borrowed payload reads](../lyren/elaborate/mutexes.md#not-yet). See [#3111](https://github.com/ubugeeei-prod/lyren/issues/3111) |
| [Modules in S0](../lyren/modules/) | The filter `next_module` writes numbers of at most 32 bits, truth values, tuples, records, sums, options and results as S0. [Suite 67](../tests/compiler/modules/) exercises [two failures](../lyren/modules/README.md#two-failures) of a private function with nested handlers. | Propagate the failure left by one selective `attempt` through another function, as in [RUN.PROG.301](../lyren/.x/tests/evaluation/programs/requests.lyr) |
| [Values at build time](../lyren/elaborate/stages.md) | `comptime e` and `(n : comptime t)` for integers, truth values, texts, options, results, sums, records, arrays and pure functions. The reference evaluator gives the values between the checks and the run or the generator, as [EFF.STAGE](../lyren/.x/tests/effects/staging/values.lyr) shows | Floating numbers other than `f32` and `f64` in native code, tables that a loop fills, and an index computed by a call, which needs a round that evaluates before the types that use it. The specification has yet to say how many steps a build may take and which effects it admits |
| [Syntax](../lyren/syntax/) and [editor](../lyren/lsp/) | Lossless trees with recovery, both formatters, diagnostics, hover, definitions and references | Names in normal form: `é` composed and decomposed are two names today ([#77](https://github.com/ubugeeei-prod/lyren/issues/77)). Operator declarations with a partial order. Rename, and completion of names in scope ([#18](https://github.com/ubugeeei-prod/lyren/issues/18)) |
| [Compile errors](../qy/error/README.md) | Subagents score what `lyr check` says about 30 mistakes, nine of them from [recorded sessions](../qy/error/README.md#record-real-mistakes), and the [history](../qy/error/history.md) lists the worst messages | Say which effect a type does not list and where it comes from. That is the worst message by its total. Give a [reason](../lyren/elaborate/README.md#reasons) to the errors that still have none, most of them type errors |
| [Dependent checker](../lyren/compiler/dependent/) | [Levels, higher kinds and higher ranks](../lyren/compiler/dependent/polymorphism.md), dependent pairs, [sums with induction](../lyren/compiler/dependent/sums.md) and [with paths](../lyren/compiler/dependent/sums.md#sums-with-paths), [paths by points, with an induction that computes along them and closes boxes](../lyren/compiler/dependent/paths.md), [paths between equivalent types](../lyren/compiler/dependent/paths.md#equal-types), which move values by the map, [sums, products and orders of `nat`](../lyren/compiler/dependent/numbers.md) that compute, [proofs of orders](../lyren/.x/spec/12-kernel.md#proofs-of-orders) and the [faces](../lyren/compiler/dependent/faces.md) of the cubical core. [Opaque](../lyren/compiler/dependent/README.md#opaque-definitions) laws keep a library cheap to check. Another tool can hand over [many units](../lyren/compiler/dependent/requests.md) and get a verdict with its own place for each. Start from the [examples](../lyren/compiler/examples/README.md#dependent-checker) | The [plan for higher sums and univalence](../lyren/compiler/dependent/cubical.md). The kernel checks a written usage in the [normal form](../lyren/.x/spec/12-kernel.md#usage-in-a-normal-form). To see what computing drops it would need the source, a gap of the [trusted base](../lyren/compiler/dependent/trusted.md#what-the-kernel-cannot-see) ([#12](https://github.com/ubugeeei-prod/lyren/issues/12)) |
| [Tono](../tono/) | Search with laws, induction, [chains of natural facts](../tono/README.md#differences), proofs by [cases](../tono/README.md#cases) and [bounds](../tono/bounds.md) of naturals and integers that divide and multiply. It proves the usual [goals of a program](../tono/goals.md) about indices, slices and overflow from 8 to 64 bits | The [prover](../lyren/prove/README.md) of the next-dialect checker asks it about each index of an array, each divisor, each count of a shift and each conversion to a narrower type. A place without a proof is checked when the program runs, where the row names the failure. A range and the length of a slice have to follow. Such a proof counts only if a [second replay](../lyren/audit/README.md) confirms it, and [suite 73](../tests/compiler/audit/README.md) replays confirmed prover proof frames (request `P` of the settling filter) in the dependent kernel in CI. The kernel checks every proof about [naturals](../tono/kernel.md#naturals-in-the-kernel) and [integers](../tono/kernel.md#integers-in-the-kernel), also by cases. It has no term for [cases over eight bits](../tono/kernel.md#what-the-kernel-lacks) or for other connectives than `or` |
| [Coda](../coda/) | A verifier, an interpreter with [threads and race detection](../coda/graph/threads.md), a Wasm compiler and passes over a [graph of blocks](../coda/graph/README.md), cancellation of [integer offsets](../tests/compiler/coda/graph/modules/offsets.json) in `fold`, a [reader of C0 programs](../coda/lift/README.md) and programs for [macOS on aarch64](../coda/arch/aarch64/README.md#programs) and [Linux on x86-64](../coda/arch/x64/README.md), and [components](../coda/component/README.md) with only what their world reaches, also [of a source](../lyren/build/next.md#components) with `lyr build --world` | The tools [read and write Wire v2](../coda/graph/wire.md) but for owned memory, trees and vectors. [`coda_dis`](../coda/graph/dis.md) prints its text and [`coda_asm`](../coda/graph/asm.md) reads it, with names in ASCII only. Next in [phase 1](../coda/.x/spec/roadmap.md#4-phased-migration-plan) are the suites over both formats. [Lowering threads](../coda/graph/threads.md#the-other-tools) remains open. Any row of the [plan](../coda/optimizations.md) whose step is done. Results, options, lists and records at the boundary of a component, and a target of `.config.lyr` with a world. The rules on words have [proofs for every width](../coda/rules/README.md). Those on [intervals](../coda/graph/bounds.md) do not yet, but for shifts with a sign, and a proof of a rule on blocks needs their meaning in the checker first |
| [Standard library](../lyren/std/) | S0 packages for text, numbers, collections, encodings, checksums and time, and the first [modules of the next dialect](../lyren/std/next/README.md) | Modules of steps 7, 8, 9 and 11 of the [plan](../lyren/std/surface.md#order-of-work) do not touch each other. The [functional library](../lyren/std/functional.md) has its own order |
| [Conformance cases](../lyren/.x/tests/) | The cases that claim a pass, replayed by every stage that they name. A report shows for [each draft rule](../.x/coverage.md#rules-and-their-evidence) the case that it accepts and the one that it rejects | A pending case, or a rule that lacks a side in that report, after checking its intent, see [which dialect to use](../tests/README.md#which-dialect-to-use) |
| [Coverage and mutation tests](../lyren/test/) | `lyr test --coverage` shows the [branches](../lyren/test/coverage.md) of the code under test that no suite takes, and `lyr test --mutate` the [changes](../lyren/test/mutation.md) of it that none notices, in S0 and in the full dialect. With [`seeds=4` and `--seeds=4`](../lyren/std/flags/spec.lyr), `lyr test --mutate //std/flags:spec` reports no survivors and `--coverage` shows no missed branches | Cases for the survivors of a package. The remaining changes in [CSV](../lyren/std/encoding/README.md#what-the-csv-suite-leaves), [collections](../lyren/std/collections/README.md#what-the-suite-leaves) and [compression](../lyren/std/compress/README.md#what-the-suite-leaves) give the same answers. Suites in the full dialect that pass as native programs and come to a limit of the [evaluator](../lyren/test/mutation.md#the-full-dialect), which `--coverage` and `--mutate` still refuse. A run of only those cases that take the changed branch, since the slowest suites of `std/regex` need 10 to 20 seconds each |
| [Fuzzing](../lyren/fuzz/) | `lyr fuzz lsp_parse\|lsp_check\|fmt_next` on drawn sources, 64 runs per target in CI | More seeds outside CI, a smaller source from a failing one, and the evaluator against the generator as a target |

The [recursive group filter](../lyren/elaborate/recursion.md) indexes
size-change graphs by caller and callee after the component search.
Composition follows the single possible source of each argument and
merges lists of graphs with matching endpoints. [Suite 43](../tests/compiler/recursion/)
reaches `limit calls@75624` after 96 rings of ten two-input functions.
When changing the order of graph meetings, check the first call site
in the two-function loop and the limits for one to four inputs.

The [names of the checker](../lyren/elaborate/limits.md#local-names) are found by a row
for each spelling, which also keeps the newest binding and the declaration. Suite 43
checks colliding names, restoring a shadowed input at binding 512 and hiding a caller's
input when checking a later declaration.

The [generator](../lyren/generate/limits.md#local-names) uses the last
push into a bucket as an upper bound on a local search. Keep the scope
floor and the current stack height in the search. Suite 41 checks both
shadowing and equal name sums in [runs_names](../tests/compiler/placement/runs.md).

The [C0 module linker](../lyren/bootstrap/c0/core/modules.lyr) resumes
allocation at the last alias of a name. [Suite 65](../tests/compiler/native/)
checks the last free row and the diagnostic positions in both layouts.

The [evaluator](../lyren/interpret/ownership.md) keeps an owner that a call
lends into an option, a result or a letter, even when a local hides a
prelude word. [RUN.UNIT.318–329](../lyren/.x/tests/evaluation/units/lent_owners.lyr)
show it. RUN.UNIT.327 is the control. It moves the owner into the option,
so the next use of the owner is refused.

The [frame graph](../lyren/coda/frame_graph.lyr) finds strongly connected
components first for declarations, then for Wire calls after resolving
their targets. Both searches keep the return path in the same table.
[Suite 75](../tests/compiler/coda/next/README.md) checks intersecting
cycles, a chain of 512 functions, four live frames and shared buckets.
The [worklist](../lyren/coda/instances.lyr) indexes specializations by
declaration and first binding. [Eight calls](../tests/compiler/coda/next/instance_programs.txt)
reuse four instances even when their types share buckets.
Between the two graph traversals, the [literal pool](../lyren/coda/data.lyr)
uses the same space to look up decoded strings.
[`str_data_slots`](../tests/compiler/coda/next/string_programs.txt) checks
that three strings with the same starting slot keep their first addresses.
The [P2 scan](../lyren/coda/ref_plan.lyr) tracks two visits per declaration.
[`ref_visits`](../tests/compiler/coda/next/ref_programs.txt) checks a function
that reaches flat memory through both a sum and a record.
The [table of arrows that need tags](../lyren/coda/refs.lyr) looks past
plain arguments for a bound or a declaration. [`ref_domains` and
`ref_prefix`](../tests/compiler/coda/next/ref_programs.txt) check that a
collision on the first or second argument still leaves one `tail_ref`.
The [closure dispatchers](../lyren/coda/closure_emit.lyr) reuse that
classification when it spends no checker steps and allocates no types.
[`ref_dispatch`](../tests/compiler/coda/next/ref_programs.txt) puts
32-bit and 64-bit results under the same dispatch key.
The [owner cycle search](../lyren/coda/owner_cycles.lyr) records its root
alongside the visited declarations.
[`kept_inner_box`](../tests/compiler/coda/next/entry_refusals.lyr)
checks that a second search can start at a type reached by the first.
The [closure table](../lyren/coda/closures.lyr) indexes entries in chains
without changing tag order.
[`fn_targets`](../tests/compiler/coda/next/closure_programs.txt) distinguishes
three partial applications in one chain.
[Capture scans](../lyren/coda/captures.lyr) mark the clause on the first
local reference. [`inst_captures`](../tests/compiler/coda/next/instance_programs.txt)
checks that nested lambdas capture their inputs again in a second instance.
After lambda lowering, [dispatchers](../lyren/coda/dispatch.lyr) reuse the
capture table to group candidates by arrow key.
[`fn_candidates`](../tests/compiler/coda/next/closure_programs.txt) exercises
collisions and partial applications added during the first pass.

The [Coda passes](../coda/graph/README.md#optimize-a-module) now reuse
dominating quotients and recognize two integer reductions. The `inputs`
pass revisits the users of a changed value and keeps one argument from
each agreeing prefix. [Suite 52](../tests/compiler/coda/graph/apart.lyr)
drops all 3,200 inputs in a chain and all 3,001 in each of eight chains
with a common exit per function. [Three results](../tests/compiler/coda/graph/modules/join_inputs.json)
check which arguments have to stay. Keep the shortcut separate from
the links between edges. [Case 1](../tests/compiler/coda/graph/modules/paired_prefix.json)
gives [both halves](../coda/graph/shorter.md#halves-that-a-block-gets)
where the default gives only the lower half.
When the chain settles backwards, `inputs` visits the replacements
in reverse order to shorten them before rewriting. The `r4094` case
in [suite 52](../tests/compiler/coda/graph/passes.txt) uses every
block the verifier allows and adds a single literal.
The [general dominator search](../coda/graph/flow.lyr) keeps the depth-first
tree and its postorder when every reachable edge starts in the subtree
of its target's parent. The [graph tests](../tests/compiler/coda/graph/paths.lyr)
check a cycle with and without a second entry at maximum depth. Below
64 blocks, the walk records extra predecessors and back edges in
[one list per block](../tests/compiler/coda/graph/README.md). Resolve
the predecessors before checking a back edge. In suite 52
`report fold` on [`s240`](../tests/compiler/coda/graph/apart.lyr) now
keeps all 1,044,960 cells within the step budget. Check the
[pass cases](../tests/compiler/coda/graph/README.md#passes) and compare
the final modules when changing [request sizes](../coda/graph/README.md#size-of-a-request).
The optimizer [keeps the verifier's blocks](../coda/graph/README.md#files)
for the first pass when it fits the budget and reads functions. A new pass
that returns 0 must leave the tables as it found them.
`ranges`, `share` and `dead` also start with what the pass before them found and
nobody has written yet, see [groups.md](../coda/graph/groups.md). Compare the final
modules with and without that when a pass or the writer changes.
[kept.lyr](../tests/compiler/coda/graph/kept.lyr) checks the size limit and
restores the blocks after a function moves.
Before verification, [work.lyr](../coda/graph/work.lyr) uses the reader's
counts of direct calls per caller and callee. [Suite 52](../tests/compiler/coda/graph/priced.lyr)
compares the work for each function with a scan of its code, including
the first function that runs out of room for counts.
The [Wire reader](../coda/graph/text.lyr) matches required fields as they
arrive and selects a [scalar type](../coda/graph/types.lyr) by two bytes
before checking the rest. [Verifier cases](../tests/compiler/coda/graph/README.md)
cover malformed fields and types and collisions in instruction names.
The [dependent specializer](../lyren/compiler/dependent/specialize.md#executing-on-real-inputs)
drops written zero inputs from calls to supplied operations. The S0 wrapper
takes the remaining scalars in order.
The [direct native path](../lyren/coda/README.md) takes staged `u64`
values. The [natural number checker](../lyren/compiler/dependent/numbers.md)
multiplies numerals a limb at a time and matches shared variables before
expanding ordered linear sums. [Part 23](../tests/compiler/evidence/README.md#numbers-of-the-kernel)
checks every pair in a square of 36 variables. Equality indexes products
of fresh variables once and matches 324 terms with their reversal using
325 free words. The [shared cases](../tests/compiler/evidence/shared.lyr)
check a product of 510 terms in both orders and its scalar multiples.
Scaling takes one pass over the coefficients after linking the terms.
Adding a normalized sum to itself now takes the linear scalar path.
Comparing the resulting shared normal form with itself is constant-time.
Adding a numeral on either side walks the terms in linear time and
handles the carry across a 784-term product. A variable or product on
the left searches the sum once. The
[product index](../lyren/compiler/dependent/monomials.lyr) also pairs
like terms when adding two sums, including 288 matches in an expansion
of 864 products. Multiplying a sum by one product visits each term once
after linking. Tests cover 784 terms of degree three and four. Two sums
over disjoint variables expand directly, including a product of three
12-term sums. When variables overlap, the index can group term pairs
before building any products. When the two lists agree, the index visits
each unordered pair once. Through degree four it cancels factors one
at a time. For longer products it removes common prefixes and checks
each variable once per remaining left list. The
[shared tests](../tests/compiler/evidence/shared.lyr) cover both a
single run and alternating factors in 324 products.
When the product of the coefficient totals
fits in one limb, the index stores one coefficient per distinct product.
Large squares can [pack exponents](../lyren/compiler/dependent/products.lyr)
for up to six variables at input degree 15.
[Square rows](../tests/compiler/evidence/rows.lyr) test the limit on variables
and a carry at degree 16.
When the degree bound leaves room, the checker reads the groups directly. The
[arena](../lyren/compiler/dependent/arena.lyr) uses the high bits of the
hash to share product tails. [The fourth power check](../tests/compiler/evidence/shared.lyr)
now covers 28 variables and 31,465 distinct products. The table can
shrink to one more slot than the pair bound. Each group checks its
own space before the result can overwrite an unread triple. With 29
variables the same comparison still runs out of space.

When a long natural equality hides the right side of a goal for `refl`,
the [diagnostic](../lyren/compiler/dependent/paths.md#reading-a-long-equality-error)
can show a differing constant, a term on only one side or a differing
coefficient even when terms and factors move. It looks up at most one
product per side, so a later difference can still escape the preview.

In the full dialect, request `I` of the settling filter shows the
[index at each use](../lyren/elaborate/indices.md#reading-the-index-of-a-use)
after a unit checks. The two offsets point to the use and the binder.

Ownership, dependent types and effects come first. The
[roadmap](../lyren/.x/roadmap.md) says in which order they are finished and then
used in the tools, and [the ticks](../lyren/.x/tests/finish.md) say what has to
work. One command there counts how far each of the three is. The
[issues](https://github.com/ubugeeei-prod/lyren/issues) hold the other larger
goals. For work outside this table, follow the
[profile-to-test map](../lyren/.x/spec/01-profile.md) to the relevant contract
and examples. [CI coverage](../.x/coverage.md) describes how to read adapter
results.

## Land a change

- CI runs every suite on each push of a pull request in about seven minutes.
  Run the formatter and the suite that covers your change, then push. Only the
  [browser suite](../tests/compiler/browser/README.md#run) waits for the merge.
  If you change a page of the book, start it by hand. A branch without a pull
  request gets no run, and neither does
  [a pull request with a conflict](CONTRIBUTING.md#what-ci-runs).
- Rebase on main right before the merge. A new shard stands at its alphabetical
  place in [shards.txt](../lyren/.x/runner/shards.txt), and no total of cases is
  written down, so two pull requests with new cases seldom meet in a conflict.
  A case that names a rule can move the line of
  [rules with evidence](../.x/coverage.md#rules-and-their-evidence).
- A changed message, offset or listing has other readers. Search for its exact
  text before you push.
