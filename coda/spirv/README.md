# Map a Coda function with Vulkan

`compile_spirv` reads a [Wire v2](../graph/wire.md) module on standard input and
writes a little-endian SPIR-V 1.3 compute shader for Vulkan 1.1. The default
maps one export over one to three arrays. A
[Lyren kernel and dispatch](../../lyren/std/shader/compute.md) can select
exports, fuse stages, choose the tile size and reuse an input for the result.
A [grid](#grids) maps up to four results over a box with strided views,
computed indices and gather reads. [Cooperative kernels](teams.md) add
workgroup exchange, reductions, scans, matrix products, four-wide maps and
opt-in loop offload. Compiling the module needs only Lyren.

## Try it

Run the blocks below in one Bash session at the root of a trusted checkout.
After `./x boot --jobs 1`, build the tools for your host. On Apple silicon the
last two steps for each tool use the Command Line Tools for Xcode.

```bash
set -eo pipefail
D=$(mktemp -d .work/spirv.XXXXXXXX)
lyr=$(cat .work/boot-path)
tools=$(dirname "$lyr")/workspace-tools
for label in graph:coda_asm graph:evaluate spirv:compile_spirv; do
  tool=${label#*:}
  path=coda+${label%:*}/$tool
  case $(uname -sm) in
    'Linux x86_64')
      "$lyr" build "//coda/$label" --profile release
      cp ".work/release/$path" "$D/$tool" ;;
    'Darwin arm64')
      "$lyr" build "//coda/$label" --profile dev
      "$tools/darwin_arm64" < ".work/dev/$path.b0" > "$D/$tool.o"
      cc "$D/$tool.o" -o "$D/$tool" ;;
    *) echo "Use Linux x86-64 or macOS arm64" >&2; exit 1 ;;
  esac
done
```

The [polynomial](../examples/poly.coda) computes `x*x + 2`. With
[SPIRV-Tools](https://github.com/KhronosGroup/SPIRV-Tools) on PATH, check the
shader and inspect it. The interpreter prints `return 51`. The validator
succeeds silently. The body between the load and store has `OpIMul` and
`OpIAdd`.

```bash
"$D/coda_asm" < coda/examples/poly.coda > "$D/poly.cw"
{ echo '100 main 7'; cat "$D/poly.cw"; } | "$D/evaluate"
"$D/compile_spirv" < "$D/poly.cw" > "$D/poly.spv"
spirv-val --target-env vulkan1.1 "$D/poly.spv"
spirv-dis "$D/poly.spv"
```

Check the exit status before loading any output. On a refusal the redirected
file holds a diagnostic line and the tool exits 1. For a Lyren source use
[library mode](../../lyren/coda/README.md) of `next_coda`. Program mode
introduces a wrapper for the host. A helper call can disappear in
[`optimize`](../graph/README.md#optimize-a-module) before the shader compiler runs.

## Contract

The [reader and verifier](compile_main.lyr) check the module, including private
functions. The work limit is 1,600,000 units, counting 25 bytes of start data
as one unit. A bare module must have exactly one export. A [request](#requests)
can select several. Imports are refused. The scalar and grid paths below
exclude owned memory and recursion. [Loop offload](teams.md#recognizing-a-loop)
recognizes specific memory and self-tail-call graphs separately.

The [scalar writer](scalar.lyr) inlines a plain unary integer expression
directly in the original wrapper. For other kernels, [functions.lyr](functions.lyr)
collects direct callees in postorder. Each function takes one to three values
and returns one. Each value is an `i32` or [`f32`](#binary32-arithmetic).
Calls with another signature, indirect or tail calls, effects, memory operations
on the Coda heap, traps and unproved divisors are refused before emission.

The graph can contain addition, subtraction, multiplication, signed and
unsigned division and remainder, bitwise and, or and xor, all three shifts
and the four [integer comparisons](../graph/README.md#instructions). A shift
uses the low five bits of its distance. A comparison gives a word containing
zero or one. Division by −1 uses subtraction from zero, including at the
smallest signed word. Integer division and remainder require a divisor proven nonzero.
[Value facts](facts.lyr) combine Coda's [bounds](../graph/bounds.md) and
[bit masks](../graph/bit_facts.lyr) at instructions and forward joins.
A dominating switch can exclude zero directly or through a comparison.
Dynamic signed division selects a safe numerator and denominator before
executing the divide, even for the pair INT_MIN and −1. Signed remainder
subtracts the product of quotient and divisor
from the dividend. Even an unused result must pass these checks since
a [Coda trap](../.x/spec/semantics.md#traps-and-order) would end the run.

## Binary32 arithmetic

The compiler accepts `+.`, `-.`, `×.`, `÷.`, `√`, `=.`, `<.` and `≤.` on
`f32` and both `u2f.f32` and `s2f.f32` on `i32`. The
[Lyren example](../../lyren/std/shader/compute.md#floating-point-inputs)
maps the square of a mean. Division accepts any floating divisor, including
zero. The 32-bit interface excludes `f64`. Conversions from floats to words
(`f2u`, `f2s`) require a proof that truncating toward zero gives a word.
The compiler orders the binary32 encodings and intersects the range with
true ordered guards. A false comparison alone cannot exclude NaNs.
An integer converted to binary32 may round up to the first excluded value.
See [tests](../../tests/compiler/coda/graph/modules/gpu_facts.coda) for both
outcomes. A proven conversion shifts the significand and restores the sign.

[Coda](../graph/floats.md) rounds each arithmetic result once to nearest,
ties to even. It preserves subnormals and signed zeros. Arithmetic gives
`0x7fc00000` for any NaN result. All three comparisons give zero for
unordered pairs. The two zeros compare equal. Buffers, literals, calls,
edges, `bits` and `fbits` preserve every bit, including NaN payloads.

The [Vulkan precision rules](https://docs.vulkan.org/spec/latest/appendices/spirvenv.html)
allow loss of subnormals by default and error in division and square root.
[Helpers](floats.lyr) therefore bitcast their arguments and compute with
32-bit integers on the device. Each used operation has one helper in the
module, shared across calls and stages. This costs more instructions than
native float operations. There is no host fallback or extra buffer.

[Addition](binary32.lyr) aligns the smaller magnitude and keeps a sticky
bit for discarded ones. Multiplication uses both halves of `OpUMulExtended`.
Division and square root share a [26-step loop](digits.lyr). The leading
bit, fraction, guard and round bits come from those steps. A nonzero
remainder supplies the sticky bit. The loop trip count is uniform. The
common rounding step first aligns any subnormal result, then rounds.

## Structured control flow

[Regions](regions.lyr) use the graph's dominators and reachable predecessors.
A selection with
distinct targets that all return or reach one common join uses a conditional
branch or an `OpSwitch`. Each block argument gets a phi with one pair per
incoming edge. A loop with one conditional header, a dedicated exit and an
unconditional latch uses a native loop.

For other shapes [dispatch](dispatch.lyr) executes one Coda block per turn
of a structured loop. A nested switch gives each edge a distinct label, even
when two targets coincide. Function-local slots carry block arguments and
values used across cases. Load the inputs before the stores so a swap works.
This handles conditional latches, multiple back edges and early exits. See
[examples](../../tests/compiler/coda/graph/modules/gpu_control.coda).
There can be up to 16,384 reachable edges per function. Only launch kernels
known to terminate on the supplied inputs. The compiler proves no trip bound.
A separate [experiment](trips.md) checks bounds against the Coda evaluator.

[Layout](layout.lyr) assigns IDs in source order before [emission](body.lyr)
in dominance order. In a native loop the back edge goes through a fresh continue block,
so that the merge of a nested loop or selection stays inside the outer loop.
This block is also the predecessor named by the loop's phis. There is room for
32 functions, 128 blocks per function and an ID bound of 200,000. Layout runs
again when writing module constants and the function bodies, so scratch
space stays bounded by one function.

## Requests

An optional ASCII request line precedes the Wire bytes.
Only [loop offload](teams.md#recognizing-a-loop) also requires an
`kernel name` line for the requested export. Use this
[graph fixture](../../tests/compiler/coda/graph/modules/gpu_map.coda) to
compare the report and the shader for the same pair of stages.

```bash
"$D/coda_asm" < tests/compiler/coda/graph/modules/gpu_map.coda > "$D/map.cw"
{ echo 'A2 eb + mix square'; cat "$D/map.cw"; } | "$D/compile_spirv"
{ echo 'K2 eb + mix square'; cat "$D/map.cw"; } | "$D/compile_spirv" > "$D/map.spv"
spirv-val --target-env vulkan1.1 "$D/map.spv"
```

The first command with `A` reports `parallel control=may-diverge result=may-vary`.
Change `eb` to `be` and the condition depends only on the broadcast word.
Change `+` to `1` with `eb` and a lane can overwrite another lane's input.

| Field | Meaning |
| --- | --- |
| Mode and rows | `K` shader, `A` analysis, `D` dispatch, then `1`, `2` or `4` rows |
| Count, only for `D` | Decimal number of elements from 0 through 2,147,483,647 |
| Inputs | One letter per binding. `e` reads i, `b` reads 0, `r` reads n − 1 − i |
| Output | `+` for a fresh binding or the zero-based index of a reused input |
| Stages | One to eight export names separated by spaces, followed by LF |

Each stage after the first must take the previous result as its sole input.
The [dependence analysis](analysis.lyr) checks element types and rejects
reusing any but an `e` input of the result type. An `A` request reports
`serial: cross-lane dependence` for a possible race. Both `K` and `D`
refuse that plan. The test is conservative even for zero and one element.
It assumes different bindings do not alias.

Each function summary tracks which parameters affect the result and
which can change a branch. A call substitutes its actual argument masks.
A join includes control dependence. Loop-carried values conservatively
depend on all parameters. Uniformity refers to the scalar computation on
active lanes, excluding the wrapper's bounds guard. A varying branch is
legal here because no kernel has a barrier or shared-memory operation.

## Compute interface

The [wrapper](device.lyr) uses `GLCompute`, logical addressing, the GLSL450
memory model and entry point `main`. The only built-in is `GlobalInvocationId`.
Each descriptor in set zero holds an array at offset zero with stride four.
Read-only inputs come first. A fresh write-only output follows them. A reused
binding is read-write. The push constant at offset zero is the unsigned
32-bit element count. Bind at least four bytes for a broadcast and `4*n`
bytes for each full array, checking sizes without wrapping.

A workgroup of 64 × 1 × 1 covers a tile with T rows of 64 elements. For
`n > 0` dispatch `1 + (n - 1) / (64*T)` groups in x and one each in y and z.
The bare module uses T = 1. Respect the device limits and skip zero work.
Lane j in group g handles `64*(g*T + row) + j`. Neighboring lanes visit
neighboring elements at each step for forward and reverse reads. The
selection on `i < n` guards each row separately. A fused stage consumes an
SSA value without an intermediate array or another dispatch. No automatic
loop extraction, shared-memory staging or device-specific tuning is assumed.

A `D` request prepends eight little-endian words to the same shader as `K`.
The first four bytes are `LGP1`, then come the element count, rows, number
of inputs, output binding and three access codes (0 for each or unused,
1 for broadcast, 2 for reverse). The [host](../../lyren/std/shader/vulkan.c)
allocates distinct buffers. Synchronize shader writes before host readback.

See the [Vulkan compute guide](https://docs.vulkan.org/guide/latest/compute_shaders.html)
and the [SPIR-V specification](https://registry.khronos.org/SPIR-V/specs/unified1/SPIRV.html).

## Grids

[Grid requests](grid.lyr) use the same checked scalar functions and leave
the original map interface unchanged. A line has one space between fields
and ends in LF. Use `AG` to analyze, `KG` for the shader or `DG` for the
record and shader. Use decimal numbers. For example, this request computes
two results over six points, storing the second in transposed order.

```text
DG 3 2 1 6,6,6 square 1:0:1:3:0 0:0:1:3:0 mix 2:0:2:1:0 x,y
```

After the mode come width, height, depth and a comma-separated list of
one to four buffer lengths in words. Width is 0 through 2,147,483,647.
Height and depth are 1 through 65,535. Each length is 1 through 1,073,741,823.
Every buffer has at least one use and a consistent element type. Distinct
bindings must represent disjoint storage. Use the device limits too.

Each of one to four jobs gives the export, an output view and one to three
arguments separated by commas. Up to eight export names can occur in the
line, including index functions. Use printable ASCII without space or comma
and at most 96 bytes per name. All jobs read the initial buffer contents.
Each invocation then stores its results in job order, so its last write to
the same word wins. Output locations can be sparse. Other words keep their
previous contents.

| Argument | Meaning at (x, y, z) |
| --- | --- |
| `k:b:s:t:u` | Element b + sx + ty + uz of binding k. Outputs also have this form. The offset is nonnegative. Strides can be negative. Magnitudes are at most 2,147,483,647. |
| `x`, `y`, `z` | Unsigned coordinates, starting at zero |
| `w`, `h`, `d` | Width, height, depth |
| `k@f` | Use the unsigned result of the three-word export f(x,y,z) as an index into k |
| `k#j` | Use word x + w(y + hz) from i32 binding j as an index into k |

[Views](views.lyr) checks every affine address before emission, including
the complete index array of a gather. A dynamic index outside its source
returns positive zero. [The writer](grid_shader.lyr) selects address zero
before forming the pointer, then masks the result. These are explicit
zero-padded reads. They do not change Coda heap operations or their traps.

### Independence

For a nonempty box, start at the offset and add each axis span to its
lower or upper endpoint according to the sign. Check room by division
before each product. This also establishes that all intermediate sums
stay in range. The shader uses 32-bit modular arithmetic for negative steps.

[Dependence analysis](dependence.lyr) checks every writer against itself
and all readers and writers of that binding, across jobs as well.

- Two points at the same address differ by a vector satisfying
  `sx*dx + sy*dy + sz*dz = 0`. Try separating one axis by span or by
  the least possible nonzero difference from the other two strides' gcd.
  For a pair of axes the primitive solution has magnitudes
  `(|sy|/g, |sx|/g)`, where g is their gcd. Test both against the box.
- Once a write is injective, an identical access can touch that word only
  in the same invocation. Disjoint intervals and distinct residues modulo
  the common stride gcd also establish independence.
- For equal strides solve `sx*dx + sy*dy + sz*dz = offset2 - offset1`
  for a nonzero vector from the second invocation to the writer. The
  [Coda solver](../graph/displacements.lyr) takes the largest stride
  first. Its residual must fit the sum of the remaining axis spans.
  Use the [same progression test](../graph/bounds.lyr) as CPU vector
  dependence checks to find the first candidate, then test at most one
  more per axis. An unfinished branch leaves the result unknown unless
  another yields a witness. This needs no table of points.
- For example, `AG 64 65 1 8320 copy 0:0:1:128:0 0:64:1:128:0` touches
  opposite halves of each row. No `dx` in −63..63 can make
  `dx + 128*dy = 64`. Offsets 63 and 65 collide in the current and
  next rows respectively. All three exceed the enumeration limit.
- For up to 4,096 points and a footprint of up to 65,536 stride units,
  record owners and compare them exactly in at most 128 KiB of scratch.
  Very sparse views of at most 128 points can use pairwise comparison.
  An empty grid or a single point has no cross-invocation conflict.

A witnessed collision gives `serial: cross-lane dependence`. Unknown cases,
including dynamic reads of a written buffer with multiple invocations,
give `inconclusive: unproved independence`. Both refuse shader generation.
These are compiler checks under the host contract, without a formal proof.

### Grid dispatch record

The 16 little-endian words preceding the SPIR-V are the four bytes `LGP2`,
the three dimensions, the number of bindings, the number of jobs, two
reserved zeros, four lengths and four access masks (read 1, write 2, both 3).
Unused fields are zero. Supply the width as the existing push constant.
Launch ceil(width/64) × height × depth groups of 64 × 1 × 1 and skip
zero width. The shader guards all axes against the compiled dimensions.
See the [Lyren example and Vulkan replay](../../lyren/std/shader/grid.md).

## Tests

[Suite 3](../../tests/compiler/coda/graph/spirv.txt) compares the complete
[binary](../../tests/compiler/coda/graph/spirv.hex) for all 17 operations and
checks refusals, including verifier errors. The reference uses the instruction
encodings of `spirv-as --target-env vulkan1.1 --preserve-numeric-ids` with the
generator word set to zero. An unused private function must leave it unchanged.

[kernels.txt](../../tests/compiler/coda/graph/kernels.txt) gives a name,
module, request line (or `-`) and answer. The answer is an analysis report,
a refusal, an instruction trace after `ops` or `run`, a `team` case or a `bundle`.
The trace reads instruction word counts and keeps NonWritable
and NonReadable (`r`, `w`), calls (`F`), loads and stores (`R`, `S`), bitcasts
(`B`), phis (`P`), loop and selection merges (`L`, `?`) and unconditional
branches (`J`) and switches (`W`). For wide trees `d` marks SpecId and
`C` marks OpSpecConstant. The cooperative cases also trace
barriers (`H`), composite construction (`V`), native arithmetic
(`+`, `-`, `*`, `/`) and dot products (`D`). For subgroups, `g` and `a` mark
the basic and arithmetic capabilities. `G` marks the reduction, `E` elects a lane
and `A` adds its contribution atomically. The `bundle` case checks the exact
[dispatch record and both modules](teams.md#subgroup-sums-and-device-search)
against separately compiled kernels.
[Nested loops](../../tests/compiler/coda/graph/modules/gpu_loops.coda)
need a separate continue block when the body ends at another construct's merge. The
dispatch cases also check the record formats and the requests from the
[map](../../lyren/std/shader/dispatch.lyr) and [grid](../../lyren/std/shader/transpose.lyr)
examples.

For `run`, a [small model](../../tests/compiler/coda/graph/shader_math.lyr)
executes the scalar code in the generated shader on the matching 32-bit
[arithmetic and conversion rows](../../tests/compiler/coda/graph/runs.md).
It follows calls, phis and branches, including the guards around signed
division, remainder and truncation. It checks the fallback results for
trapping inputs. It does not model the Vulkan wrapper, device scheduling
or memory access.

For `team`, the [workgroup model](../../tests/compiler/coda/graph/team.lyr)
executes 64 integer lanes at a time on the generated dispatch. It checks
barrier agreement, conflicting shared accesses between barriers, bounds,
unique output ownership and values against independent formulas.

For [one lane per row](teams.md#short-rows), use `team sum n r` or
`team scan n r` with literal decimal counts. For example, `team scan 17 1024`
expects 1,024 lanes in a single dispatch row, 17,408 input words and
a prefix for each word. The [reader](../../tests/compiler/coda/graph/verify.lyr)
takes both counts from the answer independently of the request and shader.
For four lanes per row, `team scan4 n r` and `team sum4 n r` expect
4r lanes in one dispatch row. They check every prefix and the final
total per row, respectively. The model encodes the width in one byte.
Use the [device replay](rows.md) for wider sums. Other team cases
take a single selector byte. Trailing text fails the case.

The 257 × 33 × 259 [dense product](teams.md#dense-integer-products)
runs the last two rows of workgroups to stay within the model's budget.
Every cell in rows 240 through 256 must have one writer. Earlier rows
must have none. The [device replay](matrix.md) checks full products.

Subgroup tests use interleaved groups of 4, 32 or 64 lanes. The collective
waits for operands while retaining the current memory generation. Only atomics
can update the same word in that generation. The
[session test](../../tests/compiler/coda/graph/verify.lyr) supplies mock
replies to the [Lyren pipeline](../../lyren/std/shader/teams.md).

To replay the optional [Vulkan caller](../../tests/compiler/coda/spirv/map.c),
continue after **Try it** with a Vulkan 1.1 device, headers, loader and
`pkg-config` for Vulkan. On macOS use a loader with portability enumeration and
a Metal device with a MoltenVK driver. Choose the driver with `VK_DRIVER_FILES`
if needed. The caller uses the first device and requires host coherent storage
buffers. Its input consists of up to 4,096 pairs of decimal words.

```bash
cc -std=c11 -O2 -Wall -Wextra -Werror $(pkg-config --cflags vulkan) \
  tests/compiler/coda/spirv/map.c $(pkg-config --libs vulkan) -o "$D/map"
"$D/coda_asm" < tests/compiler/coda/graph/modules/map_words.coda > "$D/words.cw"
"$D/compile_spirv" < "$D/words.cw" > "$D/words.spv"
spirv-val --target-env vulkan1.1 "$D/words.spv"
for x in 0 1 -1 2147483647 -2147483648 7 -7 31 32 33 63 64 65 -32 -33 {2..243}; do
  got=$({ echo "100 words $x"; cat "$D/words.cw"; } | "$D/evaluate")
  [[ $got == "return "* ]] || exit 1
  echo "$x ${got#return }"
done > "$D/pairs"
"$D/map" "$D/words.spv" < "$D/pairs"
```

Expect matches at 0, 1, 63, 64, 65 and 257 elements. Each size runs twice
in [one session](../../lyren/std/shader/teams.md#repeated-calls), reversing
the inputs and changing the sentinels on the second call. Each run checks
all inputs and all untouched output words. A CPU Vulkan implementation such
as SwiftShader exercises the interface in software. Check the printed device
name and type before reporting a hardware run.
