# Checksums

[Library modules of the next dialect](README.md)

A checksum is a number that goes along with data. Who gets the data takes the sum again,
and another number tells that some of it was damaged on the way. ZIP, gzip, PNG and
Ethernet have CRC-32 for that, and zlib has Adler-32.

```text
$ cat read.lyr
let env.std.checksum.adler32
let env.std.checksum.crc32
let env.std.fmt.(based, zeros)
let env.std.num.(hexadecimal)

let main :=
  | () -> (
    let whole := str.bytes "The quick brown fox";
    log "crc32   ${shown (crc32.of whole)}";
    log "adler32 ${shown (adler32.of whole)}";
    let first := crc32.of (str.bytes "The quick ");
    log "parts   ${shown (crc32.add (str.bytes "brown fox") first)}"
  )

let shown : u32 -> string :=
  | sum -> zeros 8 (based hexadecimal (u64 sum))
$ lyr exec read.lyr
crc32   b74574de
adler32 452e0714
parts   b74574de
value ()
```

| Module | Sum | Of no bytes |
| --- | --- | ---: |
| [`env.std.checksum.crc32`](checksum/crc32.lyr) | CRC-32 with the polynomial `0xedb88320`, as Go's `crc32.IEEE` | 0 |
| [`env.std.checksum.adler32`](checksum/adler32.lyr) | Adler-32 of RFC 1950 | 1 |

Both have the same three names:

| Name | Answer |
| --- | --- |
| `of data` | The sum of some `bytes` |
| `add data sum` | The sum of all bytes so far, for the one before `data` and `data` |
| `start` | The sum of no bytes, from which `add` can begin |

```text
of data = add data start
add y (of x) = of (x ++ y)
```

- A sum finds an accident and no fraud. Whoever changes data on purpose can choose it so
  that the sum stays.
- Adler-32 is the quicker one but weak for short data, since its two halves stay small
  there. For less than a few hundred bytes take CRC-32.
- A key of a map wants a [hash](hash.md) and not one of these.

`crc32` divides four bytes in one step, with eight tables of 16 numbers for the four
bits at each place of a word. `adler32` adds 5,552 bytes before it takes a remainder,
the most for which no sum passes 32 bits.

[cases.lyr](../../../tests/next/checksum/cases.lyr) compares both with Python's `zlib`,
from each of the first places of a row to each one behind, and joins the sums of two
parts at every place. [long.lyr](../../../tests/next/checksum/long.lyr) takes 300,000
bytes with every bit set. The [transcript](../../../tests/next/checksum/transcript.txt)
runs them.
