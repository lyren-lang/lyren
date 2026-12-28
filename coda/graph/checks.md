# Reads and checks that ask once

A program of the full dialect checks each address before it reads or writes there. A list
or a text has several words side by side, so a program often checks the same address again,
or the one four bytes behind it, and reads a word that it already has.
[`loads`](README.md#optimize-a-module) and [`checks`](README.md#optimize-a-module) leave the
second one out. This block reads two neighbours of a list:

```text
a = lt_u p 65533; check a; x = load32 p
q = add p 4
b = lt_u q 65533; check b; y = load32 q
```

becomes

```text
a = lt_u p 65529; check a; x = load32 p
q = add p 4
y = load32 q
```

## What a load knows

The memory has a state, and each state has a number. A store, a `copy`, a `fill`, a call and
an atomic form give a new one. Two places with the same state have the same bytes. So a load
takes the value of an earlier one, or of a store, if

- both have the same address and the same width,
- the earlier one dominates it,
- and both have the same state.

A block starts with the state that all its edges bring. It starts with a new one if they
disagree, even if each way did the same store. The first block of a loop does so too, since
a round may write. Behind that block the loop knows what it has read.

The access before did not trap, so all the bytes are in the memory, and the load that goes
could not have trapped. A `store8` tells what a `load8` gives only if its word is surely
below 256. `load16` and `load64` stay, and tell nothing.

A `store32` to a literal address leaves other words as they were, so the last four facts
about literal addresses beside it hold in the new state, too.

The ways into a block can know different values for one address. The first `load32` from a
literal address in a block then becomes an input of it, if nothing in front of the load
changes the memory and every way in knows the word. [joined.lyr](joined.lyr) has the notes
for the new code. The first block of a loop has no such load, since the way back has not had
its turn. Neither has a block with 128 inputs, which is as many as it can have. A block that
ends gives only one value of this kind:

```text
block 1: store32 a x, jump 3          block 1: store32 a x, jump 3 (x)
block 2: store32 a y, jump 3          block 2: store32 a y, jump 3 (y)
block 3: v = load32 a                 block 3 (v):
```

A `store32` to a literal address inside of the memory goes if the same block writes that word
again and nothing between the two can read the memory. A check or a charge may stand between
them: what the memory holds [after a trap](../.x/spec/semantics.md) is no part of a run. A
store outside of the memory stays, since it has to trap before the charge takes its units.
A generated function hands on all but two words of its results at fixed addresses, so its
caller gets these words without the memory once [`embed`](embed.md) has joined the two.

Each address has a list of its own accesses, and a load looks at the last two. A pass that
goes through all accesses in front of a load pays for each of them. In a module whose loads
take turns at 64 addresses that was so dear that the tool spent its budget and gave no
answer, although it had taken the [request](README.md#size-of-a-request).

## A check that is there already

A check of a value goes if a check of the same value dominates it. `ranges` finds this too,
but only as long as it has room for what it learns about a block.

Two fields can also share a check. In
[aligned_fields](../../tests/compiler/coda/graph/modules/aligned_fields.coda),
`16 * i + 18 < 64` implies `16 * i + 24 < 61` for unsigned words. Both addresses
lie in the same group of 16 bytes, at offsets 2 and 8. The first check lets through
groups 0 to 3, so the second address is at most 56. A limit of 56 would keep the
second check. The write between them stays where it was.

For a common base and scale, take the largest power of two that divides the nonzero
scale. It divides 2^32 too, so even after wrapping, multiplying the base starts a
group of that size. If the two added constants lie in one group, the two sums still
lie in one group. Count how many groups each limit admits for its field, including
the last partial group if the field fits. The later check goes only if the earlier
one dominates it and admits at most as many groups. The pass remembers just the last
such comparison for each base.

## One check for two

`x < 65533` and `x + 4 < 65533` hold together exactly if `x < 65529`. If both checks stand in
one block, the first comparison takes that number and the second check goes. The number is the
lesser one of the first limit and of the second one without the distance. It never grows, so
whatever the first check has let pass was right before too.

The run now traps before it does what stands between the two checks. So the pass only joins
them if nobody can [tell](../.x/spec/semantics.md#joined-checks):

| Between them | Joined |
| --- | --- |
| Operations that cannot trap, `leave` and `room` | Yes |
| A load or a store that is inside of the memory for each word that the first check lets pass | Yes |
| Any other load or store, or a division by a word that may be 0 | No, since it may trap first |
| A call, `spend`, `enter`, `read`, `write`, `send`, `stop`, `copy`, `fill` or an atomic form | No |

And the numbers have to fit:

- Both compare by `lt_u` with a literal, in 32 bits, and both addresses are the same value
  times the same literal plus a literal. The pass follows up to four additions and
  products. An item of a list has the address `4 * (x + 3)`, which is `4 * x + 12`, also
  where they wrap.
- The second address is not below the first one. A check of `x + 4` in front of one of `x`
  says nothing about an `x` for which the sum wraps.
- The first limit is at most 2147483648 and the distance less than that, so the sum cannot
  wrap.
- Nobody but the first check reads its comparison, since that gives another answer now.

## Bytes that make a word

A program that hashes or decodes often reads a word one byte after the other, as
`load8 a or load8 (a + 1) shl 8 or ...`, or as two adjacent 32-bit halves
`extend_u (load32 a) + (extend_u (load32 (a + 4)) shl 32)`. [`gather`](gather.lyr) reads it
with one `load32` or `load64`, since a word has its lowest byte first and an address needs
no alignment. The parts may be joined with `or`, `add` or `xor` in any order, moved with
`shl` or multiplied by a power of two, and come from two halves of 32 bits.

The word is read where its last part is added:

- Every contributing load dominates that place, so it has run, and the memory has the same
  [state](#what-a-load-knows) there as at each of them. So the word cannot trap, and the
  memory has less than 65,536 pages, so that no address of it goes on at 0.
- A load goes only if its whole width fits. A check of the first byte of a four-byte
  half can leave its last three bytes outside memory. In that case the load stays in
  place so a trap still precedes any intervening output or charge.
- Each part has one reader.

A check that `ranges` has proved and taken away says nothing here, so such a load stays.
Every lowerer takes a load at any address. Linux on riscv64 may be slow at one that is not
[aligned](../arch/riscv64/README.md).

## Words that a program writes byte by byte

`store8 a x; store8 (a + 1) (x / 256); ...` puts the four bytes of a word side by side.
`gather` also writes these with one `store32`, see [scatter.lyr](scatter.lyr). A byte may
be divided or shifted down, and cut with `rem_u` 256 or a mask of 255.

- The word is written where its last byte was. The four stores stand in one block, the
  lowest byte first, and nothing between them reads or changes the memory.
- A check or a charge may stand between them, since what the memory holds after a trap is
  no part of a run.
- Checks say of all four bytes that they are inside of the memory. Else the stores stay.
- The address needs no alignment, as for a load.

The highest byte first, words of 64 bits and bytes in several blocks are not joined yet.
So an index that the program compares with a length between two bytes keeps them apart.

## A load that nobody reads

A program that reads one field of a record often reads all words of it. A load whose
result nobody reads does nothing if it cannot trap. `checks` knows that for an address
that the last check of the block covers, as above for a load between two checks, and for
a literal address. It drops the load, and the `dead` behind it drops the sum that was the
address:

```text
a = lt_u p 65521; check a
q = add p 4;  x = load32 q      nobody reads x
r = add p 12; y = load32 r
```

becomes

```text
a = lt_u p 65521; check a
r = add p 12; y = load32 r
```

The lowerers leave such a load out by themselves, but they had computed its address by
then. A load behind a call stays, since the pass does not look back over one.

A load without readers also goes if an access on every way to it had the same address
value, a load or a store of at least as many bytes. The memory keeps its size, so those
bytes are still inside of it, whatever a store or a call wrote in between:

```text
x = load64 p                    somebody reads x
store32 q v
y = load64 p                    nobody reads y
z = load16 p                    nobody reads z
```

keeps only the first two lines. Of each address the pass remembers the last access and
asks whether its block dominates the one of the load, so it needs no fixed point. A load
of fewer bytes in front, an access on only some ways to it or behind it, and an address
that only equals the other one by its number keep the load. Before this, `nbody` of
[awfy](../../.x/bench/awfy) kept each field of a body as a load of 64 bits that nobody
read, and `bounce` each word that it had just written.

## Checks in front of a loop

A loop over a list asks in each round whether the next index is inside:

```text
block 1 (i, p)   switch i < end          0: the way out, else block 2
block 2 ()       switch p + 1 < room     0: block 4 (0), else block 3
block 3 ()       x = load32 (base + 4 * (p + 1));  jump 4 (x)
block 4 (x)      ...  jump 1 (i + 1, p + step)
```

There are `end - i` rounds, so the greatest index is `p + step * (end - i - 1) + 1`. If that is
below `room`, no round fails. [ahead.lyr](ahead.lyr) finds such loops, and
[fast.lyr](fast.lyr) writes new blocks behind those of the function:

| Block | What it does |
| --- | --- |
| First | Asks for at least 4 rounds and not more than 2^24 |
| Second | Asks for the greatest number of each limit, in 64 bits |
| The others | The blocks of the loop without the tests |

If one of the first two says no, the loop runs as it was, and nobody can tell that somebody
asked. The fast loop still has the question of the first block. When that says no, the run
goes to the first block of the old loop with the inputs of this round, and that one ends.
So the blocks behind the loop find their values where they were. For the same reason the
first block may load but not write, since it runs twice then.

- The loop has one jump back and no other loop, no call and no charge inside. Its first
  block compares a number that goes up by one with one that stays the same, or the other
  way round with one that goes down by one, or it ends at 0.
- A test compares by `lt_u`. Its first number changes by the same amount in each round, by a
  literal below 2^31 or by a value from outside of the loop. It is made of inputs of the
  first block, literals and older values with `add`, `sub`, `mul` and `shl`. The second
  number stays the same.
- A `check` counts, and a switch whose other way leaves the loop. So does a switch whose way
  to go on starts with a load or a store at the number of the test. Any other switch chooses
  between two ways, and most loops of that kind take both.
- Two tests of one number plus different literals share the limit of the greater one. A loop
  has up to eight limits. Tests beyond those stay.
- Below the limit no sum has passed 2^32. So all indices before the greatest one are what
  the 64 bits say, and are below it.
- An early way out may stay in the fast loop if no block behind the loop reads a value of it.

The copy makes the function larger, so a loop gets only one. A loop whose number goes down,
as the index in a walk from the end, keeps its tests.

## Order

`checks` comes behind `frames`, `once` and the last `line`, which take charges out of the way
and make longer blocks, and behind the last `loads` and `share`, after which more addresses
are one value. The `ranges` in front of it decides the tests on words that `loads` has found.
`gather` comes right behind, when one check stands for the bytes side by side.

Both also run once in front of the later `embed`s. A function that reads a word byte by
byte has eight loads and their checks before that, too many for `embed`, and one load
after it.

`ahead` comes behind `hoist`, which takes what stays the same out of the loops. The `line`
behind it joins the blocks between which a test was.

## What it brings

The [measurements](../../.x/bench/optimizer.md#checks-that-ask-twice--2026-12-26) count 1.02
times fewer instructions for 27 programs of the full dialect on x86-64, from nothing for a
search in a text up to 1.08 times for a list, and 1.2 percent fewer bytes. A processor
foresees each of these checks, so the time gets hardly shorter.

Loads that an access in front covers take 1.55 times fewer instructions and 2.2 times fewer
cycles for `nbody` of awfy on aarch64 with macOS, and 1.24 times fewer instructions for
`bounce`. The other ten programs stay within 0.3 percent.

## Files

| File | Contents |
| --- | --- |
| [loads.lyr](loads.lyr) | The states of the memory, and the facts of each block above those of its dominators |
| [checks.lyr](checks.lyr) | Checks that are there already, one for several, and loads that nobody reads |
| [gather.lyr](gather.lyr) | Bytes that make a word, and one load for them |
| [scatter.lyr](scatter.lyr) | The same for stores |
| [ahead.lyr](ahead.lyr), [even.lyr](even.lyr) | Loops whose tests can be asked before, and numbers that change evenly |
| [fast.lyr](fast.lyr) | The new blocks for them |
| [stand.lyr](stand.lyr) | Actions that go, and other numbers in comparisons |

The modules `loads`, `reread`, `rechecked`, `unread_loads` and `ahead` of the
[suite](../../tests/compiler/coda/graph/README.md#passes) have a function for each rule.
