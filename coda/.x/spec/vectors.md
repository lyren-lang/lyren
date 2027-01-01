# Vectors and processor features

[Contents](README.md) · [Instructions](instructions.md) · [Machine code](machine.md) ·
[Wasm](wasm.md)

Status: sections 1 and 2 are in main. The [graph package](../../graph/vectors.md) reads,
verifies, runs and optimizes these forms and compiles them for WebAssembly, and the
lowerers for [x86-64](../../arch/x64/README.md#floats-and-vectors) and
[aarch64](../../arch/aarch64/README.md#floats-and-vectors) have them. Section 5 is a plan
for the others. Section 3 holds for [`next_coda`][next_coda]. Of section 4 the package has
the [forms and rules](../../graph/features.md) with one feature, `x64.avx2`. Lyren has
[vectors][l43] and asks for a [checked test][l35] in front of code that needs more than
the target promises.

## 1. The type

`v128` has 128 bits. x86-64, arm64 and Wasm all have registers of this size. The
instruction says how it reads them.

| Shape `L` | Lanes | A lane as one value |
| --- | ---: | --- |
| `i8`, `i16`, `i32` | 16, 8, 4 | `i32`, the low bits. Zeros above when it is read |
| `i64` | 2 | `i64` |
| `f32`, `f64` | 4, 2 | `f32`, `f64` |

Lane 0 has the lowest bits, and in memory the lowest address. A **mask** is a `v128`
whose lanes have only ones or only zeros. It has no type of its own.

## 2. Instructions

`v w m` are of type `v128`. Nothing here traps except an address outside of flat memory.

| Form | Result | Meaning | L |
| --- | --- | --- | --- |
| `v128(a, b, c, d)` | `v128` | Four numbers of 32 bits without a sign, lowest first. An operand and no instruction | |
| `splat.L a` | `v128` | a in every lane | all |
| `lane.L v[k]` | value | Lane k, a literal | all |
| `set_lane.L v[k], a` | `v128` | v with a in lane k | all |
| `shuffle [k, ...], v, w` | `v128` | 16 literals from 0 to 31. Byte i is byte k of v and w behind each other | |
| `vadd.L v, w` `vsub` `vmul` | `v128` | In each lane as `+` or `+.` and so on | all |
| `vdiv.L v, w`, `vsqrt.L v` | `v128` | In each lane as `÷.`, `√` | floats |
| `vfmin.L v, w` `vfmax` | `v128` | In each lane that of w if it is less (greater), else that of v. So a NaN in one of them gives that of v | floats |
| `vand v, w` `vor` `vxor` | `v128` | Each bit | |
| `vshl.L v, b` `vshr_u` `vshr_s` | `v128` | All lanes by the `i32` b, modulo the width of a lane | integers |
| `veq.L v, w` `vlt_u` `vlt_s` | mask | In each lane | integers |
| `vfeq.L v, w` `vflt` `vfle` | mask | In each lane. A NaN gives zeros | floats |
| `vselect m, v, w` | `v128` | Each bit from v where m has 1, else from w | |
| `vbits.L v` | `i32` | Bit i is the highest bit of lane i; all bits above the lane count are 0 | all |
| `ld128 [a]`, `st128 [a], v` | `v128`, none | 16 bytes of flat memory, at any address | |
| `sha256_two x, y, k` `sha256_abcd` `sha256_efgh` `sha256_next`, `sha256_mix x, y` | `v128` | A [step of SHA-256](../../graph/vectors.md#steps-of-sha-256). Only in a function that needs `x64.sha` or `aarch64.sha2` | |

- `ld` and `st` of [owned memory](instructions.md#6-owned-memory) take `v128` as their `W` too.
- The two memory forms are actions. All others move freely.
- Each lane has the result of the scalar form, bit for bit, with the one pattern of a
  [NaN](instructions.md#3-floats). So every target gives the same answer.
- `vfmin` and `vfmax` compare and choose, so they make no NaN and keep the bits of one. On
  x86-64 `minps` of w and v does this, and in WebAssembly `pmin` of v and w.
- An export or an import has no `v128`, since no host has a value for one.

## 3. How a Lyren vector arrives

| Lyren | In Coda |
| --- | --- |
| `simd t n` | As many `v128` as its lanes fill, so two for `simd f32 8` and four for `simd f32 16`. Lanes of the last one that do not exist hold anything, and no result depends on them |
| `simd` of 128-bit integers, `f16` or `f128` | One scalar for each lane. `next_coda` refuses it as `unsupported type` |
| Mask, `select_lanes` | A mask, `vselect`. Its lanes are the widest ones that fit so many times into one `v128`. A choice in the same function takes the masks of the comparison as they are, one for each `v128` |
| `simd.any`, `simd.all` | `vbits` with one bit for each lane, and a comparison |
| `simd.count_true` | The same, and the bits of that word are counted. `next_coda` refuses it, since its result is a `nat` |
| `simd.load`, `simd.store` | Accesses of 16 bytes. A rest is read lane by lane, and so are numbers of 8 and 16 bits, which take a word each in its flat memory |
| `simd.of_bytes_le`, `simd.bytes_le` | The same `v128`, since lane 0 has the lowest bits whatever their width is |
| `simd.of_bytes_be`, `simd.bytes_be` | `shuffle` of the octets in each lane |
| `simd.lane`, `simd.shuffle` | `lane`, `shuffle`, also for lanes of several `v128` |

No access reaches past the last element, not even one whose result is dropped. The first
bits of `vbits` behind the last real lane are masked away.

This function counts the zero bytes among the 16 bytes at an address.

```text
coda 2 {
  memory 1
  export @zeros
  @zeros(%0: i32) → i32 {
  ^0:
    %1 := ld128 [%0]
    %2 := splat.i8 0:i32
    %3 := veq.i8 %1, %2
    %4 := vbits.i8 %3
    → ^1(%4, 0:i32)
  ^1(%5: i32, %6: i32):
    ? %5 { 0 ↦ ^3, _ ↦ ^2 }
  ^2:
    %7 := %5 - 1:i32
    %8 := %5 & %7
    %9 := %6 + 1:i32
    → ^1(%8, %9)
  ^3:
    ← %6
  }
}
```

## 4. Processor features

A **feature** is a group of instructions that a processor has or lacks, such as
`x64.avx2`. The list stands with each [target](machine.md#13-features-of-the-processor).
The answer is the same during a whole run.

| Form | Meaning |
| --- | --- |
| `cpu(x64.avx2)` | `i32`, 1 if the processor has it and the system saves its registers. A name of another architecture gives 0. It is no action |
| `!need(x64.avx2, ...)` behind the results of a function | A list of features. The lowerer may use their instructions in this function |

Resolve the feature name before testing the processor. An unknown name in
`cpu` or `!need` is `unsupported feature`, even if the architecture prefix
is known. For a registered feature of a different architecture, `cpu` returns
0. This does not relax the guard on `!need`. With
[the current registry](../../graph/features.md), `cpu(x64.avx2)` on AArch64
returns 0, while `cpu(x64.avx512f)` is unsupported on both architectures.

A function that needs something is **guarded**:

1. A call, `⇒`, `invoke`, `&@f` or `spawn` names it only in a reachable block
   where every required feature is known. Known features are the needs of the
   enclosing function (closed under the target's feature-implication DAG, e.g., `avx2`
   implies `avx`, `sse4.2`, `sse4.1`, `ssse3`, `sse3`, `sse2`), plus each `cpu`
   whose **1-edge** strictly dominates the block (either an explicit case `1 ↦ ^b`
   with no other edge entering `^b`, or the edge `_` beside the only case 0). Unreachable
   blocks do not inherit vacuous dominance.
2. It is no export, since nobody has tested for it there.
3. A pass copies its body only into a function with the same or more needs, never
   merges functions with differing needs (`I8`), never hoists `&@f` above its
   dominating `cpu` edge, and never devirtualizes `(r)(a)` into a direct call to
   a guarded function unless the call site satisfies its needs.

A reference may be kept and called later, since the answer does not change. So a program
chooses once and not in every turn of a loop.

```text
coda 2 {
  export @sum
  @wide(%0: i32) → i32 !need(x64.avx2) {
  ^0:
    ← %0
  }
  @plain(%0: i32) → i32 {
  ^0:
    ← %0
  }
  @sum(%0: i32) → i32 {
  ^0:
    %1 := cpu(x64.avx2)
    ? %1 { 1 ↦ ^1, _ ↦ ^2 }
  ^1:
    ⇒ @wide(%0)
  ^2:
    ⇒ @plain(%0)
  }
}
```

| Who | Does what |
| --- | --- |
| Verifier | Checks the first two rules as [G14](../../graph/features.md#guarded-functions). The third is one for the passes |
| Lowering | Writes 1 for a feature that the target promises, folds foreign-arch `cpu` to 0, and drops unreachable blocks before symbol emission so foreign-arch functions are omitted cleanly |
| Start code | Asks `cpuid` and `xgetbv` on x86-64 once, and the system on aarch64. `ET_REL` libraries run this via `.init_array` or lazy probe on first `cpu` test. A Wasm module has no runtime test; its features are those of the build |
| Interpreter | Answers 0, or 1 for the features that its caller names. Both runs have to agree in the result |

The baseline is always there: the edge for 0 leads to code without needs.

### 4.1 Lowering Lyren's `has f` evidence

In Lyren ([chapter 35][l35f]), `cpu.find f` returns `option (has f)`, and
`env.target.find f` evaluates to a build-time constant of the same type. A value of
`has f` takes zero storage, may be passed into other functions, and may be kept in a
record or closure.

Because Coda checks `!need` by CFG edge dominance and function headers rather than
tracking zero-size evidence tokens, the lowering handles `has f` as follows:

1. **Direct calls (`has f` passed as an argument)**: erase the zero-size `has f`
   parameter and attach the corresponding feature name to the callee's `!need` list
   (respecting the target's feature-implication hierarchy). Any caller inside the `some`
   branch of `cpu.find f` or with the same or stronger needs satisfies rule 1 directly.
2. **Closed SSA / known-consumer captures**: inside the `1` branch (where `cpu`
   dominates), the lowering may take a reference to a guarded specialization and keep it in
   an SSA value (not in memory, since `W` has no `fn`; see
   [gap #2](overview.md#10-what-is-missing-for-all-of-lyren)).
3. **Stored or escaped `has f` in memory / open callees**: because `fn` references
   cannot be stored in memory and an arbitrary later consumer may not be known at the
   `cpu.find f` site, storing a zero-size `has f` in memory currently requires
   re-testing `cpu(...)` at the unguarded call site (cheap cached load) until a
   verified zero-size feature-evidence mechanism is added ([gap #8](overview.md#10-what-is-missing-for-all-of-lyren)).
4. **Target-guaranteed features**: when the build profile guarantees `f`, both
   `env.target.find f` and `cpu.find f` lower to the `some` branch and the lowerer
   folds `cpu(...)` to `1`.

## 5. Lowering

| Form | x86-64, `sse2` only | aarch64 | Wasm |
| --- | --- | --- | --- |
| Register | `xmm` | `v` | `v128` |
| `vadd` `vsub` | `padd`, `psub`, `addps` and so on | `add` `sub` `fadd` `fsub` | `add` `sub` |
| `vmul` | `pmullw`, `mulps`, `mulpd`. For `i8`, `i32`, `i64` a sequence of `pmullw` or `pmuludq` | `mul`. For `i64` lane by lane | `mul` for `i16`/`i32`/`i64`; for `i8`, widen to `i16`, multiply, and extract low bytes with `i8x16.shuffle` |
| `veq`, `vlt_s` | `pcmpeq`, `pcmpgt` (with operands `(w, v)`). For `i64` a sequence | `cmeq`, `cmgt` (with operands `(w, v)`) | `eq`, `lt_s` |
| `vlt_u` | The highest bits flipped, then `vlt_s` | `cmhi` (with operands `(w, v)`) | `lt_u`. For `i64` as on x86-64 |
| `vselect` | `pxor` `pand` `pxor`, or `pand` `pandn` `por` | `bsl` | `v128.bitselect` |
| `vbits` | `pmovmskb` `movmskps` `movmskpd`; for `i16`, `packsswb(v, zero)` (or mask `& 0xff`) so upper bits are 0 | A sequence with `ushr` and `addv` | `bitmask` (`i32x4.bitmask`/`i64x2.bitmask` for `f32`/`f64`) |
| `shuffle` | `pshufd`, `punpckl` and shifts, or byte by byte. `pshufb` with `ssse3` | `tbl` | `i8x16.shuffle` |

After arithmetic on floats a NaN in a lane becomes the one pattern, as for
[single floats](machine.md#4-instructions). A lowering may leave that out where nothing
reads the bits. Moves such as `splat`, `lane`, `set_lane`, `shuffle` and `vselect` pass the
question on to what reads their result. The compiler for WebAssembly
and x86-64 [do so](../../graph/vectors.md#one-nan). In a function with `avx2` the lowerer for
x86-64 [joins two equal operations](../../arch/x64/README.md#avx2) into one of 256 bits.

## 6. What is refused

| Reason | Code |
| --- | --- |
| A shape that the form does not have | T4 in a text, D6 in a module |
| A lane or a byte number that is too large | T5, D6 |
| A feature whose name has not the form `x64.avx2` | T4, D8 |
| A feature that the tools do not know | `unsupported feature` |
| The same feature twice in one list | T7, D8 |
| An operand of another type | G2 |
| An export with a `v128` among its inputs or results | G13 |
| An import with a `v128` | T4, D10 |
| A guarded function named where a feature is not known, or exported | G14 |

## 7. Open points

| Question | State |
| --- | --- |
| Feature name prefix table | The names are those of [Lyren](../../../lyren/.x/spec/35-abi.md#names-of-targets), such as `x64.avx2`. A list of the features of all seven architectures is needed |
| Vectors of 256 and 512 bits as a type | A `simd f32 8` is two `v128`. With AVX2 [most pairs of operations](../../arch/x64/README.md#avx2) become one of 256 bits, so that needs no type. The 512 bits of `avx512f` would need groups of four |
| Pairs across a loop | A pair begins and ends in one block. A sum of eight lanes that goes around a loop stays two vectors |
| `fma`, conversions, sums with saturation | They work lane by lane. A form follows once Lyren [names the operation][l43] |
| Sum of all lanes | The order decides the result for floats. It is written with `lane` until Lyren fixes one |

[next_coda]: ../../../lyren/coda/README.md
[l35]: ../../../lyren/.x/spec/35-abi.md
[l35f]: ../../../lyren/.x/spec/35-abi.md#features-of-the-processor
[l43]: ../../../lyren/.x/spec/43-operations.md
