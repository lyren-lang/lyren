# Channels

[channels.lyr](channels.lyr) lowers the [typed channels](../elaborate/channels.md) of a
program. Both ends are the address of one block: its state, the place of the first item,
the capacity, the place behind the last item, the live sender count, a sender
serialization word (used when ends cross threads), and then the items in a ring, without
gaps as in an array. The state has 32 for each item and these flags:

| Flag | Meaning |
| --- | --- |
| 1, 2 | The sender or the receiver is gone. No send commits behind the second one |
| 4 | The channel has no room of its own, so its one place is for a meeting |
| 8 | A receive waits at this meeting, so a send may use the place |
| 16 | The receiver has dropped the queue. Of this one and flag 1, who comes second gives the block back |

- An operation commits by one change of the state. A send writes its item behind the
  others first, where nobody looks yet, and a receive reads the first one.
- While it cannot commit, it gives its turn. Its item stays in its frame until then, so a
  cancellation drops the item there and leaves the block as it was.
- An item that came to a meeting belongs to the receive. If that ends first, the item goes
  with it.
- The receiver drops what is in the queue, in its order. The type of the item tells how,
  and an end counts as an [owner](programs.md#counted-owners) for the cycles of a type.
- `channel.new` takes one slot of the [provider in place](providers.md#a-request), whatever
  its capacity is. A full one is `fail oom`. A block has 128 MiB at most.
- A `race` whose child takes a lent end along is `unsupported expression`: move the end into
  the child.

## With another component

In a component the host can have one of the two ends, see
[streams](world.md#streams-and-futures). It commits by the same changes of the state, at the
start of a wait and behind it, so the operations above need nothing for that.

## Between threads

A channel has one receiver and one or more cloned senders, tracked by the live-sender
count. Only the last sender to drop sets flag 1 and seals the channel. The receiver
writes the head place in the ring; when ends cross threads, sends acquire the sender
serialization word (`atomic_cas` acquire, `atomic_store` release) so only one sender
writes the tail place at a time. `channel.clone` increments the live-sender count with
`atomic_cas` (failing `out_of_range` on overflow), and sender drop decrements it with
`atomic_rmw`. The state word changes by `atomic_cas` on send (retrying if the receiver
took an item or left meanwhile) and by atomic subtract on `recv` and `try_recv` (which
gives `err empty` or `err closed` without waiting when the queue is empty). Without
[workers](suspension.md#6-workers) these are plain loads and stores, and no sender
lock is emitted.

Nothing bounds how long a queue stays empty, so a task that waits does not keep its thread.
It gives turns, and a thread whose tasks all wait sleeps at the end of its round.
[channel_wakes.lyr](channel_wakes.lyr) has the one word that they sleep on. Each commit, each
end of an end and what threads tell each other about tasks change it. A thread reads it in
front of a round and compares it behind the round, so a change between the two begins the
next round at once. The first bit says that somebody sleeps, so the others make no call of
the system. A sleep ends after 1 ms anyway, for a thread that may take a task of others only
after a while.

## Tests

[channel_programs.txt](../../tests/compiler/coda/next/channel_programs.txt) has the programs
on one thread, and `worker_channels` meetings of two. Suites 93 and 94 hold up each atomic
operation of [held_channels.txt](../../tests/compiler/coda/next/stress/held_channels.txt).
There a sleep of 1 ms has no end, so a lost wake stops the program, and `main` counts its
blocks. Four controls find a receive that undoes a send, a send behind the end of the
receiver, a block that goes back too early and a wake that nobody sees. The first two show
at one step on a busy machine too: a feed with room for all its boxes rests between them,
and a receiver rests before it ends.
