# Reading a field and writing it back

Consider two fields of a record. A program can read both before
deciding whether to allocate a new record, then update the old one.
The addresses of the fields may occupy registers or stack slots across
the entire decision. If the record pointer is still needed, keeping
the offsets in the stores can shorten both live ranges.

## Choosing an address

[scales.lyr](scales.lyr) counts uses before selecting shifted operands.
The low byte holds the count up to three. The high byte records whether
[runs.lyr](runs.lyr) has substituted a base for this address at a store.
Make the substitution before counting the operands of the store so that
the count and later liveness analysis both see the base.

* Require a plain i32 sum `v = x + k` immediately followed by a plain
  `ld32 [v]`. The nonliteral base must already have at least two uses
  including the sum. The literal k is a multiple of four from 4 to 252.
* At a plain `st32 [v]`, require one use of v so far and no earlier
  substitution. Leave short distances alone. The store must stand more
  than 128 Wire bytes after the sum. This distance estimates pressure.
  It gives no information about execution order or the bounds of x.
* Use only single-threaded modules where the system detects faults.
  Keep the load, store, checks and every intervening effect in place.

The high byte of the store now holds k. A proof uses 1, and a word
store in a run uses 2 or 3 modulo 4. [access.lyr](access.lyr) adds k
in w16 just before storing at the resulting unsigned index. The 32-bit
sum must wrap. For example, with x equal to −4 and k equal to 4, a
store at zero succeeds. [covers.lyr](covers.lyr) must keep an explicit
check of x even if the next instruction is this store.

## When two reads suffice

If the second address now has exactly one reader, try a two-word run
for adjacent fields. Between reads allow only the address addition
and its optional literal. Keep the usual [run checks](README.md#wide-accesses-and-ranges),
including the memory limit and the distinct destination registers
required for LDP. The first address still wraps in 32 bits. After its
load succeeds the next four bytes cannot wrap in a memory smaller than
4 GiB. A fault in the second word still stops execution.

Setting up x15 for every pair can delay the first load. In
[Finds](../../../.x/bench/std/finds.lyr), doing so increased elapsed
time by 1.43% despite retiring 0.48% fewer instructions. Requiring the
substitution above brought elapsed time to within 0.3% of the original.
In [Roads](../../../.x/bench/std/roads.lyr) two pairs became available.
Across two sets of eight placements and twelve rounds per placement on
M4 Max, the paired median changes were −3.68% elapsed, −1.96% retired
instructions and −3.36% cycles. Repeating the original gave −0.64%,
0.00% and −0.46%. Rebuilding alone saved 2.79% elapsed. See the
[measurement method](../../../.x/bench/paired.md) and the
[machine cases](../../../tests/compiler/coda/graph/modules/field_updates.coda).
