# Imports

[Wire v1](README.md)

An import is a function whose code is somewhere else: a system call, a symbol for the
linker or a function of a WebAssembly host. `call` uses its name like that of any other
function. This module writes a line with a system call of Linux.

```json
{"version":1,"memory":1,"data":[[16,"68656c6c6f0a"]],"imports":[
  {"name":"write_out","from":["linux",1],"args":["i32",["flat","r",["arg",2,1]],"i64"],"results":["i64"],"reach":"args"}
],"exports":["main"],"functions":[
  {"name":"main","results":["i32"],"blocks":[
    {"args":[],"body":[["const","i32",1],["const","i32",16],["const","i64",6,0],["call","write_out",0,1,2],["const","i64",0,0],["lt_s",3,4]],"end":["return",5]}
  ]}
]}
```

## Form

The field `imports` stands behind `memory`, `room` and `data`. It is a list with at least
one import, and a module without any leaves it out. The fields of an import stand in this
order:

| Field | Contents |
| --- | --- |
| `name` | A name. Imports and functions have distinct names, and both count for the limits of names |
| `from` | Where the code is |
| `args` | The types of the inputs as foreign code gets them, 128 at most |
| `choose` | Only for [two outcomes](#owned-memory) |
| `results` | No type or one, and beside it owners and states |
| `reach` | `"args"`, `"memory"` or `"all"`, see [below](#what-a-module-promises) |
| `stack` | How many bytes of the stack the code takes at most, from 1 to 2147483647. Only with `["c",symbol]`, and it can be left out, see [below](#the-stack-of-a-function-of-c) |

| `from` | Means |
| --- | --- |
| `["linux",n]` | System call n of the target, from 0 to 2147483647. At most six inputs that are not hidden, and an `i64` as the result |
| `["c","symbol"]` | An identifier of C, whose case counts |
| `["wasm","module","name"]` | An import of the WebAssembly module. Both strings have printable ASCII without `"` and `\`, and can be empty |
| `["start","service"]` | One of the four [services of the process](#services-of-the-process) |

| Type | Value in Coda | Foreign code gets |
| --- | --- | --- |
| `"i32"`, `"i64"` | The same | The word. A system call of Linux gets zeros above an `i32` |
| `"f32"`, `"f64"` | The same [float](floats.md) | All of its bits, for `c` and `wasm` only |
| `"s8"`, `"s16"`, `"u8"`, `"u16"` | An `i32` | The low bits, extended by their sign or by zeros. A result is extended before Coda sees it |
| `["flat",mode,length]` | An `i32`, the address where the range starts | The range. It may read one with the mode `"r"`, and also write one with `"rw"` |
| `"hidden"`, `["hidden","i64"]` | An `i32`, an `i64` | Nothing. Such an input serves as a length |

A length is a number of bytes from 0 on, or `["arg",k,s]`. That is input k, read without a
sign, times s, which is 1 or more. Input k has the type `i32`, `i64` or a hidden one, and
can stand behind the range. A range needs a module with `memory`. It cannot be a result,
and neither can a hidden type. If a range is not in the memory, the call is a trap and
foreign code does not run. An empty range may start at the end of the memory and not
behind it, as in `copy`.

## Owned memory

An import can take and give [owned memory](owned.md). Only `verify` and `convert`
take such a module.
[Section 3.4](../.x/spec/host.md#34-owned-memory-at-the-boundary) of the specification says what
that means. This declares `malloc` and `free` of C:

```json
"imports":[
  {"name":"take","from":["c","malloc"],"args":["i64","state"],"choose":"not_zero","results":["or",[["ptr",16],["own",0,["at",["in",0],1],"give"],["state",[0,0,["at",["in",0],1],"w"]]],["state"]],"reach":"args"},
  {"name":"give","from":["c","free"],"args":["ptr",["hidden","i64"],["own",0,["at",1,1],"give"],["state",[0,0,["at",1,1],"w"]]],"results":["state"],"reach":"args"}
]
```

| Type | Foreign code gets or gives |
| --- | --- |
| `"ptr"`, `["ptr",align]` | The address |
| `["own",p,size,by]`, `"state"` and `["state",grant...]` | Nothing. A bare `"own"` says too little here |

An object that foreign code made has the name of an import as its `by`, and a call of that one
ends it. `["or",outcome,outcome]` has two lists of results, and then `choose` says which
result of the foreign code leads to the first one: `"zero"`, `"not_zero"` or
`"not_negative"`. One of the lists begins with that result. If both have it, its type is the
same, and `"not_negative"` needs one with a sign, so none of `"u8"`, `"u16"` and the floats. A
pointer is never null, so only the first outcome of `"not_zero"` has one. `invoke` calls such
an import. [The rules of ownership](owned.md#imports) say what a call has to show.

## Services of the process

A program gets its arguments and its end from the process that it runs in. The
[contract](../.x/spec/extensions.md#f0) says what these services do. It gives them no names,
so the names and types here are a choice of this format.

| `from` | `args` | `results` | What it does |
| --- | --- | --- | --- |
| `["start","argc"]` | `[]` | `["i32"]` | Say how many arguments there are. The first one is the name with which the program was called |
| `["start","arg_size"]` | `["i32"]` | `["i32"]` | Say how many bytes the argument with this index has, without the zero that ends it |
| `["start","arg_copy"]` | `["i32",["flat","rw",["arg",2,1]],"i32"]` | `[]` | Copy the first bytes of that argument to the range, as many as the last input says |
| `["start","exit"]` | `["i32"]` | `[]` | Write the output that waits and end the process with the lowest eight bits as its status. Nothing behind the call runs |

An import has exactly these types, or it is refused (P13). The first index is 0. These calls
trap, and no byte of the memory has changed then:

- an index that is not below `argc`, read without a sign,
- an `arg_copy` of more bytes than the argument has, so the zero is out of reach, too,
- an `arg_copy` to a range that is not in the memory.

A copy of no bytes still needs an index of an argument. Arguments are bytes in any encoding,
and they stay the same as long as the program runs. A service calls no export and touches
nothing but its range, so `"args"` is the right reach. This writes the second argument if it
has at most 65,536 bytes:

```json
{"version":1,"memory":1,"imports":[
  {"name":"size","from":["start","arg_size"],"args":["i32"],"results":["i32"],"reach":"args"},
  {"name":"take","from":["start","arg_copy"],"args":["i32",["flat","rw",["arg",2,1]],"i32"],"results":[],"reach":"args"}
],"exports":["main"],"functions":[
  {"name":"main","results":[],"blocks":[
    {"args":[],"body":[["const","i32",1],["const","i32",0],["call","size",0],["call","take",0,1,2]],"end":["jump",[1,1]]},
    {"args":["i32"],"body":[["lt_u",3,2]],"end":["switch",4,[[0,3]],[2]]},
    {"args":[],"body":[["load8",3],["write",5],["add",3,0]],"end":["jump",[1,6]]},
    {"args":[],"body":[],"end":["return"]}
  ]}
]}
```

## What a module promises

| Reach | What the foreign code may do |
| --- | --- |
| `"args"` | Touch the ranges among its inputs until the call ends, and no other memory |
| `"memory"` | Read and write the whole flat memory, also after the call has ended |
| `"all"` | The same, and call exports |

So a function that gets a list with addresses in it needs `"memory"`, and so does one that
keeps the address of a range. The start of the memory comes to it as a range of 0 bytes at
address 0. With `"args"` an address that is passed as a plain `i32` grants no range.

After the call foreign code counts as another [thread](threads.md#what-threads-share). The
next call of an import, atomic form or fence orders what it has written until then. A plain
load gives the old or the new value of each byte, so read a word that foreign code will
change with [`atomic_load`](atomics.md).

Nobody can check the types, the reach or the stack, so whoever writes the import has to know
them. Write `"all"` if you do not know the reach, and leave out a `stack` that you do not
know.

## The stack of a function of C

A function of C runs on a stack that is not the one of the module, and nothing here shows how
much it takes. An import can state that:

```json
{"name":"sort","from":["c","sort_words"],"args":[["flat","rw",["arg",1,4]],"i32"],"results":[],"reach":"args","stack":65536}
```

The function takes at most so many bytes, with all that it calls. The place to return to
counts, and inputs without a register do not. A compiler can say how much one function takes,
as `-fstack-usage` of GCC does. If it calls others, add up the deepest way through them.

A module with a `room` only becomes a program if the stack cannot be full. So each of its
imports of C needs a `stack`, and it gets [a refusal](../system/README.md#functions-of-c)
otherwise. In any module the program [makes sure at its start](../system/README.md#the-stack-of-c)
that the stack reaches as far as the imports state. It ends there if it does not.

## Refusals

These come beside the [others](README.md#refusals). Each stands behind the part of the text
that is wrong, and one about a length, a system call or a service behind the list that shows it.

| Code | Reason |
| --- | --- |
| P2 | A symbol that is no identifier of C, or another character in a name for WebAssembly |
| P3 | A system call or a `stack` above 2147483647 |
| P5 | A second import or function of one name, or an export that names an import |
| P8 | An empty list of imports, or an unknown origin, service, type, mode, reach or choice |
| P9 | A symbol, or a name for WebAssembly, with more than 4,096 letters |
| P11 | More than one result beside owners and states, or a range or a hidden type as the result |
| P12 | A length that names no input, a narrow one or a range, or a factor of 0 |
| P13 | A system call with more than six inputs that are not hidden, with a float, or with another result than one `i64`. A [service](#services-of-the-process) with other types than its own. A `stack` of 0 bytes, or of another origin than C. Two outcomes without a `choose` that fits them, or a `choose` without those |
| G1, G2 | A place in a type for owned memory that names nothing, or something of another type, as in `G1@imports.take` |
| G6 | A tail call to an import. Foreign code has another convention, so call it and return |
| G7 | A range in a module without memory. The refusal names the import, as in `G7@imports.write_out`, and comes before those of the functions |
| G10 | A [reference](references.md) to an import, since foreign code has another convention |

A call has to give the values that the table of types states (G2, G3).

## What each tool does

| Tool | With imports |
| --- | --- |
| `verify` | Checks all of the above |
| `evaluate` | Checks the module and answers `inconclusive import` before the run starts, also if nothing calls the import. It knows no foreign code, and a run finds all imports [before it starts](../.x/spec/extensions.md#f0) |
| `optimize` | Keeps all imports in their order, also those that nothing calls |
| `x64_linux`, `aarch64_linux`, `riscv64_linux`, `loongarch64_linux`, `ppc64le_linux`, `s390x_linux` | [Bind](../system/README.md#imports) each `["linux",n]` and `["start",service]`. On x86-64 seven numbers stand for [workers](../arch/x64/README.md#workers). A module with another origin is an `unsupported imports`, also if nothing calls that import |
| `aarch64_macos` | [Binds](../system/README.md#imports) each `["start",service]` and leaves each `["c",symbol]` without the reach `"all"` to [the linker](../system/README.md#functions-of-c), including both together. Any other origin is an `unsupported imports` |
| `x64_linux`, `aarch64_linux`, `riscv64_linux`, `loongarch64_linux`, `ppc64le_linux`, `s390x_linux` (with `c`) | Leave each `["c",symbol]` without the reach `"all"` to [the linker](../system/README.md#functions-of-c), and refuse any other one. On Linux no module has a symbol and a service |
| `x64_windows` | Calls each `["c",symbol]` that is a [function of Windows](../system/README.md#functions-of-windows) in its table. Another symbol is an `unsupported import of an unknown function`, and any other origin an `unsupported imports` |
| `compile` | [Calls them](#in-webassembly) if all come from `"wasm"`, and answers `unsupported imports` otherwise |
| `compile_wasi` | [Calls](#in-webassembly) the functions of WASI Preview 1 from `"wasm"` and binds each `["start",service]`, and answers `unsupported imports` otherwise |
| `compile_component` | [Leaves out](../component/README.md#what-stays) each one that nothing in its world reaches, whatever its origin. It calls the others if they come from `"wasm"` and the module `$root` |
| `narrow` and every other lowerer for a processor | `unsupported imports` |

The [work](README.md#refusals) for an import is that of its cells and sixteen more. It has
five cells for each input, one for its type and one for each letter of its origin.

## In WebAssembly

An import `["wasm",module,name]` becomes an entry of the import section with these two
names. Its type has an `i64`, `f32` or `f64` for each of these and an `i32` for everything else,
without the hidden inputs. The entries stand behind those for `read` and `write`, in the order of the
text, and an import that nothing calls has one too. WebAssembly permits two entries with one
name, so a module can import `env.read` and also use `read`.

Before a call the compiled code traps if a range leaves the memory. It computes the length
and the end in 64 bits, and compares an `i64` with the largest count that can fit before it
multiplies. So nothing wraps, and a range of no bytes can start at the end of the memory.
Then it extends the narrow inputs, and behind the call a narrow result.

**A library.** `compile` makes a library of a module with imports. The host keeps one
instance for each load, whose memory stays between the calls. Each export goes through a
small function of [library.lyr](library.lyr) with these rules of the
[contract](../.x/spec/extensions.md#f0):

- Each call from outside starts with the full `room`, also a call from within an import.
  The room of the call around it comes back afterwards.
- No export runs after a trap or an exhausted budget. It traps at once.
- An import with the reach `"all"` can call an export. One with another reach promised not
  to, so that export traps.

The compiled code cannot see that the host itself failed inside of an import with the reach
`"all"`. Such a host has to drop the instance. The budget of `spend` belongs to the instance,
so no call renews it. A module without imports has none of this. Its host makes a new
instance for each run.

**A command.** `compile_wasi` takes the 46 functions that the
[list for WASI Preview 1](../.x/spec/wasm.md#wasi-preview-1) names, each with the types from
there. The result can be a `"u16"`, since every error number fits. For another module or
name it prints `unsupported WASI import`, and for other types `unsupported WASI signature`.
Most of them read addresses from a list in the memory, which needs the reach `"memory"`. This
writes six bytes:

```json
{"version":1,"memory":1,"data":[[16,"2000000006"],[32,"68656c6c6f0a"]],"imports":[
  {"name":"put","from":["wasm","wasi_snapshot_preview1","fd_write"],"args":["i32",["flat","r",["arg",2,8]],"i32",["flat","rw",4]],"results":["u16"],"reach":"memory"}
],"exports":["main"],"functions":[
  {"name":"main","results":[],"blocks":[
    {"args":[],"body":[["const","i32",1],["const","i32",16],["const","i32",0],["call","put",0,1,0,2]],"end":["return"]}
  ]}
]}
```

The range among the inputs is the list of buffers. That a buffer lies in the memory is not
checked here, since no input says where it is.

`compile_wasi` also binds the four [services of the process](#services-of-the-process)
(`["start","argc"]`, `["start","arg_size"]`, `["start","arg_copy"]` and `["start","exit"]`)
to WASI Preview 1 (`args_sizes_get`, `args_get` and `proc_exit`). Argument services share the
private scratch page behind user memory (refusing 65,536 pages with `unsupported memory`),
grow linear memory behind that page when argument vectors exceed it while keeping user
accesses bounded to the declared memory, and trap before writing any byte on an out-of-range
index, overlong copy or out-of-bounds destination. `exit` passes the lowest eight bits to
`proc_exit` and never resumes.

## What a pass may assume

A call of an import counts as one that writes memory, uses the streams, traps and may never
come back, whatever its reach is. So it keeps its place and all of its inputs, no pass drops
or shares it, and a load behind it does not get a value from in front of it. An import with
the reach `"all"` can also call an export while the module runs. A pass that uses the narrower
reach `"args"` has to keep the ranges out of what it knows.

`given` follows a number through the memory if the only export stores it and then calls the
one function that loads it. No call of an import may stand between the two. If an import calls
the export once more, both do the same again. In a module that also starts
[threads](threads.md) nothing goes this way.

[Suite 52](../../tests/compiler/coda/graph/README.md#imports-behind-the-passes) puts a
function in the place of the import behind the passes, which does all that the reach allows.

## In the cells

[imports.lyr](imports.lyr) has the form. An import stands in front of the functions, at
`imports.first`, and starts like a function without blocks. So `names.code`, `code.inputs`
and `code.results` give the types of its values, and `code.is_import` tells it from a
function. A tool that can call imports starts its walk over the functions at `imports.stop`
and not at `places.code`. [boundary.lyr](boundary.lyr) reads them.
