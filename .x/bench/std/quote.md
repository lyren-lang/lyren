# Quoting byte strings

Both directions of [quote](../../../lyren/std/next/encoding/quote.lyr)
scan eight printable bytes at a time, stopping for a quote or backslash.
After writing an escape the encoder can finish its current chunk early
and append the next plain run directly. Capacity still bounds each append.
The [boundary tests](../../../tests/next/encoding/quote/cases.lyr) include
runs between escapes, DEL and non-UTF-8 bytes.

## Measurement on Apple M2 Max

Build the same two Full drivers before and after the change against
`fd7bf0e9a3` with one packed compiler and `lyr build --dialect full`.
Read the source, NUL and expected quoted spelling once from stdin.
For the reference surround the bytes with double quotes, use named escapes
for tab, LF, CR, quote and backslash, keep other printable ASCII and emit
lowercase `\xhh` for all remaining bytes. For each of 512 iterations:

- Encode the source bytes and compare the string view to the spelling.
- In a separate process decode the spelling, validate the vector as UTF-8
  and compare the view to the original source.

Check the success count on every process. Include startup, use two warmup
pairs then 25 alternating AB/BA pairs per row with `/usr/bin/time -l`.
The table gives median process times and median paired changes.

| Input | Operation | Before (ms) | After (ms) | Time | Cycles | Retired |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `lyren/std/README.md` (9,547 B) | encode | 15.44 | 9.85 | −36.2% | −47.5% | −46.2% |
| `lyren/syntax/lexer.lyr` (19,239 B) | encode | 26.44 | 16.81 | −36.1% | −42.3% | −36.9% |
| Guide | decode | 16.01 | 15.22 | −5.1% | −6.9% | −7.9% |
| Lexer | decode | 27.89 | 26.95 | −3.4% | −3.8% | −4.2% |

The encoder driver grew from 33,896 to 50,408 bytes. Its median peak
footprint fell 16 KiB. Both values stayed constant for decoding.
In 25,000 iterations on 128 backslashes, encoding took 1.6% longer and
decoding 0.2% longer. On four copies of
`日本語のドキュメントとコードを表示します。`, the costs rose 1.2% and 0.5%.
