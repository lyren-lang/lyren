# Adjacent counted loops

The [fuse pass](fusion.lyr) finds one pair per function. Run it again
to join more pairs. It accepts countdowns to zero and unsigned ascending
loops with the same initial value, test and unit step. Each loop has one
entry, one header and a single straight-line body. Its first input is the
counter. A jump between them may repeat the initial literal. In a module
with addresses of 64 bits only loops without a load or store go together,
since the strides below are those of words of 32 bits.

The second loop can read its own carried values and inputs available
before the first loop. It cannot take the final state of the first one
as a seed or read it from the body. A shared counter is equal by induction,
including on the zero-trip edge. Put the other inputs of the second
header behind those of the first, append the second body to the first
and take the second exit with both sets of final values. Limit the
original headers to 16 inputs in total.

Both bodies can use total integer operations. Exclude charges, calls,
checks, division and other effects, as those of threads. For an ascending
loop, [project](tiles.lyr) each 32-bit memory access onto the integer
domain `0 <= index < limit`. Require an affine word address with a
positive stride and an aligned offset. Check its last word against
the declared pages before multiplying. Count up to 16 accesses in
the first loop.

An access at i in the first loop moves past an access at j in the
second exactly when j < i. Two reads impose no order. Otherwise
write their word addresses as a*i+b and c*j+d. On the triangular
domain 0 <= j < i < limit, the affine difference takes its extrema at
(1,0), (limit-1,0) and (limit-1,limit-2). A strictly positive or
strictly negative difference proves safety. So do unequal residues of
b and d modulo gcd(a,c). Keep both loops if neither proof succeeds.

In [affine_pairs](../../tests/compiler/coda/graph/modules/affine_pairs.coda),
`fields` uses different fields of each record. In `lag`, a later read
uses an earlier write. In `ahead`, fusion would read the next word
before it was written. The trapping `overflow` case must still trap
at the same step. Suite 52 also checks these [instruction counts](../../tests/compiler/coda/graph/remaining_steps.txt).

## When to keep a map separate

The [target profiles](vectors.md#target-profiles) use `plan` in place of
`fuse`. Both require the same legality proof. Counting down still favors
fusion so that `hoist` can replace a pair of reductions with the
[integer formula](reduction.md#two-accumulators-and-products).

For a constant trip count from zero up to 65,535, consider a map with a
single header input next to a loop with carried state. Combining the two
can lose SIMD. Estimate the map work W in units of six bytes of body code,
up to 512 units. Discount two operations for common addresses and forwarding
if fused. A separate vector map pays 16 units of setup, three units of
control per group, and a scalar tail. The other loop costs the same either
way. Keep the map separate only when its [cost](tiles.lyr) wins strictly
and the [loop vectorizer](abreast.lyr) recognizes it. This is a local
estimate. The writer still checks capacity and generates the usual guards.

For example, `mapped` in [scheduling.coda](../../tests/compiler/coda/graph/modules/scheduling.coda)
updates words before summing them. `report fuse` joins the loops.
`report plan vec_wasm` leaves the update in lanes and the sum scalar.
In [siblings.coda](../../tests/compiler/coda/graph/modules/siblings.coda),
`plan inputs share loads hoist` still combines the two reductions of
`totals` and removes the long loop.

## Replay

With the tools from [Try it](../README.md#try-it) and the same shell,
assemble [siblings](../../tests/compiler/coda/graph/modules/siblings.coda).
Compare the resulting graph to [the single loops](../../tests/compiler/coda/graph/modules/siblings_less.coda).

```bash
"$P/coda_asm" < tests/compiler/coda/graph/modules/siblings.coda > "$D/pair.cw"
{ echo 'report fuse'; cat "$D/pair.cw"; } | "$P/optimize"
{ echo 'write fuse'; cat "$D/pair.cw"; } | "$P/optimize" > "$D/one.cw"
"$P/verify" < "$D/one.cw"
{ echo '2000 words 3 2'; cat "$D/one.cw"; } | "$P/evaluate"
```

Expect two changes, 188 to 135 cells, and 2210 from adding 3 through
66 to the seed 2. After sharing addresses and forwarding the store,
[suite 52](../../tests/compiler/coda/graph/remaining_steps.txt) counts
1,353 guest instructions instead of 2,064. For 128 turns of the two
reductions, fusion alone brings 2,830 down to 1,928. The later
[paired reduction](reduction.md#two-accumulators-and-products) leaves 25. These are Wasm engine
steps, independent of the time taken by the host.
