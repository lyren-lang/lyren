# Optimization Coverage Benchmark

[Optimization plan](../optimizations.md) · [Benchmarks](../../.x/bench/README.md) ·
[Runner](../../.x/bench/coverage/README.md) · [Scoring](#scoring) ·
[Decision](#when-to-claim-a-broad-gain) · [Diagnostic experiment](#pilot-on-argument-order)

**Research proposal.** Did this version of Lyren make native programs faster
across a range of tasks? Compare two complete compilers on the same programs.
Give the baseline 100 points. Report the new score, how widely the gain
spread, what got slower and whether the gain reached three other workloads.

If only `json` runs four times as fast, the score rises to **102.93**.
If every program takes 4% less time, it rises to **104.17**. Only the second
pattern passes the proposed breadth test. Both are calculated examples.

## What the result means

The primary result is a comparison of elapsed time for generated programs
on a named target and host class. It includes startup. It excludes the cost
of compiling them. No knowledge of a particular optimization is required.
The question is the same for one change and for a release containing hundreds.

- Freeze a benchmark version, an earlier release A and a candidate B.
  Use a stable release baseline to see cumulative gains. Also compare with
  the immediate predecessor to locate regressions. Identify each baseline.
- Build both with the same workload sources, dependencies, standard library,
  inputs, feature set, memory settings and native profile. Check the backend
  actually used. A change of compiler and bundled libraries together is a
  separate **toolchain** comparison. Measure workload edits separately too.
- Report each target on its own. A claim covering multiple targets requires
  passing on each. Name the tested population in the claim. The panel
  covers mostly single-process CPU work. It cannot establish a gain in
  concurrent services, GPU execution, build speed or Wasm.
- Show build time, peak build RSS, peak runtime RSS, executable bytes and
  code and data bytes alongside the runtime result. Report regressions in
  these costs separately. Keep clean, no-op and incremental builds apart.

## Workloads

### Scored programs

Use the 12 [AWFY programs][awfy-list] and 25 [standard library programs][std-list]
at [bea80a2276][revision]. Each appears once. Assign equal weight to these
eight families and divide each family's weight equally among its programs.

| Family | Programs |
| --- | --- |
| Numeric | mandelbrot, nbody, digits, powers |
| Search | sort, stable, search, shelf |
| Collections | tally, names, groups, spans, timers, window |
| Text | json, lines, rows, documents, finds, reads |
| Streams | sieve, sweep, sums, letters |
| Graphs | cd, havlak, roads, nodes |
| Recursion | list, permute, queens, towers |
| State | bounce, storage, fresh, reuse, samples |

[AWFY][awfy] exercises algorithms with its own small collection library.
The [library suite][std] exercises the abstractions Lyren ships. The groups
determine weights. Programs can share implementation costs.
For example, `fresh` and `reuse` deliberately vary allocation strategy.
Freeze the partition before measuring. Adding a program, changing a work
count or moving a case between families creates a new benchmark version.
Rerun A and B on that version. Never splice scores across versions.

### Three checks outside the score

Fix these before tuning. Open their comparison only after selecting the
candidate. Evaluate one complete process per workload under the same conditions.

| Workload | What it adds | Check |
| --- | --- | --- |
| [JSON Lines][json-lines] | Read and parse 100,000 records | Four totals, 5,000 skips |
| [Succinct][succinct] | Build and query packed data | 17 ordered names and answers |
| [Autograd][autograd] | 160 CPU forward and backward passes | Three checksums |

Use the same 29,002,059-byte JSON Lines file on both sides. For Succinct,
check the batch results and time the entire process externally. Its printed
nanoseconds are not part of the oracle. Use the portable 64 by 64 Autograd
case with the same arithmetic and no accelerator. These are public programs.
They check transfer outside the score but cannot guarantee unseen code.
Tuning on a check disqualifies it as evidence of transfer. Keep the old
result visible. Freeze a replacement and both builds in a new version
before making the claim.

For a deployment decision, also measure the application that will run.
Keep the compiler, formatter, checker and other [pass retention workloads][retention]
as separate evidence. This study leaves that rule and CI unchanged.

## Scoring

For each program `p`, take the median of paired time ratios `B / A` in
one session. Across sessions use the median of those session medians,
called `r[p]`. A ratio below one means less time. Use raw timings and
retain full precision until display.

```text
R[f]  = exp(sum(log(r[p]) for p in f) / count(f))
score = 100 / exp(sum(log(R[f]) for f in families) / 8)
```

This is the geometric mean of speed ratios with fixed weights. A program
in a four-member family has weight 1/32. One in a six-member family has
weight 1/48. Doubling the number of samples, iterations or generated
variants never adds votes. A score of 125 means a speed factor of 1.25,
or 20% less time on this index. It does not predict the sum of wall times
for a user who runs each program once.

### When to claim a broad gain

These are **proposed review thresholds** for the first version. A program
wins when `r[p] <= 0.99`. A family wins when `R[f] <= 0.99` and a strict
majority of its members win. Apply all rows together before rounding.

| Question | Condition |
| --- | --- |
| Is the overall gain material? | Score at least 102 |
| Do both suites improve? | At least 7 of 12 AWFY and 13 of 25 library programs win |
| How many kinds of work improve? | At least 5 of 8 families win |
| Does the gain depend on one family? | At least 101 after any family is removed |
| What gets worse? | At most 2% extra time per family and 5% per scored program |
| Does the gain transfer? | At least 2 of the 3 outside cases win, none loses over 5% |

The suite majorities protect against one library change dominating the
result. The family rule rejects one lucky case in every family. Recompute
the score with equal weights among the seven remaining families for each
omission. Publish the weakest of those scores, the worst program and every
regression. Never remove a slow program from the main score.

Passing the first five conditions supports a gain **on the scored panel**.
Passing all six supports a **broad gain** on this target. Confirm both
with the uncertainty check below. A higher score alone is a gain in the
index. A narrowly useful optimization can still be worth keeping.

### Cases the decision must distinguish

These are deterministic checks of the rule before adding timing uncertainty.
Unmentioned programs are unchanged. The last column applies all conditions.

| Synthetic change | Score | Families won | Broad gain |
| --- | ---: | ---: | --- |
| Identical times | 100.00 | 0 | No |
| Only `json` takes a quarter of the time | 102.93 | 0 | No |
| Recursion alone takes half the time | 109.05 | 1 | No |
| The first program in every family takes half the time | 116.71 | 0 | No |
| All 37 scored programs take 4% less time, outside cases unchanged | 104.17 | 8 | No |
| All 40 take 4% less time except `storage`, which takes 20% more | 103.59 | 7 | No |
| All 40 take 4% less time | 104.17 | 8 | Yes |

## Measurement and uncertainty

### One session

Record compiler identities, expanded flags, source and library hashes,
host, CPU affinity, power policy, OS, cache state, worker count and launch
order. Build once per arm per session. Run fresh processes with the same
input and file setup. Keep input generation outside the clock. Isolate
the scratch file of `reads`. Check every exit and result including warmups.
Preserve the [AWFY input and iteration counts][awfy] and the [library work][std].
Include a negative test that skips work but prints the expected summary.
Inspect the work counters or intermediate checks that distinguish it.
For library cases, freeze expected results before testing B. Comparing
repeated outputs of B alone cannot catch a consistent wrong answer.
Validate all lines of multi-line answers such as `powers` and `reads`.
Keep the manifest key, session, round, launch order, both elapsed times
in nanoseconds and validation status together. Reject duplicate keys, nonpositive
times and mismatched inputs before scoring.

Use one warmup per arm and 15 adjacent pairs per program, balancing
AB and BA and rotating the extra order. Rotate program order between
sessions. Keep raw times, statuses, outputs, executable hashes and placement
information. The [AWFY comparator][compare] saves old, new and repeated
old times. Use the first old and new columns for the ratio. The repeated
old is a noise check. Do not count it as another independent pair.

A single session gives a **screen** only. A failed build, wrong result,
refusal, timeout, missing sample or unsupported case must be visible with
its own status. Suppress the score if any of the 37 cases is incomplete.
Missing outside evidence blocks the broad claim. A wrong result in either
set invalidates the comparison. Never substitute 1 for a missing ratio.

### Confirmation

Use 15 independently scheduled complete sessions for the proposed first
study. A fresh process in the same session is not an independent session.
Vary placement in matched pairs and include independent rebuilds. Preserve
the order of all samples. If drift or shared conditions defeat independence,
report the screen and withhold confirmation.

For each program sort its 15 session medians. Use ranks 2, 8 and 14
(counting from one) as the lower bound, point estimate and upper bound.
With independent draws from a stable distribution, the chance that this
interval misses its population median is at most
`2 * (1 + 15) / 2^15 = 1/1024`. The bound counts zero or one observation
on either side of the median. By the union bound all 40 intervals cover
together with probability at least `1 - 40/1024`, about 96.1%. This does
not assume independence between programs. It is conservative.

Evaluate the point estimates, then the vector of lower bounds and the
vector of upper bounds. A higher time ratio can only hurt a condition or
leave it unchanged. Thus the upper time bounds give the **lower score**
and cover even the weakest omission and the selected worst program.

- **Confirmed broad gain** if all conditions hold using the 40 upper bounds.
- **Criteria not met** if even the 40 lower bounds fail. Report any gains
  that do hold and the condition that failed. This does not imply a slowdown.
- **Inconclusive** otherwise. Report the score range, point estimate,
  and which bounds cross a decision threshold.

Set the sample budget before seeing results. The coverage statement is
for one prespecified comparison. Selecting the best of many runs or
repeatedly extending the study until it passes requires a new independent
confirmation or a prespecified adjustment.

### Is the test sensitive enough?

Before adoption run blinded identical-binary A/A controls, a known broad
gain, a concentrated gain, a slowdown and a wrong-answer control. On fresh
validation sessions report false alarms, detected changes and inconclusive
outcomes with denominators. Test the calculation by scaling recorded times
too. Injected times test the decision rule only. They do not validate the
timer or predict a compiler improvement.

Initial local single-session screens on Linux x86-64 at [bea80a2276][revision]
(40 programs, 15 measured pairs after warmup, pinned to one core) gave:
A/A sessions `100.04` (0/8 families, worst `+2.03%`, No) and `100.22` (0/8,
`+2.14%`, No); Coda 0 passes vs full `all lanes x64` `217.26` (12/12 AWFY,
25/25 library, 8/8 families, weakest omission `204.50`, 3/3 outside, worst
`-9.70%`, Yes). Run [the coverage runner](../../.x/bench/coverage/README.md)
(`lyr run bench_coverage` or `compare.lyr -- OLD NEW WORK`) to repeat them.

If a quiet runner cannot resolve a useful gain, revisit the schedule or
thresholds before freezing the version. Do not relax them for a candidate.
Check [code placement][paired] separately. Hash intermediate graphs and
final artifacts, but time every program independently for confirmation.
During exploratory pass studies one may reuse times for byte-identical
executables with matching dependencies, inputs and conditions. Label reuse
and never treat it as another observation.

## First study and review

1. Review the task mix and proposed cutoffs. Freeze the source and input
   hashes, outputs and comparison rules before measuring candidate B.
   Extend the [paired runs][compare] from [#10371][paired-issue] to the
   library and outside cases. Run the synthetic cases and timing controls.
2. Compare releases with the complete panels. Archive the manifest, commands,
   hashes, ordered samples and all failures. Recompute the report from those
   records. Publish the point score and range, both suite win counts, family
   ratios, weakest omission, outside checks, costs and decision.
3. Investigate an observed difference with a pass omission and equivalent
   variants, for example [loop entry edges][hoist-issue]. Report whether
   increased coverage translated into additional program wins. A negative
   answer is useful even when the full compiler improved.

## Diagnosing a result

The [NBody observation][bounds] illustrates the distinction. An extra
`callers` removed a comparison in every round and both reported medians
were 16.9 ms on an M3 Pro. An applied rewrite alone says little about the
overall effect. Start with a measured win, loss or gap in the workload
results. Use the following evidence to explain it.

| Level | Unit | Question |
| --- | --- | --- |
| L3 | Whole program | Where did time change between the two complete builds? |
| L2 | Equivalent spellings | Does changing the form change the benefit? |
| L1 | Eligible site | Did the pass recognize and safely apply the rewrite? |

These levels are independent of [loop pass IDs](loops.md). Keep the same
37-program denominator even if the pass under investigation targets only
one subset. Report that subset separately. Never use measured behavior,
profiles or program names to guide a rewrite under the [proposed rules][rules].

### L2. Sensitivity to spelling

Start with these [graph fixtures][fixtures]. The pilot below tries the
first row. The others are proposed experiments.

| Seed | Vary one condition | Check against |
| --- | --- | --- |
| `ordered_arguments` | Forward a pair through a block | Equality, wrap, open entry |
| `hoist_actions` | Split a loop entry edge | A skipped load that would trap |
| `apart_loads` | Express the same address with a base and offset | Overlapping store |
| `steady_calls` | Forward an invariant argument | Write to bytes read by the call |
| `lane_totals` | Forward the induction variable | Loop-carried dependence |

Explain equivalence for the input domain, including effects and finite-width
arithmetic. Test zero trips, trips just below, at and above a vector width,
and integer boundaries. Adding a stronger precondition is a separate
experiment on the common domain. Store the transformation, seed and input
so a counterexample can be reduced and replayed.

For every seed and variant pair, record both successful, seed only, variant
only, neither or unknown. Show retention among successful seeds and gains
among unsuccessful seeds. Give each seed equal weight before summarizing a
family. For timed variants compare the full pipeline against its omission
within each spelling first. A variant that takes longer in both arms need
not have lost the benefit of the pass.

### L1. Recognition and legality

For each site name the input instruction or edge, the fact that justifies a
rewrite, the observation that counts as success and a case that breaks the
fact. Record the observation point, such as immediately after a specific
pass or after the whole pipeline. Separate the two. An earlier pass may
already have solved the problem.

For a fixed set of `E` eligible sites report these counts.

| Count | Test |
| --- | --- |
| Recognized | The pass identifies a candidate, even if it declines it |
| Applied | The pass makes the expected change in verified output at that site |
| Surviving | The desired property still holds at the end, following its origin |
| Unsafe | A rewrite violates an obligation on any input, including a control |

Divide the first three by `E` separately. Record earlier elimination, lack
of proof, cost, limits and unsupported shapes separately. A known budget
refusal for an identified candidate counts as recognized but unapplied.
Silence with incomplete reporting is unknown. With `k` known successes and
`u` unknown results the fraction lies between `k/E` and `(k+u)/E`. With no
eligible site report the counts only. Count each original site once even if
a pass revisits it or makes copies. Require the property on every relevant
copy, recording partial coverage separately.

Report the number of controls run over the number scheduled. Require zero
observed unsafe rewrites and complete controls before accepting a result.
Apply [pass obligations][obligations] to both positive and negative cases.
Check effects, failures, traps, charges, externally visible memory and
termination where specified. A different legal implementation may pass a
control. For nondeterminism check allowed traces and progress. Structural
verification and finite examples cannot prove soundness. Record bounds
and assumptions of any solver check. Exhausting a bound is inconclusive.

To find new candidates, mark a known dead block in a diagnostic copy and
compare which pipelines erase it. First check a reachable marker and an
obviously dead marker. Confirm differences on unmarked input. An inserted
effect can itself block a rewrite. Keep discoveries outside the frozen
denominator until the next study.

### Isolating a pass

Replay [captured inputs][paired] through the same compiler and target. Keep
the lowerer, libraries, linker, flags and workload fixed. Save the expanded
order, including repeated passes, grouping, budgets and any resumed requests.
Use these contrasts to answer different questions.

| Question | A | B |
| --- | --- | --- |
| Can the pass do the job? | Input graph | Pass alone |
| Does the shipped pipeline need it? | Omit every occurrence | Usual pipeline |
| Does this position matter? | Omit this occurrence | Usual pipeline |
| Would a move help? | Usual pipeline | Move one occurrence, keep the count |
| Would a repeat help? | Usual pipeline | Insert one extra occurrence |
| Where does the result change? | Prefix through position `i` | Prefix through `i + 1` |

Verify both arms. Only time prefixes that can be lowered with the same
required suffix. Mark an invalid combination unsupported and say why.
For a preparatory pass and its consumer, compare neither, each alone and
both in the same order when legal. A pass can enable another, undo its
work or duplicate it. Adding prefix differences cannot assign independent
credit to passes.

For a compiler change, run the omission contrast on **both** revisions.
If `r = time(full) / time(omit)`, report `r_new / r_old` alongside the
direct comparison of the two full builds. A smaller ratio means the
pass contributes more in its new context. The full build can still get
slower. If other passes changed, the ratio includes their interaction.
Measure source edits in another experiment.

### Relating decisions to execution

The [decision report][decision-report] from [#10370][remarks-issue] covers
`hoist` and several inlining passes. For each visit,
record the request, pass occurrence, function, original site, decision,
reason and relevant fact or limit. Retain the raw visits, then group by
original site for L1. Do not count a report line as an opportunity.

Follow [instruction origins][origins] through successive requests. A removed
instruction has no output record, a combined instruction may retain just one
origin and a new instruction may have none. Check the surrounding graph to
decide whether the property survives. Leave ambiguous attribution unknown.
Verify that collecting diagnostics preserves output bytes. In particular,
[report mode][pipeline] can run passes separately where writing groups them.
Measure ordinary builds with collection off.

Show each step separately for each program.

1. Did the verified graph change at the relevant site?
2. Did the emitted instructions change? Distinguish metadata and placement.
3. Did samples hit changed code in the baseline or the treatment? Match
   each profile to its executable and map. Show unmapped samples too.
4. Did repeated runs show a benefit? Lack of samples does not prove that a
   site never ran. A time difference alone cannot identify a responsible site.

## Pilot on argument order

At [bea80a2276][revision], the [fixture][fixture] starts `@pull` with
`(0, 1)`. Its two recursive calls preserve `i <u j`. One increments `j`
only below five. The other passes `(i + 1, i + 2)` only when `i <u 5`.
Neither step can wrap. The first comparison in `@pull` is redundant.
See [how callers combines facts][bounds] and [#10372][order-issue].

The **direct** form is the fixture. The **via** form passes the second pair
through a new block with two parameters. That block transfers the same values
to the same tail call, with no new charge, access, test or cycle. The pass
`jumps` can turn recursive calls into loop edges. Does the order in which
`callers` and `jumps` see the code matter?

Each cell counts the remaining comparison of the two indices. Zero means it
was removed. Follow the loop into `@start` when `@pull` disappears.

| Arm | Passes | Direct | Via |
| --- | --- | ---: | ---: |
| input | Unmodified graph | 1 | 1 |
| c | `callers` | 0 | 1 |
| j | `jumps` | 1 | 1 |
| jc | `jumps callers` | 1 | 1 |
| cj | `callers jumps` | 0 | 1 |
| omit | Scalar order without `callers` | 1 | 1 |
| full | Scalar order with the usual late `callers` | 1 | 1 |
| early | Move that occurrence just before the first `jumps` | 0 | 0 |
| both | Keep the late occurrence and add the early one | 0 | 0 |

Three observations illustrate why each comparison earns its place.

- **Spelling.** In isolation `callers` removes the comparison in one of two
  forms. Counting successful visits would miss the other opportunity.
- **Omission.** For each form, `j` and `jc` produce identical module bytes.
  So do `omit` and `full`. The late pass has no visible effect here.
- **Placement.** Moving the pass suffices in both forms. Adding it a second
  time gives the same bytes as moving it.

### What a single omission misses

Why does the early position help the via form when `callers jumps` cannot?
Start with the early arm and vary only the prefix **before** `callers`.
In the original sequence, `inputs` is at position 5 and `line` occurs at
9, 15, 27, 31 and 36, counting from one. The first `jumps` is at 43 and
the usual `callers` at 74. Leave the suffix of the early arm intact.

| Arm | Removed from that prefix | Direct | Via |
| --- | --- | ---: | ---: |
| no_inputs | `inputs` | 0 | 0 |
| no_line | All five occurrences of `line` | 0 | 0 |
| neither | Both sets | 0 | 1 |

For each spelling, either omission alone gives the same bytes as early.
Removing both brings the via form back to the exact bytes of full. The
direct form stays unchanged. Either pass can prepare the forwarded pair
in this context. Studying just one omission at a time would miss that
dependence. These three arms were chosen after seeing the first table.
They are exploratory.

All 24 graph outputs passed verification. Six evaluator requests per graph
gave the expected return and charge in all 144 checks. These checks share one
seed. They say nothing about native execution time or the frequency of
this shape in other programs.

### Can the checks catch a wrong rewrite?

A deliberately faulty copy always takes the true edge of the unsigned test
in `@turns`. It still verifies and passes the five [existing requests][checks]
for this module. In particular, `wraps 3 2` returns before calling `@turns`.

Try `wraps -2 -1`. As unsigned words these are the two largest values in
increasing order. The first step adds `-1` to zero, spends one unit and
wraps the second index to zero. The order now fails, so the function returns
`-1`. The faulty copy returns `9` and spends six units. This is a sensitivity
test for the oracle. The optimizer did not produce the faulty copy.

## Relation to prior work

- [Fleming and Wallace][means] explain geometric means for normalized
  ratios. [SPEC CPU][spec-cpu] combines validated individual ratios.
  The equal family weights, breadth rules and cutoffs here are proposals
  specific to this study.
- [Barany][barany] compares generated code to find missed opportunities.
  [DEAD][dead] uses dead code as a common observable. Both suggest candidates
  for L1. [Alive2][alive] motivates a separate bounded correctness check.
  Its LLVM semantics cannot be assumed for Coda.
- [Theodoridis and Su][refine] study degradation under stronger inputs.
  [Wu et al.][equiv] generate equivalent transformations. L2 keeps those
  two experiments separate. [Weber et al.][alias] also vary how much alias
  information a pass has. Withholding a fact is a useful control only if the
  compiler still enforces the original semantics. [TSVC2 comparisons][tsvc]
  motivate measuring vectorization separately from execution time.
- [Marr, Daloze and Mössenböck][marr] compare common abstractions through
  programs that do the same work. Here the compiler treatment varies within
  one language. [Liu et al.][topdown] motivate following differences down
  to the instructions and hardware events that matter to execution.
- [LLVM remarks][remarks] record optimization decisions. [Pečimúth et al.][decisions]
  compare decisions across compilations, including inlined contexts. The
  challenge here is matching decisions to independently named opportunities
  even when a transformation leaves no instruction behind.
- [Bruzzone and Cazzola][prefix] examine successive LLVM prefixes. In their
  preprint, 2,434 transitions produced byte-identical binaries. A test using
  only `p < 0.05` flagged 25.7% of those transitions. Adding their effect
  threshold reduced this to 0.9%. Those rates belong to that experiment.
  We propose retaining independent null trials while reusing other identical
  artifacts, and comparing prefix changes with omissions in the full order.
- [Mytkowicz et al.][bias] and [Stabilizer][layout] show why code placement
  and environment matter. [Kalibera and Jones][sampling] motivate allocating
  repetitions across sources of variation. Rotating layouts here tests
  sensitivity without claiming to implement Stabilizer.

## Replay the pilot

Use a trusted checkout of [bea80a2276][revision] on Linux x86-64 with
[the build prerequisites][setup], Bash, GNU sed, awk, xargs and cmp. Run
these blocks from the repository root in one Bash session. The first builds
the [graph tools][tools] in the release profile. Expect exit status zero.

```bash
set -euo pipefail
bash ./x boot
lyr=$(cat .work/boot-path)
for tool in coda_asm coda_dis verify evaluate optimize; do
  "$lyr" build "//coda/graph:$tool" --profile release
done
```

Read the [documented scalar sequence][pipeline] and check its output against
the built-in `all` for both forms. In this fixture only, the target is the
sole unsigned comparison between two variables in `@pull` and `@start`
together. Inspect the disassembly before using that shortcut elsewhere.

```bash
set -euo pipefail
P=.work/release/coda+graph
T=tests/compiler/coda/graph
D=$(mktemp -d .work/coverage.XXXXXXXX)
printf 'Outputs in %s\n' "$D"
cp "$T/modules/ordered_arguments.coda" "$D/direct.coda"
sed '/^  @pull(/,/^  }/{
  s/    ⇒ @pull(%8, %9, %2)/    → ^6(%8, %9)/
  s/    ← %2/    ← %2\n  ^6(%10: i32, %11: i32):\n    ⇒ @pull(%10, %11, %2)/
}' "$D/direct.coda" > "$D/via.coda"
grep -Fq '⇒ @pull(%10, %11, %2)' "$D/via.coda"
awk -F ' \\| ' '$2=="ordered_arguments" {print $3 "|" $4}' \
  "$T/rewrites.txt" > "$D/checks"
echo '600 wraps -2 -1|return -1; spent 1' >> "$D/checks"
test "$(wc -l < "$D/checks")" -eq 6
full=$(awk '/^Default `all` sequence/ {p=1; next}
  p && /^```$/ {exit} p && !/^`/ {print}' coda/graph/README.md | xargs)
omit=${full/ callers / }
early=${omit/ jumps / callers jumps }
both=${full/ jumps / callers jumps }
prefix=${early%% callers *}
suffix=${early#* callers }
no_inputs="${prefix// inputs / } callers $suffix"
no_line="${prefix// line / } callers $suffix"
trimmed=${prefix// inputs / }
neither="${trimmed// line / } callers $suffix"
printf '%s\n' "$full" > "$D/order"

for form in direct via; do
  input="$D/$form.cw"
  "$P/coda_asm" < "$D/$form.coda" > "$input"
  for arm in input c j jc cj omit full early both no_inputs no_line neither; do
    f="$D/$form-$arm"
    case "$arm" in
      input) cp "$input" "$f.cw" ;;
      c) passes=callers ;;
      j) passes=jumps ;;
      jc) passes='jumps callers' ;;
      cj) passes='callers jumps' ;;
      *) passes=${!arm} ;;
    esac
    if [[ $arm != input ]]; then
      { echo "write $passes"; cat "$input"; } | "$P/optimize" > "$f.cw"
    fi
    "$P/verify" < "$f.cw"
    "$P/coda_dis" < "$f.cw" > "$f.coda"
    while IFS='|' read -r args expected; do
      got=$({ echo "$args"; cat "$f.cw"; } | "$P/evaluate")
      if [[ ${got//$'\n'/'; '} != "$expected" ]]; then
        printf '%s %s expected %s, got %s\n' "$f" "$args" "$expected" "$got"
        exit 1
      fi
    done < "$D/checks"
    printf '%s %s ' "$form" "$arm"
    awk '/^  @(pull|start)\(/ {inside=1; seen++} /^  }/ {inside=0}
      inside && / <u %/ {n++} END {if (!seen) exit 1; print n+0}' "$f.coda"
  done
  { echo all; cat "$input"; } | "$P/optimize" > "$D/$form-all.cw"
  cmp "$D/$form-all.cw" "$D/$form-full.cw"
  cmp "$D/$form-j.cw" "$D/$form-jc.cw"
  cmp "$D/$form-omit.cw" "$D/$form-full.cw"
  for arm in both no_inputs no_line; do
    cmp "$D/$form-early.cw" "$D/$form-$arm.cw"
  done
done
cmp "$D/direct-neither.cw" "$D/direct-early.cw"
cmp "$D/via-neither.cw" "$D/via-full.cw"
cmp "$D/direct-full.cw" "$D/via-full.cw"
cmp "$D/direct-early.cw" "$D/via-early.cw"
```

Expect the scratch directory followed by the 24 counts in the two tables,
first direct then via. The following block uses that directory. It changes
only the scratch copy and checks that only the sixth request catches it.

```bash
sed '/^  @turns(/,/^  }/s/? %3 {/? 1:i32 {/' "$D/direct.coda" > "$D/bad.coda"
"$P/coda_asm" < "$D/bad.coda" > "$D/bad.cw"
"$P/verify" < "$D/bad.cw"
while IFS='|' read -r args expected; do
  got=$({ echo "$args"; cat "$D/bad.cw"; } | "$P/evaluate")
  if [[ $args == '600 wraps -2 -1' ]]; then
    expected='return 9; spent 6'
  fi
  test "${got//$'\n'/'; '}" = "$expected"
done < "$D/checks"
echo 'The wrap probe detected the injected error.'
```

All three blocks should exit successfully. If a count or byte comparison
differs, check the revision, the saved `order` and the affected `.coda`
files in the printed directory. At a new revision first compare the order
with [the request expander][expander] and follow the values again. A newly
removed comparison may be progress. Never require a future pass to miss it.

[revision]: https://github.com/lyren-lang/lyren/commit/bea80a2276
[obligations]: ../.x/spec/semantics.md#pass-obligations
[retention]: order.md#what-decides-whether-a-pass-stays
[rules]: ../.x/spec/optimization.md#1-rules-that-the-proposal-adds
[bounds]: ../graph/bounds.md#bounds-from-callers
[fixtures]: ../../tests/compiler/coda/graph/modules/
[fixture]: ../../tests/compiler/coda/graph/modules/ordered_arguments.coda
[checks]: ../../tests/compiler/coda/graph/rewrites.txt
[awfy-list]: ../../.x/bench/awfy/programs.tsv
[std-list]: ../../.x/bench/std/programs.txt
[awfy]: ../../.x/bench/awfy/README.md
[std]: ../../.x/bench/std/README.md
[paired]: ../../.x/bench/paired.md
[origins]: ../graph/origins.md
[pipeline]: ../graph/README.md#optimize-a-module
[expander]: ../graph/wanted.lyr
[setup]: ../../.x/setup.md
[tools]: ../README.md#try-it
[remarks-issue]: https://github.com/lyren-lang/lyren/issues/10370
[paired-issue]: https://github.com/lyren-lang/lyren/issues/10371
[order-issue]: https://github.com/lyren-lang/lyren/issues/10372
[hoist-issue]: https://github.com/lyren-lang/lyren/issues/10374
[barany]: https://doi.org/10.1145/3178372.3179521
[dead]: https://doi.org/10.1145/3503222.3507764
[alive]: https://doi.org/10.1145/3453483.3454030
[refine]: https://doi.org/10.1145/3656404
[equiv]: https://arxiv.org/abs/2504.04321
[alias]: https://doi.org/10.1145/3729254
[tsvc]: https://arxiv.org/abs/2502.11906
[marr]: https://kar.kent.ac.uk/63815/1/dls16-marr-et-al-cross-language-compiler-benchmarking-are-we-fast-yet.pdf
[topdown]: https://arxiv.org/abs/2608.09530
[remarks]: https://www.llvm.org/docs/Remarks.html
[decisions]: https://doi.org/10.1145/3617651.3622994
[prefix]: https://arxiv.org/html/2606.31238v2
[bias]: https://doi.org/10.1145/1508244.1508275
[layout]: https://doi.org/10.1145/2451116.2451141
[sampling]: https://kar.kent.ac.uk/33611/
[json-lines]: ../../.x/bench/json_lines.md
[succinct]: ../../.x/bench/succinct.md
[autograd]: ../../.x/bench/autograd.md
[compare]: https://github.com/lyren-lang/lyren/blob/9e3641e192/.x/bench/awfy/README.md#compare-two-revisions
[decision-report]: https://github.com/lyren-lang/lyren/blob/f1acb970ad/coda/graph/decisions.md
[means]: https://evaluate.inf.usi.ch/node/374.html
[spec-cpu]: https://spec.org/cpu2017/Docs/runrules.html
