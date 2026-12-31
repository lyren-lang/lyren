# Stream cursors on AArch64

[Machine code](README.md#memory-and-streams) · [Emitter](streams.lyr)

Each buffer keeps a cursor and an end. Read the two slots independently
with `ldur` and advance just the cursor with `stur`. Consecutive byte
operations now store and load the same eight bytes at the same address.
The old loop wrote the unchanged end and loaded the pair again.

The four slots have byte offsets −32, −24, −16 and −8 from x28. The
signed nine-bit immediate holds the bottom six bits of the slot number
followed by three zero bits. A refill still replaces both input slots,
and EOF clears both. A write that fills the buffer still publishes the
cursor before calling the flush routine. Keep the end comparison even
when the buffer occupies a whole page. It needs no assumption about the
alignment of the mapping.

## Checks

The [processor model](../../../tests/compiler/coda/machine/memory.lyr)
decodes the signed offset and checks alignment before the access.
[Suite 64](../../../tests/compiler/coda/machine/README.md#programs)
feeds the program seven bytes at a time and accepts five at a time.
In the two [cursor mutations](../../../tests/compiler/coda/machine/wrong_programs.txt)
the mirror loses its output. Reading the cursor as the end discards each
refill. Omitting the store keeps overwriting the first byte.

## Parse filter

On an M2 Max, use the same optimized `lsp_parse` graph for both
`aarch64_macos` emitters at `4bf93d59ed`, changing only the cursor code.
The graph used the parse sources through #9678, lowered with the packed
#9344 tools and `wide all`. Send an I request (one byte, then the
source), and compare the complete output and exit status each time.

Median paired change over 31 alternating pairs after two warm-up pairs,
including startup and capturing the output. The first three cases use
the [syntax limit generator](../../../.x/bench/syntax_limits.md).

| Source | Time before → after (ms) | Time | Cycles | Retired instructions |
| --- | ---: | ---: | ---: | ---: |
| under | 26.41 → 23.29 | −11.9% | −13.5% | +0.7% |
| fit | 26.32 → 23.39 | −11.5% | −13.6% | +0.7% |
| fit padded to 524,287 bytes | 29.60 → 24.92 | −15.7% | −17.8% | +0.9% |
| lyren/std/next/num/f64_bytes.lyr | 7.63 → 7.23 | −4.7% | −7.8% | +0.5% |
| lyren/std/next/text.lyr | 7.62 → 7.41 | −2.6% | −7.9% | +0.6% |
| lyren/syntax/lexer.lyr | 6.16 → 5.94 | −3.2% | −8.1% | +0.5% |

Median peak footprint was unchanged. Each byte routine adds one
instruction. A separate echo loop over 1 MiB took 2.9% less time but
retired 6.3% more instructions. Around 16 KiB its elapsed changes
ranged from −0.5% to +0.9%. These measurements cover emitted programs
on this machine. They do not measure the time to build the emitter.
