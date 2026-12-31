# Zstandard

[zstd.lyr](zstd.lyr) · [literals.lyr](literals.lyr) · [sequences.lyr](sequences.lyr) ·
[huffman.lyr](huffman.lyr) · [fse.lyr](fse.lyr) · [codes.lyr](codes.lyr) ·
[bits.lyr](bits.lyr) · [moves.lyr](moves.lyr) · [xxh64.lyr](xxh64.lyr) ·
[pack.lyr](pack.lyr) ·
[coded.lyr](coded.lyr) · [steps.lyr](steps.lyr) · [fitted.lyr](fitted.lyr) ·
[turns.lyr](turns.lyr) · [writer.lyr](writer.lyr) ·
[Suite](spec.lyr) · [Suite of the written frames](write_spec.lyr) ·
[Standard library](../README.md)

`env.std.zstd` reads and writes the frames of [RFC 8878](https://www.rfc-editor.org/rfc/rfc8878),
which a `.zst` file has and a server sends for `Content-Encoding: zstd`. For DEFLATE, zlib
and gzip see [compress](../compress/README.md).

```text
$ cat page.lyr
// The program of the page: a text as a frame of Zstandard, what zstd.into reads in it,
// and in a part of it.
let env.core.(
  array.(slice, vec),
  effect.(attempt, fail, log),
  failure.(oom),
  io.(println),
  mem.(alloc, arena, mut),
  result.(err, ok),
  text.(bytes, str, string),
)
let env.std.(encoding.hex, encoding.hex.(lower), zstd, zstd.(flaw))

let main :=
  | () -> (
    let room  := arena 1000;
    let frame := mut (vec.empty_in room ());
    zstd.write frame (bytes "a rose is a rose is a rose");
    println (hex.encode lower (vec.view frame));
    tell (vec.view frame);
    tell (bytes "\x28\xb5\x2f\xfd\x24\x1a\x85");
    tell (bytes "a rose")
  )

let tell : bytes -> () / alloc, fail oom, log :=
  | packed -> (
    let room := arena 1000;
    let xs   := mut (vec.empty_in room ());
    match with (attempt flaw) (zstd.into 1000 xs packed) with
      | ok ()   -> println (text_of (vec.view xs))
      | err why -> println "${zstd.explain why}"
  )

let text_of : bytes -> string / alloc, fail oom :=
  | data -> match str.from_utf8 data with
    | ok text -> "${text}"
    | err at  -> "no text from byte ${at} on"
$ lyr exec page.lyr
28b52ffd241a850000506120726f7365206973200100450a12ea67ab79
a rose is a rose is a rose
the packed bytes end too early
the packed bytes are damaged
value ()
```

| Name | Type | Meaning |
| --- | --- | --- |
| `into limit xs packed` | `() / alloc, fail oom, fail flaw, state r` | Puts what all frames of a file stand for behind the bytes of the vec `xs`, one after another |
| `frame limit xs start data` | `u32 / alloc, fail oom, fail flaw, state r` | The same for one frame that starts at a byte of the data. The answer is the index of the byte behind it |
| `write xs data` | `() / alloc, fail oom, state r` | Puts [one frame](#writing) with `data` behind the bytes of the vec `xs` |
| `explain flaw` | `str` | A few words for what is wrong |

## Reading

Nobody has to trust packed bytes. Whatever they are, unpacking ends, and it never stops
the program. It fails with one of these, and `xs` then has what it had before:

| Flaw | When |
| --- | --- |
| `cut` | The bytes end too early. Every shorter part of a good frame gives this, and so does a file of no bytes |
| `damaged at` | The head, the block, the section of a block or the sum from this byte on cannot stand there |
| `too_large` | The data is larger than the limit |
| `dictionary id` | The frame needs the dictionary with this number. The reader has no way to take one |

- The limit is the most bytes that the program is ready to take. If the head says that the
  data is larger, the reader fails before it unpacks a block.
- It reads each kind of block, of literals and of tables, and checks the sum of a frame
  that has one.
- A frame of a kind to skip gives no bytes. `frame` steps over it as well.
- The window can have any size, since the unpacked bytes themselves are the window. A
  program that wants to refuse a large one sets the limit.
- `into` takes bytes behind the last frame that are no frame as damage.
- The literals of a block wait in a vec of their own, which takes up to 131,072 bytes from
  `alloc`. The tables are on the stack.

In the [comparison](#how-it-is-tested) with zstd 1.6.0 the reader was stricter in one place.
The codes of a stream have to end at its first bit, as RFC 8878 says. zstd takes some damaged
streams that miss it by a few bits. The sum of a frame, if it has one, shows such damage.

## Writing

- The frame has the size of the data and its sum. Up to 8 MiB the window is the data. For
  more the head names a window of 8 MiB, and no copy reaches farther back.
- Five bytes or more that stood before in the window become a copy. The writer remembers
  one earlier place for each of 16,384 groups of four bytes, the last one. That takes
  65,536 bytes of the stack.
- The [literals](coded.lyr) get Huffman codes of 11 bits at most, made for each block. They
  stay as they are if there are fewer than 32 or if codes save nothing.
- The three tables of the [sequences](steps.lyr) are chosen for each block: the one that the
  format fixes, one [that fits the block](fitted.lyr) if it saves more than its shares cost,
  or a single code.
- A block that would not get smaller has its bytes as they are, so 131,072 bytes grow by
  three at most, and the head and the sum take 14 or fewer.

| Data | Bytes | This writer | zstd 1.6.0, level 1 |
| --- | --- | --- | --- |
| Random words | 300,000 | 82,005 | 69,159 |
| Sources of this package | 64,880 | 21,004 | 20,672 |
| A page in Japanese | 10,050 | 4,507 | 4,379 |
| `/bin/ls` of macOS | 154,208 | 30,990 | 30,879 |

The writer takes the first copy that it finds. It does not look for a longer one, use the
last three distances again or keep a table for the next block.

## How it works

A block has two sections. The first has the literals, the bytes that no copy gives, mostly
in [Huffman codes](huffman.lyr). The second has [sequences](sequences.lyr): how many
literals come next, and how long and how far back the copy behind them is. These numbers
stand in the bits as states of three [tables](fse.lyr). Both are read from their end.

Each step takes a byte, a symbol or a sequence, so a number that is known before bounds the
steps, and the type of `into` has no `diverge`.

The bytes of a block go into the vec [eight at a time](moves.lyr). The vec may be longer
than its data for that moment, but only within its capacity, so this takes no storage.

## Speed

Megabytes of unpacked data in a second, on one core of an Apple M3 Pro. Each number is the
median of ten measurements, with the programs in turn. The first table is about frames of
zstd at level 3 with a sum.

| Read | Lyren | libzstd, C | Node.js | klauspost, Go | Go `internal/zstd` | ruzstd, Rust | Zig `std` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Lyren sources, 4,055,010 bytes | 545 | 1,512 | 1,216 | 1,495 | 309 | 539 | 143 |
| A program of macOS, 5,634,880 bytes | 458 | 1,187 | 1,033 | 1,159 | 234 | 267 | 26 |
| Random words, 4,000,000 bytes | 562 | 1,515 | 1,346 | 1,568 | 365 | 813 | 228 |
| A page in Japanese, 10,050 bytes | 396 | 1,037 | 752 | 972 | 299 | 382 | 52 |
| A part of a source, 1,000 bytes | 189 | 499 | 207 | 411 | 165 | 210 | 29 |

For writing, the size of the frame stands behind the speed. libzstd and Node.js have level 1
and the others their fastest one. Go `internal/zstd` and Zig `std` only read.

| Write | Lyren | libzstd, C | Node.js | klauspost, Go | ruzstd, Rust |
| --- | --- | --- | --- | --- | --- |
| Lyren sources | 152 (1,181,975) | 542 (1,152,949) | 486 (1,152,952) | 345 (1,165,618) | 118 (1,581,105) |
| A program of macOS | 132 (3,336,966) | 585 (3,415,414) | 465 (3,420,931) | 346 (3,331,176) | 88 (3,942,550) |
| Random words | 128 (1,090,763) | 569 (914,466) | 526 (914,466) | 367 (994,209) | 137 (1,593,323) |
| A page in Japanese | 166 (4,507) | 500 (4,383) | 367 (4,383) | 407 (4,639) | 145 (4,818) |
| A part of a source | 68 (606) | 264 (608) | 128 (608) | 217 (607) | 59 (865) |

- The versions are libzstd 1.6.0, Node.js 24.24.0 with the same libzstd, klauspost/compress
  1.20.3, Go 1.27.3, ruzstd 0.9.1 and Zig 0.17.1.
- ruzstd and Zig `std` took a frame with a wrong sum here. The others refuse it.
- Node.js makes a new buffer for each call, which counts most for small data.

Lanes of `simd` in [moves.lyr](moves.lyr) made the reader about a fifth faster. They are
not there, since a program built with `--memory` cannot have them yet.

## How it is tested

The [suite](spec.lyr) has frames of zstd 1.6.0 and some made by hand, for each kind of
literals and tables and for each flaw. It takes every shorter part of seven files and changes
every bit of six, one at a time. Node.js, whose `zlib` has zstd 1.6.0, gave the answers.
The [suite of the written frames](write_spec.lyr) reads each frame again, and has the bytes
of the short ones and the size and the sum of the long ones. zstd unpacked the same frames
to the same data.

`lyr test --mutate` stops at a limit of the evaluator here. Of 95 changes of the modules, each
tried alone and as a native program, the suites show 93. One of the others lets the writer
copy from beyond the window of 8 MiB, which needs more data than a suite should have. zstd
read a frame of 20 MB of this writer that has such repeats. The other one drops the limit of
127 bytes for the packed weights, and no data that reaches it has been found.

Beside the suites, zstd and this module read and wrote the same data for six kinds of bytes
with up to 700,000 of them: 1,818 frames of zstd at levels from -5 to 22 and 174 frames of
this writer, without a difference. So did 14,270 more frames of this writer, for literals
of each number of different bytes, sizes around the limits of the format and copies of many
lengths and distances.
120,000 frames of zstd, cut or changed, stopped no program. None that zstd takes for damaged
was read, and where both read one, the data was the same.

The [transcript](../../../tests/next/zstd/transcript.txt) runs the program of this page with
the evaluator and as a native program.
