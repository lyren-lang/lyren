# Packed scans in Full text operations

## NFC and NFD checks on Apple M2 Max

The [normalization checks](../../../lyren/std/next/text/normal.lyr)
can skip ASCII after accounting for the first letter. The
[UTF-8 scanner](../../../lyren/std/next/text/utf8.lyr) combines eight
64-bit words to test the high bits of 64 bytes at once. On a mixed
block it restarts at the same offset. The [edge tests](../../../tests/next/text/normal/edges.lyr)
place a mark at the end of a block and just beyond it. In both cases
the preceding letter must still be available for composition.

Build each driver against `103b1a47da` and the change with the same
packed compiler and `lyr build --dialect full`. Read one UTF-8 source
and an expected Boolean from stdin separated by NUL. Check the result
of `text.is_nfc` or `text.is_nfd` on each iteration and print the count
of successes. The inputs in the table are already in both forms.
Run 4,096 iterations per process. Use two warmup pairs and 25 alternating
AB/BA pairs per input, checking every count. Include startup, take
process counters from `/usr/bin/time -l` and report median time in each
column and the median paired changes.

| File | Form | Before (ms) | After (ms) | Time | Cycles | Retired |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| lyren/std/next/text/normal/forms.lyr | NFC | 31.76 | 9.91 | −69.0% | −79.0% | −83.5% |
| lyren/std/README.md | NFC | 17.11 | 7.58 | −55.8% | −72.8% | −80.8% |
| lyren/syntax/lexer.lyr | NFC | 31.00 | 9.56 | −69.1% | −79.2% | −83.5% |
| lyren/std/next/text/normal/forms.lyr | NFD | 27.82 | 9.58 | −65.5% | −76.2% | −80.8% |
| lyren/std/README.md | NFD | 15.60 | 7.70 | −50.4% | −68.4% | −77.9% |
| lyren/syntax/lexer.lyr | NFD | 27.66 | 9.81 | −64.7% | −76.2% | −80.8% |

Median peak footprint fell 16 KiB for NFC and stayed flat for NFD.
At 500,000 iterations on `tag`, NFC took 0.6% longer and NFD took
0.2% less time. On `日本語のテスト` both changed by less than 0.2%.
A version with just the 64-byte check slowed short Wasm scans.
The smaller 16- and 8-byte steps keep a packed path for them.
