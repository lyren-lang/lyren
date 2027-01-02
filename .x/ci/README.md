# CI of this repository

The job `check` runs [`lyr ci`](../../lyren/ci/README.md), which takes the task `ci` of
[.config.lyr](../../.config.lyr), and the jobs `native` and `processors` run the
[native suites](../../tests/compiler/native/README.md#run-chosen-suites). Both start first
what is likely to fail, as [lyr.ci](../../lyr.ci) says. In a pull request the first
failure ends the job. A push to main and a run again with debug logging go to the end.

In a pull request, the jobs `native` and `processors` also leave out suites that
[passed on main](../../tests/compiler/native/README.md#take-passes-from-earlier-runs) with
the same inputs. Their log says `Reused` for each.

[program.lyr](program.lyr) builds and runs one of the programs that are steps of the task,
here the tests of the command line:

```bash
./x boot
"$(cat .work/boot-path)" exec --native .x/ci/program.lyr -- cli
```

[pages.lyr](pages.lyr) checks the examples in Markdown pages, and the step `page_examples`
runs it on the [pages of the library](../../lyren/std/src/README.md). Each block that
starts with ` ```lyren ` has to pass `lyr check` as a file of its own. Start a block that
only shows a part of a program with ` ```lyren part `.

```bash
"$(cat .work/boot-path)" exec --native .x/ci/pages.lyr -- 'lyren/std/src/*.md'
```

[derivatives.lyr](derivatives.lyr) is the step `derivatives`. It builds the filters of
[coda/grad](../../coda/grad/README.md) with the profile `native` and compares their
[tables](../../tests/compiler/coda/grad/README.md). No boot has these filters, so they go
beside a copy of `lyr` that ends with the step.

## Commit credits

Run `git fetch origin main` and `./x commit_credits` to check
`origin/main..HEAD`. Both `ci` and `ci_checks` run
[credits.lyr](credits.lyr). In the shallow pull request checkout it fetches
the history of the checked merge with a commit-only filter. It compares the
second parent against the first, so a later push to main cannot change the
range. Missing history fails the check.

The [authorship rule](../../.github/CONTRIBUTING.md#commit-and-merge-policy)
applies separately to each commit. Git reads its author and the
`Co-authored-by` trailers. Any matching name, email or GitHub login in a
`users.noreply.github.com` address counts as a repeated credit. Comparisons
ignore ASCII case and the numeric prefix before `+` in those addresses.
The error lists each affected commit. Keep the author and one trailer for
each other contributor. No GitHub account lookup is needed.

## Choose checks before pushing

In Bash at the root after `./x boot` on Linux x86-64 or Apple silicon,
list tasks with `./x`. Preview the shared checks with `./x precheck --dry-run`.
The [launcher](../tasks.lyr) runs the [precheck group](../../.config.lyr)
and each additional task with `--jobs 1`. It exits with the first failing
status. A bare `./x precheck` runs only the shared checks. Pick the affected
tasks explicitly, including those that read a changed format.

| Change | Example |
| --- | --- |
| Task runner | `./x precheck launcher` |
| Standard library package | `./x precheck std#time` for the time package |
| Command line and library transcripts | `./x precheck cli_tests library_tests` on Linux |

Numbered compiler suites have their own runner. On Linux, follow
[the native build](../../tests/compiler/native/README.md#build) and use
[`--only`](../../tests/compiler/native/README.md#run-chosen-suites) with one
lane. On a Mac, select the corresponding
[Darwin suite](../../tests/compiler/darwin/README.md#run-it) by name.
Record any coverage left to Actions, including Linux-only suites.

Start with the rows for the inputs you changed. For example, a change to
the x86-64 lowerer shared by Linux and Windows calls for
`"$BUILD/replay" "$LOWER0" "$DIR" --only "69 87 90 91" 1` in place of
the last command in the build example. Use a fresh `DIR` each time.

| Input | Native suites |
| --- | --- |
| Workspace tasks and build rules | 9 workspace, 32 builds and packages |
| Standard library programs that read input | 53 standard library |
| Record defaults in the checker or generator | 39 defaults |
| Recursion groups and evaluation | 43 recursion, 45 judgments, 47 execution |
| Dependent checker and renderer | 20 evidence, 35 binders, 37 reports, 46 levels |
| Proof search | 92 theorems, 96 library proofs |
| Coda graph and machine | 3 verifier, 51 runs, 52 passes, 55 allocation |
| Coda lowering from source | 75 frames and words, 93 host calls and limits |
| x86-64 Linux code and vectors | 69 programs, 87 vectors |
| x86-64 Windows code and vectors | 90 programs, 91 vectors |

Find other readers in [the suite list](../../tests/compiler/suites.lyr).
The [scheduler](../../tests/compiler/schedule.lyr) adds prerequisites.
The [input lists for reuse](../../tests/compiler/inputs.lyr) cover only
the suites whose results can carry over between runs.

When a change can affect executable sizes, rebuild on Linux x86-64 and
check the [size table](../coverage.md#ci-report-driver). A successful boot
can still leave a tool above its limit. From the root in Bash, run

```bash
./x boot --jobs 1 &&
driver=$(cat .work/boot-path) &&
awk '$1 > $2 { print; over = 1 } END { exit (!NR || over) }' \
  "${driver%/lyr}/workspace-tools.sizes.tsv"
```

Each printed row gives the size in bytes, the limit in bytes and the tool.
Reduce the generated code until it fits. The macOS boot omits this table.
On a Mac, measure the affected Linux x86-64 executables against the
[limits in KiB](../tool_sizes.lyr) and confirm the Linux boot in Actions.

## Keep a run short

The times below are mostly of machines with 32 processors. Since 31 December 2026 the
jobs run on hosted machines with four, where a run of all suites takes about ten minutes.
The aim of 60 seconds for a whole run ended with the larger machines. More lanes cannot
help here, since each processor is busy. What helps is work that does not run again:
suites that [passed on main](../../tests/compiler/native/README.md#take-passes-from-earlier-runs)
with the same inputs, and the stop at the first failure.

The longest jobs overlap on separate GitHub-hosted runners. Linux replay
uses `nproc` to size its worker pool. The groups below can run concurrently
even when they outnumber the available processors.

| Job | What runs at the same time |
| --- | --- |
| `bootstrap` | The groups of [workspace.lyr](../../lyren/build/tests/workspace.lyr), each in a checkout of its own, and in `documents` eight [shards](../../tests/compiler/document/README.md) |
| `native`, `processors` | The suites, and in the longest ones several [lanes](../../tests/compiler/coda/README.md#lanes) of rows |
| `check` | The tasks of `ci`, including two for the command line, and the [inline cache replay](../../lyren/build/tests/cache_inline.md) in its own directory |
| `components` | Browser installation beside the build, the watcher in its own checkout and the Wasm command and poll tests beside the site build |
| `report`, `coverage` | The [measurements](../../.github/workflows/resources.yml), only on main. Those of time have a machine for themselves |

The six groups of [the workspace tests](../../lyren/build/tests/workspace.lyr)
use the same tools with tracing enabled. Run `fixtures WORK prepare` once
on the fresh checkout. Copy the whole directory with `cp -a` so the names
`check` and `lyr-check` still share a file inside each copy. Wait for every
copy to finish before starting any group with `fixtures WORK GROUP --prepared`.
A group can then replace a tool or its identity without changing another
group's inputs. Keep the six checkouts separate too. Without `--prepared`
a group builds its own tools as before. No files carry over from a previous job.

On 29 December the median of 14 runs was 43 to 44 seconds for `programs`
and `commands`, and 33 for `boots` and `documents`. So `boots` also took the
[build scenarios](../../lyren/.x/tests/build/README.md) in their own clean roots,
and `documents` took the [Mac units](../../lyren/build/tests/darwin_units.lyr)
after both halves of the document suite finish. Keep the formatter in
`programs` after the checkout configuration is warm. Otherwise the trace of
the first configuration check adds a line to the expected empty standard error.

With the [shared cache tests](../../lyren/build/tests/shared.lyr) in `commands`,
that group finished last in six successful runs after the cache landed. Its
median was 43.5 seconds and that of `documents` was 36.5. The cache tests moved to
`documents` after both children finish. The ungrouped driver also runs
them after the documents.

In the next sample of 14 successful runs through
[52465643812](https://github.com/lyren-lang/lyren/actions/runs/52465643812),
`commands` still finished last each time. Its median was 41 seconds, against
37 for `boots` and 39 for each other group. Moving the whole
[fuzz suite](../../tests/compiler/fuzz/runner.lyr) to `boots` overshot the gap.
In the [trial](https://github.com/lyren-lang/lyren/actions/runs/52468887757/job/162315508028)
those groups took 27 and 48 seconds respectively. Instead, start fuzz at
the beginning of the command tests and check its result at the end. It
uses its own copy of the tools because other suites replace the runner
and test what happens when a tool changes.

After that change, eight successful pull requests through
[52501170505](https://github.com/lyren-lang/lyren/actions/runs/52501170505)
had median times of 41 seconds for `programs`, 40 for `documents` and 27 for
`commands`. Moving the [Coda package builds](../../lyren/build/tests/coda.lyr)
and the Mac units to `commands` took [49 seconds for that group and 24 for
`programs`](https://github.com/lyren-lang/lyren/actions/runs/52510717987/job/162455516528).
Keep the package builds in `programs`. Run the smaller
[division suite](../../lyren/build/tests/division.lyr) and the Mac units
in `commands` after the fuzz runner exits. Each has its own work directory.
Without a group the driver runs both once, after the document and shared
cache tests.

After #6382, `documents` finished last in eight successful runs through
[52560389841](https://github.com/lyren-lang/lyren/actions/runs/52560389841).
Its two children had to finish before the handoff and shared cache checks.
Now the `reuse` group runs those checks together in its own checkout.
The [first run](https://github.com/lyren-lang/lyren/actions/runs/52563827657/job/162637744331)
finished `documents` at 38 seconds and `reuse` at 28. Check the log for
both `Build handoff passed` and `Shared cache passed` exactly once. Running
all groups in one checkout still waits for both document children.

In ten successful bootstrap jobs on main from
[52576089002](https://github.com/lyren-lang/lyren/actions/runs/52576089002)
through [52577551524](https://github.com/lyren-lang/lyren/actions/runs/52577551524),
`programs` finished last every time. Its median was 46.5 seconds, followed by
`coda` at 45. The medians for `reuse` and `commands` were 29 and 35 seconds.
The [large workspace](../../tests/compiler/workspace/large.lyr) now runs
after the shared cache suite in `reuse`. The [worker comparisons](../../tests/compiler/workers/lifted.lyr)
run first in `commands`, before any test changes the tools. A run without
a group keeps the original order. The [search of all orders of workers](../../tests/compiler/schedules/README.md)
takes about 15 seconds. It runs first in `reuse`, the shortest group of that sample.

Check for `1000-member workspace passed.`, `21 broken runtimes were found.` and
`the workers of programs kept their rules with Coda` once each in those
groups on Linux. Compare the largest of the six group times in each log.
The times include the common preparation step, so do not add them.

On four processors all six groups compute without a pause, so moving work between them
saves nothing there. In [one run](https://github.com/lyren-lang/lyren/actions/runs/52995330347)
`boots` took 151 seconds for a cold `lyr run check` and 67 for five warm ones, beside the
other groups. The job `check` runs the same tasks. So `boots` now runs four of them, cold
and warm, which tell what a clean checkout prints and what a second run reuses.

In `check`, the [Coda suite](../../lyren/build/tests/README.md) hands off
two modules per filter to the Linux target workers. Each of the twelve
checks writes a separate result. A missing or empty result fails the run.
To compare timings, use the `Passed  coda_tools` line, the duration of
`check` and the last job to finish.

The `check` job runs the full `ci` task without a shared B0 directory.
It waits for both the task and the inline replay. If both fail, the job
returns the exit status of the task.

The [paired trial](https://github.com/lyren-lang/lyren/blob/768a7b5a6938c174f22bae2a4236835b1c94527bd711fac2dce08f761fdbe087/.github/workflows/ci-paired.yml)
used one 32-vCPU Linux runner per job. Each ran four fresh copies of
`c42c23268f`. The old runs took the two drivers and workflow from its
first parent, `267f37c775`. Times in seconds exclude checkout and setup.

| Work | Old | New | New | Old |
| --- | ---: | ---: | ---: | ---: |
| [check including boot](https://github.com/lyren-lang/lyren/actions/runs/52565771869/job/162644495094) | 39.962 | 35.280 | 36.030 | 40.726 |
| Of which `coda_tools` | 35.074 | 30.300 | 31.024 | 35.646 |
| [bootstrap](https://github.com/lyren-lang/lyren/actions/runs/52565771869/job/162644495824) | 54.177 | 43.362 | 43.752 | 55.247 |

All four checks read the same private cache seeded on the runner. Each
had 128 B0 hits, 16 module hits and 11 report misses. Paths and SHA-256
digests matched for all 140 B0 images and libraries. Each bootstrap ran
the handoff, shared cache and lease checks once. The jobs overlap in CI,
so their time savings do not add up.

In `processors`, check the `Reused` lines as well as the time. Each suite
now [hashes the same files it can read](../../tests/compiler/native/README.md#take-passes-from-earlier-runs)
for its target. In the [draft trial](https://github.com/lyren-lang/lyren/actions/runs/52569331369/job/162657134246)
the first replay ran all seven suites. The [trial step](https://github.com/lyren-lang/lyren/blob/3e3ef34109d20bad97e5852d2f2c1ddd0fcf3e2195b7db35b7a8c08781b10bcb/.github/workflows/check.yml#L285-L311)
then appended a comment to an AArch64 source and added a fixture used only
by machine tests. On the same 32-vCPU runner it timed three more replays
with the edited inputs, each in a fresh directory.

| Pass file at start | Reused | Seconds |
| --- | --- | ---: |
| From before the edit | 76, 77, 78, 79, 81 | 25.244 |
| Updated after that replay | All seven | 4.694 |
| Empty | None | 68.546 |

Each time includes suite 0 and input preparation. Checkout, installation
and building the runner are outside the timer. This is one sample per case.
Changes to a common input can still run all seven suites.

In ten successful pull requests through
[52510441848](https://github.com/lyren-lang/lyren/actions/runs/52510441848),
the median time for `components` was 48.5 seconds, including 14 for the
[site build](../../site/build.sh) and 8 for the
[poll tests](../../tests/compiler/wasm/poll/). The site builds its tools
in a private directory. Poll uses the boot and runs one file at a time.
Wait for both results before testing the site.

## Check the Wasm poll hosts

The [host checks](../../lyren/build/web/promises.md#test-browser-io) use
Node.js 24 and Corepack. The job installs test tools in the runner's temporary
directory. The compiler, generated modules and releases do not depend on them.

The poll maintainers update the [manifest](../../tests/compiler/wasm/poll/package.json)
and [lockfile](../../tests/compiler/wasm/poll/pnpm-lock.yaml) together. From npm,
pnpm 12.23.0 (MIT) installs Microsoft's TypeScript 7.1.2 to check the declarations
and Playwright 1.65.2 to drive the browsers. Both are Apache-2.0. TypeScript
selects a platform-specific `@typescript/typescript-*` binary at 7.1.2.
Playwright depends on `playwright-core` 1.65.2. Its browser revisions
select the Chromium headless shell, Firefox, WebKit and FFmpeg from
Playwright's downloads. Ubuntu supplies the system libraries.

On an update, check both the positive and negative type examples and all three
engines. To replace these tools, change the three poll setup, type and browser
steps in [checks](../../.github/workflows/check.yml), the manifest, lockfile
and local recipe together. The Node tests can run independently.

## Renew the history

[fetch.lyr](fetch.lyr) saves the logs of these jobs from the last 50 completed runs, of
pull requests and of main, which takes about a minute. It needs a `gh` that is signed in:

```bash
lyr=$(cat .work/boot-path) logs=$(mktemp -d .work/ci.XXXXXXXX)
"$lyr" exec --native .x/ci/fetch.lyr -- "$logs" 50
"$lyr" ci --learn "$logs"/*.log
```

Some versions of `gh api` refuse terminal escape sequences even in redirected
output. The fetcher checks `gh api --help` once and uses `--allow-escape-sequences`
only for log downloads to files when the option is available. Keep the raw logs
out of the terminal. On failure, retry with the same directory. A job keeps its
`.part` suffix until the download succeeds, so `*.log` skips incomplete files.
A retry skips complete logs.

Start a new directory for the next renewal so no log counts twice. Renew the
file when steps or suites were added or got much slower. An old one costs little: with 65 failures of 28
December 2026, a file from the first half of them found those of the second half within
half a second of one that was always fresh.

The first rows count the failures of 258 runs of that day, whose logs had no times yet. The
times come from the first runs that printed them.

After the new lanes in suites 41, 52, 82, 83 and 89, the second renewal on
29 December 2026 took the 50 completed runs through
[52451399318](https://github.com/lyren-lang/lyren/actions/runs/52451399318).
Their 150 jobs gave 7,409 observations in order of job ID. All came after the
[previous renewal](https://github.com/lyren-lang/lyren/actions/runs/52431613032).
Use a fresh log directory and leave out those runs when renewing again.

After the changes to the Coda and library suites, the next renewal on
29 December 2026 used 50 completed runs from
[52503595907](https://github.com/lyren-lang/lyren/actions/runs/52503595907)
through [52506292035](https://github.com/lyren-lang/lyren/actions/runs/52506292035).
The 147 jobs that passed or failed gave 7,514 observations in job ID order.
The new rows for `std#gzip`, `std#pack` and `std#write` are steps of the
[workspace](../../.config.lyr). Leave out these runs next time too.

A later sample of 50 runs through
[52568595519](https://github.com/lyren-lang/lyren/actions/runs/52568595519)
gave 5,837 observations from 142 jobs. After adding `room` and suites 92
and 93, the renewal on 30 December used 50 completed runs from
[52747260265](https://github.com/lyren-lang/lyren/actions/runs/52747260265)
through [52750179125](https://github.com/lyren-lang/lyren/actions/runs/52750179125).
The 147 jobs gave 7,058 observations in job ID order. Leave these runs
out of the next renewal.

### Check the fetcher

Use a private directory on `PATH` with a test double for `gh`. Return one run
and two job IDs for the two listings. Run the fetch command above with a count
of 1. Neither listing should get the extra option.

Try both spellings in the help text. One lists `--allow-escape-sequences`
alone. The other lists `--allow-escape-sequences[=true|false]`, as `gh`
2.107.0 does. Pass just the flag name in both cases.

| Response from the double | Expected result |
| --- | --- |
| Help lists either spelling | Both log requests have the option. A colour escape in the reply reaches the file unchanged and stdout stays empty. |
| Help lists only a longer name, or fails | Neither request has the option. |
| One job writes a timing and exits 1 | The fetcher fails. Only the other job contributes to `--learn` with the glob above. |
| Both jobs succeed on retry | Only the incomplete job is requested. Its log replaces the partial file. |
