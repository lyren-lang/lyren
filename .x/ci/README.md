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

## Renew the history

[fetch.lyr](fetch.lyr) saves the logs of these jobs from the last 50 completed runs, of
pull requests and of main, which takes about a minute. It needs a `gh` that is signed in:

```bash
lyr=$(cat .work/boot-path) logs=.work/ci
"$lyr" exec --dialect full --native .x/ci/fetch.lyr -- "$logs" 50
"$lyr" ci --learn "$logs"/*.log
```

Remove the logs before the next time, so none counts twice. Renew the file when steps or
suites were added or got much slower. An old one costs little: with 65 failures of 28
December 2026, a file from the first half of them found those of the second half within
half a second of one that was always fresh.

The first rows count the failures of 258 runs of that day, whose logs had no times yet. The
times come from the first runs that printed them.
