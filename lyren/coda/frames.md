# Places of the frame that become values

[Lyren to Coda](README.md) · [Source files](sources.md)

While `next_coda` lowers a function, each `cell`, `mut` and [drop
flag](programs.md) has a slot in the frame: a block does not know yet what comes behind it.
When all blocks are there, [frame_places.lyr](frame_places.lyr) and
[frame_values.lyr](frame_values.lyr) take the small ones out again.

```text
let sum  : u32 := mut 0;      ^0:  ? %1 { 0 ↦ ^1, _ ↦ ^2 }
let step : u32 := mut a;      ^1:  → ^3(0:i32, %0)
match b with                  ^2:  %2 := %0 + %1
  | 0 -> ()                        %3 := %2 × 3:i32
  | _ -> (                         → ^3(%2, %3)
    sum  := step + b;         ^3(%4: i32, %5: i32):
    step := sum * 3;               %6 := %4 + %5
  );                               ← %6
sum + step
```

## Which places

- The slot has 64 bytes or fewer, and nothing takes an address in it but loads, stores and
  sums with a literal. A call, a store of the address, or an index that is no literal keeps
  the whole slot.
- The bytes that one load or store takes are a place. So the parts of a `mut` record come
  apart. If two accesses overlap without being the same bytes, the slot stays.
- A function can have 64 places. For more than 65 blocks the limit is 4,192 divided by the
  blocks. Behind it the other slots stay.

## Which value

Each load gives what the last store left. A store of one or two bytes leaves a mask. A
block with a single way in takes what the block in front of it knows, and any other block
has an input for each place that it, or a block behind it, still reads. A path that has
stored nothing yet gives zero. That is the word behind an option without a value, which a
flag keeps anyone from using.

A frame that ends in slots which went is shorter. A function without other slots has no
frame, so it asks for no room. A module in which no function uses memory has none, and a
[component](world.md) without memory needs no `cabi_realloc`.

## What it brings

On 2027-01-01 against `bb645c36f9`, in bytes of WASI commands. The last column also has
[the last look at the code](../../coda/graph/webassembly.md#a-last-look-at-the-code) that
came with it:

| Programs | Before | Values | And the last look |
| --- | ---: | ---: | ---: |
| 12 [benchmarks](../../.x/bench/awfy/README.md) | 51,115 | 51,005 | 50,613 |
| 25 short ones, as `hello`, `gunzip` and `timers` | 69,478 | 68,537 | 67,946 |

The benchmarks take the same time in Wasmtime and Node.js (geometric mean 1.00). `havlak`
is the only one that got slower, by 1.1 % in Wasmtime and not in Node.js.

The function above as a component goes from 202 to 118 bytes.
