# Native workspace regression driver

The Linux [fixture builder](../../../.x/workspace.lyr) uses the same compiler,
binder and linker as the [report driver](../../../.x/checks.md).
It replaces [quiet.lyr](../native/quiet.lyr) with [trace.lyr](trace.lyr)
to observe actual planner, interface and lint calls. Both builds use
[workspace_host.lyr](../native/workspace_host.lyr) for tool lookup and cache
keys. Linux executes generated programs from anonymous files using procfs.
On Darwin the [builder](../../../.x/darwin_pack.lyr) links Mach-O objects
with the system linker.

## What the fixture checks

* [diagnostics.lyr](diagnostics.lyr) checks source spans, escaped paths,
  one JSON object per diagnostic, malformed input, usage and dependent checks.
* [workspace.lyr](workspace.lyr) checks binary stdin and stdout,
  frozen builds and reuse.
* [cache.lyr](cache.lyr) checks ordered tool calls, damaged artifacts,
  changed sources and names, lint cache and library inspection.
* [contracts.lyr](contracts.lyr) checks entry ownership, private names,
  version pins and package graph isolation. It checks the closing header
  when another file imports the root and the suite suffix when it stays
  open. A unit of 160 files repeats an import near the end of the list
  to catch a second search for the root within the filter's step budget.
* [records.lyr](records.lyr) checks the [record store](../native/README.md#records) with
  room for small ones: joins, cuts and comparisons of records in memory and in the file.
* [filter_io.lyr](filter_io.lyr) checks copy boundaries, EOF, exit
  status, partial output before a trap and the report of exhausted fuel.

Three programs of the workspace fixture test tools of the package alone. The
[binder's](../../../tests/compiler/binder/input.lyr) checks what the input filter
leaves for C0 and the binder, and
[library.lyr](../../../tests/compiler/binder/library.lyr) what the binder keeps of a
[library](../native/README.md#a-library-in-front-of-a-unit). The
[lowerers'](../../../tests/compiler/lowering/replay.lyr) runs images that no compiler
writes, as filters and as processes.

The workspace fixture stages [coda.lyr](coda.lyr) as its own program.
It builds the tools of Coda with the packaged `lyr` and runs each of them on
an example.

The workspace fixture runs [projects.lyr](projects.lyr) as its own
program. It creates the three templates with `lyr new` and `lyr init`, runs
their check task and answers the `lyr new` prompts on stdin. The program of the minimal
template must print the same in the evaluator as natively. The other suites here make
their S0 projects with the template `s0`. Each
rejected request, including a closed stdin, an empty or overlong answer
and an unknown template, must create nothing. Like the request checks
below it observes only exit status, streams and files, so it also runs
against the Darwin package.

[typed.lyr](typed.lyr) runs as its own program too. It gives the package
fixture the root [typed/root.lyr](typed/root.lyr), whose tasks cover every
action. `lyr` must list, explain, dry-run and plan them as
[typed/transcript.txt](typed/transcript.txt) says, a warm
build must reuse the root's rows, and every rejected root must
stop before `.work` exists. With [typed/members.lyr](typed/members.lyr)
the members own tasks: `app#check` waits for `app#build`, `lyr run -r
build` plans both members' builds in member order, and an invalid last
step stops the plan before the first build. The root's `ci` waits for
`lint`, `app#check` and `shared#build`, and a wait for a value that no
list or two members hold is refused. With
[typed/components.lyr](typed/components.lyr) a `wasip2` profile builds a
component through `adapt_wasip2` and `component_wit` tasks that run
stand-in Lyren programs with `lyr exec`. Its `scalar` profile forbids
simd and threads, and its `validate_wasm` task runs `test`, which passes
only on the features of that profile's row. An unknown, repeated or
conflicting proposal stops the root before `.work` exists. `lyr toolchain`
shows and verifies the root's tool pins, tasks run the pinned tools, and a
missing pin stops a build before `.work` exists.

The workspace fixture also runs [requests.lyr](requests.lyr) and
[rules.lyr](rules.lyr) as one program. It rejects product edges into `.x`,
including symlink aliases and members, dependency cycles and symlinked output
directories before any product action. It checks that adding invalid
development configurations leaves a warm build untouched, that a build
requested from inside nested `.x` directories ignores them, that `lyr test
.x` reports them, and that an edited configuration which keeps the plan
replans without rerunning the action. rules.lyr covers lint tasks that run a
rule of the repository, also in a checkout that it makes with `git init`. A lint
task, a build and a task must also name a missing source and its target in the same
words. The program observes exit status, diagnostics and files on disk rather than
the trace, so it also runs against the Darwin package.

[nested.lyr](nested.lyr) runs as its own program on the workspace in
[nested](nested/.config.lyr), whose package `kit` lists a package that lists
another one. It checks the labels and the build order of nested packages,
the reach of `{super}` below the outermost package and the errors for a
missing, repeated or misplaced child.

[modules.lyr](modules.lyr) runs as its own program on the workspace in
[modules](modules/.config.lyr), where every file imports by name what it uses
of another one. Two libraries and the program each have a function `step`,
and a library names an input like a function of the program. The program,
the library and the suite must work. A program is built with each variant of a
module, and one that has both must stop with `E59`. A program is also built with
each variant of the directory [system](modules/app/system/), and one that mixes
them must stop with `E66`. The same holds for [host](modules/app/host/), whose variants
are packages. The image of the program must
stay the same if its `deps` have another order. Then each edit that leaves an
import or a scope without its module or name must stop the build with `E26` at
that place. Two functions written in blocks can each have a step of one name,
and a step can have the name of an imported function. A step that binds one name
twice must stop the build with `E17` at the second one. Both programs share
[copies.lyr](copies.lyr).

[single.lyr](single.lyr) runs as its own program on the same workspace, before
anything is built there. It gives `lyr check`, `lyr types`, `lyr exec`
and `lyr test` one file and a lint task one rule. Their imports must lead to
the other files, and an error must stand at its place in the file that it is
about. One of the imported files is larger than the plain C0 reads. The files of
a [`.x` directory](modules/tools/.x/) import from each other, and no other file
can import from them.

[dialects.lyr](dialects.lyr) runs `lyr exec`, `check` and `fmt` on the workspace in
[dialects](dialects/.config.lyr). A package in the full dialect has one with S0 in it,
a directory with a configuration belongs to no plan, and some files have none beside
them. Files in the full dialect find what they import in their package, beside them and
in the library, and never a file in S0. An import counts at each place that its line can
have in the eight bytes that the driver reads at once. `env.package` leads to the package of the file that says it. `lyr build` and
`lyr test` make a program of a target there and keep it until one of its files changes,
and `lyr test` runs a suite of each dialect in one command. The same files are read again after the root names a dialect, with
`--dialect`, with a mistake in a configuration and outside of every workspace. There it
also checks a unit at the [limit of its bytes](../next.md#modules-and-files), with and
without mistakes, and one byte past it, and a program of 120 modules.
It also tests the [mixed](mixed/.config.lyr) workspace, where an S0 binary, library and
suite depend on `dialect := full` libraries lowered through `next_module`, checking
execution, standalone `.b0lib` output, cache reuse and invalidation on source and
`next_module` changes, border checks, visibility and `N30`/`N38` refusal diagnostics.

[layouts.lyr](layouts.lyr) runs `lyr fmt --check` and `--write` without a file. It makes
a workspace with a package in S0, a directory and a file in `verbatim`, a file that Git
ignores, one that it does not know yet and a link that leads outside. It checks which
files are named and changed from the root and from below it, that a changed file is
looked at again, and that another dialect or another `verbatim` starts anew. A second
workspace names labels in `embedded`. [given.txt](layouts/given.txt) has a text for each
reason to keep its bytes, and [one.txt](layouts/one.txt) and [two.txt](layouts/two.txt)
are its layouts where all labels and where two of them are named.

[join.lyr](join.lyr) joins [one file](join/comments.in) with
[join.sh](../../../.x/join.sh). Each line that holds only a comment must come out
empty, so that the others keep their numbers. A multiline string must keep its
lines, also one that starts with `//`.

[darwin_units.lyr](darwin_units.lyr) compiles on Linux what a boot on Apple
silicon binds, because few pull requests run on a
[Mac](../../../.github/CONTRIBUTING.md#a-mac-in-ci). It has no list of units of its own.
The [boot](../../../.x/boot.sh) joins its first tools for it with
`--mac-units DIR`, and the [list of the packer](../../../.x/darwin_units.lyr) has the others,
so each unit has the text that the boot gives it. It also compiles
[two suites](../../../tests/compiler/darwin/README.md#sources-through-coda) that a Mac
runs once a week. A list that names a missing
file stops the join. C0 refuses a name that a unit misses or declares twice, and
a line that asks for memory behind another one.

[coda_tools.lyr](coda_tools.lyr) sends the filters of that list through
[Coda](../../../coda/README.md), lowering each one to `aarch64_macos` and on Linux
to `aarch64_linux`, `loongarch64_linux`, `ppc64le_linux`, `riscv64_linux`,
`s390x_linux` and `x64_linux` as well. On Linux every lowerer also takes the module as
[lift](../../../coda/lift/README.md#wire-v2) writes it, in front of the passes.
CI starts it after `./x build`. If Coda refuses a filter, it stops with the name
and the reason. Put that line into
[refused.txt](coda_tools/refused.txt) if the filter is right and only too large, and the
reason here. A line there that Coda no longer needs stops the test too. A run ends with
the lines that it left out.

`check_one_run` gives each module to the lowerer of the boot with a
[wide turn](../../../coda/machine/README.md#a-wide-turn), which has to write the same program
in one run.

The list is empty again. A [split move](../../../coda/graph/tails.md#repeated-literals)
in `next_generate` used to fill the graph within six bytes of its limit. Reading the
answer needed twelve more bytes. Now the next request can drop the functions that
nobody calls and both lowerers take the result.

The tools here come from `filter`, so they have no
budget for a [wide request](../../../coda/graph/groups.md#a-wide-request), and a module that
is too large for one pass goes
[without it](../native_darwin.md#a-pass-that-is-too-much), and a line of the output says
so. `check_left_out` tries this with a module of the
[writer of limits](../../../tests/compiler/coda/graph/limits.lyr). Before a list
exists, `check_first_pass` compares `r73` with `R6000`, which has the same reachable
code and 6,000 repeated literals. Only for the latter the first pass has to [go on in
another request](../../../coda/graph/groups.md#a-pass-in-several-requests), and so it has
to for the calls of `r74`. The module `r160` exceeds the budget before any pass and stops.
`check_floats` runs the reference rows of
[floats](../../../coda/graph/floats.md) as programs of this machine, since no filter has
floats. `check_references` does the same for [references](../../../coda/graph/references.md)
with [one module](../../../tests/compiler/coda/graph/modules/called.coda). On a Mac
`check_atomics` runs [another one](../../../tests/compiler/coda/graph/modules/together.coda),
whose two processes change the same words with
[atomic forms](../../../coda/graph/atomics.md#on-a-processor). `check_crews` asks the optimizer
of the boot for the passes of two of its modules with one, two and four
[processes](../../../coda/graph/crew.md), and the answers have to be the same. Without files
for its pipes the optimizer has to give up.

Then [coda_native.lyr](coda_native.lyr) compares each program of Coda with one that
is made without it: on a Mac by the binder and the process linker, and on Linux by
`filter`. The output, the lines for the user and the status have to be the same.
First the filters take the inputs of [runs.txt](coda_tools/runs.txt), and on Linux
Coda's interpreter does as well. Then three filters work on the
units of all filters. After that [draw.lyr](coda_tools/draw.lyr) writes units of S0, each
from a seed. A unit has 24 programs, and each of them runs with seven inputs. They divide by
zero, leave a region, call themselves until the stack is full or spend the whole
budget. A difference names the unit, the program and the input. CI takes the seeds
1 to 6 on Linux and [on a Mac](../../../.github/CONTRIBUTING.md#a-mac-in-ci). Give
others at the end. Linux needs no SDK and no linker, so there they stand behind the
number of jobs. On a Mac `check_links` also compiles some
[functions of C](../../../tests/compiler/coda/linux/README.md#functions-of-c), links them
with programs of Coda and runs these. `check_exports` links a
[caller in C](../../../tests/compiler/coda/linked/caller.c) with exports of Coda and looks
whether it gets its registers back. To run all of it:

```sh
work=$(dirname "$(cat .work/boot-path)") sdk=$(xcrun --sdk macosx --show-sdk-path)
api="lyren/build/native/records.lyr .x/native_host.lyr"
steps=$(echo .x/{build_steps,workspace,darwin_sources,darwin_units,coda_tools}.lyr)
bash .x/join.sh $api $steps lyren/build/tests/coda_{tools,native}.lyr |
  "$work/bind" | "$work/link" > "$work/coda.o"
ld -arch arm64 -platform_version macos 13.0 13.0 -syslibroot "$sdk" -lSystem \
  -o "$work/coda-tools" "$work/coda.o"
"$work/coda-tools" "$work/workspace-tools" "$(mktemp -d)" 6 "$sdk" /usr/bin/ld 100 140
```

The workspace fixture also boots a copy of the tree with a broken binder and then
without it. Both times the boot must
[name its step](../../bootstrap/b0/native/README.md#when-a-boot-stops) and the
reason, and leave no install behind.

[limits.lyr](limits.lyr) runs as its own program on the workspace in
[limits](limits/.config.lyr), for which it writes four large parts. A library, a
program and a suite above the limits of the plain C0 must build and run, the
program for each backend. An image that is too long to run must still build as
B0. Past each other [limit of a target](../README.md#limits-of-a-target) all
three must stop with its own message.

[budget.lyr](budget.lyr) runs as its own program on copies of the package
fixture with a small [cache](../README.md#budget-of-the-cache). The CLI accepts
nine digits with leading zeros and the last whole MiB and GiB that fit into
a word of KiB. It refuses ten digits, wrong suffixes and the first larger
counts with the same diagnostic and leaves no files. The filter that
chooses what goes must give the [answers](budget/answers.txt) to one request with
several budgets. Then a build with products of an earlier name evicts the one that
was not used for the longest time, a warm build evicts nothing, and the build after
an eviction leaves the files of a cold one. A running task keeps all of them.
Through a link to the `.work` of another workspace nothing goes.

[writes.lyr](writes.lyr) builds copies of the same fixture four times: from nothing,
again without a change, behind a new comment and behind a changed body. It does so
with room for everything and with a budget of 0. It fixes which files each build may
write. With room, a build without a change writes none, and an edit writes the
product and its key. It prints the bytes of these files, how many of them were the same before, what
the build let go again and the time. A new comment writes the product again with the
same bytes.

Its [second table](../../../.x/bench/workspace.md#rebuilds-after-library-edits)
tracks three consumers of the [same libraries](packages/shared/). It checks
which calls reach an edited body, the bytes the programs write, and whether
the key and image stay intact after a rejected edit. The [mixed](mixed/)
workspace also exercises an S0 library between a program or suite and two
full-dialect modules.

[installs.lyr](installs.lyr) runs the program that
[removes old installs](../../bootstrap/b0/native/README.md#old-installs) after a
boot. It makes installs of a few files for each rule and one with the whole
package. That one must stay while its driver runs a program, while its language
server runs and while an editor names it, and then it must go.

[display.lyr](display.lyr) builds the [display](../../../.x/display) of `./x` with
[replay.lyr](display/replay.lyr) in place of its main file. That one hands it the lines
of a log and prints what it would draw. [frames.txt](display/frames.txt) holds the
frames, with `^` for ESC and `<` for a carriage return. Then it runs the actual
launcher with a stand-in driver and no task runner. A pipe checks literal arguments
and both streams. Linux `script` gives it a terminal to check the total from the
override's plan and the build status. [projects.lyr](projects.lyr) compares a
one-binary project's warm build with the report for the display.

[stale.lyr](stale.lyr) runs as its own program on the workspace in
[stale](stale/.config.lyr). It gives every target an old product of 16
megabytes with a wrong key, which is more to hash than one process has fuel
for, and builds without a label. Then it checks that a failed target ends
the build with one diagnostic, that a process without fuel says so and lyr
names its target, and that a lint task sees what the task before it wrote. A
task whose steps are these builds must end in the same way, and a build must
wait for a lint task that it names. A wrong label between two others must be
reported as if it came alone, before a target is built. Two sources with
[one hash](../../../tests/next/twins/README.md), and two graphs with one, must not
get the product or the plan of each other. A key that is cut off or differs in one
byte, and a product with another byte, must bring back the files of a fresh build.
In a second workspace, [lanes](lanes/.config.lyr), this program is the linker
too. It waits until as many targets are linked at once as `--jobs` allows and
fails if there are more. One run of the planner must be enough for all of them.
Any number of jobs must give the same report, for `lyr build` and for
`lyr run`. An `exec` step between two builds fails if a target is linked
beside it.

[check.lyr](check.lyr) also builds a [native program](../next.md#native-programs)
in a fresh directory, runs it and looks for the report of a unit that has not
changed, of one that has and of a damaged program. Its files stand in a workspace
of their own, inside another one that lyr rejects. A check that looks beyond its own
workspace so fails wherever the directory is, in a checkout as in `/tmp`.

For the reversal law in [chapter 46](../../.x/spec/46-library-laws.md#items-in-place),
the [CLI driver](../../../.x/cli_tests.lyr) uses the same order of two projections
to write a function on pairs and its dependent counterpart. Both permutations
pass the double reversal law. Only the swap proves the exact equation
`reverse a (x, y) = (y, x)`. The [client](check/reverse.lyr) compares both
orders with `vec.reverse` on all four pairs of bits, in the evaluator and
in native code. This checks the correspondence for two items only.

The repair check starts with identity. Its first differing row is `01 01 10`
(input, candidate output, library output). With no repair budget the driver
returns that row. One retry selects the other permutation and reruns both
the proofs and the client. The driver rejects proposals that keep only
`00` and `11`, drop the exact equation or add a premise.

[transcript.lyr](transcript.lyr) replays [next/transcript.txt](../../../tests/next/transcript.txt)
in the directory of its sources. Each line `$ ARGS` runs `lyr ARGS`, and
its stdout, stderr and exit status must be the lines that follow. A library
module with many runs has a transcript beside its programs, as
[next/num](../../../tests/next/num/transcript.txt). The
[lanes](../../../tests/lanes/transcript.txt) of `lyr test` and the
[examples](../../compiler/examples/README.md) of the next dialect and of the
dependent checker have a transcript too, and so have the
[examples of the standard library](../../std/examples/README.md). An empty transcript fails. The
[driver](../../../.x/cli_tests.lyr) of [check.lyr](check.lyr) also profiles the suite
of [modules](modules/.config.lyr), where each function must keep its file and line.
It checks each module of the [library](../../std/next/README.md) by itself, since a program
[has only what it names](../next.md#modules-and-files) of one.
Then it replays all transcripts, on Linux and on a
[Mac](../../../tests/compiler/darwin/README.md#run-it). typed.lyr reads its
transcript with the same functions.

The CLI driver compares [cleanup.lyr](../../../tests/next/exits/cleanup.lyr)
with a [two-file model](../../../tests/next/exits/model.lyr). The caller can use
file 1 until it transfers it. The callee acquires file 2. On return or typed
failure both duties remain. In the race the left future yields once with both
files, then the right wins and cancels it. This is the only schedule tested.

For each exit the model tries the 27 triples of closing file 1, closing file 2
and observing the result, with repetition. Only closing 2 then 1 before the
observation satisfies [destruction](../../.x/spec/26-destruction.md) and
[publication](../../.x/spec/29-concurrency.md#commitment). Acquisition and
transfer come from the source. The logs show the releases and the observation.
From the root after boot, both comparisons should be silent.

```bash
set -e
lyr=$(cat .work/boot-path)
dir=$(mktemp -d .work/exits.XXXXXXXX)
"$lyr" exec tests/next/exits/model.lyr > "$dir/model"
"$lyr" exec tests/next/exits/cleanup.lyr > "$dir/eval"
"$lyr" exec --native tests/next/exits/cleanup.lyr > "$dir/native"
cmp "$dir/model" "$dir/eval"
cmp "$dir/model" "$dir/native"
```

[refused_modules.lyr](refused_modules.lyr) puts a filter in the place of `optimize` or of the
lowerer that refuses each module. The program has to come out without Coda then, for a
module of `next_coda`, for one of `lift` and for a profile with `optimize`, which says
`Plain`. A filter is asked once for each of them. `log_checks` there builds six units that
share the [log of `optimize`](../../../coda/graph/memo.md), also at the same time and behind a
log that was cut off, changed or is of another tool. Each program has to be the one of an empty
directory. It also puts an `optimize` there that stops before or within the bytes for the log,
and lyr has to ask again without one.

[library_words.lyr](library_words.lyr) writes modules into a copy of the library. A program
has to find what it names there however the source writes it, and must not meet a mistake in
a declaration that it does not name.

The [check job](../../../.github/workflows/check.yml) builds the fixture
executable before running the packaged CLI. Each invocation gets a fresh
directory. The trace records execution separately from reading a tool identity
for a cache key, so a warm build can assert which work it skipped.
