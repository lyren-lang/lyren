# Channels

[channels.lyr](channels.lyr) lowers the [typed channels](../elaborate/channels.md) of a
program. Both ends are the address of one block. It has the count of the items, the place
of the first one, the capacity, a word with flags and then the items in a ring.

| Flag | Meaning |
| --- | --- |
| 1, 2 | The sender or the receiver is gone. Who goes second gives the block back |
| 4 | The channel has no room of its own, so its one place is for a meeting |
| 8 | A receive waits at this meeting, so a send may use the place |

- An operation looks at the block and commits in one step between two points. While it
  cannot, it gives its turn. Its item stays in its state until then, so a cancellation
  drops the item there and leaves the block as it was.
- An item that came to a meeting belongs to the receive. If that ends first, the item goes
  with it.
- The receiver drops what is in the queue, in its order. The type of the item tells how,
  and an end counts as an [owner](programs.md#counted-owners) for the cycles of a type.
- A program with a channel has no [workers](suspension.md#6-workers) yet, see
  [#9430](https://github.com/lyren-lang/lyren/issues/9430).
- `channel.new` below a chosen provider is `unsupported expression`. So is a `race` whose
  child takes a lent end along: move the end into the child.

[channel_programs.txt](../../tests/compiler/coda/next/channel_programs.txt) has the
programs.
