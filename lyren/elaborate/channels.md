# Typed channels

[channels.lyr](channels.lyr) checks the channels of [chapter 21][counted] and
[chapter 51](../.x/spec/51-channels.md) ([#3111](https://github.com/lyren-lang/lyren/issues/3111)).
A `send_error` is `full` or `closed`; a `recv_error` is `empty` or `closed`.

| Name | Type |
| --- | --- |
| `channel.new` | `u32 -> (sender a, receiver a) / alloc, fail oom` |
| `channel.clone` | `ref {r} (sender a) -> sender a / state r, fail out_of_range` |
| `send` / `channel.send` | `a -> mut {r} (sender a) -> result () (a, send_error) / async, state r` |
| `try_send` / `channel.try_send` | `a -> mut {r} (sender a) -> result () (a, send_error) / state r` |
| `recv` / `channel.recv` | `mut {r} (receiver a) -> option a / async, state r` |
| `try_recv` / `channel.try_recv` | `mut {r} (receiver a) -> result a recv_error / state r` |

- An end is an owner that moves. It closes where its owner drops it, and the channel
  seals only when the last sender drops. What is in the queue goes in its order with the
  receiver, and after the last sender `recv` drains the queue before `none` (`try_recv`
  before `err closed`).
- `channel.new` accepts an optional explicit item type `{a := t}`.
- An item moves into the queue. An error gives it back.
- Channels with 0 places complete a send only while a receive waits.
- A wait that a cancellation ends takes no item, and an item that was not sent goes with
  its `send`.
- A local or a declaration with one of these names hides it.
- A new owner with a destructor may be the item, as in `send (part 1) tx`.

## Refused

- Linear items (`linear t` or composite types containing a `linear` component) are
  rejected as `unused_linear`.
- Items that hold a loan, a guard, a function or a future.
- Declared types and records that hold an end, and owners from an inner arena as items.
- A numeral without a type as the first item of a channel that nothing else tells.

The evaluator runs [them](../interpret/channels.lyr), `next_coda` lowers them
[also between threads](../coda/channels.md), and the [generator](../generate/README.md)
lowers them on one worker.

[counted]: ../.x/spec/21-resources.md#counted-owners-and-synchronization
