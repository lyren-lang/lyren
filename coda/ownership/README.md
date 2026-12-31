# Two tools for owned memory in Coda

[`verify`](../graph/owned.md) of the graph holds a module with owned memory to its rules.
The two tools here read and verify one with the same code, in either format, and go on from
there. `lower` makes one [without owned memory](#lowered-to-flat-memory) of it, and
`pair` compares [two modules](#pairs-of-modules).

## Lowered to flat memory

`lower` takes a module of F2 in either format, refuses it as
[`verify`](../graph/owned.md) of the graph does, and writes one without owned memory. That
is a [text of Wire v2](../graph/asm.md), so `coda_asm` makes the module of it that every
tool reads:

```sh
lyr build //coda/ownership:lower --profile release
lyr build //coda/graph:coda_asm --profile release
M=tests/compiler/coda/ownership/modules
.work/release/coda+graph/coda_asm < "$M/f2_01_accept.coda" |
  .work/release/coda+ownership/lower > flat.coda
.work/release/coda+graph/coda_asm < flat.coda > flat.cw
```

| Here | There |
| --- | --- |
| A state or an owner, `split`, `merge`, `share`, `unshare` | Nothing |
| A pointer | An i32 |
| A `slot` whose accesses use constant offsets with disjoint byte ranges and one width per field, and whose base and derived pointers go nowhere else | Scalar field values, carried along dominated edges (M1/M2 SROA) |
| Any other `slot` | Bytes in the frame that the function takes at its entry and gives back in front of `return`, `return_as` and `tail`; slots with disjoint `slot`-to-`free` lifetimes share frame offsets (M11) |
| `alloc` and `free` | Calls of a small allocator |
| Several outcomes | The number of the outcome, then room for the values of any |
| `invoke` | A `call` and a `switch` over that number |

- What frames and `alloc` need stands in two pages behind those of the module: 65,504 bytes
  for all frames, and 64 KiB for the heap. A frame without room traps, and `alloc` takes its
  other edge then. A later `alloc` takes the first object of `free` that is
  large enough, as a whole.
- The module itself must not reach these pages, so each of its own accesses gets a check
  against the end of its memory if they are there.
- An export with a pointer gets an address from its caller, who has to keep what the types say.
- A slot becomes a value only if no block gets more than 128 inputs of it and no function more
  than 4,096. A function has at most 512 slots.
- What the lowered module needs of the limits is found out first. So the tool writes a whole
  module or `unsupported size` alone.
- Imports, start data, references, vectors, features, atomic accesses and threads have no
  rule here yet. A module with one gets an `unsupported` answer.

## Pairs of modules

A pass can move a store across another one if their states do not depend on each other. The
rules for one module do not say what else has moved with it. So `pair` reads two modules, the
one before a pass and the one behind it, and refuses the second one if it does something else
as seen from outside:

```sh
lyr build //coda/ownership:pair --profile release
cat before.cw after.cw | .work/release/coda+ownership/pair
```

A module ends with its last byte, so the second one begins right there. Both get the answers
of `verify` first. Then `F17@NAME.BLOCK.INDEX` names
the first step of the second module that is not the same:

- Both have the same exports and the same functions, in the same order.
- Each function has the same steps in the order of its text: calls and endings that call,
  `write`, `read`, `send`, `stop`, `check`, `trap`, `alloc`, `free`, `spawn`, `join`, atomic
  accesses, `fence`, `wait` and `wake`.
- A call names the same function, and an import comes from the same place. It can become a
  `tail` or an `invoke`. Of a call through a reference only that it is one is compared.
- The number that `write`, `stop` or `alloc` takes is the same, if the rules of ownership know
  it in one of the modules.

This compares texts and not runs. So a pass that moves such a step into another block or
drops a function gets F17 even if no run can tell, and one that swaps the arms of a branch
gets it too. A valid pair says nothing about loads and stores. Each module can have about a
quarter of the [work](../graph/owned.md#limits) of `verify`. More, or a record of more than
2 MiB, is `unsupported size`.

## Files

| File | Role |
| --- | --- |
| [lower_module.lyr](lower_module.lyr), [lower_code.lyr](lower_code.lyr), [lower_ends.lyr](lower_ends.lyr) | The passes over a module that is lowered, its instructions and its endings |
| [lower_plan.lyr](lower_plan.lyr), [lower_frame.lyr](lower_frame.lyr), [lower_runtime.lyr](lower_runtime.lyr) | Which slots split into scalar field values (M1/M2), frame coloring for in-memory slots (M11), and the functions for frames and the heap |
| [lower_out.lyr](lower_out.lyr), [lower_space.lyr](lower_space.lyr) | What the lowerer writes, and where its tables stand |
| [lower_main.lyr](lower_main.lyr) | The entry point of `//coda/ownership:lower` |
| [events.lyr](events.lyr) | The steps of a module as seen from outside, and their comparison |
| [pair_main.lyr](pair_main.lyr) | The entry point of `//coda/ownership:pair` |

[Suite 82](../../tests/compiler/coda/ownership/README.md) runs both.
