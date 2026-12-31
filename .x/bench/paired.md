# Two loop inputs on AArch64

A binary search in [Shelf](std/shelf.lyr) can update both ends of the
interval with one comparison and two selects. The
[graph pass](../../coda/graph/README.md#two-inputs-on-a-back-edge)
moves the midpoint increment before the switch. The
[lowerer](../../coda/machine/README.md#two-conditional-moves)
orders the selects so each one still sees its original inputs.
The old search retired slightly fewer instructions. It also took more
cycles in every code placement tested.

## Whole programs

Compare the [preceding copy change](passes.md#one-update-per-pair-of-blocks)
with both passes enabled on an M4 Max. Use the same 32 captured Full
inputs to `wide bare lanes aarch64` and the corresponding
`aarch64_macos` lowerer for each build. Only three objects changed.
Wire shrank by twelve bytes for Shelf and [Stable](std/stable.lyr)
and stayed the same for [Digits](std/digits.lyr). The objects shrank
by eight, twelve and eight bytes respectively.

Link each object with `cc` after a text section with zero through seven
AArch64 nops, aligned to four bytes. Use empty input. At each placement,
warm up once and run ten measured rounds, rotating and reversing the
launch order. Compare every exit status and output to the original.
Time includes process startup. Read retired instructions and cycles
with `/usr/bin/time -lp`. Times are medians. Percentages are medians
of paired changes. Repeat compares cycles for two runs of the original.

| Program | Before ms | After ms | Time | Instructions | Cycles | Repeat |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Shelf | 223.554 | 219.244 | −1.97% | +0.13% | −2.00% | +0.03% |
| Stable | 54.722 | 54.002 | −1.38% | +0.24% | −1.36% | −0.12% |
| Digits | 73.886 | 73.991 | +0.10% | +0.01% | +0.13% | +0.13% |

Across the eight placements, median cycle savings ranged from 1.55%
to 2.30% for Shelf and from 0.85% to 1.69% for Stable. The difference
on Digits was as small as the change between identical runs. These
numbers include both the graph change and the register selection.
They do not isolate either one's contribution.
