# Wire v2 acceptance vectors

Status: approved ([ADR-084](../spec/decisions.md#adr-084)).
[Records](../spec/wire-v2-records.md) and
[notation](../spec/wire-v2-text.md) define the expected translations.
[Suite 85](../../../tests/compiler/coda/wire/README.md) reads them, suite 86 takes them
through the graph, and suite 2 assembles the notation.
Given each source, assemble and compare every byte below. Disassemble the bytes and reassemble with names preserved.
Require byte equality again. Offsets below are decimal from byte zero.

A case belongs to the [phase](../spec/roadmap.md#4-phased-migration-plan) that adds
all profiles of its module. CW14 and CW20 need phase 4, and CW22 to CW25 phase 6. CW02, and
CW04 and CW13, which change it, need both. All other cases belong to phase 1. Every case
passes. The tools that change or compile a graph answer `unsupported profile` for
[trees](../../graph/roots.md), as in CW02 and CW14.

## CW01. Return a constant

~~~text
coda 2 {
  export @main
  @main() → i32 {
  ^0:
    ← 42:i32
  }
}
~~~

Expect 232 bytes. Type 16 has no arguments and one i32 result. The body
starts at 93 after its length. Its return uses constant index zero, ValRef
one, encoded as 03. The six section records and one function record give
trailer_len 116. Both a forward scan and 232 − 8 − 116 locate byte 108.
One unit of fuel returns 42. Zero gives inconclusive.

~~~hex
43 4f 44 41 0d 0a 1a 0a 02 00 00 00 00 00 00 00
02 01 21 00 01 00 00 00 00 00 00 00 04 00 00 00
6d 61 69 6e 03 01 0d 03 00 01 00 03 01 04 01 39
01 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
00 00 00 00 00 00 00 00 2a 00 00 00 06 01 09 03
01 21 00 07 01 07 03 01 00 0c 01 15 13 00 00 03
01 01 01 01 03 03 ff 01 f9 00 00 00 06 00 00 00
02 01 00 00 10 00 00 00 10 00 00 00 03 01 00 00
24 00 00 00 06 00 00 00 04 01 00 00 2d 00 00 00
1c 00 00 00 06 01 00 00 4c 00 00 00 04 00 00 00
07 01 00 00 53 00 00 00 03 00 00 00 0c 01 00 00
59 00 00 00 0a 00 00 00 01 00 00 00 00 00 00 00
10 00 00 00 00 00 00 00 01 00 00 00 00 00 00 00
00 00 00 00 5d 00 00 00 09 00 00 00 74 00 00 00
0a 1a 0a 0d 41 44 4f 43
~~~

## CW02. Profiles in one module

~~~text
coda 2 {
  memory 1
  room 64
  shape #0 := 8@8 { 0: child #0 }
  data 0 = x"2a"
  export @main
  @main() → i32 {
  ^0:
    enter 8
    leave 8
    %0 := ld8 [0:i32]
    %1 := bits f32#0x80000000
    %2 := &@worker
    %3 := spawn @worker()
    chk %3
    join %3
    fence.sc
    %4 := splat.i32 %0
    ← %0
  }
  @worker() → () {
  ^0:
    ←
  }
  @carry(%0: state[], %1: tree #0) → (state[], tree #0) {
  ^0:
    ← %0, %1
  }
}
~~~

Expect 460 bytes, profile mask 1be7 hex. F0 data supplies 42, M2 restores
room, F1 preserves negative zero and P2 takes a function reference. Flat F3
returns 42 on successful spawn and join, or traps at chk on spawn failure.
F5 splats the loaded byte. Even the uncalled carry contributes F2 and F4.
Its owner transfer uses the self-recursive shape without unfolding it.
Type IDs 16 through 19 are the worker signature, main signature, tree and
carry signature. Body offsets are 169, 202 and 211. Nine section entries and
three functions give trailer_len 216 and payload offset 236.

~~~hex
43 4f 44 41 0d 0a 1a 0a 02 00 e7 1b 00 00 00 00
01 01 07 03 03 81 02 01 47 00 00 00 03 00 00 00
00 00 00 00 05 00 00 00 09 00 00 00 0f 00 00 00
63 61 72 72 79 6d 61 69 6e 77 6f 72 6b 65 72 03
01 29 09 00 01 00 01 00 01 00 03 01 05 01 00 05
11 25 00 05 11 25 04 01 41 00 00 00 00 00 00 00
01 00 00 00 00 00 00 00 01 00 00 00 00 00 00 00
00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 80
06 01 15 07 03 23 00 05 21 00 01 27 00 07 01 07
03 01 00 08 01 1b 00 00 01 00 00 00 00 00 00 00
01 00 00 00 2a 0c 01 6b 41 6f 00 03 0b 15 15 76
11 77 11 60 03 38 07 51 03 85 03 01 74 01 86 01
84 04 f0 00 02 0d 01 03 11 11 00 00 03 01 01 01
01 01 15 10 00 03 05 01 01 01 05 05 01 0d 01 0d
03 11 11 03 01 01 ff 01 82 03 00 00 09 00 00 00
01 01 00 00 10 00 00 00 03 00 00 00 02 01 00 00
16 00 00 00 23 00 00 00 03 01 00 00 3f 00 00 00
14 00 00 00 04 01 00 00 56 00 00 00 20 00 00 00
06 01 00 00 80 00 00 00 0a 00 00 00 07 01 00 00
8d 00 00 00 03 00 00 00 08 01 00 00 93 00 00 00
0d 00 00 00 0c 01 00 00 a5 00 00 00 35 00 00 00
0d 01 00 00 dd 00 00 00 06 00 00 00 03 00 00 00
01 00 00 00 11 00 00 00 6f 00 00 00 01 00 00 00
05 00 00 00 0a 00 00 00 a9 00 00 00 20 00 00 00
02 00 00 00 10 00 00 00 00 00 00 00 01 00 00 00
00 00 00 00 00 00 00 00 ca 00 00 00 08 00 00 00
00 00 00 00 13 00 00 00 10 00 00 00 01 00 00 00
02 00 00 00 00 00 00 00 d3 00 00 00 0a 00 00 00
d8 00 00 00 0a 1a 0a 0d 41 44 4f 43
~~~

## CW22. Vectors beside the other flat profiles

~~~text
coda 2 {
  memory 1
  room 64
  data 0 = x"2a"
  export @main
  @main() → i32 {
  ^0:
    enter 8
    leave 8
    %0 := ld8 [0:i32]
    %1 := bits f32#0x80000000
    %2 := &@worker
    %3 := spawn @worker()
    chk %3
    join %3
    fence.sc
    %4 := splat.i32 %0
    ← %0
  }
  @worker() → () {
  ^0:
    ←
  }
}
~~~

CW02 without its shape and `@carry`, so it needs neither F2 nor F4. Expect
368 bytes, profile mask 0b67 hex. The run returns 42 as there.

~~~hex
43 4f 44 41 0d 0a 1a 0a 02 00 67 0b 00 00 00 00
01 01 07 03 03 81 02 01 35 00 00 00 02 00 00 00
00 00 00 00 04 00 00 00 0a 00 00 00 6d 61 69 6e
77 6f 72 6b 65 72 03 01 15 05 00 01 00 01 00 01
00 03 01 04 01 41 00 00 01 00 00 00 00 00 00 00
01 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
00 00 00 00 00 00 00 80 06 01 0f 05 01 23 00 03
21 00 07 01 07 03 01 00 08 01 1b 00 01 00 00 00
00 00 00 00 01 00 00 00 2a 0c 01 55 41 6f 00 03
0b 15 15 76 11 77 11 60 03 38 07 51 03 85 03 01
74 01 86 01 84 04 f0 00 02 0d 01 03 11 11 00 00
03 01 01 01 01 01 ff 01 d2 02 00 00 08 00 00 00
01 01 00 00 10 00 00 00 03 00 00 00 02 01 00 00
16 00 00 00 1a 00 00 00 03 01 00 00 36 00 00 00
0a 00 00 00 04 01 00 00 43 00 00 00 20 00 00 00
06 01 00 00 68 00 00 00 07 00 00 00 07 01 00 00
72 00 00 00 03 00 00 00 08 01 00 00 78 00 00 00
0d 00 00 00 0c 01 00 00 89 00 00 00 2a 00 00 00
02 00 00 00 00 00 00 00 11 00 00 00 6f 00 00 00
01 00 00 00 05 00 00 00 0a 00 00 00 8d 00 00 00
20 00 00 00 01 00 00 00 10 00 00 00 00 00 00 00
01 00 00 00 00 00 00 00 00 00 00 00 ae 00 00 00
08 00 00 00 ac 00 00 00 0a 1a 0a 0d 41 44 4f 43
~~~

## CW24. A guarded function with vectors

~~~text
coda 2 {
  export @main
  @main() → i32 {
  ^0:
    %0 := cpu(x64.avx2)
    ? %0 { 1 ↦ ^1, _ ↦ ^2 }
  ^1:
    ⇒ @wide(v128(0x00000001, 0x00000002, 0x00000003, 0x00000009))
  ^2:
    ← 10:i32
  }
  @wide(%0: v128) → i32 !need(x64.avx2) {
  ^0:
    %1 := shuffle [4, 5, 6, 7, 0, 1, 2, 3, 24, 25, 26, 27, 28, 29, 30, 31], %0, v128(0x00000005, 0x00000006, 0x00000007, 0x00000008)
    %2 := lane.i32 %1[0]
    ← %2
  }
}
~~~

Expect 392 bytes, profile mask 0800 hex. The strings are `main`, `wide` and
`x64.avx2`, and both `cpu` and the needs of `@wide` name the last one. The
constant whose highest word is 8 stands in front of that with 9, although all its
other words are larger. The run returns 10 on a processor without AVX2. On one
with it byte 4 of the first vector comes to lane 0, so it returns 2.

~~~hex
43 4f 44 41 0d 0a 1a 0a 02 00 00 08 00 00 00 00
02 01 49 00 03 00 00 00 00 00 00 00 04 00 00 00
08 00 00 00 10 00 00 00 6d 61 69 6e 77 69 64 65
78 36 34 2e 61 76 78 32 03 01 19 05 00 01 00 03
01 00 03 09 00 03 01 04 01 79 00 00 00 00 00 00
01 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
02 00 00 00 00 00 00 00 05 00 00 00 06 00 00 00
07 00 00 00 08 00 00 00 01 00 00 00 02 00 00 00
03 00 00 00 09 00 00 00 0a 00 00 00 06 01 13 05
01 21 00 03 23 01 03 05 07 01 07 03 01 00 0c 01
83 00 00 00 3b 60 00 07 03 03 03 f0 19 05 03 01
03 00 05 03 01 05 01 01 01 04 03 03 0b 01 01 01
03 03 45 20 00 03 07 05 05 f0 03 04 05 06 07 00
01 02 03 18 19 1a 1b 1c 1d 1e 1f 01 07 f0 01 02
00 01 01 03 01 ff 01 72 02 00 00 00 06 00 00 00
02 01 00 00 10 00 00 00 24 00 00 00 03 01 00 00
38 00 00 00 0c 00 00 00 04 01 00 00 47 00 00 00
3c 00 00 00 06 01 00 00 8c 00 00 00 09 00 00 00
07 01 00 00 98 00 00 00 03 00 00 00 0c 01 00 00
9e 00 00 00 41 00 00 00 02 00 00 00 00 00 00 00
10 00 00 00 60 00 00 00 03 00 00 00 01 00 00 00
01 00 00 00 a5 00 00 00 1d 00 00 00 01 00 00 00
11 00 00 00 20 00 00 00 01 00 00 00 03 00 00 00
02 00 00 00 c3 00 00 00 22 00 00 00 94 00 00 00
0a 1a 0a 0d 41 44 4f 43
~~~

## CW25. Wait and wake

~~~text
coda 2 {
  memory 1
  export @main
  @main() → (i32, i32, i32) {
  ^0:
    %0 := wait [0:i32], 1:i32, -1:i64
    %1 := wait [0:i32], 0:i32, 0:i64
    %2 := wake [0:i32], 1:i32
    ← %0, %1, %2
  }
}
~~~

Expect 284 bytes, profile mask 0201 hex and function flags 05. The memory
has 0 at address 0. So the first `wait` gives 1 at once, although it has no
limit, the second one 2 after no time, and `wake` finds no thread and gives 0.

~~~hex
43 4f 44 41 0d 0a 1a 0a 02 00 01 02 00 00 00 00
01 01 05 01 03 02 01 21 01 00 00 00 00 00 00 00
04 00 00 00 6d 61 69 6e 03 01 11 03 00 01 00 07
01 01 01 04 01 61 00 00 02 00 00 00 02 00 00 00
00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
00 00 00 00 00 00 00 00 ff ff ff ff ff ff ff ff
00 00 00 00 01 00 00 00 06 01 09 03 01 21 00 07
01 07 03 01 00 0c 01 2f 2d 05 00 03 07 07 07 87
03 07 0f 87 03 03 0b 88 03 07 01 07 09 05 01 ff
01 22 02 00 07 00 00 00 01 01 00 00 10 00 00 00
02 00 00 00 02 01 00 00 15 00 00 00 10 00 00 00
03 01 00 00 28 00 00 00 08 00 00 00 04 01 00 00
33 00 00 00 30 00 00 00 06 01 00 00 68 00 00 00
04 00 00 00 07 01 00 00 6f 00 00 00 03 00 00 00
0c 01 00 00 75 00 00 00 17 00 00 00 01 00 00 00
00 00 00 00 10 00 00 00 05 00 00 00 01 00 00 00
03 00 00 00 03 00 00 00 79 00 00 00 16 00 00 00
80 00 00 00 0a 1a 0a 0d 41 44 4f 43
~~~

## Negative and boundary controls

Apply one change at a time. For graph tests rebuild all derived counts,
flags and directory fields except the field under test.

| ID | Change or input | Expected |
| --- | --- | --- |
| CW03 | Append 00 to CW01 | D1 standalone. As evaluate input, leave the byte for stdin |
| CW04 | CW02 byte 11 from 1b to 0b | D2 even though carry is uncalled |
| CW05 | Decode U bytes 02 00 instead of 01 | D3 for overlong zero |
| CW06 | CW01 byte 19 from 00 to 01 | D4 for section padding |
| CW07 | Two switch keys starting at 2147483647 with delta zero | D5. Starting one lower accepts the same delta |
| CW08 | CW01 byte 99 from 01 to ff | D6 |
| CW09 | CW01 byte 212 from 5d to 5c | D9 for the function offset |
| CW10 | CW01 byte 101 from 03 to 01 | G1, no preceding value |
| CW11 | Spawn a function with one i32 result | G12 |
| CW12 | Set HAS_CALL on CW01 in body and trailer | G15 |
| CW13 | CW02 byte 229 from 01 to 03 | G16 for absent child shape 1 |
| CW14 | Use the same tree twice in a two-child pack | G16. Distinct children of the right shapes pass |
| CW15 | Eight successive function types with 16 inputs of the preceding type | Print eight definitions with shared references, no recursive expansion |
| CW16 | Return two f32 constants 7fc00001 and 7fc00002 in hex | Preserve both payloads and sort in that order |
| CW17 | Two inputs, then add input 0 to input 1 | Instruction bytes 10 05 01. Result ID 2 |
| CW18 | Call function 0 with no inputs and two results, then return both | Bytes 50 01 01 01 05 05 01 |
| CW19 | One input, jump to block 1 passing it, then block 1 jumps to itself passing its parameter | Both endings 02 03 03 01. Set HAS_CYCLE |
| CW20 | A shared.rw state used by a plain store | F12. An aligned atomic store is allowed |
| CW21 | Spend 100 then return with fuel 2 and budget 99 | Exhausted. Budget 100 permits the return |
| CW23 | CW22 byte 11 from 0b to 03 | D2 |
