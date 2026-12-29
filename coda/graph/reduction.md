# Integer reductions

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
Literals may stand anywhere in the body, since Wire v2 has one in front of
each use, and they do not count as instructions of the shape.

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
the memory, since the loop could have ended before one that is not. Two literals may say
so: a check p < room and an address base + p with base + room inside of the memory. The
programs of the full dialect have these. Without them each turn also asks whether the
address is below the size of the memory less seven. The pass writes that only for a loop
with one test, for a single number, which looks for the end of a line or a quote. Those
with several tests, as for a blank or a digit, leave after a few bytes.

The loop has to be large enough for a word to pay. One in which the first byte leaves
takes about forty more operations, and one of thirty bytes takes a third of them. A
module with units to [spend](README.md#actions) pays in each turn, so its loops stay. Those
of a module with [threads](threads.md#in-the-passes) stay too. A word has bytes behind the
one that ends the loop, and to read them while another thread writes them is a race.

## Request size

[credit.lyr](credit.lyr) reserves each group at full price. Only
`some` and `all` recover part of that estimate. Count one unit per cell and
sixteen per block, excluding functions of 64 or more blocks. After the
first group, recover up to eight per unit from the base price for functions
of at most 4,096 work units. For a function of at most 4,096 cells, a pass
finding no change can recover up to twelve per unit for the skipped rewrite
and check, at most half the pass rate and half the group price. A refused
rewrite earns nothing. The balance never increases. Neither the machine
budget nor the first pass's admission test changes.

## A base that a loop scales

The element i of an array of words is at `(base + i) * 4`, and only i changes in a loop.
[hoist.lyr](hoist.lyr) takes the rest to the front, and [spread.lyr](spread.lyr) writes it:

```text
loop (i)                      base4 = base * 4
  s = base + i                loop (i)
  p = s * 4                     p = i * 4 + base4
```

If i is itself a product, as in `(base + i * 2) * 4`, both factors come together to
`i * 8`. x86-64 has one `lea` for the whole second line then, and aarch64 one `add` with a
shift. Before, the sum was scaled in an instruction of its own.

Words wrap, so both forms are the same word, and nothing has to be proved. The factors are
literals below 4,096, also as shifts. The pass asks that nothing else reads `s`, so
`dead` can drop it. The new product uses the same literal as the scaled base. If the
factors combine, the new literal also stands in front of the loop. After `dead` the
sum and product thus cost two instructions even if the old literal was outside the
loop. See [scaled_return](../../tests/compiler/coda/graph/modules/scaled_return.coda).

A literal around the sum goes the same way, as in `k + (base + i)`. The address of an element
is such a sum if a program has its memory behind something else: k is the place of the memory
there. The new base is `base + k`, and the loop has one addition less:

```text
loop (i)                      basek = base + k
  s = base + i                loop (i)
  p = k + s                     p = i + basek
```

In front of an access stands a check of `s` in most programs. It reads s too, so the sum stays
as long as the check does. [`assured`](assured.md) takes that away. So `dead`, `share` and
another `hoist` come behind it. `share` alone would bring the literal back to the outside, so it
has to come before.

Several sums of one base with one factor share the product. A function has up to 32
such sums, each of which needs room for at most four more values. A loop with a call
has none, as for all that this pass moves.

The new sum can be part of another product, or x a sum itself. Only the next `hoist` sees that.
Such steps end, since each one goes from a product to a smaller part of its sum.

A product whose index only changes in the outer one of two loops leaves the inner one as a
whole, and its base the outer one.

On Apple M5 heapsort takes 7.0 % fewer instructions, fannkuch-redux 6.4 % and spectral-norm
2.0 %. The cycles stay the same within what two runs differ by. The literals take another
9.8 % of heapsort, 6.8 % of nbody, 4.8 % of sieve and 4.8 % of fannkuch-redux.

## A counter that only stops the loop

In [remaining.lyr](remaining.lyr), `hoist` can take a comparison out of a loop.
A jump into its header sets an i32 input i to a literal a. The header asks whether
i is below a literal n, as unsigned words. Its switch sends zero out of the loop
and takes the other way to continue. The only other jump to the header gives i + 1
or 1 + i for that input. The loop may stop earlier on another test.

For a < n the counter goes from a towards n without passing it. A word that
starts at n − a and goes down by one reaches zero exactly when i would reach n,
even at n = 2³² − 1. The switch can read this word directly. All other actions,
including checks and earlier exits, stay in their old order. Both [ahead](ahead.lyr)
and [abreast](abreast.lyr) recognise a count down to zero.

Only the comparison and the step may read i. Only the switch may read the
comparison, and only the jump may read the step. [regroup.lyr](regroup.lyr)
counts readers up to three to distinguish two from more. The literal a may have
other readers. [The step test](remaining.lyr) strips at most one addition with
`even.without`. With two additions the intermediate result could still read the
old counter, as in `remaining_two_adds` in [the pass cases](../../tests/compiler/coda/graph/remaining.txt).
[rewrite.lyr](rewrite.lyr) writes a new literal at the entry jump
and changes just that argument. It writes the subtraction with the block input on
the left. Both jumps must be direct. The key of a switch can stand where a
jump would have a value number, as in `remaining_large_case`. See the
[examples](../../tests/compiler/coda/graph/modules/remaining.coda).

## A value that few ways read

A loop often computes what only the way out of it reads, such as the halves of a sum of 64
bits, or what only a way reads that hardly ever comes. After its other moves `hoist` lets
such a value go down, see [sink.lyr](sink.lyr):

```text
block 1 (i)                       block 1 (i)
  s = i * 31                        switch i < n: 1 else 2
  switch i < n: 1 else 2          block 2
block 2                             s = i * 31
  return s                          return s
```

All readers of the value have to stand in the new block or below it, and one way of a
switch leads there. Of several such blocks it is the lowest, where the fewest ways come. No
loop may begin between the old place and the new one, and a function with a loop that has two
entries stays as it is. So the value is computed no more often than before. What only this value reads goes with it. An instruction
that can trap stays, and so do loads and calls.

On Apple M5 spectral-norm takes 13.0 % fewer instructions, sieve 6.2 %, a hash of 256 bytes
3.1 %, fannkuch-redux 2.0 % and nbody 0.6 %. binary-trees and mandelbrot stay within 0.2 %.
