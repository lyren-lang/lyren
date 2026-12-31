# Reuse indices in four-wide maps

In [a partial vector](teams.md#partial-vectors), the predicate selecting
a component's load index also guards its store. Inside the guard the
selected index equals the original one. The offloaded loop body uses
only component-wise operations, so a zero index for an absent component
cannot affect another result. The store still needs its guard.

## Check the emitted additions

After [building the tools](README.md#try-it), check the product
of two integer arrays. The lengths cover inactive lanes, a partial vector
and a complete workgroup. On a little-endian host, skip the 64-byte
dispatch record and five SPIR-V header words. Read opcode 128 only at
instruction boundaries. This product has no addition in the point
expression, so the three `OpIAdd` instructions are its component offsets.

```bash
"$D/coda_asm" < tests/compiler/coda/graph/modules/gpu_team.coda > "$D/ops.cw"
for n in 1048572 1048575 1048576; do
  { echo "DP vector $n 1 1 times"; cat "$D/ops.cw"; } |
    "$D/compile_spirv" > "$D/$n.product"
  od -An -v -tu4 -j84 "$D/$n.product" | awk '
    { for (i = 1; i <= NF; i++) {
        if (!left) { adds += $i % 65536 == 128; left = int($i / 65536) }
        left--
    } }
    END { if (left || adds != 3) exit 1 }'
done
```

At `fe0a976187` each product had six additions. The records including the
shader went from 1,828 to 1,768 bytes, 1,916 to 1,856 and 1,660 to 1,600.
The automatic map saves three more additions by passing the same indices
to the loop body. For the [update loop](../../tests/compiler/coda/graph/modules/gpu_auto.coda)
at 257 words, that gives 11 additions before and five after.

```bash
"$D/coda_asm" < tests/compiler/coda/graph/modules/gpu_auto.coda > "$D/update.cw"
{ printf 'DP auto 257 1 1 update\nkernel update\n'; cat "$D/update.cw"; } |
  "$D/compile_spirv" > "$D/update.product"
test "$(wc -c < "$D/update.product")" -le 1768
```

The [team cases](../../tests/compiler/coda/graph/kernels.txt) check the actual
stores and the index-dependent result for one and three live components
in the final vector. The two-input product also exercises two components.

## Timing

For 1,048,575 products, pair the old and new records 32 times per driver.
Alternate launch order after six warm-up pairs. For resident timing,
submit the recorded command again with unchanged inputs and time through
queue idle. For the host path, include the copies into and out of mapped
memory. Check all inputs and products after each launch.

Medians in microseconds for the change from 1,916 to 1,856 bytes follow.
The smaller shaders did not consistently improve latency.

| Driver | Resident before | After | With copies before | After |
| --- | ---: | ---: | ---: | ---: |
| M2 Max via MoltenVK | 280.5 | 285 | 1,295.5 | 1,297.5 |
| SwiftShader | 950 | 975 | 2,068 | 2,033.5 |

### Earlier change to the predicates

At 1,048,575 elements the two-input product went from 2,552 to
1,916 bytes and from twelve unsigned comparisons to two. In 32
alternating pairs on one M2 Max via MoltenVK, the median submission
and wait with resident buffers fell from 301.5 to 288.5 µs. Including
host copies gave 1,330.5 and 1,325.5 µs. On SwiftShader the resident
median rose from 815.5 to 822 µs.
