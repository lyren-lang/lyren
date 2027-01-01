# Typed channels

[channels.lyr](channels.lyr) checks the channels of [chapter 21][counted] and
[#3111](https://github.com/lyren-lang/lyren/issues/3111). A `send_error` is `full` or
`closed`.

| Name | Type |
| --- | --- |
| `channel.new` | `u32 -> (sender a, receiver a) / alloc, fail oom` |
| `send` | `a -> mut {r} (sender a) -> result () (a, send_error) / async, state r` |
| `try_send` | `a -> mut {r} (sender a) -> result () (a, send_error) / state r` |
| `recv` | `mut {r} (receiver a) -> option a / async, state r` |

- An end is an owner that moves. It closes where its owner drops it. What is in the queue
  goes in its order with the receiver, and after the last sender `recv` drains the queue
  before it gives `none`.
- An item moves into the queue. An error gives it back.
- Channels with 0 places complete a send only while a receive waits.
- A wait that a cancellation ends takes no item, and an item that was not sent goes with
  its `send`.
- A local or a declaration with one of these names hides it.
- A new owner with a destructor may be the item, as in `send (part 1) tx`.

## Refused

- Items that hold a loan, a guard, a function, a future or a duty.
- Declared types and records that hold an end, and owners from an inner arena as items.
- `try_recv`, a second sender and an explicit end of a kept sender. The text
  [asks for them](../.x/spec/29-concurrency.md) without a name or a type, see
  [#9541](https://github.com/lyren-lang/lyren/issues/9541).
- A numeral without a type as the first item of a channel that nothing else tells.

The evaluator runs [them](../interpret/channels.lyr), `next_coda` lowers them
[also between threads](../coda/channels.md), and the [generator](../generate/README.md)
lowers them on one worker.

[counted]: ../.x/spec/21-resources.md#counted-owners-and-synchronization
