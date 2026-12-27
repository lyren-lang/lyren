# Values in WebAssembly

[Compile a module](README.md#compile-a-module) · [Vectors](vectors.md#in-webassembly) · [Floats](floats.md#in-webassembly)

WebAssembly has a stack for what comes next and locals for everything else. Coda gives each
value a number and says nothing about a place. `compile`, `compile_wasi` and
`compile_component` choose the place for each value, so that a browser gets fewer bytes and
its first compiler, which keeps every local in memory, less to do.

This is the loop of a function that adds the numbers of a table:

```text
b2:  v6 = const 63; v7 = and v3 v6          local.get 1  i32.const 63  i32.and
     v8 = const 4;  v9 = mul v7 v8          i32.const 4  i32.mul
     v10 = const 16; v11 = add v9 v10       f32.load offset=16
     v12 = load32 v11; v13 = from_bits v12
     v14 = fadd v4 v13                      f32.add
     jump b1 v16 v14                        local.set 2
```

With a local for each `v` that is no literal, the module had 169 bytes. It has 122 now.

## Where a value waits

[trees.lyr](trees.lyr) goes through each block from its end, just as the code comes out but
backwards, and [slots.lyr](slots.lyr) keeps what it finds:

| A value | Waits |
| --- | --- |
| With one use, in its own block | On the stack, if its instruction can stand right in front of the one that takes it |
| With several uses in its own block, whose first use could take it like that | In a local. `local.tee` sets it and leaves it on the stack |
| A literal | Nowhere. It is written again for each use, or [all with the same bits](wire.md#constants-in-webassembly) share a local that has them from the start of the function |
| Any other one that somebody takes, and each input of a block | In a local |
| That nobody takes and that only computes | Nowhere. Its instruction is left out |

An instruction that moves to its use takes others with it. What it may pass depends on what
it does:

| Its instruction | May pass |
| --- | --- |
| Only computes, such as `add` or `fmul` | Everything |
| Reads the memory or the room, or can trap | Others like it, but nothing that writes, calls or pays |
| Writes, calls or pays | Only what computes |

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
the value that comes there needs no move. That holds only while no other value of the edge
writes to that local on its way to the stack, so a value that shares its local this way gets it
before the others choose theirs.

## Shorter instructions

[instructions.lyr](instructions.lyr) writes an operation with what waits for it on the stack:

| In Coda | In WebAssembly |
| --- | --- |
| A load or a store at `x + n`, where [spans.lyr](spans.lyr) shows that the sum stays below 2^32 | `x` with n in the offset of the access. That sum has 33 bits and would not begin again at 0 |
| `from_bits` of a `load32` or `load64` | `f32.load`, `f64.load` |
| A `store32` or `store64` of `bits` | `f32.store`, `f64.store` |
| `x = 0` | `i32.eqz`, `i64.eqz` |
| A switch or a `check` on a comparison | The comparison, or its opposite for a word |
| An edge of a switch that sets nothing | `br_if` |
| A jump to the block that comes next | Nothing |

A signed division by a literal other than -1 needs no code around it, for only that one is no
division in WebAssembly.

A program for WASI has a page behind its memory that belongs to the host. So a load or a store
there [compares its address](README.md#compile-a-module) with the end first, and reads it from
a local for that. If `spans.lyr` shows that the address stays below, it does not. The address
has its local before the value for the store chooses one.

## What it brings

On 2026-12-27, for the [physics engines](../../lyren/examples/realworld/physics/README.md#speed-and-size-as-wasm)
and some modules of the tests, in bytes:

| Module | Before | Now |
| --- | ---: | ---: |
| Physics in the plane | 58,982 | 30,430 |
| Physics in space | 96,830 | 56,815 |
| [sum](../examples/sum.json) | 84 | 74 |
| [hash](../../tests/compiler/coda/graph/modules/hash.json) | 219 | 150 |
| [calls](../../tests/compiler/coda/graph/modules/calls.json) | 307 | 257 |
| [floats](../../tests/compiler/coda/graph/modules/floats.json) | 2,107 | 1,774 |

Before, all values but [literals](wire.md#constants-in-webassembly) had a local. The first two
also ask for [no room](frames.md#room-that-surely-is-there) any more, which is a tenth of their
bytes. [Other programs](../../.x/bench/optimizer.md#values-on-the-stack-of-webassembly--2026-12-27)
have 0.72 of theirs. An engine has two compilers. The quick one keeps each local in
memory, and with it alone they are 1.5 times as fast as before. The other one finds registers for
locals by itself and gains 3 to 6 %.

`compile_component` takes 12 ms in place of 9 for the verifier of Coda, a module of 683 KB.

A function with a single call is [no function any more](tails.md#the-place-of-the-only-call),
unless the one around it has too many blocks then. That came later and is not in the table.
It takes another 3.8 percent of the bytes of programs, and 2 to 3 percent of those of the
engines.
