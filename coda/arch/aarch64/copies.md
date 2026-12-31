# Aligning forward copies

The [range routine](ranges.lyr) checks both complete ranges before
choosing a direction. In a forward copy the destination starts below
the source or the ranges are disjoint. Once the first `m` bytes are
stored, no byte in the rest of the source has been overwritten.

From 512 bytes, compute `k = (-destination) & 15`. Skip the prefix
if `k` is zero. Otherwise read offsets `[0,16)` and `[k,k+32)` before
either store. Each repeated byte comes from the same source offset,
even if the first store changes part of the source. Advance both
pointers and reduce the count by `k+32`. This aligns the destination.
At most 47 bytes have been copied, so the final 32 bytes can still be
saved before the [block loop](README.md#wide-accesses-and-ranges).

## Measuring the cutoff

On an M4 Max, fill a page with a constant byte. In a loop with counter
`i` decreasing to zero, copy `n` bytes from `(i & 15) + shift` to
`i & 15`. Use `16 * floor(900000000 / (16 * n))` iterations and also
try a fixed destination of zero. Lower directly with `aarch64_macos`,
link with `cc` and collect cycles with `/usr/bin/time -lp`. Rotate launch
order, warm up once and take the median paired change over nine rounds.
Check correctness separately using [pairs.coda](../../../tests/compiler/coda/machine/pairs.coda),
which uses different bytes at adjacent offsets and checks the entire
result and both neighbors.

With a one-byte shift and varying destinations, applying the prefix at
128 bytes cost 11.76% more cycles there. At 256 it cost 5.96% more.
At 512, 520, 1024, 2048 and 16384 bytes, try shifts of 1, 8 and 32768.
Across those 15 cases the median cycle change was −28.69% with varying
destinations and +0.25% at zero. Always copying a prefix, including
when already aligned, gave −27.94% and +1.29% respectively.

For [Shelf](../../../.x/bench/std/shelf.lyr), use the
[paired block comparison](../../../.x/bench/passes.md#one-update-per-pair-of-blocks)
with eight placements and eight measured rounds. The baseline already
updates each pointer once per 64 bytes. Check every result. Times
include startup. Percentages are medians of paired changes.

| Before ms | After ms | Time | Instructions | Cycles | Repeat cycles |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 218.180 | 203.383 | −6.85% | +0.39% | −7.03% | +0.04% |

Cycles fell at all placements, by 6.40% to 7.51%. The extra 13
instructions in the shared routine increased object sizes by 48–56
bytes across 32 programs. The cutoff is a tuning choice for this
machine. Backward copies retain their separate 2 KiB cutoff.
