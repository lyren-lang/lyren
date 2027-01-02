# Run a task in CI

`lyr ci` runs the steps of the [task](../build/README.md#native-workspace-driver) `ci` as
`lyr task ci` does, but in an order that shows a failure early:

```text
$ lyr ci
     Run  unit
     Run  pages
  Failed  unit in 304 ms
expected 4, actual 5
 Stopped  pages
 Skipped  lint, layout
lyr: Failed: unit.
```

The idea and the way to weigh the runs come from
[polyproctor](https://github.com/mizchi/polyproctor).

| Command | Effect |
| --- | --- |
| `lyr ci` | The first failure ends the steps that run, with all that they have started, and the command |
| `lyr ci NAME` | Another task than `ci`, with the same options |
| `lyr ci --all` | Every step runs, but for those that wait for a failed one |
| `lyr ci --jobs N` | N steps at a time, from 1 to 64. The default is the number of processors |
| `lyr ci --frozen` | `lyr.lock` has to be there and current |
| `lyr ci --learn LOG...` | Renew `lyr.ci` from the logs of CI or of a run here |

`--all` comes first, then `--jobs` and `--frozen`. `.config.lyr` names what CI runs:

```lyren
let ci := task (name := "ci", after := [unit, pages, lint, layout])
```

## What differs from lyr task

- **Order.** Steps start and end in any order that their tasks allow. The report has them
  as they end, each whole, with both of its streams in one.
- **Programs.** A `run` step runs beside others. It waits for the tasks that its `after`
  names and for nothing else, and no step waits for it without naming it. So a program
  that reads a product has to name the task that builds it. Under `lyr task` it stands
  alone and behind everything before it.
- **Checks.** Lint, build and test steps [wait for each
  other](../build/README.md#native-workspace-driver) as under `lyr task`.

A log goes to standard output, and the last line with the names of the failed steps to
standard error. Under `--ai` each `Run`, `Passed` and so on is a line of JSON, such as
`{"task":"unit","passed":false,"ms":304}`.

Each [child process](../cli/lanes.lyr) inherits the workspace plan and the
memory already used by the [driver](../cli/memory.lyr). To reproduce a
step that fails without output, start with a fresh checkout on Linux, run
`./x boot` and then `"$(cat .work/boot-path)" ci --all --jobs 4`. Running
the suite alone or reusing a built product can hide a memory limit.

## The history

The file `lyr.ci` stands beside `.config.lyr` and belongs into the repository. A line has
the name of a task, the milliseconds that it takes and how many of a million runs it
fails, with tabs between them. A task without a line counts as one that takes five seconds
and fails once in a hundred runs. Without the file all do, and `lyr ci` works as well.

The scheduler and learner validate the whole file before using any row.
Both numeric fields require at least one decimal digit and a value below
10,000,000. A final row may end without a line feed. If a field is empty
or too large, both commands name the first invalid line and leave the file
unchanged.

The scheduler indexes the names in the plan once
to find prerequisites and reads the history once to fill in their estimates.
For fewer than four steps it looks up each estimate directly instead.
For repeated names the first row supplies the initial numbers. Keep names in
strictly increasing byte order for faster learning. The learner reads those
rows once and puts them in a balanced tree. Measurements update the numbers
in place. A new task copies only the search path. An out-of-order name or
a duplicate makes the learner look up initial numbers from the start for
the remaining rows. An update still stops at the first equal or greater
name. Rows hidden behind a greater or equal name keep their positions.

The [filter](ci.lyr) gives each step two numbers, and a lane takes the step with
the largest one that can start:

- **Every second lane, from the first on,** takes the step that is the most likely to
  fail by the second that it runs. A step that others wait for counts as much as the best
  of these.
- **The other lanes** take the step that holds up the end for the longest time. That is
  its own time and that of the steps that wait for it in a row.

So one lane looks for failures and the next one keeps a run without any short.

## Learn from logs

Save the logs of a few jobs, for example with `gh run view --log --job ID`, and pass all
of them at once:

```bash
lyr ci --learn logs/*.log
```

It takes only the lines `  Passed  NAME in N ms` and `  Failed  NAME in N ms`, also with
the time that GitHub puts in front of them, and in front of that the job and the step
that `gh` adds. Any program can write such lines for parts of its own. Each one moves
the row of its name:

- **Time.** A pass moves it a quarter of the way to the new one. What fails ends early,
  so its time says nothing.
- **Failures.** Each line moves the rate a 32nd of the way, to a million for a failure and
  to a thousand for a pass, since no task is sure to pass. The last 32 runs count about as
  much as all before them.
- **Nothing.** A step that was stopped or skipped keeps its row.

A second lesson from the same log counts again, so remove a log that you have used. Rows
of tasks that are gone do no harm. The command writes the comments of the file itself.

A log is a text that a pull request can write. Only names and numbers come from it, and
they change what runs first, never what runs. Look at the diff all the same.

## Files

| File | Role |
| --- | --- |
| [history.lyr](history.lyr) | The format of `lyr.ci` and the chance. The runner of the [native suites](../../tests/compiler/native/README.md#what-runs-first) shares it |
| [logs/logs.lyr](logs/logs.lyr) | Full reader for log lines and updates to the time and failure rate |
| [ci.lyr](ci.lyr) | The filter `ci` of the driver: the order of a plan and the lessons of a log |
| [../cli/ci.lyr](../cli/ci.lyr) | The lanes, the report and the end of a run |
| [../build/tests/ci.lyr](../build/tests/ci.lyr) | The tests, part of the [CLI driver](../../.x/cli_tests.lyr) |
