# Components of Coda

[Suites of Coda](../README.md) · [The tool](../../../../coda/component/README.md)

Suite 83 runs [replay.lyr](replay.lyr) with [made.lyr](made.lyr), which
[suite 84](../api/README.md) has as well. It makes components of a world and a module and
reads their bytes itself, so it needs no program from outside. Each table has one case in
a line, which starts with `NAME | WORLD | MODULE | EDIT`:

- WORLD is a file of [worlds](worlds/) without its extension.
- MODULE is a file of the [modules](../graph/modules/) of the graph suites without its
  extension. For a [text of Wire v2](../../../../coda/graph/asm.md),
  [wire_of](../graph/requests.lyr) tries `roomy` first. If it refuses the module,
  `loose` assembles it without the check so the component tool can diagnose it.
  The name `limit` stands for what [limits.lyr](../graph/limits.lyr) writes for the EDIT.
- EDIT is `-` for the module as it is, or `OLD => NEW` for a change of the file. In a text of
  Wire v2, `//` as NEW leaves a declaration out. The edited text still has to parse.

| Table | Rest of a line | What it states |
| --- | --- | --- |
| [kept.txt](kept.txt) | A second module and its edit | That module has only what has to stay. Both components have the same bytes |
| [asks.txt](asks.txt) | Names, or `-` | The component imports these and nothing else |
| [calls.txt](calls.txt) | A request and an answer, as in [host.txt](../graph/README.md) | What the engine of the [Wasm suite](../../wasm/README.md) says to calls of the module inside of the component. The [number](../../../../coda/component/README.md#what-stays) of an export stands for its name |
| [refused.txt](refused.txt) | An edit of the world, and a line | The tool prints that line and no component |
| [wrong.txt](wrong.txt) | An edit of the tool | With that mistake the tool fails a line above |

## What stays

[shown.coda](../graph/modules/shown.coda) has something of everything: seven exports,
functions that call each other and that nobody calls, imports of a host and of Linux,
start data, a reference and an atomic form. Each world takes a part of it. The modules
`shown_sums`, `shown_peek`, `shown_chosen` and `shown_step` were reduced by hand to what
this part needs, so they are evidence from outside of the tool.

[texts.coda](../graph/modules/texts.coda) has functions with strings and what the host calls
around them. `texts_echo`, `texts_title` and `texts_count` were reduced by hand in the same
way.

A line in kept.txt fails if something stays that nobody reaches. If something goes that a
program needs, calls.txt and the runs below notice it. The lines of wrong.txt plant one
mistake of the first kind for each part that can go, and one for each question that keeps
a part.

In `call_relocated`, packing moves both `step` and `big_sum`. The caller uses
the i64 result twice before wrapping it to i32. Restoring an i32 for the call
would give its local the wrong type.

## Runs

The [runs](../graph/runs.md) of the graph suites, the
[programs of C0](../lift/README.md#tables) for the lifter and 60 generated modules become
commands, before and after all passes. They do the same in a component as in the
interpreter. The engine of the Wasm suite has 256 frames, so the suite names the few
programs that nest deeper and leaves them out.

That engine knows nothing of components. The [WASI checks](../../../../.x/wasi_tests.lyr)
validate components with wasm-tools, read their world back and run them in Wasmtime. The world
`front` has a program that [shares its memory](../../../../coda/component/README.md#a-memory-for-both)
with the host. The engine takes no memory from outside, so calls.txt has no line with that
world, and the WASI checks run [front_input.coda](../graph/modules/front_input.coda) and
[front_start.coda](../graph/modules/front_start.coda).

The worlds `figures` and `figures_3` have the interfaces for
[time and random bits](../../../../coda/component/README.md#time-and-random-bits). The WASI
checks run [figures.coda](../graph/modules/figures.coda) in both, since the engine has neither,
and [wait.coda](../graph/modules/wait.coda), which waits for a time and uses no memory.

The world `calls` has functions of its own that wait, and [calling.coda](../graph/modules/calling.coda)
calls one and waits for its end by `call_wait`.

The world `piping` has a stream in each direction, which
[piping.coda](../graph/modules/piping.coda) reads and writes in the ring of a channel, and
`piping_futures` has futures in their place.

The world `handler` exports `wasi:http/handler` and has the `world source` that lyr puts in
front. [http_answer.coda](../graph/modules/http_answer.coda) is its program, and the rows `world_handler_`
of refused.txt are about what cannot stand beside it. The [WASI
checks](../../../../.x/world_tests.lyr) send requests to a real one.

The worlds `files_2` and `files` run the same [file](../graph/modules/files.coda)
and [directory](../graph/modules/folders.coda) operations in WASI 0.2 and 0.3.
The WASI checks also compare their adapters with the corresponding Wasm texts.

The world `talks` has the interface for
[connections](../../../../coda/component/README.md#connections-of-wasi-03). The WASI checks run
[talk.coda](../graph/modules/talk.coda), which opens a port and calls it itself.

The worlds `flowing` and `flowing_2` have the interfaces for
[files beside other waits](../../../../coda/component/README.md#files-beside-other-waits),
which [flowing.coda](../graph/modules/flowing.coda) uses.

The worlds `command_3`, `streams_3`, `front_3`, `waits` and `some_waits` have the interfaces of
WASI 0.3. The WASI checks run them too and hold their exact status. The engine here does not know how a component waits, so calls.txt has the module of
one alone, with `read` and `write` from outside.

## Change a refusal

A place in refused.txt counts bytes from the start of the world. After a change of a file
in worlds/, count again and do not copy what the tool prints without a look at the letter
that it means.
