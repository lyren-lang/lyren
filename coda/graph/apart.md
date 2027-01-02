# Loops whose stores keep apart

[Coda graphs](README.md#optimize-a-module)

A vec is a record with an address and a length. A loop that writes its items loads both
words again in each turn, since its own store could have changed them. Nobody can prove
otherwise here, because the address comes from the memory:

```text
^1(i):  n := ld32 [68]   ? i <u n { 0 ↦ out, _ ↦ ^2 }
^2:     p := ld32 [64]   st32 [p + 4 × i], i   → ^1(i + 1)
```

The pass `apart` asks in front of the loop. If the bytes that the loop writes have none of
the words that it loads, a copy of the loop runs with these words from in front of it. The
loop as it was stays for a run where they meet, so each run does what it did. Nothing here
relies on a promise of the producer, as [the rule](../optimizations/rule.md) asks.

## Loads that go

[overlaps.lyr](overlaps.lyr) takes up to 12 loads with an address that stays the same: a
literal one in the memory, or a value from outside of the loop and a distance below 64 KiB.
It leaves a load where a store of the loop has the same base and writes one of its bytes.
The loads form up to four *groups* of bytes close together.

Each store then needs a *span*, the bytes that it writes in all turns. Its address is a base,
a distance and an index times a literal. The base comes from outside or from one of those
loads. The index has to be below a word that stays the same, by a switch on every way from
the first block to the store, or by its own bits as in `i & 7`. A loop with a store that has
no span keeps its loads, and so does one with a call, a copy, a fill or an atomic form.

The tests in front of the loop are for each group and span:

| Group | Test |
| --- | --- |
| Literal address | The span starts behind the group and in the memory |
| Base from a value | The group lies in the memory, and neither starts inside the other one |

All differences are modulo 2^32. The bound of an index has to be below `2^30` over its
factor, so no product wraps, and the memory may have at most 2 GiB. Then a span cannot come
round to a group from the other side. The loads stand behind the test that their groups lie
in the memory, so none of them traps in a run that never got there. A span that ends where a
group with a base from a value starts is taken for one that meets it, which costs only time.

A vec that the loop only reads may meet a group, so it needs no such test. But if its address
is a base and an index as above, the tests also say that the base lies in the memory and the
index below its bound. Then the sum cannot wrap, and a lowerer may let the processor add
both.

A block behind the loop may read a value of it, as a sum. Then the copy takes its last turn in
the old loop, whose first block runs once more. That block may compute and read, since nothing
writes between the two reads, but a store there leaves the loop as it is.

Two loads of the same bytes are one value in the copy. So `p` is the same base in each block
that reads it, and [the next turn](reduction.md#a-word-for-the-next-turn) can have the word
that this one writes.

## One limit for several

`for i in xs, ys, zs` has three tests of one index, and each leaves the loop to the same
place. [nearest.lyr](nearest.lyr) notes them, and the copy has one test against the least of
the three lengths, `y + (x - y) × (x <u y)`. That holds if the tests stand one behind the
other, all ways out give the same values, and no step between them could trap or write. The
limits have to stay the same, as the loads above do. A literal limit keeps its test, because
the [bounds of the index](bounds.md#scalar-evolution) come from there.

A loop of two blocks is left, which [abreast](vectors.md#loops-in-lanes) can put in lanes.

## A fence for a wide memory

A memory with more than 65,536 pages has addresses of 64 bits, so a lowerer compares each
one with the end of the memory. An element of a vec is at `base + index × k`. If the base and
the length stay the same in the loop and the index is below the length, two questions in
front of it answer for every turn. [fences.lyr](fences.lyr) finds them:

```text
base <u size        base + zext length × k <u size + 1
```

An index of 16 bits, as in `i & 15`, only needs the first one: 65,536 elements of at most
64 KiB end within the 4 GiB that no program can touch behind the memory. The test of the
index may also be about a later one, as `i + 2 <u length` is. A loop can have four fences.

The copy has the same accesses. That a guard is not needed there is for
[wide_guard.lyr](../machine/wide_guard.lyr) to prove, which trusts nothing from here. If a
question says no, the loop as it was runs, so a trap comes at the same access, behind the
same effects, or not at all if the loop never gets there. That also allows calls and stores
in the loop.

If a block behind the loop reads one of its values, the copy ends in the old loop, whose
first block asks the same again. An exit from a later block can do so too if nothing of that
turn could be told from outside: each block up to it has one way that stays in the loop, and
only computes.

`hoist` asks for fences first and then moves what they take, so the questions of an inner
loop can leave the outer one. The distances and limits above need addresses of 32 bits, so a
wide memory has only fences. [fences.coda](../../tests/compiler/coda/graph/modules/fences.coda)
has a loop for each rule. Three of them get no copy: `unread_length` reads before it asks,
`told_late` writes before it leaves, and `split_late` has two ways to its exit.

The program of [#10850](https://github.com/lyren-lang/lyren/issues/10850) with
`--memory 8192` takes 638 million instructions on x86-64 instead of 1,168 million, counted
in QEMU. No time was measured there.

## Which loops

[partings.lyr](partings.lyr) takes loops without others inside, with up to 16 blocks and
1,024 bytes, and [parted.lyr](parted.lyr) writes the copy with the help of
[twice.lyr](twice.lyr). The pass stands in front of `hoist`. A loop with a
`spawn`, a `join` or an atomic form stays as it is, as one with a call does.

[apart_loads.coda](../../tests/compiler/coda/graph/modules/apart_loads.coda) has a loop for
each rule. Its runs let the written bytes cover the length, the address, both or the bytes
right beside them, and `growing` and `anywhere` must not change.

## Measurements

Both optimizers on the same module, the same lowerer, medians of `/usr/bin/time -l` on an M2
Max on 2027-01-01 while other builds ran:

| Loop | Instructions (millions) | Cycles (millions) | `c++ -O3`, cycles |
| --- | ---: | ---: | ---: |
| `z[i] := x[i] \| y[i]` over three vecs, [#9919](https://github.com/lyren-lang/lyren/issues/9919) | 11,026 → 2,802 | 1,784 → 528 | 225 |
| `out[table[i]] += i` for two vecs in a record, [#9918](https://github.com/lyren-lang/lyren/issues/9918) | 3,293 → 2,273 | 521 → 430 | 293 |

The second loop took 569 million cycles before the lowerer for aarch64 had
[element loads](../arch/aarch64/README.md#memory-and-streams), more than without this pass.
Its two arrays lie 4,096 bytes apart. In a loop of its own the same code takes 571 million
cycles at this distance and 466 million with 64 bytes more between them, so the processor
waits for stores whose addresses have the same low 12 bits, and a sum in front of each load
makes it wait longer. The store still has such a sum, because the load reads the same
address. An address that both take from the base and the index took 301 million cycles there.
Nothing was measured on x86-64.

### Short loops

What the tests cost shows in loops with few turns. Here the first loop of the table above ran
with `n` items in each vec, on an Apple M3 Pro with and without `apart` in the order of the
passes. Each number is for one run of the loop, as the median of five runs of the program.

| Items | Instructions | Cycles |
| ---: | ---: | ---: |
| 0 | 6 → 36 | 1.2 → 5.4 |
| 1 | 28 → 53 | 4.2 → 7.8 |
| 2 | 50 → 65 | 9.3 → 8.4 |
| 4 | 95 → 87 | 15.5 → 11.3 |
| 8 | 183 → 131 | 27.8 → 17.1 |
| 16 | 359 → 163 | 52.4 → 21.3 |
| 1,000 | 22,045 → 6,591 | 3,118 → 974 |
| 20,000 | 441,015 → 130,780 | 64,899 → 22,118 |

So the copy pays from the second item on, and a loop that never turns loses about 30
instructions. A run where the bytes meet pays these tests once and then turns in the loop as
it was. The pass takes about 17 ms for the verifier of Coda, and its limits above bound the
size of a copy.
