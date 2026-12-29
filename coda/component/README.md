# Components

[Coda](../README.md) · [Coda graphs](../graph/README.md) · [WebAssembly](../graph/README.md#compile-a-module)

`//coda/component:compile_component` reads a world of
[WIT](https://component-model.bytecodealliance.org/design/wit.html) and a [module](../graph/README.md)
and writes a component of the Component Model. It needs no adapter and no other tool. The
world says what the host may call, so only that and what it reaches stays in the output.

```sh
lyr build //coda/component:compile_component --profile release
lyr build //coda/graph:coda_asm --profile release
W=tests/compiler/coda/component/worlds M=tests/compiler/coda/graph/modules
.work/release/coda+graph/coda_asm < "$M/shown.coda" | cat "$W/parts.wit" - |
    .work/release/coda+component/compile_component > .work/parts.wasm
wasm-tools component wit .work/parts.wasm
wasmtime run --invoke 'chosen(1, 5)' .work/parts.wasm
```

The last command prints 10. The module has seven exports, four imports and a function that
only one of these exports calls. The component has three exports and no import.

## The world

A world stands in front of the module and names the package with its version first.

```wit
package test:sums@1.0.0;

world sums {
  import host-add: func(a: u32, b: u8) -> u32;
  export twice: func(x: u32) -> u32;
}
```

| Part | Meaning |
| --- | --- |
| `export NAME: func(...)` | The function `NAME` of the module, with `_` for each `-`. The module has to export it |
| `import NAME: func(...)` | The import `wasm "$root" "NAME"` of the module, with the `-` |
| `export NAME: async func(...)` | The same, and a call may [wait](#streams-of-wasi-03). A function that reaches a stream of WASI 0.3 needs it |
| `import wasi:cli/stdin@0.2.N`, `import wasi:cli/stdout@0.2.N` | What `read` and `write` use. `send` uses the second one for the stream 1 |
| `import wasi:cli/stderr@0.2.N` | What `send` uses for the stream 2 |
| `import wasi:cli/exit@0.2.N` | What `stop` and the service `start exit` use |
| `import wasi:cli/environment@0.2.N` | What the other [services of the start](#arguments) use |
| `import wasi:filesystem/types@0.3.N`, `import wasi:filesystem/preopens@0.3.N` | What the module takes from `wasi_filesystem` for its [files](#files-of-wasi-03) |
| `import wasi:sockets/types@0.3.N` | What the module takes from `wasi_sockets` for its [connections](#connections-of-wasi-03). They need the clock as well |
| `import wasi:clocks/monotonic-clock@0.2.N` | What the module takes from `wasi_clocks`, see [time and random bits](#time-and-random-bits) |
| `import wasi:random/random@0.2.N` | What it takes from `wasi_random` |
| `export wasi:cli/run@0.2.N` | `main : () -> ()` of the module. It says that all went well unless it traps or stops |

The interfaces can have `0.3.N` in the place of `0.2.N`, and then all of them do. Those for
files and for connections are there with 0.3 only.

A type is `bool`, `char`, `string`, `f32`, `f64` or an integer from `s8` to `u64`. The module
has the type that the [Canonical ABI][abi] gives it: an `i64`, `f32`, `f64`, two words for a
[string](#strings), or an `i32` for each other one. A result is taken modulo the width of its
type, and one that is no character traps. The inputs of a function take up to 16 words, and
it has one result at most. A world has up to 512 imported and 512 exported functions, and its
names take up to 64 KiB.

The word `front` in front of the world says that the program leaves the first 12 bytes of its
memory [to the host](#a-memory-for-both).

Everything else of WIT is refused, so no world says more than its component does: lists,
records, resources, `use`, interfaces of your own and comments that start with `/*`.

## Strings

An exported function takes and gives strings. An imported one cannot yet. A string is the
address of its bytes in the memory of the module and their number, in UTF-8.

- For each input the host asks for room with the export `cabi_realloc` of the module and
  writes the bytes there. Its type is `(i32, i32, i32, i32) -> i32`. The module has to have
  it if an input of the world is a string.
- A function gives the address of two words, which are the address and the length of its
  result. The host checks that the bytes are UTF-8.
- After that the host calls the export `cabi_post_NAME` with what `NAME` gave, if the module
  has one. That can give back the room of the whole call.

These exports are for the host alone and stay only while the world needs them, so it can
export no function whose name starts with `cabi-`.

## The world of the source

Another world can stand in front of all, with `source` as its package and nothing but
exports in it:

```wit
world source {
  export add: func(a: u32, b: u32) -> u32;
}
```

It says which types the functions of the module have in the source. An `i32` alone could be
a `u32`, an `s32` or a `bool`. The world behind it exports only such functions, with the same
types. Its names of the inputs may be others.
[`next_coda`](../../lyren/coda/README.md#world-mode) writes this world for
[`lyr build --world`](../../lyren/build/next.md#components). If the two do not fit, the tool
says so before it reads a module.

## What stays

A module as such has to keep a lot, since its host can call each export and finds each
import before the start. In a component these are the rules of [live.lyr](live.lyr):

| Part | Stays if |
| --- | --- |
| A function | An export of the world reaches it by a call or a reference |
| `cabi_realloc` | A function of the world has a string as an input |
| `cabi_post_NAME` | The world exports `NAME`, and a function that stays uses the memory |
| An import | A function that stays calls it. The world may offer more |
| The memory and all [start data](../graph/data.md) | A function that stays loads, stores, copies or fills, also by an atomic form |
| The table and the signatures of [references](../graph/references.md) | A function that stays makes or calls one |
| The [rules of a library](../graph/imports.md#in-webassembly) | A function that stays asks for room |
| `wasi:io/streams`, `wasi:io/error`, or `wasi:cli/types` with WASI 0.3 | The program reads or writes |
| `wasi:cli/stdin` and the input stream | The program reads |
| `wasi:cli/stdout` and the output stream | The program writes, or sends to a stream that is 1 or not known, or only to some that nobody has |
| `wasi:cli/stderr` and the output stream | It sends to a stream that is 2 or not known |
| `wasi:cli/exit` | It stops |
| `wasi:cli/environment` and the memory for the arguments | It calls a service for its arguments |
| `wasi:filesystem/types`, with the functions and types that it needs of it | It calls one of `wasi_filesystem` |
| `wasi:filesystem/preopens` | It asks for the folders of the host |
| `wasi:clocks/monotonic-clock` | It asks for the time or waits for one |
| `wasi:io/poll` with WASI 0.2 | It waits for a time |
| `wasi:random/random` | It asks for random bits |

Nobody outside of a component sees the names between its parts, so they are short. Each
export of the module has its number as its name, the memory stands behind them, and the
module takes `read` and `write` as `r` and `w` from `e`, the two halves of `send` as `p` and
`f`, `stop` as `x`, and what it needs for its arguments as `n`, `s` and `b`. The export of the
component has the
name that the world gives it. `write` in the [glue](#streams) stores one byte, so the module
leaves the bits above the lowest eight in the word.

So a component with functions that nobody reaches has the same bytes as one of a module
without them. The [suite](../../tests/compiler/coda/component/README.md) holds the tool to
that. The parts that stay do so as a whole: one load keeps all start data.

The verifier checks every function, even one that nobody calls. Only functions
that stay need compiler support. For example, a discarded function can use
a Linux import or [threads](../graph/threads.md). A `spawn`, `join`, `wait` or `wake`
in any block of a retained function gives `unsupported instruction`.

These are the bytes of whole programs, on 2026-12-28 with wasm-tools 1.264.0 and the
adapter of Wasmtime 52. The adapter always asks for eight interfaces.

| Program | `wasi` and adapter | `compile_wasi` and adapter | `compile_component` | Interfaces |
| --- | --- | --- | --- | --- |
| [example](../../lyren/compiler/examples/example.lyr), which writes a line | 26,450 | 18,501 | 837 | 3 |
| `Hello, sample!` of `lyr new --template s0` | 27,246 | 18,613 | 908 | 3 |
| `//coda/graph:verify` | | 170,313 | 122,136 | 4 |

Without the names of functions, which `wasm-tools strip -a` takes away, the first row has
16,708, 10,061 and 837 bytes. The plain lowerer does not take the last program. Without the
passes that [keep it short](../graph/webassembly.md#a-program-that-stays-short) and the
[shorter instructions](../graph/webassembly.md#shorter-instructions) that one has 220,508
bytes. With an adapter each access compares its address, see
[webassembly.md](../graph/webassembly.md#what-a-host-needs-in-the-memory).

## Streams

The modules in [glue](glue) stand between the program and the streams of the host. Their
text is there to read, and [glue.lyr](glue.lyr) has the bytes. The
[WASI checks](../../.x/wasi_tests.lyr) assemble the text and look for it in a component.
With WASI 0.2 they do this:

- `read` asks the host for up to 4,096 bytes and gives them one by one. The end is -1, and
  the host is not asked again. An error of the stream traps.
- `write` gives each byte to the host at once, so a trap loses nothing. A program that
  writes a lot is slower for it.
- `send` copies up to 4,096 bytes from the memory of the program to the exchange, gives them to
  the host at once and has them flushed. Whoever calls it goes on with the rest. A stream other
  than 1 and 2 gives -9, and one that the host closed or that fails gives -32 or -5.
- `stop` tells the host only whether the status is 0. WASI 0.2 has no other word for it in the
  version that every host has.
- The exchange has a page of its own. The program cannot reach it.

### Streams of WASI 0.3

There a stream is a type of the Component Model, and a future says how it ended. The program
sees the same `read`, `write` and `send` as above, with the same answers. Behind them is this:

- The host answers an operation on a stream at once or with an event later, and
  [settle.wat](glue/settle.wat) waits for that. The component does nothing else in the
  meantime, so no host has to keep more than one call of it.
- The input is one stream from the first `read` to the end.
  [pour.wat](glue/pour.wat) asks its future only then, so a failure comes behind the bytes
  that were there before it, and traps in `read`.
- Each `send` has a stream of its own, see [sink.wat](glue/sink.wat). Only the future says
  that the bytes have arrived and why they have not, and it comes when the stream has ended.
- `stop` has `exit-with-code`, so the host gets the lowest eight bits of the status.
- `run` is `async` in WASI. A function of a world without that word may not wait, so
  [waits.lyr](waits.lyr) refuses one that reaches `read`, `write` or `send`. The other
  functions of the same world do not need the word.

A function is lifted without a callback. With one the host could run two calls of an
instance at a time, but the memory of a program is made for one.

## A memory for both

A program behind the word `front` keeps nothing of its own in its first 12 bytes, and
`next_coda` gives it buffers of its own. So the host can write and read there at once, and no
byte has to go through an exchange. If the program has `run` as its only export and neither
`read` nor `write`, [inner.lyr](inner.lyr) makes one module of it and what stands between it
and the host. With WASI 0.2 that has these functions:

- `run` asks for each output that a `send` names, and for the input if the program reads. A
  stream that no literal names can be both outputs. Then it calls `main`.
- `send` gives up to 4,096 bytes from where they lie to the host and has them flushed. A
  failure of any kind is -1.
- `fd_read` of WASI Preview 1 is the only import that the module can have beside the
  [services of the start](#arguments), the [time and random bits](#time-and-random-bits) and,
  with WASI 0.3, its [files](#files-of-wasi-03) and [connections](#connections-of-wasi-03). It
  gives the number of bytes that the host has put into the first range of its list. The end of
  the input is 0 bytes, and a failure is 1.

The memory is a small module of its own, since the host has to know it before the program
can take `send` from it. Any other module goes through the exchange even with that word.
The six bytes of [front.coda](../../tests/compiler/coda/graph/modules/front.coda) take a
component of 734 bytes this way and one of 1,028 without the word.

With WASI 0.3 the module takes `send` and `fd_read` from the modules of
[above](#streams-of-wasi-03), which use the same first 12 bytes. Then these six bytes take a
component of 938 bytes.

## Files of WASI 0.3

A program behind the word `front` can use files. It imports functions of the module
`wasi_filesystem`, which stands for both interfaces, and [file_calls.lyr](file_calls.lyr) has
their names and inputs. No other tool knows them, so a module with files runs only in a
component.

- `get_directories`, `descriptor_open_at`, `descriptor_stat_at` and eight more are those of WASI
  as the Canonical ABI lowers them. A path is an address and a length in the memory of the
  program, and the last input is the address for the answer. The program stops until the host
  is done.
- `descriptor_read` and `descriptor_write` take a handle, a place in the file as an `i64`, an
  address and a length, and give how many bytes went. A write below 0 goes behind the end of
  the file. If the number is 0, the byte at 1,024 says whether that was a failure, and the word
  at 1,028 which one. Each call has a stream of its own, see
  [fetch.wat](glue/fetch.wat) and [store.wat](glue/store.wat).
- `descriptor_next` puts one more entry of a folder at 1,024, and `descriptor_end` says how that
  stream ended, see [list.wat](glue/list.wat).
- `descriptor_drop` gives a handle back.
- The names that the host gives go around in the bytes from 2,048 to 65,535, see
  [rooms.wat](glue/rooms.wat), and one that is longer is a trap. Those of the open folders stay
  there. So a program with files leaves the first page from 1,024 on to the host, beside the
  first 12 bytes.

The component names only the functions that the module calls and the types that these need.
[files.coda](../../tests/compiler/coda/graph/modules/files.coda), which writes, appends, reads
and lists, takes 3,737 bytes, and
[folders.coda](../../tests/compiler/coda/graph/modules/folders.coda), which only makes a folder,
takes 1,370.

## Connections of WASI 0.3

A program behind the word `front` can have connections over TCP. WASI has a stream for the
callers of a port and two more for the bytes of a connection, and a call that is not done yet
tells later that it is. The program sees nothing of that. It imports functions of the module
`wasi_sockets` that take numbers and say at once what there is, and one that waits:

| Import | Type | What it does |
| --- | --- | --- |
| `tcp_listen` | `(PORT, HOST) -> N` | Open a port. HOST is an address of IPv4 with its first number in the lowest byte, and the port 0 is one that is free |
| `tcp_port` | `(N) -> i32` | The number of the port |
| `tcp_accept` | `(N) -> i32` | The next connection of the port |
| `tcp_connect` | `(PORT, HOST) -> N` | A connection that the host makes from now on |
| `tcp_connected` | `(N) -> i32` | N again once it stands. An error closes it |
| `tcp_receive`, `tcp_send` | `(N, PLACE, COUNT) -> i32` | How many bytes came or went, and 0 for the end of what the other side sends |
| `tcp_close` | `(N) -> ()` | The host forgets the port or the connection |
| `tcp_wait` | `(N, WHICH) -> i32` | The number of an event, or 0 if it is worth to ask again at once. WHICH is 0 for a caller or for bytes that come, 1 for room to send and 2 for the connection itself |
| `tcp_forget` | `(N, WHICH) -> ()` | Nobody waits for that any more. A connection that does not stand yet is gone with it |
| `tcp_next` | `(i64) -> i32` | Wait for the next of these events, or 0 when the [clock](#time-and-random-bits) shows this time. The time 0 only looks |

A result below 0 is the number of Linux for the reason, and -11 says that there is nothing yet.
So one program can wait for many connections and for a time together, as with `poll`. After an
event it asks for the same thing again, and there may still be nothing.

[talk.wat](glue/talk.wat) makes all of this from the calls of WASI, and
[sockets.lyr](sockets.lyr) puts it between the module and the host. It keeps what it knows of a
connection in a memory of its own, see [notes.wat](glue/notes.wat), so the program gives
nothing of its memory for that. The bytes themselves go from the program to the host without a
stop there. A component has all of it as soon as the module calls one of these functions:
[talk.coda](../../tests/compiler/coda/graph/modules/talk.coda), which calls each of them and
talks to itself, takes 4,360 bytes.

The host has to give the program a network. In Wasmtime `-S inherit-network` does, and without
that `tcp_listen` and `tcp_connected` give -13.

## Time and random bits

A program behind the word `front` can import three more functions. No other tool knows their
modules.

| Import | Type | Function of the host |
| --- | --- | --- |
| `wasi_clocks`, `monotonic_clock_now` | `() -> i64` | `now` of `wasi:clocks/monotonic-clock`, the nanoseconds of a clock that never goes back |
| `wasi_random`, `get_random_u64` | `() -> i64` | `get-random-u64` of `wasi:random/random`, 64 bits that nobody can guess |
| `wasi_clocks`, `monotonic_clock_wait_until` | `(i64) -> ()` | Sleep until that clock shows so many nanoseconds. A time that is over does not wait |

A number needs no memory, so [figures.lyr](figures.lyr) is nearly all that they take. Both
versions of WASI have the first two with the same types, and the module gets them as the host
has them. The wait is not the same:

- WASI 0.3 has `wait-until` in the same interface. It is an `async func`, and the component
  calls it as one that returns when it is done.
- WASI 0.2 gives a `pollable` for the time with `subscribe-instant`, and `wasi:io/poll` waits
  for that. [rest.wat](glue/rest.wat) calls both and gives the `pollable` back.

[figures.coda](../../tests/compiler/coda/graph/modules/figures.coda), which calls all three
and copies its input, takes 1,743 bytes with WASI 0.2 and 1,679 with 0.3.
[wait.coda](../../tests/compiler/coda/graph/modules/wait.coda) has no stream and takes 697 and
568.

## Arguments

A module asks for its arguments with the [services of the
start](../graph/imports.md#services-of-the-process) `argc`, `arg_size` and `arg_copy`, as it
does on every other system, and with the same traps. The host has them as a list of texts:

- At the first question the host puts all of them into a memory of their own, the
  [shelf](glue/shelf.wat). It grows as far as they need, up to 64 MiB, and more than that is
  a trap. The program cannot reach it, and its own memory stays as large as it says.
- [arguments.wat](glue/arguments.wat) says how many there are, how long one is and which byte
  stands at a place of it. `arg_copy` is a loop in the module over these bytes, see
  [services.lyr](../graph/services.lyr). It asks for the length first, so it traps before it
  writes.
- `start exit` takes the lowest eight bits of its input and ends as `stop` does. With WASI 0.3
  the host gets all eight.

## Calls

The host keeps an instance between two calls. Each call starts with all of the `room`, and
no host goes on after a trap. The memory keeps its bytes, and the budget of `spend` is one for
all calls. `lyr build` lifts its programs without `spend`, since a host has a limit of its
own. `next_coda` gives all memory of a call back in the `cabi_post_NAME` of its worlds.

## Refusals

The tool prints one line and ends with status 1. N counts the bytes from the start of the
world.

| Line | Reason |
| --- | --- |
| `W1@N` | Another word or sign belongs there |
| `W2@N` | A name is no list of words with `-` between them, each with a small letter in front, or has more than 96 letters |
| `W3@N` | The type is none of those above |
| `W4@N` | The name or the interface is there already, or an export starts with `cabi-` |
| `W5@N` | The package has no version, or the interface or its version is unknown. All interfaces have the same version of WASI 0.2 or 0.3, and those for files and connections have 0.3 |
| `W6@N` | There are too many functions, inputs or letters |
| `W7@NAME` | The module or the world of the source does not export the function |
| `W8@NAME` | The function has other types there than in the world, or an import takes a range or a hidden length |
| `W9@NAME` | The module imports the function, and the world does not. `read`, `write`, `send`, `stop` and `arguments` stand for the interfaces that they use. A function of `wasi_filesystem`, `wasi_sockets`, `wasi_clocks` or `wasi_random` has its own name, also if that module has none like it |
| `W10@NAME` | The function has a string, and the module has no memory |
| `W11@NAME` | The function reaches a stream of WASI 0.3, and the world does not say `async func` |
| `P...`, `G...` | The [module](../graph/README.md) is wrong. N counts from the start of the world here too |
| `unsupported size` | The [work](../graph/README.md#refusals) for the whole module and one unit for every 200 bytes of start data are more than 780,000, or what stays is too large for [`compile`](../graph/README.md#compile-a-module) in another way |
| Other `unsupported ...` | As for [`compile`](../graph/README.md#compile-a-module), for what stays |

## Files

| File | Contents |
| --- | --- |
| [component_main.lyr](component_main.lyr) | The program |
| [room.lyr](room.lyr) | Where it keeps the world |
| [world.lyr](world.lyr), [scan.lyr](scan.lyr) | The world, read from its text, and the bytes and words of that |
| [live.lyr](live.lyr) | What stays, and whether the world has what that asks for |
| [waits.lyr](waits.lyr) | Whether a function that reaches a stream of WASI 0.3 may wait |
| [outer.lyr](outer.lyr) | The sections around the module |
| [wasi.lyr](wasi.lyr), [glue.lyr](glue.lyr) | The interfaces of the streams and of the end, and the small modules in front of them |
| [flows.lyr](flows.lyr) | The streams of WASI 0.3 and their modules |
| [files.lyr](files.lyr), [file_calls.lyr](file_calls.lyr) | The files of WASI 0.3: what stands between the module and the host, and the functions that a module can import |
| [sockets.lyr](sockets.lyr) | The connections of WASI 0.3, both of these things |
| [interface_types.lyr](interface_types.lyr) | The types of the interfaces for files and for connections |
| [figures.lyr](figures.lyr) | The interfaces of the time, of a wait and of random bits |
| [inner.lyr](inner.lyr) | The module of a program that shares its memory with the host |
| [environment.lyr](environment.lyr) | The interface of the arguments, and the modules that keep and find them |
| [part.lyr](part.lyr) | One section, and the numbers of its things |

[abi]: https://github.com/WebAssembly/component-model/blob/main/design/mvp/CanonicalABI.md
