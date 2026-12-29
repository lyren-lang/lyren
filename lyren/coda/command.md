# Commands of WASI

[`next_coda`](README.md)

An `I` behind the `P` of a request asks for a program whose host is WASI, and a `J` for one
in a [component](files.md#a-component). Then [compile_wasi](../../coda/graph/webassembly.md)
with the line `front` makes a module of WASI Preview 1 from it. The source is the same as
for a processor, and so is what it prints. The module is not: there a runtime waits in each
file, and here each byte goes over a network.

## Where things stand

[command.lyr](command.lyr) has the addresses. No part of the module asks for more memory while
it runs.

| Address | What is there |
| ---: | --- |
| 0 | The range that a `send` gives to the host, and how much of it the host took |
| 12 | 1 while a statement writes to the error output |
| 16 | How many bytes wait |
| 20 | The bytes that wait, 4,096 at most |
| 4,160 | The texts of the source, and its [tables](tables.lyr) |
| Behind these | The heads of the heap, the frames, and the heap up to the end of the memory |

## Output

A call of the host costs about as much as writing a hundred bytes to the memory, but the code
that keeps a buffer for the whole run costs bytes in each module, and a trap would lose what
waits in it. So nothing waits longer than its statement:

- A text goes to the host from where it lies. `println "Hello, World!"` is one text with the end
  of its line in it, so that program needs no buffer.
- A text with holes comes in pieces. The holes have their values before the first piece goes out,
  so nothing that can trap runs in between. If a hole shows a number, the pieces wait in the
  buffer and go out with the last one.
- `log` shows a text as a source has it, with `\n` for the end of a line. The compiler
  [spells](spelled.lyr) what it knows. The code that looks at each character as the program
  runs is only in a module that logs a text from elsewhere.
- A piece of up to eight characters is a number in the call, or two, and needs no place in
  the memory.
- `value ()`, which a program without a result shows at its end, goes the way of its other
  output.

If the host does not take the bytes, the module traps. A program for a processor ends with a
status there, and says as little.

## Texts

A `str` is two words here, as in every other mode: where its bytes start and how many there
are. So a part of a text is no copy, and [text_rt.lyr](text_rt.lyr) looks only whether both ends
are between characters. A `string` is the address of a record with its length in front, which
[data.md](data.md) describes.

## Nodes

Elsewhere the nodes of a sum that holds itself, as a list, stay until the program ends. In a
command they are blocks like those of a box, and their owner gives them back, see
[nodes.lyr](nodes.lyr). A sum with a single constructor that has a payload keeps no tag in its
nodes, so `cons (1, rest)` takes 8 bytes and not 16.

A drop that calls itself for each node goes as deep as the list is long, unless that call is
the last thing it does. So the drop of a node reads its parts, gives the block back and ends
with the drop of the last part. A list of a million nodes needs no stack for that.

The depth of all other calls is a matter of the engine. It has a stack of its own and traps at
its end. The frames of functions that call themselves and wait have about 1 MiB together. They
end at the address 1,048,576 where they can, since an address below it is a number of three
bytes in the module.

## Input

`gather_input` and its kin read with `fd_read` of the host. The import has
[reach](../../coda/graph/imports.md) into the memory, since the host writes there. Each error is
`5` here, for a command keeps no table of the numbers of its host.

Each argument comes from `args_get`, which writes all of them behind the heap at once. The
first question of the program asks for that, see [arguments_rt.lyr](arguments_rt.lyr) and
[host.md](host.md#arguments).

[files.md](files.md) has the files, the time and the random bytes.

## Functions that can fail

No value is a function that can fail, since a reference in Coda has one list of results. Such a
function is an input only where its call names it, also with its first inputs as in
`regex.fold (counted 3) 0 text x`, see [partials.lyr](partials.lyr). A `let` may give it another
name first, and so may one for a lambda that cannot fail and goes where a function may, see
[known_callees.lyr](known_callees.lyr).

## What it refuses

A form without a lowering is `unsupported` with its place, as elsewhere, and there is no other
compiler that could take over. So this list matters more here than for a program of a
processor:

- `process` and `net`, whose effects a command does not have, files in a
  [component](files.md#a-component), and handlers that the program writes for its own effects.
- A closure that owns something, and a lambda that captures the name of a [function that can
  fail](#functions-that-can-fail).
- `div` and `rem` of `i128`, and the checked operations of `u128` and `i128`.
  [long_ints.lyr](long_ints.lyr) has the other ones.
- A name with `mut` in an arm of a sum without nodes. In `some (n : mut u32)` it is fine, and
  so is `element (_, (later : mut list))`.
- An assignment that fills a place of an owner while a part of it may have
  [moved out](parts.lyr).
- A [part](parts.lyr) that moves out of a record with more than 31 parts that own something.
