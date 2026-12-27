# Integer reductions in Wire v1

The [optimizer](README.md#optimize-a-module) recomputes the conditions from
the checked graph. The verifier checks every new body. The [pass cases](../../tests/compiler/coda/graph/README.md#passes)
exercise both the matches and changes to the input that break them.

## Quotient and remainder

[Share](share.lyr) looks up the quotient in the same table as other common
expressions. It needs the same two operands in the same order, width and
signedness, with the division dominating the remainder. Any run reaching
the remainder has already divided successfully. The quotient and remainder
satisfy x = qy + r modulo 2 to the word width, including the signed minimum
divided by -1. The two wrapping operations in x - qy therefore give r.
An unsigned remainder by a known power of two keeps its cheap mask.

## Triangular sum

[Hoist](hoist.lyr) checks for two complete shapes in [reduction.lyr](reduction.lyr).
The usual order runs [jumps](loop.lyr) first. It checks for the same triangular
sum before replacing a self tail call with a jump, while the original three
blocks are still visible. The function returns s at zero and otherwise
tail calls itself with (n - 1, s + n) on 32-bit words. The unsigned counter
strictly decreases to zero. There is no other action, charge or possible
trap. The answer is s + n(n + 1)/2 modulo 2³². For n = 2k the factors after
halving are 2k + 1 and k. For n = 2k + 1 they are 2k + 1 and k + 1. Thus

    s + (n | 1) * ((n >> 1) + (n & 1))

also works for n = 2³² - 1, where forming n + 1 first would wrap. Both this and the
remainder above have a [proof](../rules/README.md#proved).

## Four bytes per turn

The second shape enters a loop at i = 0 and adds one byte while i < len.
Each turn checks p = start + i against a constant cap before the load at
base + p. The loop has no store, call or charge. In the new loop, i never
exceeds len. Advancing by four only when len - i is at least four preserves
this invariant. The original loop handles the remaining zero to three bytes.

For a group, p < cap - 3 implies that all four relative offsets fit without
wrapping. Otherwise at least one check fails before any further observable
action, even if the last offset would wrap. The matcher requires cap ≥ 4
and base + cap ≤ 2³². One unaligned load of four bytes therefore checks the
same memory interval. Masking alternate bytes with 0x00ff00ff and adding
the two pairs cannot carry between halfwords. Adding the halfwords and
the initial sum gives the same wrapping word. At the next header both
executions have the same index, sum and memory.

## A byte that a loop looks for

The end of a line, a quote or a comma is what most readers of a text look for, one byte
a turn. [seek.lyr](seek.lyr) finds such loops:

```text
block 1 (i)   switch i < end      0: the way out, else block 2
block 2 ()    p = start + i;  check p < room;  x = load8 (base + p)
              switch x = 10       0: block 3, else the way out
block 3 ()    jump 1 (i + 1)
```

The loop has one input, which grows by one. Its blocks have only literals, operations
that cannot trap, one `load8` and checks. Each check and each switch is one of these:

- A limit: a sum of i and what the loop does not change is less than a number that it does
  not change either, or is not equal to it.
- A test: the byte is not equal to a number, or not less than a literal up to 128. There
  can be eight of them, also as the cases of one switch.

As long as the loop goes on, each switch has to lead straight to the next block. If a loop
writes one thing for some bytes and another one for the rest, two ways meet again in a
later block, and the pass leaves the loop as it is.

So a turn has no effect that anybody can see, and block 1 with a later i goes on as if the
turns before had run. [eight.lyr](eight.lyr) writes four blocks behind those of the
function, and the way into the loop leads to the first one:

```text
first (i)     end' = end - 7;  room' = room - 7;  mark = 10 in each byte
              switch 7 < end      0: jump 1 (i), else turn (i)
turn (i)      switch i < end' and start + i < room'      0: jump 1 (i), else word
word ()       w = load64 (base + start + i);  y = w xor mark
              some = (y - 0x01...01) & (y xor 0x80...80) & 0x80...80
              switch some = 0     0: last, else jump turn (i + 8)
last ()       jump 1 (i + how many bytes stand before the first of some)
```

A limit less seven bounds all eight, and none of the sums wraps, since the least one is so
far below its limit. If a limit is a literal below eight or a number that turns out to be,
the loop runs as before.

A byte of y is 0 where the text has a 10. The subtraction gives such a byte a borrow, which
sets its highest bit, and that bit was 0 before. A byte that is not 0 borrows only if the
one below it did. So the lowest bit of `some` belongs to the first 10, and what stands
above it may be wrong. A test for less than n subtracts n instead, from the word itself.
That is right for n up to 128. For several tests the words are joined by `or`, and the
lowest bit is still that of the first byte that leaves. `some xor (some - 1)` has ones up to
that bit, and the product with 0x01...01 counts its bytes in the highest byte.

The original loop takes the turn in which it ends. So the way out, the values behind it
and every trap stay what they were. The word may only be read if all of its bytes are in
the memory, since the loop could have ended before one that is not. The pass asks for
literals here: a check p < room and an address base + p with base + room inside of the
memory. The programs of the full dialect have these.

The loop has to be large enough for a word to pay. One in which the first byte leaves
takes about forty more operations, and one of thirty bytes takes a third of them. A
module with units to [spend](README.md#actions) pays in each turn, so its loops stay. Those
of a module with [threads](threads.md#in-the-passes) stay too. A word has bytes behind the
one that ends the loop, and to read them while another thread writes them is a race.

## Request size

[The driver](optimize_main.lyr) reserves each group at full price. Only
`some` and `all` recover part of that estimate. Count one unit per cell and
sixteen per block, excluding functions of 64 or more blocks. After the
first group, recover up to eight per unit from the base price for functions
of at most 4,096 work units. For a function of at most 4,096 cells, a pass
finding no change can recover up to twelve per unit for the skipped rewrite
and check, at most half the pass rate and half the group price. A refused
rewrite earns nothing. The balance never increases. Neither the machine
budget nor the first pass's admission test changes.
