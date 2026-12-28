# Trees and nullable pointers in the graph

[Owned memory](owned.md) · [Wire v2](wire.md) ·
[Records](../.x/spec/wire-v2-records.md#shapes) ·
[Why shapes](../.x/spec/memory.md#9-pointers-in-memory)

The profile F4 has pointers in memory without a grant for them there. A *shape* says how
large a node is and which of its places have a child. A *tree* `H` is the root of a node of
shape H, or empty. Whoever has the root owns all nodes below it. A *nullable pointer* is a
pointer or nothing, and owns nothing.

`verify` reads both from a `.cw` module and decides whether it is valid, and
[`evaluate`](#in-the-interpreter) runs it. [`coda_dis`](#in-the-text) prints it as text and
`coda_asm` makes the module of that. Every other tool answers `unsupported profile`, which is
no verdict.

| Operation | Takes | Gives |
| --- | --- | --- |
| `empty #k` | | An empty tree |
| `pack #k(p, o, s, children)` | A whole object of `alloc` and a tree for each place of a child | The tree with that node as its root |
| `unpack t` | A tree | On the first edge what `pack` took, and nothing on the second one for an empty tree |
| `null T` | | A nullable pointer without an address |
| `some p` | A pointer | A nullable pointer with that address |
| `if_some n` | A nullable pointer | The pointer on the first edge, and nothing on the second one |

[reversed.txt](../../tests/compiler/coda/wire/reversed.txt) builds a list, turns its links
around in place and frees each node while it reads the values. A loop has two trees there,
what is left and what is done.
[tree.txt](../../tests/compiler/coda/wire/tree.txt) does the same for a binary tree with a
function that calls itself.

## Shapes

The records state how a table of shapes has to look. The reader finds what only needs the
bytes, and the graph what needs all shapes together:

| Fault | Code |
| --- | --- |
| A table without a shape | D4 |
| More than 2,048 shapes | D7 |
| A type names a shape that is not there, or nothing uses a shape | D8 at the entry |
| A nullable type of something that is no pointer | D8 |
| A size, an alignment or an offset of 2^31 or more | `unsupported size` |
| A size of 0. An alignment that is no power of two, or below 8 for a node with children. A child that is no shape, or whose place is not a multiple of 8, overlaps the one before it, stands in front of that one or leaves the node | `G16@shapes.K` |

A shape is in use if a type or an operation names it, or another shape in use does. So a
shape that names only itself is not.

## Trees

A tree has to be used once on every path, as an owner and a state. Its faults have one code,
G16 at the instruction, where those of the other two are F3 and F4:

- A tree is used twice, also as two children of one node, or never.
- Two edges to one block leave different trees unused.
- A tree has another shape than the operand, the input or the result that it goes to.
- `pack` has more or fewer children than its shape.
- An operation names a shape that is not there.
- The object of `pack` does not have the size of the shape.

If an owner or a state is left over beside a tree, that comes first, with F4 or F16.

`pack` ends the object as `free` does, and asks for as much:

| Rule | Code |
| --- | --- |
| The object has not ended | F13 |
| The owner comes from `alloc`, or from a call that gives one like it | F16 for a `slot`, F15 for an import |
| The pointer is the start of the object that the owner has | F15 |
| The pointer is known to have the alignment of the shape | F8 |
| Each byte beside the places of the children has a value | F10 |
| The state has the grants to write for those bytes, a grant `w` for the place of each child, and nothing else | F12 |

The last row is what the records say. A place of a child that has a value is refused, though
nothing would go wrong, and so is a state with a grant for another object. `split` takes that
one off first.

After `pack` no pointer reaches the node: an access through an old one is F13. `unpack` gives
a new object with values beside the places of its children, which are `w` again. So no program
reads a link as bytes.

## Nullable pointers

An address of 0 stands for nothing. So `some` needs a pointer that cannot have it: its object
has not ended (F13), and a state that the function has here reaches the pointer or ends right
at it (F12). A pointer that `offset` took somewhere else could have any address.

A nullable pointer carries no grant. Behind `if_some` a block needs a state for the object, as
for any other pointer. The block knows the object if it sees the `some`, or if each edge of a
join brings the same value. An input of a function is a pointer to something unknown.

## At a boundary

| Place | Answer |
| --- | --- |
| A tree or a nullable pointer in the signature of an export | `G10@exports.NAME` |
| The same in an import | D10 |
| `spawn` of a function that takes one | `unsupported profile` |

The records forbid the first two for good. A thread waits for a rule that lets it take a
state.

## In the interpreter

`evaluate` refuses a module as `verify` does. Then it looks at each step again, as for
[owned memory](owned.md#in-the-interpreter). A program without a fault never sees that:

| What happens | Answer |
| --- | --- |
| `pack` with a pointer or an owner that is not that of a whole object of `alloc`, or with another size or a weaker alignment than those of the shape | `trap` |
| `pack` of a node in which a byte beside the places of the children has no value | `trap` |
| A tree is used that is a child already, or whose node has been taken out | `trap` |
| An access to a node through a pointer from before its `pack` | `trap` |
| `some` of a pointer whose object has ended, or that is outside of it | `trap` |

An object has a number that its pointers, its owner and its root carry. It gets a new one
at `pack` and at `unpack`, and a tree gets one as it becomes a child. So whatever is older
names nothing any more. A tree that nobody uses stays, and no answer tells of it.

Each operation is one step. `pack` takes one more of the work that the tool can do for every
8 bytes and for each child, and `unpack` for each child. The shapes of a module have 48 KiB
in a run, which is `inconclusive room` for more.

[unchecked.txt](../../tests/compiler/coda/wire/unchecked.txt) has what the interpreter says
without the rules of ownership about modules that break one. Suite 82
[draws](../../tests/compiler/coda/ownership/README.md) 1200 modules with trees. Each one that
`coda_asm` accepts has to come to its end in that interpreter and leave no object behind.

## In the text

[`coda_dis`](dis.md) and [`coda_asm`](asm.md) have the forms of the
[notation](../.x/spec/wire-v2-text.md#6-types):

```text
shape #0 := 24@8 { 8: child #0, 16: child #0 }
type #1 := ptr(8)
type #2 := tree #0
type #3 := nullable(#1)
```

The `shape` lines stand behind `room` and in front of the types, and count from 0 on their
own. One without children ends in `{}`. `null` and `nullable` take `ptr`,
`ptr(8)` or the number of a line for one. `coda_dis` prints the number, but `null ptr` and
`nullable(ptr)` for the pointer to bytes, which has no line.

| Fault in a text | Answer |
| --- | --- |
| A type or an operation names a shape that no line has, or a child does | `T8` at the number. Of several children it is that with the greatest number |
| A shape that nothing in use names, as [above](#shapes) | `T9` at the line |
| `null` or `nullable` with something that is no pointer | `T4` |
| More than 128 children | `T14` |

## Files

| File | Contents |
| --- | --- |
| [roots.lyr](roots.lyr) | The cells of shapes, types and operations, and the layout of a shape |
| [root_rules.lyr](root_rules.lyr) | The rules of ownership for each operation |
| [root_run.lyr](root_run.lyr) | What each operation does in a run |
| [owned_debts.lyr](owned_debts.lyr) | What has to be used from a place on: owners, states and trees |
| [wire_roots.lyr](wire_roots.lyr) | The table of shapes in Wire v2, and which of them are in use |
| [dis_roots.lyr](dis_roots.lyr), [asm_roots.lyr](asm_roots.lyr) | The text |

The lines from `cw14` on in [graphs.txt](../../tests/compiler/coda/wire/graphs.txt) of suite
85 break one rule each.
