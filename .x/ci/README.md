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
"$(cat .work/boot-path)" exec --dialect full --native .x/ci/program.lyr -- cli
```

## Keep a run short

All jobs run at the same time, so the slowest one decides how long a run takes. The aim is
a minute. Each job has a machine with 32 processors, and a step that does one thing after
the other leaves 31 of them idle. So the long ones do several things at a time:

| Job | What runs at the same time |
| --- | --- |
| `bootstrap` | The groups of [workspace.lyr](../../lyren/build/tests/workspace.lyr), each in a checkout of its own, and in `documents` eight [shards](../../tests/compiler/document/README.md) |
| `native`, `processors` | The suites, and in the longest ones several [lanes](../../tests/compiler/coda/README.md#lanes) of rows |
| `check` | The tasks of `ci`, including two for the command line, and the [inline cache replay](../../lyren/build/tests/cache_inline.md) in its own directory |
| `components` | Browser installation beside the build, the watcher in its own checkout and the Wasm command and poll tests beside the site build |
| `report`, `coverage` | The [measurements](../../.github/workflows/resources.yml), only on main. Those of time have a machine for themselves |

The five groups of [the workspace tests](../../lyren/build/tests/workspace.lyr)
use the same tools with tracing enabled. Run `fixtures WORK prepare` once
on the fresh checkout. Copy the whole directory with `cp -a` so the names
`check` and `lyr-check` still share a file inside each copy. Wait for every
copy to finish before starting any group with `fixtures WORK GROUP --prepared`.
A group can then replace a tool or its identity without changing another
group's inputs. Keep the five checkouts separate too. Without `--prepared`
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
[52465643812](https://github.com/ubugeeei-prod/lyren/actions/runs/52465643812),
`commands` still finished last each time. Its median was 41 seconds, against
37 for `boots` and 39 for each other group. Moving the whole
[fuzz suite](../../tests/compiler/fuzz/runner.lyr) to `boots` overshot the gap.
In the [trial](https://github.com/ubugeeei-prod/lyren/actions/runs/52468887757/job/162315508028)
those groups took 27 and 48 seconds respectively. Instead, start fuzz at
the beginning of the command tests and check its result at the end. It
uses its own copy of the tools because other suites replace the runner
and test what happens when a tool changes.

After that change, eight successful pull requests through
[52501170505](https://github.com/ubugeeei-prod/lyren/actions/runs/52501170505)
had median times of 41 seconds for `programs`, 40 for `documents` and 27 for
`commands`. Moving the [Coda package builds](../../lyren/build/tests/coda.lyr)
and the Mac units to `commands` took [49 seconds for that group and 24 for
`programs`](https://github.com/ubugeeei-prod/lyren/actions/runs/52510717987/job/162455516528).
Keep the package builds in `programs`. Run the smaller
[division suite](../../lyren/build/tests/division.lyr) and the Mac units
in `commands` after the fuzz runner exits. Each has its own work directory.
Without a group the driver runs both once, after the document and shared
cache tests.

In ten successful pull requests through
[52510441848](https://github.com/ubugeeei-prod/lyren/actions/runs/52510441848),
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
pnpm 12.23.0 (MIT) installs Microsoft's TypeScript 6.0.3 to check the declarations
and Playwright 1.65.2 to drive the browsers. Both are Apache-2.0. The sole
transitive package is `playwright-core` 1.65.2, also Apache-2.0. Its browser
revisions select the Chromium headless shell, Firefox, WebKit and FFmpeg from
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
"$lyr" exec --dialect full --native .x/ci/fetch.lyr -- "$logs" 50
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
[52451399318](https://github.com/ubugeeei-prod/lyren/actions/runs/52451399318).
Their 150 jobs gave 7,409 observations in order of job ID. All came after the
[previous renewal](https://github.com/ubugeeei-prod/lyren/actions/runs/52431613032).
Use a fresh log directory and leave out those runs when renewing again.

After the changes to the Coda and library suites, the next renewal on
29 December 2026 used 50 completed runs from
[52503595907](https://github.com/ubugeeei-prod/lyren/actions/runs/52503595907)
through [52506292035](https://github.com/ubugeeei-prod/lyren/actions/runs/52506292035).
The 147 jobs that passed or failed gave 7,514 observations in job ID order.
The new rows for `std#gzip`, `std#pack` and `std#write` are steps of the
[workspace](../../.config.lyr). Leave out these runs next time too.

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
