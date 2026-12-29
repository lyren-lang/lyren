# Values in WebAssembly

[Compile a module](README.md#compile-a-module) · [Vectors](vectors.md#in-webassembly) · [Floats](floats.md#in-webassembly)

WebAssembly has a stack for what comes next and locals for everything else. Coda gives each
value a number and says nothing about a place. `compile`, `compile_wasi` and
`compile_component` choose the place for each value and the shortest code for each
instruction. So a browser gets fewer bytes, and its first compiler, which keeps every local in
memory, has less to do.

The tables hold one function at a time. After verification, [wasm.lyr](wasm.lyr)
finds its blocks again and [restores](restore.lyr) dominators and value types
from the checked code. WASI and components use the same walk. A component
[packs the functions it keeps](../component/live.lyr) before this walk, so
the block addresses are new but the instructions and callee signatures stay
the same.

This is the loop of a function that adds the numbers of a table:

```text
b2:  v6 = const 63; v7 = and v3 v6          local.get 1  i32.const 63  i32.and
     v8 = const 4;  v9 = mul v7 v8          i32.const 2  i32.shl
     v10 = const 16; v11 = add v9 v10       f32.load offset=16
     v12 = load32 v11; v13 = from_bits v12
     v14 = fadd v4 v13                      f32.add
     jump b1 v16 v14                        local.set 2
```

- [Where a value waits](#where-a-value-waits), [locals](#locals),
  [values with one local](#values-with-one-local) and [block results](#a-block-with-a-result)
- [Shorter instructions](#shorter-instructions), [checks](#checks-that-the-engine-makes),
  [branches](#branches) and [texts](#texts)
- What the whole module shares: [room](#room), [constants, types and
  functions](#one-place-for-many-functions)
- [A module that is long](#a-module-that-is-long)
- [A program that stays short](#a-program-that-stays-short) and [what it brings](#what-it-brings)

## Where a value waits

[trees.lyr](trees.lyr) goes through each block from its end, just as the code comes out but
backwards. [uses.lyr](uses.lyr) counts first who takes what, and [slots.lyr](slots.lyr) keeps
what both find:

| A value | Waits |
| --- | --- |
| With one use, in its own block | On the stack, if its instruction can stand right in front of the one that takes it, or below what comes between if all of that leaves the stack as it was |
| With several uses in its own block, whose first use could take it like that | In a local. `local.tee` sets it and leaves it on the stack |
| A literal | Nowhere. It is written again for each use, or [all with the same bits](wire.md#constants-in-webassembly) share a local that has them from the start of the function |
| Any other one that somebody takes, and each input of a block | In a local |
| That nobody takes and that only computes | Nowhere. Its instruction is left out |

The [common word operations](words.lyr) have one result each. A scalar
literal reads nothing. For the others, every cell after the opcode and
before the next instruction names an operand. If a [shorter operation](short_ops.lyr)
replaces the last literal, its value still has a use, but that use
cannot pay for a local to hold the original constant.

Other instructions use the [operand lists](code.lyr). A call through a
reference takes a value before its list. A narrow store can discard
a mask before its operands are counted. Neither changes the address of
the next instruction.

An instruction that moves to its use takes others with it. What it may pass depends on what
it does:

| Its instruction | May pass |
| --- | --- |
| Only computes, such as `add` or `fmul` | Everything |
| Reads the memory or the room, or can trap | Others like it, but nothing that writes, calls or pays |
| Calls | What computes, and a `leave`, which has no code in most modules |
| Writes or pays | Only what computes |

So a trap still comes behind each `write` in front of it, and a load sees what it saw. On the
edges of a switch only what computes moves, since just one of them is taken.

## Locals

Values whose uses are over give their local to others of the same type. A value that another
block uses keeps its local for all blocks that its own dominates, and two blocks of which none
dominates the other give out the same ones. An instruction gives back the local of its result
before its operands take theirs, so a number that a loop counts up stays in one place.

The constants that [locals.lyr](locals.lyr) gives a local have the first ones of their type,
and no other value takes those.

An edge has all of its values on the stack before it sets an input. An input with the local of
the value that comes there needs no move.

## Values with one local

[mates.lyr](mates.lyr) looks for such inputs before any value has a local. It takes the edges
back to a loop first and then all others, and asks for each value on an edge whether it can live
where the input lives. They can if none of the two is alive where the other one gets its value.
A value counts as alive up to the last place where an instruction that reads it can stand, since
one that waits on the stack stands later than in the module:

```text
b1: k          t = lt_u k n; switch t ...
b2:            k2 = add k 1; p = mul k k2; s2 = add s p; jump b1 k2 s2
```

Here `mul` reads k behind the place where k2 begins, so they have two locals. Without that
product they have one, and the edge moves nothing. Values that share a local are a set, and two
sets become one if this holds for each pair of them.

The table for this has two bits for each value and block. A function that needs more than
256 KiB of it, or more work than its bytes allow, goes on without.

## A block with a result

[carried.lyr](carried.lyr) lets one input of a join stay on the stack. The `block` around the
join then has a result, and no edge has to set it:

```text
block (result i32)
  ...  i32.const 1  br 0
  ...  local.get 2
end
```

It counts what that saves and costs on each edge. A `br_if` that sets nothing else would have to
become an `if`, for example. The same goes for an `if` with an `else`.

## Shorter instructions

[instructions.lyr](instructions.lyr) writes an operation with what waits for it on the stack:

| In Coda | In WebAssembly |
| --- | --- |
| A load or a store at `x + n`, where [reach.lyr](reach.lyr) and [spans.lyr](spans.lyr) show that the sum stays below 2^32 | `x` with n in the offset of the access. That sum has 33 bits and would not begin again at 0 |
| `from_bits` of a `load32` or `load64` | `f32.load`, `f64.load` |
| A `store32` or `store64` of `bits` | `f32.store`, `f64.store` |
| `extend_u` or `extend_s` of a load, a store of `wrap` | The load or the store of an `i64` with fewer bytes |
| `store8 p (and x 255)`, `store16 p (and x 65535)` | The store without the mask |
| `write x`, where spans.lyr shows that x is below 256 | The call without a mask |
| `x = 0` | `i32.eqz`, `i64.eqz` |
| `x = 1` for a value that can only be 0 or 1 | Nothing, or `i32.eqz` for `x = 0` |
| A `switch` or a `check` on a word that is not 0 | The word itself |
| A product with 2^k, a quotient by 2^k, a remainder of 2^k | `shl`, `shr_u`, `and` |
| `x >> k << k`, and `x / 2^k * 2^k` | One `and` |
| `x + 64`, `x - -64`, `x < 64` and the like | `x - -64`, `x + -64`, `x <= 63` |

A signed number has seven bits in each byte, so 64 takes two bytes, but -64 and 63 take one.
[short_ops.lyr](short_ops.lyr) finds the last three rows.

[truths.lyr](truths.lyr) finds the values that can only be 0 or 1. A comparison is one.
For the input of a block and the result of a call it looks at the whole module: all could be
one at first, and each function takes that back for what gets another number, until nothing
changes. If 16 rounds do not settle the results, or if the module [is
long](#a-module-that-is-long), the writer assumes nothing about call results. It still checks
local values.

For each of the first eight results a bit records whether every exit still
allows that shortcut. Intersecting the bits can only clear them. Once none
remain, the next round skips the body using its [address](#one-place-for-many-functions).
A tail call to the same function cannot clear any bit still in the running
intersection.

The writer finds the end and first value of each block in one walk.
Every [verified operand](sight.lyr) precedes its use in the text, even
across blocks. A sweep therefore sees each change in time unless an edge
changes an input of the current block or an earlier one. Only then does
the writer need another sweep. There is no edge back to the entry, so
one block always takes one sweep. If the last allowed sweep changes
anything, the writer still clears all inputs and evaluates the
instructions once more.

A signed division by a literal other than -1 needs no code around it, for only that one is no
division in WebAssembly.

## Checks that the engine makes

An access behind the end of the memory traps in WebAssembly as it does in Coda, so no code
compares an address. Only a command [with a page for its host](#what-a-host-needs-in-the-memory)
has to.

A `check` in front of an access says something else, as a rule: that an index is below the
length of its array. [engine_checks.lyr](engine_checks.lyr) leaves it out if the last bytes of
the array are the last of the memory, since both then trap for the same indices. The index and
the address can be sums of sums. Nothing that somebody could see may stand between the two, such
as a `write` or a call. A store may, since what the memory holds [after a
trap](../.x/spec/semantics.md#joined-checks) is no part of a run.

```text
v2 = const 97; v3 = lt_u v0 v2; check v3
v4 = const 65436; v5 = add v0 v4; v6 = load32 v5      local.get 0  i32.load offset=65436
```

A program has its first array there if the [lifter](../lift/README.md) got an `E`.

All other checks of a function that fail leave [one block](escape.lyr) with an `unreachable`
behind it. That is a `br_if` of two bytes for each of them, in place of an `if` with an
`unreachable` of its own.

## Addresses that lie close together

The parts of a record or of a frame have the same word and numbers that differ little. A frame
at 465,544 needs three bytes for the number of each access. If the first sum stays in a local,
the ones behind it start from there with one byte:

```text
v2 = add v0 v1(465544); store32 v2 v5     local.get 0  i32.const 465544  i32.add  local.tee 2
v3 = add v0 v1(465548); store32 v3 v6     local.get 2  local.get 6  i32.store offset=4
```

[near.lyr](near.lyr) keeps the sum if that makes the module shorter. For that it reads the next
200 instructions of the block. The access of the sum also shows that it lies in the memory, so
the offset cannot go past 2^32. That holds in all blocks behind it, too, where nobody may know
as much about the word alone. A `check` that bounds a sum shows the same, and an access can
start from such a sum if it cannot start from the word.

## Branches

| In Coda | In WebAssembly |
| --- | --- |
| A switch or a `check` on a comparison | The comparison, or its opposite for a word |
| An edge of a switch that sets nothing | `br_if` |
| A jump to the block that comes next, a `return` at the end of a function | Nothing |
| A function that ends inside of a loop | The loop has the type of the result, so it needs no `return` and no `unreachable` behind it |
| A switch with two blocks that nobody else reaches | `if` with `else`, whose first arm is the one that needs no `i32.eqz` |
| A block behind another one, each with a test of the same word against a literal | One `br_table`, if the literals lie close together |

[branches.lyr](branches.lyr) finds the chains for the last row. C0 writes a `match` with many
cases like that.

## Texts

A program that writes a line often stores its letters word by word. [texts.lyr](texts.lyr) puts
literals that stand side by side into fewer and wider stores. The last one may write some bytes a
second time:

```text
store32 p "hell"            i64.store           "hello wo"
store32 (p + 4) "o wo"      i32.store offset=7  "orld"
store16 (p + 8) "rl"
store8 (p + 10) "d"
```

## Room

`enter` and `leave` used to read and write a global. [room_inputs.lyr](room_inputs.lyr) gives a
function what is left of the room as one more input instead, if it can tell how much each of its
blocks has taken. `leave` then has no code, and `enter 24` is a comparison:

```text
enter 24            local.get 1  i32.const 24  i32.lt_u  br_if 0
call f x            local.get 0  local.get 1  i32.const 24  i32.sub  call f
leave 24
```

A function that every call starts with as much room needs no input, and
[its number](room_code.lyr) is a literal. An export starts with all of it. The global stays for
a module in which a reference names a function, in which something calls an export that asks for
room, or in which a function gives back another number than it took.

[The level check](levels.lyr) records one more than the room taken,
reserving zero for an unseen block. Only `enter` and `leave` change that
number. Each change must fit, even if a later one would cancel it.
The largest stored number is 2,147,483,647, so the check can establish
that at most 2,147,483,646 bytes have been taken. The
[`once` pass](level.lyr) uses the same check.

A function that reads or changes the room marks itself. Each direct call
or tail call to a marked function can then mark its caller. The mark never
goes away. [The function addresses](#one-place-for-many-functions) let a
round skip marked callers and still visit the others in text order. The
order matters because the writer keeps the global if the marks are still
changing after 16 rounds. Being called is a separate bit, used to check
exports.

## One place for many functions

[The first scan](setting.lyr) keeps the address of each defined function in
the row that will hold its body size. Once all references and imports are
known, [one walk over those rows](room_inputs.lyr) numbers the functions
and writes their types in order. Neither step needs to read the bodies
again. [Emission](wasm.lyr) replaces each address with a byte count.

| What | Where it stands |
| --- | --- |
| A number of 64 bits, a float or a vector in several functions | In a global that nobody can change, if that needs fewer bytes. A word stays in the code, for a global would be a load each time. See [pool.lyr](pool.lyr) |
| Equal types | [Once](wasm_types.lyr) in the type section |
| The functions with the most calls | [First](rank.lyr), so that their number has one byte. The pass `rank` does that |

The first scan also [counts literals](pool.lyr). A literal that gets a
local in a function counts just once there. The scan visits functions in
order, so a row needs to remember only the last function and its uses.
Numbering the globals waits until the writer knows whether the
[room](#room) needs one.

For a literal of *L* bytes that leaves *N* copies, the global saves
`N × (L − 2) − (L + 3)` bytes. Each copy becomes a two-byte `global.get`.
The global costs the literal, its type, its mutability and an end.
The writer replaces the copy count with the saving, or zero for a loss.
It starts by asking for a saving of two bytes and doubles that cutoff
until at most 112 globals qualify. It numbers them in order of first
appearance, keeping ties together.

## What a host needs in the memory

A host finds the address and the length of what it passes in the memory of the module. A command
for WASI Preview 1 once had a page for that behind its own memory. So each access of the program
had to compare its address with the end of its part. Now
[wasi_streams.lyr](wasi_streams.lyr) borrows the first sixteen bytes for each `read` and `write`
and gives them back before anything else runs. `send` borrows the sixteen bytes in front of
what it sends in the same way: the first ones, or those behind them if the bytes to send start
there. Then it passes no more than what lies behind these.

That page comes only if the program asks for its [arguments or its
status](imports.md#services-of-the-process), or if the module is for an adapter, which needs
pages for its own stack. The line `adapter` in front of the module says that. Then each access
compares its address as before, unless reach.lyr shows that it stays below. A command of
[`next_coda`](../../lyren/coda/host.md#arguments) imports `args_get` itself, so it needs no page.

With the line `front` in front of the module nothing of its own is in the first 12 bytes, and
no host calls more than `_start`. Then a `send` is a call of `fd_write` in its place, without
anything to give back, and each error is a -1. The module exports `_start` and `memory` alone.

## A module that is long

A native tool has a [budget](README.md#refusals), and what this file is about needs twice as much
of it for each unit of work as a plain translation. So a module with more work than below goes
without the parts that only make it shorter and have to look at everything for that: values
with one local, the depth of the room as an input, results that can only be 0 or 1, the numbers
that an access adds, and texts. Its output is about a tenth longer.

| Tool | All parts up to | Takes up to |
| --- | ---: | ---: |
| `compile` | 650,000 | 1,600,000 |
| `compile_component` | 600,000 | 780,000 |
| `compile_wasi` | 400,000 | 520,000 |

The checker of the full dialect in the Playground has 1,250,000 and takes two thirds of the
budget. The lowerer of this package has 344,000.

## A program that stays short

`lyr build` with `optimize` asks for a module that is both fast and short. For WebAssembly its
passes are those of `small` in place of [`all`](README.md#optimize-a-module):

- `spare` stands in the place of `embed`. It [copies less](embed.md#a-module-that-stays-short).
- `unread` leaves out the results of a function that no call reads.
- `given` also leaves out inputs that nobody reads.
- `bring` stands in the place of `move`, see [below](#a-loop-that-stays-a-function).
- The order is the result of a search over many orders. It kept a change only if the programs and
  the physics engines ran as fast as before.

The [lifter](../lift/README.md) puts the first allocation of a program at the end of the
memory, so that the [engine checks](#checks-that-the-engine-makes) its indices. It also leaves out
the units that a program spends, which took more code than all the rest of a small one. So a
program that does not end [runs until its host stops it](../../lyren/build/wasm.md).

## A loop that stays a function

Many engines first compile a module quickly, and a function well once it has run for long. V8
takes the good code at the next call and never in the middle of a loop. A program often starts
once and calls its work in a loop. After `move` all of that is one function that nobody calls
again, so it runs to its end in the first code.

`bring` leaves a function where it is if all of this holds, see [stays.lyr](stays.lyr):

- Its only call stands in a loop.
- The function around that call starts once: it is exported, or its only call stands in no loop
  of a function that starts once.
- It has a loop itself, or one of those that move into it does.

Each such call goes through a loop, so what the call costs does not count. On 2026-12-29 five
of eleven benchmarks got faster in V8 by this, a sieve from 73 ms to 25, and together they have
1.1 percent more bytes.

## What it brings

On 2026-12-28, beside the compiler of `e46fd71e3`. Both leave out the units that a program
spends. Sizes are in bytes, and a time is the geometric mean of the programs:

| Programs | Before | Now | With gzip, before | Now | Time of before |
| --- | ---: | ---: | ---: | ---: | ---: |
| 11 of [Are We Fast Yet](../../.x/bench/awfy/README.md) | 324,235 | 129,268 | 105,317 | 62,885 | 0.74 |
| 18 of the [library](../../.x/bench/std/README.md) | 551,376 | 225,355 | 179,867 | 109,675 | 0.87 |
| The [verifier](README.md#refusals) of this package | 220,508 | 122,285 | 73,353 | 54,047 | 1.01 |
| Its [disassembler](dis.md) | 284,368 | 156,713 | 91,829 | 68,612 | 1.00 |
| Its [lowerer](README.md#compile-a-module) | 300,468 | 195,973 | 97,329 | 79,425 | 1.04 |
| The [lifter](../lift/README.md) | 140,407 | 81,855 | 44,408 | 33,805 | 1.01 |
| A [physics engine](../../lyren/examples/realworld/physics/README.md#speed-and-size-as-wasm) in the plane | 30,220 | 25,784 | 12,740 | 11,392 | 1.00 |
| One in space | 61,376 | 51,896 | 24,586 | 21,680 | 0.97 |

The programs of the first two rows are commands in Node.js 22.24, made from the images of their
native builds, with a loop of `write` in the place of `send`. None of them takes more than 1.5
percent longer than before. The tools are components in wasmtime 52. The engines gain least,
for their code is mostly arithmetic on vectors and they allocate nothing.

`compile_wasi` also takes modules with six times the [work](README.md#refusals) of before. Each
of the tools was too large for it. In return `compile_component` takes 29 ms for the verifier in
place of 17, and the passes 247 ms in place of 221.

Later that day, beside `6eeeaf000`, came what the code of the programs themselves had to
spare. A program has no more [checks that only a test needs](../../lyren/generate/program.md),
no status of a [call that cannot fail](../../lyren/generate/lowering.md) and
[no function that nothing reaches](../../lyren/coda/README.md):

| Programs | Before | Now | With gzip, before | Now | Time of before |
| --- | ---: | ---: | ---: | ---: | ---: |
| 7 of Are We Fast Yet and 15 of the library, lifted | 417,592 | 383,907 | 194,913 | 185,222 | 0.99 |
| 15 of both as [components](../component/README.md) | 52,073 | 48,741 | 28,806 | 27,871 | 0.96 |

The first time is that of Node.js and of wasmtime, the second that of wasmtime alone. Two
programs take longer on one of the engines: `finds` 15 percent in wasmtime, and `groups` 5
percent in Node.js. The instructions of their hottest loops are those of before. For
`finds`, the register allocator of wasmtime now keeps the index of the loop in memory. For
`groups`, it is 2 to 7 percent, by the settings under which Node.js compiles.

On the next day, beside `21a2e05c4`, the engine took over more
[checks](#checks-that-the-engine-makes): those of sums of sums and those with a store in
between.

| Programs | Before | Now | With gzip, before | Now | Time of before |
| --- | ---: | ---: | ---: | ---: | ---: |
| The same 22, lifted | 382,248 | 367,043 | 185,013 | 178,871 | 0.97 |

None of them is larger, and none takes more than 2 percent longer in Node.js or in wasmtime. The
components stay the same.

A check that no access makes needless keeps its comparison. A load of one byte would be shorter,
which brings 889 bytes more. But `permute` then takes 3 percent longer in wasmtime, and `towers`
4 percent longer in Node.js.

[Addresses that start from one another](#addresses-that-lie-close-together) bring only 789 bytes
more to these 22, for most of what they use lies in one array. They are for programs whose
frames lie in the memory, such as those [that rest](poll.md#what-it-brings).
