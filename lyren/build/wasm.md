# WebAssembly targets

[Workspace configuration](README.md)

Use [`lyr build --wasm-core`](web/core.md) when your application owns the
loop. Instantiate the module once and call public functions synchronously.
Call `host_buffer()` for the byte offset and length in the exported memory.
Use [`--host-buffer BYTES`](web/core.md#choose-a-buffer-size) to change the 1 MiB default.

Use [`lyr build --wasm-poll`](web/poll.md) for async programs
in the full dialect. It emits a core module, optionally with JavaScript and
TypeScript declarations. Add [`--workers`](web/workers.md) for parallel
tasks and Atomics-backed locks.
For a single loop that waits for numeric callbacks on the Wasm stack,
see [`--wasm-jspi`](web/jspi.md).

## WebAssembly profiles

Run lyr build //app:main --profile wasip1 in a new project. All four
profiles use the .wasm suffix. Select one by its name in .config.lyr.
A target in the full dialect takes [another way](#the-full-dialect), and
the rest of this section is about S0.

| Name | Output | Required host |
| --- | --- | --- |
| wasm1 | Core MVP module | env.read, env.write |
| wasip1 | Command module, _start and memory | wasi_snapshot_preview1 |
| wasip2 | Component exporting wasi:cli/run@0.2.x | Preview 2 adapter and WIT inspector, or neither with `optimize` |
| wasip3 | Component exporting wasi:cli/run@0.3.x | Preview 3 adapter and WIT inspector, or neither with `optimize` |

A `wasip1` profile with `optimize := true` lowers through Coda (`lift`,
`optimize` and `compile_wasi`) and falls back to the plain `wasi` lowerer
if Coda refuses the image. A module of the first kind takes about a tenth of the
bytes, and its passes keep it [as short as they can](../../coda/graph/webassembly.md#a-program-that-stays-short)
without making it slower. Three things differ from the plain one:

- It counts no steps. A program that does not end runs until its host stops it,
  for example with the fuel or the timeout of Wasmtime.
- It does not count how deep its calls nest. The engine checks its own stack and traps. Only a
  program that asks for `slack` counts, so that it can end in its own way.
- Its memory does not grow, so an adapter for components has no room in it. Use a `wasip2`
  or `wasip3` profile with `optimize`, which needs none, or give `compile_wasi` the line
  `adapter` in front of the module.

A `wasip2` or `wasip3` profile with `optimize := true` needs no adapter and no task.
[`compile_component`](../../coda/component/README.md) makes the component, which
asks its host only for the streams that the program uses. If Coda refuses the
image, the build prints `Plain` with the reason and goes the way of a profile
without `optimize`, which needs the tasks below.

~~~lyren
let small := profile (name := "small", backend := wasip3 (), optimize := true)
~~~

These profiles make commands. A component with functions for other programs comes from
[`lyr build --world`](next.md#components), which needs the full dialect.

### The full dialect

A target whose source is in the [full dialect](next.md) builds with a `wasip1`, a `wasip2`
and a `wasip3` profile. No task, no adapter and no other tool is needed for any, and
`optimize` changes nothing, for there is only one way. [`next_coda`](../coda/README.md) lowers the
program itself if it can, and the line of the build ends in `through Coda` then. Any other
program goes through the [generator](../generate/program.md) and the
[lifter](../../coda/lift/README.md). [webassembly.lyr](../cli/webassembly.lyr) joins the
filters. The other profiles for WebAssembly refuse such a target.

| | |
| --- | --- |
| Memory | 64 MiB for a program that allocates, all from the start, and 32 MiB if it goes through the generator. One for the host has more, so `oom` comes earlier here |
| Streams | The three of the process. A component imports only those that the program uses. A read that fails is a failure of the program, as on the host |
| Status | That of `main` with `wasip1` and `wasip3`. A component of WASI 0.2 can only tell success from failure, so each status above 0 is 1 |
| Arguments | Those that the host passes, up to 64 MiB of them in a component. A module has 8 MiB for them and for a copy of each one that it asks for |
| [Files](#files) | With `wasip1` and `wasip3`. `wasip2` refuses a program that uses them |
| Time and random bytes | `now` of [`env.std.host`](../std/next/host.md) reads a clock of the host that never goes back, and `random_bytes_into` gives bytes that nobody can guess. All three profiles have them |
| [Timers](#timers) | `sleep`, `join`, `race` and `spread` with all three profiles |
| [Connections](#connections) | With `wasip3`. `wasip1` and `wasip2` refuse a program that uses them |
| Names of hosts, other programs, workers, channels | Refused with a message, and no file is written |
| A program that does not end | Runs until its host stops it |

A numbered scope that sends tasks to workers needs the host. An unnumbered
scope can run its tasks in the command itself.

The texts that a program writes go to the host as a whole, and not byte by byte.

`wasip3` is the one to take for a host that has WASI 0.3, as Wasmtime from version 52 on. Its
[streams](../../coda/component/README.md#streams-of-wasi-03) belong to the Component Model, so
the component asks for no interface of `wasi:io`.

```text
$ lyr build //app:hello --profile wasip3
$ wasmtime run .work/wasip3/app/hello.wasm
Hello, World!
```

#### Files

All of [`env.std.fs`](../std/fs/README.md) but `set_permissions` works in a command of
Preview 1 and of WASI 0.3. The [program](../../tests/next/commands/files.lyr) of the WASI
checks does the same things with files in both and on the host, and gets the [same
answers](../../tests/next/commands/files.txt).

```text
$ lyr build //app:files --profile wasip3
$ wasmtime run --dir . .work/wasip3/app/files.wasm write note.txt hello read note.txt -
write note.txt hello: ok
read note.txt -: hello
```

- **The host opens the folders.** Wasmtime does it for each `--dir`, and `--dir notes::/data`
  gives the folder `notes` the name `/data`. A path belongs to the longest name that it starts
  with. If it starts with none, there is no such file. Nothing leads out of a folder, neither
  `..` nor a link, and the program hears that the system does not allow it.
- **There is no running folder.** A relative path starts at the root, so `current_dir` is `/`,
  and with `--dir .` the paths `note.txt`, `./note.txt` and `/note.txt` are one file.
- **There are no permissions.** WASI has none, so `permissions` is 0, `copy` copies only
  the bytes, and `set_permissions` fails with `failed`.
- **Names are text.** Wasmtime gives no name that is no UTF-8, so a folder with one cannot be
  read or removed there.
- `remove_dir_all` asks what a path stands for before it opens it, since the WASI of Node.js
  follows a link that it was told not to follow. Another program that puts a link there
  between the two calls is safe only from a host that keeps to that.

A module has only the parts of this that its program calls. With `wasip1`, where
[`next_coda`](../coda/files.md) lowers them, a program that shows the time has 422 bytes, one
that writes a file and reads it again 3,146, and the one above, which does everything, 13,672.
With `wasip3` files go through the generator, and the component says each type of the interface
that it uses. So the second one has 12,487 bytes there.

#### Timers

A task that calls [`sleep`](../std/next/process.md) lets the others go on. Once all of them
wait, the program sleeps in the host until the first time is over, and takes nothing of the
processor. [timers.lyr](../../tests/next/commands/timers.lyr) joins two tasks, gives up one
that would wait for ten minutes and has three of six at once:

```text
$ lyr build //app:timers --profile wasip2
$ wasmtime run .work/wasip2/app/timers.wasm
first
second
won
0
...
```

- **The clock never goes back.** It is the one of `now`, so a change of the date moves no
  deadline.
- **No task waits for a file.** One that asks for a file as a task on Linux does, as
  [beside.lyr](../../tests/next/commands/beside.lyr), reads all of it when it goes on, and no
  other task runs meanwhile.
- A program with a single [`sleep`](../../tests/next/commands/rest.lyr) has 6.0 KB for `wasip1`
  and 6.5 KB for both kinds of component.

#### Connections

[`env.std.net.tcp`](../std/next/tcp.md) works in a command of WASI 0.3, and with it the server
of [`env.std.http`](../std/next/http.md). Tasks wait for callers, for bytes, for room to send
and for a time beside each other, as on the host. [talks.lyr](../../tests/next/commands/talks.lyr)
is a server with its clients in one program, and
[sends.lyr](../../tests/next/commands/sends.lyr) sends a file:

```text
$ lyr build //app:sends --profile wasip3
$ wasmtime run -S inherit-network --dir . .work/wasip3/app/sends.wasm app/pi.lyr
777 bytes
```

- **The host gives the network.** Wasmtime does it with `-S inherit-network`. Without that
  `listen` and `connect` fail with `denied`.
- **Preview 1 cannot have them.** It has no function that opens a port or calls one, so
  `wasip1` says that only `wasip3` has connections. WASI 0.2 has other interfaces for
  them, which no component here uses yet.
- **An address is one of IPv4,** as on the host. Nothing looks up a name.
- Nothing runs while all tasks wait. `sends` has 34 KB as a component and 61 KB on the host,
  and a server of `env.std.http` that counts its visitors 71 KB and 118.

#### Sizes

[Wado compares](https://github.com/wado-lang/wado/tree/main/wasm-size) the sizes of the same
programs from several compilers. The last columns are its table of 2026-12-24, with the
settings that it chose for each compiler. The first three are those of
[tests/next/commands](../../tests/next/commands) here on 2026-12-29. Sizes are in bytes.

| Program | `wasip1` | `wasip2` | `wasip3` | Wado | C | MoonBit | Zig | Rust |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [hello](../../tests/next/commands/hello.lyr), a line of text | 198 | 780 | 985 | 3,426 | 5,939 | 9,313 | 31,421 | 37,429 |
| [pi](../../tests/next/commands/pi.lyr), a sum of 1,000,000 floats and its text | 4,678 | 5,420 | 5,641 | 7,587 | 18,861 | 23,593 | 36,087 | 56,811 |
| [gunzip](../../tests/next/commands/gunzip.lyr), from the input to the output | 8,766 | 9,831 | 10,067 | 26,106 | 36,316 | | 47,393 | 91,141 |

Its page says that Wado makes components of Preview 3, and that the C, Zig, Rust and MoonBit
programs are modules for Preview 1. So `wasip3` stands beside the first and `wasip1` beside
the others. It has MoonBit 0.10.14, the last one that its package for WASI builds with. The
programs do the same work, each in its own language and with its own library. That comparison
also has a highlighter for SQL, which has no counterpart here.
[commands.md](../../.x/bench/commands.md) has more programs beside MoonBit, and how fast they are.

The [WASI checks](../../.x/command_tests.lyr) build these programs for all three and for
the host, hold the output, the error output and the status of each together in Wasmtime, and fail if
a size goes over a bound a little above the one here.

Every other component profile requires two listed `run` tasks that wait for none. For
example, provide a compatible Preview 1 command adapter file for Preview 2
and install wasm-tools on the build host, then list these
[tasks](../std/build/#workspaces). A build selects them by their names.

~~~lyren
let adapter := "wasi_snapshot_preview1.command.wasm"

let adapt_wasip2 := task (
  name   := "adapt_wasip2",
  action := run ["wasm-tools", "component", "new", "--adapt", adapter],
)

let component_wit := task (
  name   := "component_wit",
  action := run ["wasm-tools", "component", "wit"],
)
~~~

For Preview 3 without `optimize` provide an adapt_wasip3 task that converts a Preview 1
command on stdin to a Preview 3 component on stdout. No Preview 3 adapter
is bundled. Both filters run in the workspace root with ordinary process
permissions. Inspect declarations before building a third-party project.
The inspector must validate the component and print its WIT world. lyr checks
the binary header and requested run export in that text before writing any
output. External filters run each time because their inputs may change.

### Target features

A profile may constrain the WebAssembly proposals available to its emitter
and adapters. The generated wasip1 profile starts with scalar, single-threaded
code. For example, declare a second profile for a host with SIMD support.

~~~lyren
let vector := [
  permit "simd", forbid "relaxed_simd", forbid "threads",
  permit "bulk_memory", forbid "tail_call",
]

let vector_host := profile (
  name    := "vector_host",
  backend := wasip1 (features := vector),
)
~~~

`permit` allows a feature and `forbid` forbids it. A feature without a
decision inherits the backend or validator default. Current core emitters
only generate MVP instructions, so permitting SIMD alone cannot vectorize a
program. Restrictions are part of the build plan and cache identity.

| Area | Proposals |
| --- | --- |
| Arithmetic | simd, relaxed_simd, floats, saturating_float_to_int, sign_extension |
| Memory | bulk_memory, multi_memory, memory64, memory_control |
| Concurrency | threads, shared_memory, atomics, shared_everything_threads, acquire_release_atomics |
| Calls | multi_value, tail_call, stack_switching, exceptions, legacy_exceptions |
| Types | reference_types, function_references, gc, gc_types |
| Initialization | extended_const |

Shared memory and atomics use the same validator switch as threads.
Conflicting settings fail during configuration (C5). Forbidding SIMD forbids
relaxed SIMD. Forbidding reference types forbids typed function references
and GC. An unknown proposal is C4 and one named twice is C6.

For a component with explicit restrictions, list the following task.
It is optional for MVP and Preview 1. The driver appends a single
--features argument and sends the final binary to the validator on stdin.
A failed validation prevents publication.

~~~lyren
let validate_wasm := task (
  name   := "validate_wasm",
  action := run ["wasm-tools", "validate"],
)
~~~
