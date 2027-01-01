# Start data

[Coda graphs](README.md)

The memory starts with zeros. A `data` line behind `memory` and `room` gives some of its
bytes another value, before anything runs. Each such line is a segment. It has an address
and the bytes from there on, as `x"..."` with two of the digits `0` to `9` and `a` to `f`
for each byte, or as a [byte string](../.x/spec/wire-v2-text.md#3-literals) `b"..."`. This
module starts with a text of six bytes and the number 65,281 in front of it.

```text
coda 2 {
  memory 1
  data 0 = x"01ff"
  data 16 = x"68656c6c6f21"
  export @first
  @first() → i32 {
  ^0:
    %0 := ld8 [16:i32]
    ← %0
  }
}
```

A segment starts at or behind the end of the one before (T10), and ends inside of the
memory (T10). No segment is empty (T11). All together have at most 16,777,216 bytes. A store
can change
the bytes of a segment like any others, so no pass takes a load for a number because of
them.

The reader checks all segments. A tool that needs their bytes has its own room for them, and
each segment takes eight bytes more there:

| Tool | Room in bytes | With more than that |
| --- | --- | --- |
| `verify` | | It keeps none and takes all that the format allows, but for a module of much [work](README.md#refusals) |
| `optimize`, `narrow`, `compile`, `compile_wasi` | 1,599,992 | `unsupported size` |
| `evaluate` | Up to 341,256 | `inconclusive room` |

The interpreter keeps the segments just behind the inputs of the first frame.
Records of [owned types](owned.md) grow down from the other end of the code space.
The segments and their two header words must fit before the first such record.
If even the header would overlap a record, the interpreter stops before it writes
the block table or the inputs in front of it.

The lowerers keep as many bytes as `optimize`. Their programs, also those for a board, bring
the segments along and [copy them](../system/README.md#start-data) before `main` runs.
Functions for C have no memory, so the [lowerer for them](../arch/aarch64/README.md#object-file)
leaves the segments out.
