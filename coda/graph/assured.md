# Checks that a loop asks in front

A loop over an array checks each address before it reads there, in every turn:

```text
block 1 (i)   switch i < n      0: the way out, else block 2
block 2 ()    p = 4 * (base + i);  check p < room;  x = load32 (memory + p)
              jump 1 (i + 1)
```

Here base and n stay the same as long as the loop runs. If all n items are inside of the
memory, no check in it can fail. [`assured`](README.md#optimize-a-module) asks that once:

```text
test 1 (i)    switch n < room / 4              0: old, else test 2
test 2 ()     switch base < room / 4 - n       0: old, else new
new ()        jump copy 1 (i)
old ()        jump 1 (i)
copy 1 (j)    switch j < n                     0: the way out, else copy 2
copy 2 ()     p = 4 * (base + j);  x = load32 (memory + p);  jump copy 1 (j + 1)
```

## Why there are two loops

A check in front of the loop could trap where the program did not: the loop may have no
turn, the access may stand behind a condition, and the last item may never be read. It could
also trap before a byte is written or a unit is spent. A test decides nothing but which of
the two loops runs. They do the same as long as no check fails, and where one could fail the
old loop runs. So each trap stays where it was, and none is new.

## What a loop demands

[limits.lyr](limits.lyr) asks for each `check (lt_u p room)` whether p stays below that
literal, and goes from p to what it is made of:

| Value | It stays below a limit if |
| --- | --- |
| A literal | It is below |
| One from outside of the loop | That is *demanded*, so a test asks for it |
| One that a switch in the loop has compared with y | y is a literal that is low enough, which comes first since it demands nothing, or comes from outside and is below the limit itself |
| An input of a block | Each way into the block gives a value that is below. Where the loop starts, that is demanded |
| `x + y`, and x is known to be at most k | x is, and y is below the limit less k |
| `base + m * i`, and i is at most n | n is below the limit divided by m, and base below the limit less m * n |
| `x * m` | x is below the limit divided by m, rounded up |
| A `load8`, a `load16`, a remainder by a literal or an `and` with one | The greatest number of that is |

All of this counts without a sign, and every sum and product stays below 2^32, so none of
them wraps. A bound that wraps would say nothing about the address.

A loop gets a copy if

- one block leads to it,
- it has at most 64 bytes of code and 160 more for each check that goes, so a long loop with
  one check stays as it is,
- there are at most twice as many demands as checks that go, and at most 16,
- it calls no function. A check costs less than a call, and the copy keeps more values
  alive across the call, so each call can save and restore one more register,
- and no block behind it reads a value from it. If only the first block ends the loop and
  does nothing that a run could tell, the copy goes back to the old loop for the last turn
  instead.

A literal that a block behind the loop shares with it would be such a value.
[`hoist`](README.md#optimize-a-module) puts it in front of the loop, unless the loop has a
call, over which it could need a register. The literal uses one of the same twelve
places as other moves into the block in front.

A switch may send different values back to the same loop input. The incoming list
groups the edges by source. Both searches in [limits.lyr](limits.lyr) read the switch
once per source and check each matching case and the default. The `turned` cases in
[passes.txt](../../tests/compiler/coda/graph/passes.txt) keep the check if either
way passes the running sum in place of the bounded index.

## Loops inside of the loop

Look at the outer loop first. It can get a copy with up to two more levels of loops
inside it, if all checks go, including those in the inner loops. A fourth level rules
out the whole copy. The inner loops can still get copies of their own, just as when a
check stays. A block in a copy never gets another copy.

A value from the innermost loop can be read behind all three. Mark each loop that
the value leaves, up to the first loop that also contains the reader. Walk as many
levels from both blocks as a copy can contain. This also lets a block in the innermost
loop read an index of the outermost one without making it look as if the index left.

In an n-body program, each time step visits pairs of bodies in two loops, then updates
their positions in a third. The tests for the pairs used to run once per step. A single
copy of the loop over time steps now puts the tests before the first step.

## What a lowerer has to know

An access without a check in front of it is compared with the end of the memory by the
lowerer. So it has to find out again that the address is inside.
[within.lyr](../machine/README.md#accesses-that-are-inside) does that from the tests and the
switches alone. The format has [no word](../optimizations/rule.md#what-coda-cannot-say) that
says so.

## What it brings

Retired instructions of programs of the full dialect on an Apple M5, with the same output:

| Program | Before | After | Object file |
| --- | --- | --- | --- |
| heapsort | 631 M | 534 M | +3.8 % |
| sieve | 955 M | 824 M | +1.5 % |
| nbody | 247 M | 221 M | +6.8 % |
| fannkuch-redux | 286 M | 277 M | +2.0 % |

Mandelbrot, binary-trees, spectral-norm and a hash of short texts stay within 0.7 %, which
is also how far two runs differ. Their hot loops have no such accesses, or their addresses
come from the memory in each turn. Their files grow by 0.3 to 1.0 %.

A loop with a call used to get a copy as well. In `permute` of
[Are We Fast Yet](../../.x/bench/awfy/README.md) the loop of `turn` calls `permute`, and
each of those 8.66 million calls saved one more register. Without the copy it takes
5.2 % fewer instructions and 7.8 % fewer cycles on an Apple M4, the median of 12 pairs.
The other 11 programs have the same code.

## A short search

`unroll` looks for a counted loop with a call and two or more ways to try
the next index. A successful call can leave early. A failed test can skip
the call entirely. Keeping these edges lets the later passes fold addresses
and checks without speculating a call. Run it between `checks gather checks dead`
and `inputs fold dead` in the usual sequence. Size builds omit it.

* One unconditional edge enters with a literal `a`. The header takes one
  `i32` and tests `i <u b` for a literal `b`. Only literals may precede
  the comparison. The zero arm leaves, the default enters the body and
  neither passes arguments.
* Check every back edge. Each must jump unconditionally with the same
  [affine increment](affine.lyr) `s` greater than zero. For `a < b` the
  last possible body index has ordinal `k = (b - a - 1) / s`. Require
  `1 <= k <= 7` and `s <= (4294967295 - a) / (k + 1)`. That last test
  includes the increment that leaves the loop. Without it the counter
  could wrap back below the bound.
* Keep the first turn. Each later copy accepts the same input as the
  header and uses the known literal `a + j * s` for turn `j`. The last
  back edges jump through a new block to the original zero arm. Copy
  every check, charge, memory action and call in order. Side exits keep
  their edge arguments. Reject direct uses outside the loop except for
  `i32` literals in the first body block, which dominates every copy.
* Consider one candidate in a function of 5 to 64 blocks without owned
  values. Charge 48 units per unit of work. Bound the additional copies
  by 3,072 bytes of original loop code and check block and value room
  including the final jump. The normal writer and verifier still apply.

On an Apple M4 Max, the eight turns of `try_row` in [Queens](../../.x/bench/awfy/README.md)
took 35.95% fewer instructions, 39.90% fewer cycles and 30.90% less elapsed
time for the whole program. These are paired medians across 12 placements
with 14 timed rounds each, using `wide bare lanes aarch64`. The object grew
by 844 bytes. The other 12 programs produced identical optimized modules.

## A shrinking interval

If no loop needs a copy, `assured` can prove an index is in bounds
throughout a search. Look for a header with two inputs `i, n` and a
single jump into it with `0, N`. Every path back must supply
`i + d, m` with `d + m ≤ n`. These are inequalities on nonnegative
integers. It follows by induction that `i + n ≤ N` and that the next
start cannot wrap. Test a candidate `i + d < N` by the same proof
with `m = 1`. Keep every load and its own address checks.

Check lengths 0 through 3 separately. For each remaining length use
`n = r + 4k` with `4 ≤ r < 8`. Track an expression as
`a*i + c + s*k` modulo 2³². Addition and subtraction preserve this
form. A logical shift by one or two requires a zero coefficient of
`i` and either a constant or `c ≤ r`, `s ≤ 4` and a slope divisible
by the shift divisor. This keeps the dividend at most `n` and makes
rounding independent of `k`. Require the two intercepts to fit in
`r` together and the two slopes to fit in four together.

For example, after two probes a right turn can advance by
`floor(n/2) + floor((n-1)/4) + 2` and keep `floor((n-3)/4)`
elements. At lengths 4 through 7 the respective sums are 4, 5, 6
and 7. Each grows by four when the length grows by four. For the
small lengths only 3 can reach this update if the path requires
`2 < n`. Replacing 3 in the subtraction with 2 makes the sum seven
at length six and invalidates the proof.

Use a strict comparison from a unique incoming edge of a dominating
block to rule out a small length. Two equal expressions cannot be
strictly ordered, even after wraparound. Stop at the header. Limit
the search to 64 reachable blocks, eight back edges, six expression
levels and eight blocks on the dominator path. Reject two updates
from one switch. Report the number of switches decided in the first
loop for which the proof removes a test. See the [examples](../../tests/compiler/coda/graph/README.md#shrinking-intervals).

## Ordered indices

Another two-input header takes `i, j`, computes `i <u j` and switches on
that bit. A filter often has two paths through this loop. Before the first
discard, the output and input indices are equal. Once the output index
lags behind, every following iteration can skip the comparison.

On the true arm require a dominating test of `j <u limit` before a jump
back to the header. Then `i < j < limit`, so neither index can wrap when
incremented. Both `(i, j+1)` and `(i+1, j+1)` preserve the strict order.
When every incoming edge is such a jump or supplies an ordered literal
pair, take the true edge unconditionally. The first entry must supply
literals. Otherwise redirect only the jumps proved inside the true arm.
A switch or another update keeps going through the header.

Both successors must have no inputs and the header as immediate
dominator. The true arm must have only the header as predecessor.
To redirect individual jumps, require the two dominator subtrees to
cover all strict descendants of the header. [joined.lyr](joined.lyr)
adds two inputs at each root. The writer visits each subtree together,
so it can give those inputs the names of the indices for that entire
subtree. The header and side exits pass the current pair. A redirected
jump passes the pair originally destined for the header. The original
comparison bit remains true on every redirected edge, including when
another instruction uses it. No other header instruction may be skipped.

Limit this rule to 96 values before the four new inputs and 64 reachable
blocks. Check up to eight dominators for the upper bound and nine
incoming edges for the unconditional decision. Otherwise consider the
first eight incoming edges separately. Report one decision or the number
of redirected jumps. See the [tests](../../tests/compiler/coda/graph/README.md#ordered-indices).

## Adjacent reads

Consider a row of `w` consecutive words. Each read tests its own
unsigned index against a common length and returns zero on a miss.
For a row number `i` below a literal bound `N`, require

```text
N <= floor((2^32 - w) / w) + 1
```

Then `i * w + (w - 1)` fits in a word. If this last index is below
the length, every earlier index is too. Test it first and read all
the words from one base in ascending order. The address calculation
can still wrap. Keep each word load and its own possible fault.
A short row can have a nonempty prefix, so keep the individual tests
and reads for the earlier words on a miss. Supply zero for the last
word. An empty row need never touch the pointer slot.

Require a single incoming edge proving the bound. Each read arm
must have one incoming edge and each join two, with only the word
as an input. Match every instruction, including the length and
pointer reads from fixed slots. No intervening writes, calls or
charges are allowed. The first address may use `i * (4 * w)` or
`(i * w) * 4`. Only the index proof needs arithmetic without wrap.

The [origin list](origins.md) keeps the original location of each
load, including those duplicated along the partial path. The single
full-row guard comes from the last comparison and switch. The
[origin test](../../tests/compiler/coda/graph/origins.txt) checks
these associations and the unchanged exit.

Reuse the first pair of blocks for the full row and the remaining
pairs for the partial row. The final join takes all the words.
Preserve the origin, length, last index, last comparison and any
literals used outside the row. Reject other uses of an intermediate
index or comparison. A read arm cannot dominate the join.

Try one row of three through eight words after the other rules.
Require at most 512 values and 64 blocks, all reachable, and keep
the block numbers of the whole region. Skip modules with
ownership records. Report the number of comparisons saved on a
full row. See the [tests](../../tests/compiler/coda/graph/README.md#adjacent-reads).

## Files

| File | Contents |
| --- | --- |
| [assured.lyr](assured.lyr) | Which loops get a copy |
| [subranges.lyr](subranges.lyr) | Shrinking intervals and ordered index pairs |
| [adjacent.lyr](adjacent.lyr) | A last-index test for a row of word reads |
| [limits.lyr](limits.lyr) | What a value has to do to stay below a limit |
| [twice.lyr](twice.lyr), [annex.lyr](annex.lyr) | The tests and the copy, and how blocks are written behind a function |
| [rings.lyr](rings.lyr) | The loops of a function |

The module `fitting` of the [suite](../../tests/compiler/coda/graph/README.md#passes) has a
function for each rule.

## A unit stride

When nothing else in the function needs a copy, [strides.lyr](strides.lyr)
looks for an index and an accumulator passed through two blocks. The header
compares the unsigned index with a bound. The body adds an invariant step
to the index. A switch on entry selects a separate copy with a literal step
of one. All other steps, including zero and steps that wrap, use the old
loop. Both loops retain the same unsigned comparison.

The copy can read an invariant length before its first test. It reads a
leading data pointer only after that test succeeds. Both moves require an
ordinary read-only body and a header with no other instructions. A store
loop can use the same switch when its bound is already available and no
read moves. The copy keeps the addresses and the order of its stores.
The exit must either return the accumulator or accept the final values
on an edge also reached without passing through the header.
