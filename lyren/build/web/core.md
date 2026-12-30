# Call a core Wasm library from JavaScript

Use `lyr build --wasm-core --js` when JavaScript drives the loop. Await
[`instantiate()`](#use-the-generated-module) once, then call public functions
synchronously. To manage Wasm memory yourself, omit `--js` and
[write a host](#reuse-the-instance-and-the-buffer). To let Lyren wait for a
JS Promise, use the [poll target](poll.md).

## Compatibility

The [Web host contract](../../.x/spec/36-freestanding.md#web-hosts) describes
who owns memory and when the host can reuse it. The exact calling convention
exposed by `--wasm-core` is experimental.
Keep the `.wasm` and any `.js`, `.d.ts` and `.abi.json` from **one build**
together. Even with unchanged source, a new compiler can change the words
of a call, the error tags or the layout in memory. Rebuild and test your
host adapter with the module. A build replaces only the files you request,
so use a fresh output directory when changing options.

Each core module carries a `lyren.build` custom section. Its 16 ASCII hex
digits depend on the compiled code and source field map. The ID also
appears in the declaration comment and in `buildId` in the map. The JS
loader rejects a missing, duplicate or mismatched ID before instantiation.
If this happens, deploy the files together and preserve custom sections.
The ID detects accidental mixups. It provides no authenticity guarantee.

The generated module keeps memory, offsets and failure tags private. If
you write a host, keep [raw calls](#read-the-source-field-map) inside it. See
[Choose an interface](../wasm.md#choose-an-interface) for the generated
async API and the WIT component path.

## Build the library

The [example](../../../tests/compiler/wasm/core/step.lyr) has three public
functions. `advance` returns a pair, `count` reads the length of a slice
and `first` reads its first element or returns zero for an empty slice.

Run the following in Bash from the repository root on Linux x86-64 or
Apple silicon with Node.js 24. Use the same shell for all the examples.

```bash
set -euo pipefail
./x boot
lyr=$(cat .work/boot-path)
out=$(mktemp -d .work/core-example.XXXXXXXX)
src=tests/compiler/wasm/core/step.lyr
"$lyr" build --dialect full --wasm-core "$src" --out "$out/step.wasm"
"$lyr" build --dialect full --wasm-core --types "$src" --out "$out/typed.wasm"
cmp "$out/step.wasm" "$out/typed.wasm"
cat "$out/typed.d.ts"
```

`cmp` exits silently. The second build adds `typed.d.ts`. Neither build
generates a JS loader. Without `--out` the output is
`.work/next/NAME.wasm`, named after the last input. A full-dialect project
can omit `--dialect full`.

## Profile internal functions

Add `--names` to put a WebAssembly `name` section in the core module.
For example, to profile a library that takes its memory from the host:

```sh
src=tests/compiler/wasm/core/step.lyr
lyr build --dialect full --wasm-core --names --import-memory "$src" --out step.wasm
```

A profiler that reads this section can show a private loop as `mix` even if
its function index changes on the next build. The names belong to the
[lowered functions](../../coda/README.md) that survive
optimization. A function that was inlined away has no entry. Some names are
generated, for example for a specialization or to avoid a collision.

Omit `--names` to keep internal names out of the binary. It is off by default.
It adds no exports and changes no instructions. The section contributes to
the build ID, so use any generated host files from the same build.

## Use the generated module

Continue in the [same shell](#build-the-library). The third build adds
`app.js` and `app.d.ts`. It produces the same Wasm as the first build.

```bash
"$lyr" build --dialect full --wasm-core --js "$src" --out "$out/app.wasm"
cmp "$out/step.wasm" "$out/app.wasm"
"$lyr" build --dialect full --wasm-core --js tests/compiler/wasm/core/fields.lyr \
  --out "$out/table.wasm"
(
  cd "$out"
  printf '%s\n' '{"type":"module"}' > package.json
  node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises'
import { instantiate } from './app.js'
import { instantiate as fields } from './table.js'

const app = await instantiate({ wasm: await readFile('./app.wasm') })
const [ticks, next] = app.advance(0.125, 0.5)
console.log(ticks, next, app.first(new Uint32Array([42])))

const table = await fields({ wasm: await readFile('./table.wasm') })
const rows = [{ mark: 4, price: 55.5, id: 24 }]
for (const i of [0, 1]) {
  const result = table.read(rows, i)
  console.log(result.ok ? result.value.price : result.error.type)
}
JS
)
```

Expect `1 0.625 42`, `55.5` and `bounds`, each on its own line. In a
browser, `await instantiate()` fetches the sibling Wasm file relative to
the module URL. For a library that logs, pass a synchronous `write(byte)`
callback in the options. If the module imports `env.write` and the option is
missing or is not a function, `instantiate()` rejects with a `TypeError` that
names the missing `write` option before WebAssembly instantiation. A getter or
callback cannot reenter the same instance.

- `Core` in the generated declarations describes the returned object.
  Tuples use arrays in source order. Records use their field names. A sole
  unit input takes no argument and a unit result is `undefined`.
  Booleans use `boolean`. Floats and integers up to 32 bits use `number`.
  Wider integers up to 64 bits use `bigint`.
- A function with `fail` returns `{ ok: true, value }` or `{ ok: false, error }`.
  Prelude failures carry only `error.type`. A user failure also carries
  `error.value`. For example, `table.choice([], 9)` returns
  `{ ok: false, error: { type: 'u32', value: 42 } }`. Traps still throw.
- Read-only slices accept array-like inputs including typed arrays. Each
  call copies them into the [host buffer](#choose-a-buffer-size). Allow room
  for all arguments and alignment padding. Integers in slice elements must
  have 8, 16, 32 or 64 bits. A wrong shape throws `TypeError`.
  An integer out of range or a buffer too small throws `RangeError`.

Use the raw host for imported memory, mutable or nested loans, borrowed results,
strings, fixed arrays or slices of packed records. Unsupported signatures
and a public function named `then` (reserved for Promise resolution) give
N38 with `--js`. Choose either `--js` or `--types`. Add `--abi` to either
build to inspect the field map. The generated JS needs no separate map file.

## Reuse a numeric slice

For repeated calls, reserve space in the instance with `withSlice`. The
following example uses [the generated module](#use-the-generated-module)
in the same shell. The whole host buffer fits exactly three `u32` values.

```bash
"$lyr" build --dialect full --wasm-core --js --host-buffer 12 "$src" \
  --out "$out/small.wasm"
(
  cd "$out"
  node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises'
import { instantiate, withSlice } from './small.js'

const app = await instantiate({ wasm: await readFile('./small.wasm') })
withSlice(app, 'u32', 3, xs => {
  xs.copyFrom(new Uint32Array([10, 20, 30]))
  console.log(app.count(xs), app.first(xs))
  xs.set(0, xs.get(0) + 1)
  console.log(app.first(xs))
})
JS
)
```

Expect `3 10` and `11`. `copyFrom(values, offset = 0)` copies the input once.
The offset counts elements. To produce data directly in the zeroed buffer,
use `set(index, value)`. Calls that take the handle read those bytes in place.
Passing an ordinary array or typed array still copies it on each call.

- The [declarations](core.d.ts) give the element type, for example
  `Slice<'u32'>`. Choose the exact integer width and signedness or use
  `f32` or `f64`. A `u64` or `i64` slice takes `bigint` values.
- The handle is valid only inside the synchronous callback and only on
  its instance. It expires on return or throw, including the first
  suspension of an async callback. Do not keep it across `await`. Access
  from a log callback or getter during an active call throws.
- Nested reservations and copied arguments share the remaining space,
  including alignment padding. They cannot overwrite a live slice.
  Reserve a [larger buffer](#choose-a-buffer-size) if the inputs do not fit.

## Reuse the instance and the buffer

```bash
(
  cd "$out"
  node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises'

const module = await WebAssembly.compile(await readFile('./step.wasm'))
const instance = new WebAssembly.Instance(module)
const { advance, count, first, host_buffer, memory } = instance.exports
const [base, bytes] = host_buffer().map(n => n >>> 0)
if (bytes < 12) throw new RangeError('Need three words')
const xs = new Uint32Array(memory.buffer, base, 3)
xs.set([10, 20, 30])
let x = 0.125
for (let frame = 0; frame < 2; frame++) {
  const [ticks, next] = advance(x, 0.5)
  x = next
  console.log(ticks, x, count(xs.byteOffset, xs.length), first(xs.byteOffset, xs.length))
  xs[0] += 1
}
JS
)
```

Expect `1 0.625 3 10` and `1 1.125 3 11`. The same view works across calls.
In a browser you can load the same file with
`await WebAssembly.compileStreaming(fetch('./step.wasm'))` when the server
sends `application/wasm`.

## Choose a buffer size

The default is 1 MiB. Use `--host-buffer BYTES` to reserve a different size
when building the module. For example, a grid of 256 by 256 cells with 40
bytes per cell needs 2,621,440 bytes. This example fills its last word and
passes that one-element slice back to Lyren.

```bash
"$lyr" build --dialect full --wasm-core --host-buffer 2621440 --types \
  "$src" --out "$out/grid.wasm"
node --input-type=module - "$out/grid.wasm" <<'JS'
import { readFile } from 'node:fs/promises'

const { instance } = await WebAssembly.instantiate(await readFile(process.argv[2]))
const { first, host_buffer, memory } = instance.exports
const [base, length] = host_buffer().map(n => n >>> 0)
const words = new Uint32Array(memory.buffer, base, length / 4)
const last = words.subarray(-1)
last[0] = 42
console.log(length, first(last.byteOffset, last.length))
JS
```

Expect `2621440 42`. The option takes a positive decimal byte count up to
4,294,967,295. The total memory, including Lyren's storage and page rounding,
must fit in 4 GiB. If the build reports N38 for the host buffer, reduce the
requested size. The host must also be able to allocate the memory at load time.

## Supply memory at instantiation

The module defines a fixed memory by default. Use `--import-memory` to supply an unshared
`WebAssembly.Memory` as `env.memory`. The module re-exports the same
object. You can combine this option with `--host-buffer`, `--types` and `--abi`.

```bash
"$lyr" build --dialect full --wasm-core --import-memory --host-buffer 4194304 \
  "$src" --out "$out/host.wasm"
(
  cd "$out"
  node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises'

const module = await WebAssembly.compile(await readFile('./host.wasm'))
const [layout] = WebAssembly.Module.customSections(module, 'lyren.memory')
const minimum = new DataView(layout).getUint32(0, true)
const memory = new WebAssembly.Memory({ initial: minimum })
const { exports } = await WebAssembly.instantiate(module, { env: { memory } })
const [base, length] = exports.host_buffer().map(n => n >>> 0)
const xs = new Uint32Array(memory.buffer, base, length / 4)
xs[0] = 42
console.log(exports.memory === memory, xs.byteLength, exports.first(base, xs.length))
JS
)
```

Expect `true 4194304 42`. The `lyren.memory` custom section holds the
minimum size in 64 KiB pages as one little-endian unsigned 32-bit integer.
It includes the guest storage and the host buffer rounded up to whole
pages. The engine rejects an undersized or shared memory when linking.

To fill the buffer before instantiation when you know the requested byte
count, use `(minimum - Math.ceil(bytes / 65536)) * 65536` as the offset.
Leave earlier bytes zeroed and exclusive to this instance.

Extra pages beyond the minimum belong to the host. After `memory.grow`
between calls, create fresh views over `memory.buffer`. The guest heap
and the range reported by `host_buffer()` stay unchanged.

## Ownership and representation

- Call `host_buffer()` once on the instance. It returns the byte offset
  and the exact byte length of the host region as two unsigned 32-bit
  words. JS receives signed Wasm integers, so use `>>> 0` for each.
  The offset can be zero. Earlier bytes belong to Lyren.
- The host region starts on a 64 KiB page boundary.
  Only the allocation rounds up to whole pages. Leave any trailing padding
  unused. The default buffer occupies the last 1 MiB of the minimum size.
- For a `slice u32`, pass the **byte offset** and **element count** as
  two arguments. Use four-byte alignment and little-endian elements.
  Keep the slice within the host buffer or extra host pages.
  For example, use `xs.subarray(1)` to get the offset and count of the
  last two elements.
  An arbitrary offset can refer to guest storage. The raw interface
  trusts the caller to supply a valid slice.
- The host owns the bytes. Lend them for the call and reuse them once it
  returns. Finish reading any result that borrows the input before
  overwriting those bytes.
- The last file's `{pub}` functions are the entry points. A private
  `main` stays private and never runs at instantiation. The names `memory`
  and `host_buffer` are reserved for the two host exports. Pure arithmetic
  needs no function imports.
  Inspect `WebAssembly.Module.imports(module)` before using effects such
  as logging.

## Read the source field map

Add `--abi` to write `NAME.abi.json` beside `NAME.wasm`. It works with or
without `--types`. Both options leave the Wasm bytes unchanged.

`version` identifies the JSON format only. `scope: "same-build"` tells a
reader when the map applies. Check `buildId` against the module even if
the version matches. Two maps with the same version can describe
different layouts. If an older map lacks `buildId` or a fallible function's
`okTag`, regenerate the module and the map together.

In [fields.lyr](../../../tests/compiler/wasm/core/fields.lyr), `pure`
and `sample` both give a pair of an `f64` and a `u32`. Only `sample` can
fail. In this build Wasm returns its tag first and shares the remaining
columns between success and failure. Use the map to read the pair in
source order.

In the shell from [Build the library](#build-the-library), run

```bash
"$lyr" build --dialect full --wasm-core --abi --types \
  tests/compiler/wasm/core/fields.lyr --out "$out/fields.wasm"
node --input-type=module - "$out/fields" <<'JS'
import { readFile } from 'node:fs/promises'

const stem = process.argv[2]
const map = JSON.parse(await readFile(stem + '.abi.json', 'utf8'))
if (map.version !== 1 || map.scope !== 'same-build') throw new Error('Unknown map format')
const module = await WebAssembly.compile(await readFile(stem + '.wasm'))
const ids = WebAssembly.Module.customSections(module, 'lyren.build')
if (ids.length !== 1 || Buffer.from(ids[0]).toString() !== map.buildId) {
  throw new Error('Use the module and field map from the same build')
}
const instance = new WebAssembly.Instance(module)
const { host_buffer, memory, pure, sample } = instance.exports
const [base] = host_buffer()
const xs = new Float64Array(memory.buffer, base >>> 0, 1)
xs[0] = 1.25

function pair(fn, words) {
  if (fn.tagColumn !== undefined) {
    const tag = words[fn.tagColumn]
    if (tag !== fn.okTag) {
      const failure = fn.errors.find(e => e.tag === tag)
      if (!failure) throw new Error('Unknown result tag')
      return failure.value.type
    }
  }
  return fn.ok.fields.map(field => words[field.columns[0]])
}

console.log(pair(map.exports.pure, pure(xs[0])))
console.log(pair(map.exports.sample, sample(xs.byteOffset, xs.length)))
console.log(pair(map.exports.sample, sample(xs.byteOffset, 0)))
JS
```

The first two lines both give `[ 1.25, 7 ]`. The raw results were
`[1.25, 7]` and `[0, 7, 1.25]`. The last line gives `bounds`.

Reversing the two fields of `sample` changes the build ID even when the
Wasm instructions and raw TypeScript signature stay the same.
The [field order test](../../../tests/compiler/wasm/core/abi.test.mjs)
rebuilds that export and reads `[7, 1.25]` with the new map.

### Map version 1

`exports` maps the names of public source exports to their signatures.
The two built-ins `memory` and `host_buffer` have no source entries.
Indices start at zero.

| Key | Meaning |
| --- | --- |
| `params`, `results` | The Wasm word types in call order. Normalize a single JS result to a one-element array before indexing it. A unit result has no words. |
| `inputs`, `ok` | The source arguments in order and the successful return value. A tuple or record has `fields` in source order, with a `name` for each labeled field. A named type can also have a `declaration`. |
| `type`, `columns` | Each leaf identifies its type and the indices of its words in `params` or `results`. A unit has `[]`. A type such as a closure or a sum marked `opaque` gives only its raw columns. |
| `tagColumn`, `okTag`, `errors` | Present only for fallible functions. Read the tag at `tagColumn`. If it equals `okTag`, read `ok`. Otherwise find the entry in `errors` with the matching `tag` and read its `value` using the same result array. Ignore inactive columns. |
| `returnArea` | When present, pass an address in the extra parameter at `column`. Reserve `bytes` at the given `alignment` in the host buffer, disjoint from the inputs. |

A `slice` has two words. Its `units` are `["bytes","elements"]`. A
borrowed slice also records its `loan` as `ref` or `mut`. The byte address
of element `i` is `base + i * stride`. Use the slice's `alignment` for
`base`. Inside `element`, each field has a byte `offset` relative to its
immediate parent. Packed bit fields also give a `bitOffset` from the low
bit of that byte and a `bitWidth`. The [tests](../../../tests/compiler/wasm/core/abi.test.mjs)
use these values to fill a padded record and a two-byte color.

## Temporary storage across calls

The guest uses a 1 MiB bump heap for temporary values such as joined
text, recursive lists and closures. On entry from the host, an eligible
export saves the heap cursor. On success or a returned `fail`, it clears
the bytes it took and restores the cursor. Earlier results, literals and
the host buffer stay intact. Calls within Lyren share the outer call's
storage.

The [compiler](../../coda/core_library.lyr) checks the Lyren types.
Results and failure payloads must be scalars, unit, or tuples, options
and results of those types. Inputs may also be `str` or a slice of those
values. Calls with `log` or `unsafe` keep their storage. For example, a
host callback could call another export and keep its result.

Other exports, including those returning a `string` or failing with one,
can exhaust the heap across calls. Use a fresh instance when you can
discard their results. A single call can still exhaust the heap. A Wasm
trap skips cleanup. Increasing `--host-buffer` does not grow the heap.

## TypeScript

With `--types`, the generated `CoreExports` type describes the flattened Wasm signatures
of this build. Keep it private to the adapter. Here `step` gives callers
named fields and hides the order of the result words.

```ts
import type { CoreExports } from './typed.d.ts'

export function step(instance: WebAssembly.Instance, x: number) {
  const core = instance.exports as CoreExports
  const [base, size] = core.host_buffer()
  const bytes = new Uint8Array(core.memory.buffer, base >>> 0, size >>> 0)
  const [ticks, next] = core.advance(x, 0.5)
  return { ticks, next, bytes }
}
```

A Wasm `i64` uses `bigint`. An `i32`, `f32` or `f64` uses `number`.
Use `>>> 0` to read an unsigned 32-bit result. Multiple results form
a tuple and a function with no result returns `void`.

For a function with `fail`, use the [map](#map-version-1) to find the tag
at `tagColumn`, compare it with `okTag` and read only the active columns.
In this build of [calls.lyr](../../../tests/compiler/wasm/core/calls.lyr),
`label(123)` returns `[0, 9]` for the nine bytes of `frame 123`, and
`stop(123)` returns `[1, 0]` for `oom`.

The target uses the [Coda library subset](../../coda/README.md#supported-fragment).
If a build reports N38, check the indicated declaration and the supported
types before using any previous output. After boot, run the [tests](../../../tests/compiler/wasm/core/library.test.mjs)
with Node.js 24 and [the pinned TypeScript compiler](promises.md#test-browser-io) on PATH.

```bash
node --test tests/compiler/wasm/core/*.test.mjs
```

## Compiler path

The CLI sends `A` (raw) or `G` (`--js`) and the checked unit to
[`next_coda`](../../coda/README.md). With an explicit size, a `+` and a
little-endian u32 byte count follow the request letter.
[The library writer](../../coda/core_library.lyr) emits the declarations,
a zero byte and the Wire v2 module. Request `A` prefixes this with
[the JSON map](../../coda/core_abi.lyr) and a zero byte. Request `G` keeps
this prefix and [writes source types](../../coda/core_js.lyr). The CLI
uses the map for the build ID even when no sidecars are requested.
With `--js` it embeds the map in the [JS adapter](core.js). Each export
uses the same scratch space for its fields and declarations, and all
exports are checked before the compiler writes them. The map uses
[the failure order](../../coda/failures.lyr) and the same column indices
as [the payload reader](../../coda/columns.lyr). The `host_buffer` function goes through
the same signature and export tables as user functions.
[The Wire writer](../../coda/wire2_write.lyr)
adds the host pages after fixing the guest's heap and frame bounds.
The CLI asks the optimizer for `core small` with fixed memory and
[`core growing`](../../../coda/graph/webassembly.md#imported-memory) with
`--import-memory`. Both can inline calls and turn tail calls into loops.
The [`core` prefix](../../../coda/graph/webassembly.md#core-libraries) carries the
[same guarantee](../../coda/wire2_unused.lyr) that lets the compiler skip
unused fields. It checks slice indices and trusts the host to pass valid slices.
An inlined helper can therefore read just the fields it uses.
If optimization is unavailable, the CLI keeps the original module.
It sends the result to the [Wasm compiler](../../../coda/graph/README.md#compile-a-module),
installed as `compile_core`. The prefix is `M` only for imported memory.
With `--names`, [an initial `N`](../../../coda/graph/webassembly.md#function-names)
precedes that prefix or the module itself.
