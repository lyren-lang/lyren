# Check, run and build the full dialect

Use `lyr new demo` to start a [project](README.md#native-binaries-in-new-projects)
in the [full dialect](../syntax/). Many texts call it the next dialect because
the toolchain itself still uses S0.

## Run a project or a file

From the project directory, `lyr check` checks the binary and library sources,
`lyr build` builds the binaries and `lyr test` runs the [tests](#tests).
To build and start one program, use `lyr run [--bin NAME | FILE.lyr] [-- args]`.

- `lyr run` selects the only binary in the current package. At the workspace
  root it looks across the members. If several binaries qualify, enter the
  package directory or choose one by name with `lyr run --bin main`.
- `lyr run app/main.lyr` selects a source file directly. You can also name
  [other files](#modules-and-files) before the entry file. `lyr check FILE.lyr`
  checks the unit alone. `lyr build FILE.lyr` writes a [native program](#native-programs).
  Choose [`--wasm-poll`](#asynchronous-wasm) for a resumable Wasm module or
  [`--world`](#components) for a component.
- Pass arguments after `--`, as in `lyr run --bin main -- one "two words"`.
  The program starts in the directory where you invoked `lyr`. Its output and
  exit status reach the caller.

In the full dialect, `run` compiles ahead of time (AOT). If compilation fails,
the command stops. To run a file in the [reference evaluator](../interpret/),
use `lyr run --interpret FILE.lyr`. The [example below](#units) checks and
runs in the evaluator, but the compiler reports N38.

For a package binary, `run` and `build` use the same profile and reuse the
same executable. `dev` is the default. Use `lyr run --profile NAME` to select
a profile that builds for this host. Both `lyr run --release` and
`lyr build --release` select the workspace's `release` profile.

For compatibility, `lyr exec FILE.lyr` now uses the same default as `lyr run FILE.lyr`.
The explicit `--native` flag still works. For [workspace tasks](README.md#tasks),
use `lyr task NAME`. The older `lyr run NAME` and `lyr run -r NAME` still select
tasks. Use `--bin` to run a binary that shares a task's name.

## Dialects

A package says in which dialect its sources are:

```lyren
let env.std.build.(full, package)

let {pub} project := package (dialect := full,)
```

`full` is Lyren as its [specification](../.x/spec/) describes it. `s0` is
[the part of it](../.x/spec/s0/README.md) in which Lyren itself is written. The text of a
source never decides. `lyr check`, `run`, `build` and `fmt` take the first of these
that names a dialect:

1. `--dialect full` or `--dialect s0`, once, right behind the command, or for `exec`,
   `run` and `build` behind the mode and all of its options, such as `--memory`,
   `--stack`, `--js` and `--workers`, but not between two of them.
2. The `.config.lyr` in the directory of the file, or the next one around it, up to the
   root of the [workspace](../std/build/README.md), which has the same field.
3. A file outside of every workspace is in the full dialect, and a workspace that says
   nothing has S0 sources.

For a full-dialect file, write the dialect before the mode, as in
`lyr run --dialect full --interpret hello.lyr`, or behind it, as in
`lyr run --interpret --dialect full hello.lyr`. For an S0 file, `lyr run`
keeps the S0 compiler and reads standard input. The file options `--interpret`,
`--host`, `--native`, `--memory` and `--stack` require the full dialect.

`lyr types` and `lyr profile` use the same rules for S0 files. For a loose S0 file,
pass `--dialect s0`. Both commands also recognize the
[dependent grammar](../compiler/dependent/README.md#selecting-a-grammar), even
where the default is full. They refuse other files in the full dialect and
always refuse an explicit `--dialect full`.

The [language server](../lsp/README.md) takes the same steps for each document that an
editor opens, and it [finds the modules](../lsp/README.md#imports) that the document
imports.

A directory needs no place in the plan of the workspace for this: only its
`.config.lyr` counts. That file itself is always S0. Several files on the command line
are one unit, and the last one chooses. Each lookup is kept in `.work/.config`, so
it costs a run nothing that one could measure. A finding on a file that S0
accepts says so. The [implementation](dialect.lyr) has the rules in one place.

## Units

Run these two commands in [tests/next](../../tests/next/).

```text
$ lyr run --interpret hello.lyr
hello next, 5
two
lines
value retries 3
$ lyr check type.lyr
type.lyr:6:7  error[N30] Expected bool, found u32
  | let n : bool := f 1
  |       ^
```

The [parse filter](../elaborate/) reads the unit first, and then the
[group filter](../elaborate/recursion.md) and the checker read its tree at
the same time. The first finding in this order ends the command. A broken source
shows each of its syntax errors. `lyr run --interpret` runs `main` in the
[reference evaluator](../interpret/) without compiling it. `println` of
[env.std.io](../std/next/io.md) writes a line. `log` spells a value as a literal.
The last line here shows the value of `main`. The evaluator has no live input.
Use `lyr run --host RECORD FILE...` to supply answers to host operations
from a [recorded run](../interpret/record.md).

### Modules and files

A file and all that it imports make one unit. Each file is a
[module](../elaborate/modules.md), and an import leads to one place, as in a
[package](packages.md):

| Import | File |
| --- | --- |
| `env.std.text.ascii` | `text/ascii.lyr` of the member `std` of the workspace, or else of the library that comes with `lyr` |
| `env.deps.kit.lines` | `lines.lyr` of the package `kit` of the workspace |
| `env.package.lines` | `lines.lyr` of the package that the importing file belongs to |
| `env.text.lines` | `text/lines.lyr` beside the file that the command names, if that belongs to no package |

`text/lines/lines.lyr` is `env.text.lines` as well, and `kit.lyr` in `kit` is
`env.package` for the other files there. In a package, `std` too, the directory
`.x` may hold a file instead. A part of a path that is no name becomes one with `_`: the
file `match.lyr` is `env.match_`. A decimal digit can continue a name but
cannot start one. Given `２.lyr` on the command line, the module is `env._２`.

For this example save both files together outside a workspace.

```text
$ cat steps.lyr
let env.core.num.(u32)

let {pub} step : u32 -> u32 :=
  | n -> n + 1
$ cat largest.lyr
let env.std.num.u32
let env.steps.(step)

let main :=
  | () -> u32.greatest (step 1) 9
$ lyr run largest.lyr
value 9
```

Words such as `u32` and `some` come from `env.core`, as in
[words.lyr](../../tests/next/words.lyr). The checks know its
[modules](../.x/spec/17-library.md#declared-words) without a file, so such an import adds
nothing to the unit and takes no time. A module that `env.core` does not have is N30, and so
is one of `env.s0`, whose words exist
[in S0 alone](../.x/spec/s0/modules.md#the-words-of-the-language).

Each word needs its import, and `lyr fix` [writes those that are missing](#missing-imports).

An import that leads to no file is N31, and so is one whose file is in S0, since the two
dialects make no unit yet. A file may say its module in a header at its end, such as
`let env.module := env.std.text.ascii`. If that is another one than the import, the file
does not count.

Back in [tests/next](../../tests/next/), name extra files before the one with
`main`. These files take precedence over files found through imports. A file
can live anywhere if its header names the module.
[scale.lyr](../../tests/next/scale.lyr) ends with
`let env.module := env.demo.scale`, and [uses.lyr](../../tests/next/uses.lyr)
starts with `let env.demo.scale.(double)`:

```text
$ lyr run scale.lyr uses.lyr
twice
value 42
$ lyr check scale.lyr misuse.lyr
misuse.lyr:5:18  error[N30] Expected u32, found bool
  |   | () -> double true
  |                  ^
```

The last file has no header. If it asks for `env.package`, the driver puts the line
`let env.package := env.deps.kit` [in front of it](../elaborate/modules.md), which no
place in a finding counts. If a file of the unit has a
[scope](../elaborate/modules.md#scopes) such as `{super}`, the line names the module of
the last file, as `env.deps.kit.text.run`.

A finding names the file that holds it. [cli/unit.lyr](../cli/unit.lyr) looks for the
files.

Each check reads the whole unit, and a module of the library is often longer than the
program that imports it. So [cli/joined.lyr](../cli/joined.lyr) leaves out what the program
does not need of the library:

- of an imported module, each declaration with a type that nothing names.
  The words that count are those of the program's own files and of each declaration that
  stays. Any of them names a declaration of its own file. Behind a dot it names one of the
  modules with the name in front of the dot, as in `vec.len`, and in the list of an import
  one of those with the name in front of the list, see [cli/named.lyr](../cli/named.lyr)
- of an import in such a module, each name that nothing in the module uses, or nothing in
  the unit if the import is public
- each line of such a module that holds nothing but a comment

Only blanks and line feeds stand there then, so a finding still names the line and the column in the
file itself. A file with a text of three quotes stays as it is, since a line of that may
look like a comment. A library module that is the last file of the unit stays whole, so
`lyr check lyren/std/next/list.lyr` reads all of the module. A program finds no mistake in a
declaration that it does not name. `lyr test --coverage` and `--mutate` keep the library
whole as well, since they count each function that no case runs.

A [parse](../syntax/README.md#limits-and-cost) takes at most 262,143 bytes, 65,536 tokens
and 65,520 nodes. If the files have more than 96 KiB, the comments of the program go too,
and a report of coverage does without what nothing names.
A comment with malformed UTF-8 or a
[forbidden control](../.x/spec/03-syntax.md#tokens-and-source-spans) stays on its line
so the lexer can report N15 at the original column.
[tests/next/units](../../tests/next/units/transcript.txt) has such a program and mistakes
in two of its files. A unit that is too long even so ends with the limit that it reaches,
N21, N22 or N23. The checker writes more nodes into the same table, for the arms that match
a text among others, so N23 can come from it as well.

The files of a unit may have 3,000,000 bytes together, with their comments, and 300 of
them may be modules that an import leads to. Past that `lyr` ends with status 1 and a
message without a place.

### Missing imports

A file says where each word comes from, so it imports `u32` and `some` as well. `lyr fix`
finds the words that a file uses and does not import, and writes the lines:

```text
$ cat described.lyr
// Halves of even numbers.
//
// A blank line ends the comment of a file, and the imports come right behind it.

// The half of an even number.
let half : u32 -> option u32 :=
  | n when mod n 2 = 0 -> some (div n 2)
  | _                  -> none

let main :=
  | () -> half 8
$ lyr fix described.lyr
// Halves of even numbers.
//
// A blank line ends the comment of a file, and the imports come right behind it.
let env.core.arith.(div, mod)
let env.core.num.(u32)
let env.core.option.(none, option, some)

// The half of an even number.
let half : u32 -> option u32 :=
  | n when mod n 2 = 0 -> some (div n 2)
  | _                  -> none

let main :=
  | () -> half 8
```

- Without an option it prints one file as it would be. `--write` changes files in place
  and `--check` ends with status 1 if one would change. Both name such a file.
- A new line goes among the imports, in the order of their paths. Without any, it goes
  behind the comment that heads the file. That is one with a blank line behind it. Any
  other comment belongs to the declaration below it, and the imports go above both.
- If the file has an import of that module already, the words join it. An import with a
  scope such as `{pub}` stays as it is, since what joins it would be public too.
- A [list of lists](../.x/spec/17-library.md#lists-of-imports) such as
  `let env.core.(num.(u32), option.(some))` takes the list of a new module in its place
  between the others, on a line of its own if the others have one.
- A name that a declaration or a local has is no word there, so nothing is imported for it.
- `lyr fix --dependent proof.lyr` is for a proof, whose words are more: `elim`, `max`,
  `path`, `transport`, `ua`, `glue` and `unglue`. In a program such a name is one that the
  file forgot to import from elsewhere, so nothing is written for it.
- A file with an error of its syntax stays as it is, and `lyr check` says what is wrong.

`lyr check`, `run`, `build` and `test` refuse a file that lacks one, after every other
check, and so does the editor for a file that imports others. Their files count too:

```text
$ lyr check described.lyr
described.lyr:6:12  error[N42] Missing import let env.core.num.(u32)
  | let half : u32 -> option u32 :=
  |            ^
  = help: lyr fix --dialect full --write FILE adds it.
described.lyr:6:19  error[N42] Missing import let env.core.option.(none, option, some)
  | let half : u32 -> option u32 :=
  |                   ^
  = help: lyr fix --dialect full --write FILE adds it.
described.lyr:7:12  error[N42] Missing import let env.core.arith.(div, mod)
  |   | n when mod n 2 = 0 -> some (div n 2)
  |            ^
  = help: lyr fix --dialect full --write FILE adds it.
```

It names each module once, at the first use of one of its words.

A module of `env.core` declares the words and needs no import.
[tests/next/repairs](../../tests/next/repairs/transcript.txt) shows each
rule. The group filter [finds the words](../elaborate/modules.md#declared-words), and
[cli/import_lines.lyr](../cli/import_lines.lyr) has the places.

### What an expansion says

`lyr expand FILE...` prints the last file with what its macros, declared operators and
`derive` [stand for](../elaborate/expansions.md). Nothing of the unit runs, and the answer is a source with the same meaning.

### What a name may become

`lyr complete LINE COLUMN FILE` prints the names in scope that start with the letters in
front of that place, as [an editor offers them](../lsp/completion.md). FILE only
has to parse. `--steps N` bounds how many names it looks at.

### What an edit leaves alone

`lyr reparse OLD NEW` parses NEW with the tree of OLD at hand and prints which
declarations [keep their tree](../syntax/reread.md). The others changed or use an operator
whose grammar did. Neither unit runs.

### Targets

A `binary` of a package in the full dialect has its root alone as `source`. Its other files
are those that the imports lead to, so `deps` stays empty:

```lyren
let env.std.build.(binary, full, package)

let {pub} app := package (
  targets := [binary (name := "hello", source := "main.lyr")],
  dialect := full,
)
```

`lyr build //app:hello`, `lyr build` and `lyr test //app:hello` make a
[native program](#native-programs) of the host at `.work/PROFILE/app/hello`. Its profile
needs `backend := native`, or one of the two for [WASI](wasm.md#the-full-dialect), with or
without `optimize`, which changes nothing here. `lyr test` runs its target here, so it
makes that program for any profile. A `suite` of the full dialect, as `//std/flags:spec`, is
such a target.

An S0 `binary`, `library` or `suite` can depend on a `lib` in a `dialect := full`
package, and single-file S0 commands (`lyr check`, `run`, `types`, `test`) can import
its modules. Before interface linking, the driver checks each full-dialect module with
`lsp_parse`, `next_groups`, `lsp_check` (`M`) and `lsp_settle` (`W`) and lowers it to S0
with [`next_module`](../modules/README.md). A `lib` in a `dialect := full` package also
builds standalone to `.b0lib` under a `b0` profile. The product cache key covers each
full-dialect source, its transitive full-dialect imports and the identities of those
five filters, so warm builds skip lowering while edits or filter updates rebuild. A
module that `next_module` refuses stops the build with `N38` (unsupported form, exit 2)
or `N39` (limit reached, exit 3) at its source place.

### Tests

With no arguments, `lyr test` runs the declared suites and test actions.
It succeeds if there are none. To run a task with its prerequisites, use
`lyr task NAME`.

`lyr test FILE...` takes a suite of either dialect, each by its place, or all by
`--dialect`. One in the full dialect is a program with
[env.std.testing](../std/next/testing.md), which `lyr test` compiles and runs:

```lyren full
let env.package.lines.(count)
let env.std.testing.(expect, it, suite)

let main :=
  | () -> with suite
    with it "counts lines"
      expect "${count "one\ntwo"}" "2"
```

As a `binary` of the package it also runs with `lyr test //app:spec`.
[Branch coverage](../test/coverage.md#the-full-dialect) and
[mutation tests](../test/mutation.md#the-full-dialect) take both.

### Expressions at compile time

Both commands also evaluate the
[`comptime` expressions](../elaborate/stages.md) of a
unit that the checks accept, since one without a value stops a build. With
[stage.lyr](../../tests/next/stage.lyr):

```text
$ lyr check stage.lyr
stage.lyr:5:12  error[N34] comptime failed with "zero"
  |     | 0 -> fail "zero"
  |            ^
```

`lyr build` puts the values into the program. A value that has [no
literal](../interpret/stages.md) there yet is N38 at its `comptime`.

| Exit status | Meaning | Codes |
| --- | --- | --- |
| 0 | accepted, and the run or the build completed | |
| 1 | rejected, or a failure reached the caller of `main` or left a `comptime` expression | N1 to N20, N30, N33, N34, N37, N40 to N42 |
| 2 | not supported yet by the checker, the evaluator or the generator | N31, N35, N38 |
| 3 | a limit of the parser, the checker, the evaluator or the generator | N21 to N28, N32, N36, N39, N43 |

N1 to N33 are the [codes of the editor](../lsp/README.md#sources-in-the-full-dialect),
the evaluator gives [N34 to N37](../interpret/README.md#reports-for-lyr) and
the generator N38 and N39. N40 is about the world of a [component](#components),
N41 about the [stack](#what-a-program-costs) and N42 a [missing import](#missing-imports).
N43 marks the first [module header](../elaborate/modules.md) past 126 closed modules.
[transcript.txt](../../tests/next/transcript.txt) records each kind.
[cli/next.lyr](../cli/next.lyr) joins the filters.

## Native programs

`lyr build [--memory MIB] [--stack KIB] FILE... [--out PROGRAM]` checks the unit and
compiles it.
Units inside the [direct Coda fragment](../coda/README.md) compile straight
from checked terms through `next_coda`, `optimize`, and the host target
(`x64_linux` to a compact static ELF on Linux, `aarch64_macos` to an arm64
Mach-O object linked with the active SDK on Apple silicon) without passing
through S0 or B0. The report of such a build ends with `through Coda`. If one of
these filters refuses the unit with a line such as `unsupported type@12` or
`limit steps@0`, the [S0 generator](../generate/README.md) compiles it.
The generator also takes a program when `next_coda` exits 1 with its exact fuel
message on stderr and no output or a partial Coda module. The driver discards
the partial module. Other failures of `next_coda` stop the build with
`The direct compiler failed in next_coda`. A later filter failure leaves another
way to build and a message such as `Coda failed in optimize: G6@sum.0.2, so this
program is built without it.` Such a line is a fault of Lyren and worth an issue.
Both paths take `comptime` values from the [same tree](../interpret/stages.md).
The direct path can read a `u64` literal there. Explicit `--memory` selects the
generator. On Linux [Coda passes](../generate/program.md#through-coda) speed up
most of these programs too. [Both sets of tools](../cli/next.lyr) run beside the checks.
The program runs on its own and prints the same output as `lyr run`.

```text
$ lyr build total.lyr --out total
   Built  total  100136 bytes
$ ./total
adds up to 42
value 42
$ lyr build total.lyr --out total
  Reused  total  100136 bytes
```

Without `--out` it is `.work/next/total` in the current directory, named after
the last file of the command. `--out` never replaces a source file, neither one whose name ends
in `.lyr` nor one of the unit.
A unit is `Reused` from `.work/next/.cache` only if its source, tools and, on a
Mac, SDK and linker match the `.key` beside it. The key includes the whole source
since two units can have [one digest](../../tests/next/twins/README.md).
Concurrent builds of one unit wait for the first to finish.
You can delete the directory when no build runs.

File commands use the [workspace budget](README.md#budget-of-the-cache) found
during dialect discovery or 512 MiB if none was found. An explicit `--dialect`
skips discovery. Pass `--cache SIZE` before the command to override the budget.
Even at zero, eviction keeps the pair containing the requested output or the
program about to run. A later command can evict it.

`optimize.log` in the same place has [what the passes of Coda made of each
function](../../coda/graph/memo.md) in the last builds, at most 5 MB. A unit that has changed so
takes them only over the functions that are new, and another unit finds the runtime there. The
program is the one that a build without the log makes. lyr starts a new log if the file
is damaged or comes from another `optimize`.

`lyr run FILE... [-- ARGUMENT...]` builds the unit in the same
way and passes the arguments to the program. Only a native program reads live
arguments, standard input and files through the [host module](../std/next/host.md).
Try this from the repository root.

```text
$ lyr run tests/next/host/cat.lyr -- tests/next/host/cat.txt
A line of cat.txt.
```

A program of the generator has 256 MiB for its [machine](../generate/program.md) and takes
of that what it touches. `--memory` in front of the files gives it 16, 32, 64, 128, 256, 512
or 1,024 MiB, as `lyr run --memory 64 FILE...` does. Linux starts no program
that asks for more than the computer has. A unit with this option always takes the
generator, since a program of `next_coda` has a size of its own. A
program with [other workers](../generate/turns.md#tasks-on-other-workers) has 15 MiB
without `--memory`, since each worker starts with a look at all of it.

### What a program costs

`--stack KIB` is a [contract](../.x/spec/31-cost.md#stack-capacity) on the stack, for
`lyr run` too. Once all functions have their machine code, the lowerer finds
[how many bytes](../../coda/machine/README.md#the-bound-of-the-stack) their frames can take
together at most. The program is made if that and the 32 KiB for the way out fit. If they do
not, or if nothing shows a bound, there is no program:

```text
$ lyr run --stack 64 lyren/compiler/examples/next/frames.lyr
lyren/compiler/examples/next/frames.lyr:12:5  error[N41] Nothing shows that this program needs at most 64 KiB of stack
  | let main :=
  |     ^
  = help: Allow more with --stack, or nest fewer calls.
```

The bound holds for every run, so it is more than most runs use. A small program has one of
about 350 KiB. The generator counts the frames of a program in its module and next_coda does
not, so a unit with a contract takes the generator, as one with `--memory` does.

`lyr cost FILE OTHER` compiles two units with the generator and compares their programs. It
ends with 0 if all bytes are the same, and otherwise shows both sizes and ends with 1. So an
abstraction shows that it costs nothing by a twin that is written without it. The sizes are
not those of `lyr build` for a unit that next_coda compiles. On a Mac the command compares
the objects, since the linker there signs each program with its name. The programs of
[R122](../../tests/next/rules/evaluation/dictionary.lyr) and
[R177](../../tests/next/rules/products/forwarded.lyr) do that for a dictionary and for a
spread:

```text
$ lyr cost dictionary_by_hand.lyr dictionary.lyr
dictionary_by_hand.lyr and dictionary.lyr are the same program
```

[cli/cost.lyr](../cli/cost.lyr) has both.

A `main` that gives an [exit](../.x/spec/30-execution.md#program-entry) says the
status of the program itself, also in the evaluator. Any other program ends with the
status that the table above gives a run. A failure that reaches the caller of `main` is 1
with `main failed with oom`, and a full table of its [machine](../generate/program.md)
is 3 with `Not completed: the text space is full`. It names no place, since a program
does not know its source. About 1,900 calls of a small function may wait for one
another, and one more is 3 with `Not completed: the call stack is full`. A function that
calls itself last is a loop and waits for nothing.

A loop without an end runs until somebody stops the program. Only one that
[the process linker](../generate/program.md#through-coda) makes, since it is too large for a
pass, ends with 1 and `Out of fuel` after 1,280 billion
instructions of B0, which can be a few seconds.

A program of the direct Coda way ends as any
[program of Coda](../../coda/system/README.md#how-a-program-ends) when its stack is
full: with 2 and `total: Out of stack`, after far more waiting calls. Beside a `vec` or an
array 130,000 small calls can wait, and one more is [3 as above](../coda/recursion.md).

The generator reports N38 for an [unsupported form](../generate/README.md#not-yet)
and N39 when it reaches a [limit](../generate/limits.md). For example, from the
repository root, `lyr run tests/next/hello.lyr` stops at `default ()` with N38
and status 2. The evaluator supports this call. Compare the
[source](../../tests/next/hello.lyr) with the last line of the
[evaluator output](#units).

[cli/program.lyr](../cli/program.lyr) joins the filters, and
[its programs](../generate/program.md) have a page with the memory that they
take and [how fast they are](../generate/program.md#speed).

## Core Wasm libraries

`lyr build --wasm-core [--host-buffer BYTES] [--import-memory] [--js|--types] [--abi] [--names] FILE...`
accepts `--out NAME.wasm` and exports the last file's `{pub}` functions,
`memory` and `host_buffer()`. No `main` is needed. Add [`--js`](web/core.md#use-the-generated-module)
for `NAME.js` and `NAME.d.ts`. Await `instantiate()` once, then call the functions
synchronously. A [custom host](web/core.md#reuse-the-instance-and-the-buffer)
omits `--js` and can reuse the buffer (1 MiB by default). Memory is fixed unless
the host supplies [`env.memory`](web/core.md#supply-memory-at-instantiation) with `--import-memory`.
Add [`--abi`](web/core.md#read-the-source-field-map) for the source fields,
their Wasm columns and the layout of slice elements in `NAME.abi.json`.
Use [`--names`](web/core.md#profile-internal-functions) for profiling.
Keep [experimental bindings](wasm.md#choose-an-interface) and Wasm from one build together.
In an S0 workspace put `--dialect full` before `--wasm-core`.

## Asynchronous Wasm

For a single computation with numeric host calls, use
[`lyr build --wasm-jspi --js`](web/jspi.md) on a host with WebAssembly
JavaScript Promise Integration. Its `run` returns a Promise for the number
that `main` returns.

`lyr build --wasm-poll [--workers] [--js|--types] FILE... [--out NAME.wasm]` builds the
full-dialect unit with a `poll` export. The default output is
`.work/next/NAME.wasm`, named after the last source. Add `--js` for
`NAME.js` and its API declarations in `NAME.d.ts`. Use `--types` for
[raw Wasm declarations](web/poll.md#build-outputs) for your own host.
In an S0 workspace put `--dialect full` before `--wasm-poll`.

Add [`--workers`](web/workers.md) to let numbered scopes start parallel
tasks with shared mutexes. With `--js` this also writes `NAME.worker.js`.
The host acknowledges timer waits and can supply [named Promise
imports](web/promises.md), including [file reads](web/files.md). The module has fixed memory and stacks,
so the native sizing options do not apply. See the [two hosting
examples](web/poll.md) for the JS Promise API and the raw Wasm contract.

## Components

`lyr build --world WIT FILE... [--out PROGRAM]` makes a component of the
[Component Model](https://component-model.bytecodealliance.org/) that other programs call.
The world says what it gives to them. With `greet.wit`

```wit
package demo:greet@0.1.0;

world greeter {
  export greet: func(name: string) -> string;
  export add: func(a: u32, b: u32) -> u32;
}
```

each export is the `{pub}` function of the last file with this name, `_` for `-`, and with
the same types:

```lyren full
let env.module := env.demo.greet

let env.core.(num.(u32), text.(string))

let {pub} greet : string -> string :=
  | name -> "Hello, ${name}!"

let {pub} add : u32 -> u32 -> u32 :=
  | a b -> a + b

let {pub} notice : string := "A text for people who call notice."
```

```text
$ lyr build --world greet.wit greet.lyr --out greet.wasm
   Built  greet.wasm  696 bytes through Coda
$ wasmtime run --invoke 'greet("WIT")' greet.wasm
"Hello, WIT!"
```

The world decides what stays. `notice` and its text are not in this file, and with `add` as
the only export the component has 96 bytes and no memory. No adapter, no other tool and no
`main` is needed. Without `--out` the file is `.work/next/greet.wasm`.

| Lyren | WIT |
| --- | --- |
| `bool`, `u8`, `u16`, `u32`, `u64` | The same names |
| `i8`, `i16`, `i32`, `i64` | `s8`, `s16`, `s32`, `s64` |
| `f32`, `f64` | The same names |
| `u33` to `u53`, `i33` to `i53` | `f64` |
| `string`, and `str` as an input | `string` |
| `a -> b -> c` and `(a, b) -> c` | `func(NAME: a, NAME: b) -> c` |
| `()` as the only input, or a constant | `func()` with a result |
| `()` as the result | No result |

A caller in JavaScript gets a `u64` or an `s64` as a `BigInt`. A `Number` holds each integer
of up to 53 bits, so an integer whose type says that it has no more is an `f64` in the world,
and `jco` makes a `Number` of it. Use `u53` for a count, a size or a time in milliseconds, and
`u64` where all 64 bits matter. A float that is no value of the type, as `0.5`, `-1.0` for a
`u53` or `9007199254740992.0`, traps.

A function that writes with `log` needs `import wasi:cli/stdout@0.2.0;` in the world. With
`@0.3.0` it also has to be an `async func` there, since a stream of WASI 0.3 lets it wait.
The limits of now are these:

- Options, results, records, lists and resources cannot cross, and neither can a function
  that may fail. The world cannot import functions.
- The inputs of a function take up to 16 words, and a `string` has two.
- The unit has to be inside the [direct Coda fragment](../coda/README.md), without
  `comptime`. Only what the world reaches has to be, so N38 names a place that it needs.
- Each call has 1 MiB for its texts and everything else that it allocates. A call that takes
  more traps, and the host gets no other answer from this instance.

N40 shows a place in the world. Its hint has the line that would fit:

```text
$ lyr build --world types.wit api.lyr
types.wit:4:10  error[N40] The source has other types for add
  |   export add: func(a: s32, b: u32) -> u32;
  |          ^
  = help: The source says add: func(a: u32, b: u32) -> u32;
```

[This transcript](../../tests/next/world/transcript.txt) records each kind, and
[cli/world.lyr](../cli/world.lyr) joins the filters. The
[component compiler](../../coda/component/README.md) has more about worlds.

A program with a `main` becomes a command for WASI in a workspace, with a
[`wasip1`, `wasip2` or `wasip3` profile](wasm.md#the-full-dialect).
