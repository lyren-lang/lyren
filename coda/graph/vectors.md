# Vectors

[Wire v1](README.md)

The type `v128` has 128 bits. An operation says how it divides them into lanes. This is the
part of the step [F5](../.x/spec/vectors.md) that the package has: the verifier, the
interpreter, the passes, the [compilers for WebAssembly](#in-webassembly) and the lowerers
for [x86-64 and aarch64](#on-x86-64-and-aarch64) know it. The [other lowerers](#the-other-tools) do not yet.

```json
{"version":1,"memory":1,"exports":["sum"],"functions":[
  {"name":"sum","results":["f32"],"blocks":[
    {"args":["i32","f32"],"body":[["load128",0],["splat","f32",1],["vmul","f32",2,3],["shuffle",[8,9,10,11,12,13,14,15,0,1,2,3,4,5,6,7],4,4],["vadd","f32",4,5],["lane","f32",0,6],["lane","f32",1,6],["fadd",7,8]],"end":["return",9]}
  ]}
]}
```

It multiplies the four numbers at an address by one factor and adds the products.

## Instructions

L is a shape. `v`, `w` and `m` have the type `v128`.

| Shape | Lanes | A lane as one value |
| --- | ---: | --- |
| `"i8"`, `"i16"`, `"i32"` | 16, 8, 4 | An `i32`. Those of 8 and 16 bits come with zeros above them, and only their low bits count on the way in |
| `"i64"` | 2 | An `i64` |
| `"f32"`, `"f64"` | 4, 2 | An `f32` or an `f64` |

Lane 0 has the lowest bits, and in memory the lowest address. A mask is a vector whose lanes
have only ones or only zeros. It has no type of its own.

| Instruction | Result | L |
| --- | --- | --- |
| `["const","v128",a,b,c,d]` | The vector with these 32 bits each, the lowest first | |
| `["splat",L,a]` | a in every lane | All |
| `["lane",L,k,v]` | Lane k as one value | All |
| `["set_lane",L,k,v,a]` | v with a in lane k | All |
| `["shuffle",[k...],v,w]` | Byte i is byte k of v and w, those of w behind those of v. There are sixteen k, from 0 to 31 | |
| `["vadd",L,v,w]`, `vsub`, `vmul` | In each lane as `add` or `fadd` and so on | All |
| `["vdiv",L,v,w]`, `["vsqrt",L,v]` | In each lane as `fdiv` or `fsqrt` | Floats |
| `["vfmin",L,v,w]` | In each lane that of w if it is less than that of v, or else that of v | Floats |
| `["vfmax",L,v,w]` | In each lane that of w if that of v is less than it, or else that of v | Floats |
| `["vand",v,w]`, `vor`, `vxor` | The operation on each bit | |
| `["vshl",L,v,b]`, `vshr_u`, `vshr_s` | All lanes shifted by the `i32` b modulo their width | Words |
| `["veq",L,v,w]`, `vlt_u`, `vlt_s` | A mask, as `eq` and so on | Words |
| `["vfeq",L,v,w]`, `vflt`, `vfle` | A mask, as `feq` and so on. A NaN gives zeros | Floats |
| `["vselect",m,v,w]` | Each bit from v where m has a 1, else from w | |
| `["vbits",L,v]` | An `i32` whose bit i is the highest one of lane i | All |

| Action | Inputs | Result and effect |
| --- | --- | --- |
| `["load128",a]` | An address | The vector of sixteen bytes from there on. Any address in the memory will do |
| `["store128",a,v]` | An address and a vector | No result. Writes the sixteen bytes |

- Each lane has the bits that the [scalar form](README.md#instructions) gives, also those of a
  [NaN](floats.md#instructions). So all tools give the same answer.
- `vfmin` and `vfmax` are a comparison and a choice, so they make no NaN. If one of the two is
  a NaN, or if they are 0 and -0, the lane is that of v with all its bits. The minimum of IEEE
  754 is another operation.
- Only `load128` and `store128` can trap.

A function can take and give vectors, and so can a block and a
[reference](references.md). An export cannot, and nor can an [import](imports.md), since
JavaScript and a component have no value for one. A shape that an operation does not have is
`P8`, and so is an import with a vector. The other refusals are

| Code | Reason |
| --- | --- |
| P14 | The number of a lane or a byte that no vector has |
| G2 | A vector where a word is required, or the other way round |
| G13 | An export with a vector among its inputs or results, as `G13@exports.NAME` |

## In the interpreter

A value has eight bytes in a frame. The upper half of a vector stands at the same place
behind the end of the frames. So a module with vectors gets six pages less of
[memory](README.md#run-a-module), which leaves it 210. [vectors.lyr](vectors.lyr) takes each
operation apart into the scalar ones of [number.lyr](number.lyr) and
[floats.lyr](floats.lyr), and it counts for more [steps](README.md#run-a-module):

| Transition | Steps |
| --- | --- |
| `const`, `load128`, `store128` | 1 |
| `splat`, `lane`, `set_lane` | 2 |
| `shuffle` | 5 |
| `vand`, `vor`, `vxor` | 9 |
| `vselect` | 13 |
| `vdiv`, `vsqrt` | 1 and 9 for each lane |
| All others | 1 and 3 for each lane |

## In the passes

`share` keeps the first of two equal operations, where the shape, the lane and the bytes of a
shuffle are a part of the name. `dead` drops one that nothing uses. No pass computes with
vectors, joins scalar operations into one, or moves a vector out of a loop. A function with
vectors can be inlined like any other.

## In WebAssembly

Nearly every operation has an instruction that does the same. These need several:

| Operation | Written as |
| --- | --- |
| `vmul` of `i8` | Two products of `i16x8` and the lower bytes of both |
| `vlt_u` of `i64` | `i64x2.lt_s` with the highest bit of both turned |

The module needs an engine with [128-bit SIMD](https://webassembly.github.io/spec/core/),
which all browsers, Node.js and Wasmtime have. It uses no relaxed instruction.

### One NaN

An engine can choose the bits of a NaN that arithmetic makes, x86-64 has another one than
Coda, and an operation on a vector costs as much as the comparison and the choice behind it
that put the NaN right. So [nans.lyr](nans.lyr) looks for where it matters, for WebAssembly
and for x86-64. The bits of a NaN can be seen only by

- a `store128` or a `bits`,
- a `return`, a call and what leaves for a reference or an import,
- `vand`, `vor`, `vxor`, `vbits`, `vshl` and the others on words, unless the input is a mask,
- a shuffle or a choice whose result reaches one of these.

Arithmetic, a comparison and `to_s` see only that it is a NaN. A result that reaches none of
the above keeps what the engine made. One that does is put right where it is made, also if
it gets there through moves or a block. The input of a block is put right before the use
instead, so that a loop does not do it in each round. That needs a NaN that arithmetic has
made on every way there, since one from the memory may have other bits that count. A number
alone and a lane follow the same rule.

## On x86-64 and aarch64

`//coda/targets:x64_linux` keeps a vector in one of 14 registers `xmm` or in a slot of 16
bytes, and floats live in the same registers. It takes no more than SSE2, which each
processor of this kind has. The [lowerer](../arch/x64/README.md#floats-and-vectors) says
which operations need more than one instruction. Among them are a shuffle that moves single
bytes, and products and comparisons of `i64`.

The lowerers for aarch64, on macOS, on Linux and for C, have
[21 registers](../arch/aarch64/README.md#floats-and-vectors) for both and take the vectors
that each such processor has. There most operations are one instruction, and no NaN needs a
repair.

In a function that [needs AVX2](features.md) the lowerer for x86-64 puts two vectors into one
register of 256 bits and does with [one instruction](../arch/x64/README.md#avx2) what the
module does with two.

## The other tools

| Tool | Answer |
| --- | --- |
| The lowerer for a board, and those for riscv64, loongarch64, ppc64le and s390x | `unsupported vector` for a module that names `v128` or has an operation on vectors, also in a function that nothing calls |
| `narrow` | The same |

They ask [kinds.lyr](kinds.lyr) behind the verifier. Whoever teaches a lowerer vectors drops
that question there, names the registers for them in its `bank`, and gives the form
`words.on_vectors` an answer in its code. The
[proposal](../.x/spec/vectors.md#5-lowering) says what is planned for the others.

## What is not there

- Types for vectors of 256 and 512 bits. A producer takes two or four `v128`, as
  [Lyren](../../lyren/coda/README.md#vectors-of-lanes) does for `simd f32 8` and
  `simd f32 16`, and each operation on them is so many instructions, or half as many with AVX2.
- `fma`, conversions between lanes of words and floats, sums that saturate, and the sum of
  all lanes. A producer writes them with `lane` and `set_lane`.
