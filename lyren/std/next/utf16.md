# UTF-16 files and packets

[Bytes as texts](encoding.md) · [Source](encoding/utf16.lyr) ·
[Units and positions](text.md#units-of-utf-16)

Use `env.std.encoding.utf16` for bytes on disk or on a wire. Its byte
order is the one from [binary](encoding.md#numbers-in-bytes).
Use `env.std.text.utf16` for positions in text or individual code units.

## A file with a byte order mark

The [spreadsheet example](../../../tests/next/encoding/utf16/sheet.lyr)
reads a tab-separated file, swaps its columns and writes it back. It uses
`csv.tab` so that the tab inside the quoted name stays part of the name.
The original order travels with the decoded text.

```lyren part
let (order, text) := utf16.decode_file input;
let table   := csv.rows csv.tab (string.view text);
let swapped := list.map swap table;
let output  := csv.encode csv.tab swapped;
let file    := utf16.encode_file order (string.view output);
```

`decode_file` reads `ff fe` as little endian and `fe ff` as big endian.
It removes exactly that pair of bytes. A second U+FEFF is part of the
text. A file containing only the mark gives an empty string.
`encode_file` writes one mark followed by the text, even when the first
character of the text is U+FEFF.

## A packet with a known order

| Operation | Result |
| --- | --- |
| `decode order data` | The text of the entire slice, including any initial U+FEFF |
| `read order at data` | One scalar and the next byte offset, two or four bytes later |
| `encode order text` | A fresh byte vec with no extra mark |
| `write order text out` | Appends the same bytes to a vec |

For example, `utf16.read binary.big 1` on `11 83 36 3c d8 75 df`
reads 茶 and returns `(33590, 3)`. At offset 3 the order changes.
`utf16.read binary.little 3` gives `(127861, 7)` for 🍵.

## Failures

Catch `utf16.problem` for invalid input. Its `at` counts bytes from zero
in the original slice, including the file mark. Use `utf16.explain` on
`what` for the reason.

| Reason | Where |
| --- | --- |
| `no_mark` | Byte zero of a file without a complete mark |
| `short_unit` | The first byte of an incomplete unit, or the requested offset for a read past the end |
| `high_alone` | A high surrogate without a complete low surrogate after it |
| `low_alone` | A low surrogate without a preceding high surrogate |

Only `read` needs no storage. The other operations can also fail with
`oom`. After a failed `write` the vec retains its original length and
contents, even when the last unit would only partly fit.

The [replay](../../../tests/next/encoding/utf16/transcript.txt) includes
a [check of all 1,112,064 scalars](../../../tests/next/encoding/utf16/every.lyr).
It builds big-endian pages from the surrogate formula, checks the scalar
sequence and verifies every byte in both orders. On a mismatch it returns
the start of the first failing page plus one instead of the count.

## Decoding ASCII runs

[The decoder](encoding/utf16.lyr) limits each chunk to the available
space in its 256-byte buffer and the next growth boundary of the
destination. [The ASCII loop](encoding/utf16/ascii.lyr) reads four
units in a little-endian word. The mask leaves only seven character
bits per unit unchecked, in the low byte for little endian and the high
byte for big endian. It checks the first word before fetching three
more. Shift and mask the bytes into pairs, then pack each pair of
pairs into a 32-bit store. If any word fails, resume in groups of four
units up to the first failing group. The scalar decoder handles that
whole group, preserving error order and positions.

To measure, read a UTF-16 version of a file once without a mark,
call `decode` with the given byte order repeatedly, then write the
last result as UTF-8 and compare it with the original bytes. On an
M2 Max, release builds based on `f1b6a59584` gave these median paired
changes to elapsed time over 31 alternating pairs after two warm-up
pairs, including startup and I/O.

| Source | Decodes per process | Little endian | Big endian |
| --- | ---: | ---: | ---: |
| lyren/syntax/lexer.lyr | 74 | −8.0% | −7.3% |
| lyren/std/next/text.lyr | 58 | −7.2% | −7.0% |
| lyren/std/next/num/f64_bytes.lyr | 50 | −6.9% | −7.4% |
| lyren/std/README.md | 128 | −7.7% | −5.0% |

Retired instructions fell 28–33% on these files. The Japanese and
emoji control took 0.7–1.7% longer. Median peak footprint stayed the
same. These are repeated conversions on this machine.
