# Await named host operations

With [`lyr build --wasm-poll`](poll.md), declare a function with a signature
and no body. The name selects a host callback. The compiler takes its argument
and result types from that signature. Adding a new callback only needs a
declaration and a host implementation.

The [example](../../../tests/compiler/wasm/poll/imports.lyr) joins two
different calls. Run it with [generated JavaScript](#generate-javascript)
or [drive the same Wasm yourself](#supply-a-host).

```lyren
let env.core.(
  mem.(ref),
  num.(u32),
  result.(result),
  task.(async, future, join),
  text.(string),
)

let main :=
  | () -> (join (future (fetch_text "/test"), future (count_after 8 5))).await

let fetch_text : ref string -> result string u32 / async, net

let count_after : u32 -> u32 -> u32 / async, io
```

This extension is specific to poll builds. Ordinary `lyr check`, the
interpreter and native builds do not provide these callbacks. Use a unique
name containing lowercase ASCII letters, digits and underscores. Include
`async` and one host effect such as `io`, `net` or `fs.read`. Existing
[built-ins](../../elaborate/host.md) retain their own types and bindings.
Operations of the program whose rows name themselves still need handlers.
The host supplies the implementation and decides which resources it may
access. The effect alone grants no access.

## Generate JavaScript

Run the [setup](poll.md#prepare-the-example) first. This host uses a fixed
data URL to make the example work offline.

```bash
input=tests/compiler/wasm/poll/imports.lyr
"$lyr" build --dialect full --wasm-poll --js "$input" --out "$out/named.wasm"
(
  cd "$out"
  node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises'
import { run } from './named.js'

const wasm = await readFile('./named.wasm')
const imports = {
  async fetch_text(path, { signal }) {
    if (path !== '/test') return { errno: 2 }
    const response = await fetch('data:text/plain,hello', { signal })
    return response.text()
  },
  async count_after(a, b) { return a + b },
}
process.stdout.write(await run({ wasm, imports }))
JS
)
```

Expect `value (ok "hello", 13)`. The emitted `HostImports` type lists
the reachable callbacks. The same JS driver works with different modules.
Each callback receives the following arguments in declaration order, then
`{ signal, lifetime }`. Both are abort signals. The first covers just the
request, the second the whole run. A callback may return a value or a
Promise of that value.

| Lyren type | JS representation |
| --- | --- |
| `()` | No argument, or `undefined` on return |
| `u32`, `i32` | Integer in the declared range |
| `bool` | Boolean |
| `string` | String copied as UTF-8 |
| `ref string` | String argument copied before suspension |
| `bytes` | Argument copied to a new `Uint8Array` before suspension |
| Final `mut (vec u8)` | Destination in Lyren. Return a `Uint8Array` or `{ errno: n }` from JS |
| `result t u32` | Return a value of type `t` for `ok` or `{ errno: n }` for `err`, with `n` between 1 and 2147483647 |

A result payload can be unit, an integer from the table, a boolean or text.
For a binary reply use a destination as [shown below](#exchange-bytes).
Each reply is limited to 16 KiB. Text must also fit guest text storage. Overflow
gives `err 27` for a result and rejects `run` for a plain reply.

A missing callback, an invalid reply or a thrown or rejected error rejects
`run` when the guest consumes the call. A losing `race` releases its request
and aborts pending work through `signal`. Late replies are ignored. The
[worker ABI](workers.md) runs the callbacks on the parent, also when
`maxWorkers` is zero.

## Exchange bytes

The [binary example](../../../tests/compiler/wasm/poll/binary.lyr) sends
`00 ff` and a number. Its last argument is the destination.

```lyren
let exchange :
  bytes -> u32 -> mut (vec u8) -> result u32 u32 / alloc, async, net, state
```

Pass `bytes` anywhere among the inputs, including a view of a `vec u8`.
The host gets a copy and can keep or modify it. To receive bytes, add a
final `mut (vec u8)`, declare `alloc` and `state` alongside `async` and
one host effect, and return `result u32 u32`. The destination stays in
the guest. The caller owns it across suspension.

```bash
binary=tests/compiler/wasm/poll/binary.lyr
"$lyr" build --dialect full --wasm-poll --js "$binary" --out "$out/binary.wasm"
(
  cd "$out"
  node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises'
import { run } from './binary.js'

const wasm = await readFile('./binary.wasm')
const imports = {
  async exchange(data, channel) {
    if (channel !== 7) return { errno: 22 }
    return data.subarray(1)
  },
}
process.stdout.write(await run({ wasm, imports }))
JS
)
```

Expect `value (ok 1, some 255, some 1)`. Like [`pour_file`](files.md),
this appends the reply after the existing byte and returns the number
added. An empty reply gives `ok 0`. Cancellation, an errno, a reply over
16 KiB (`err 27`) or insufficient arena space (`err 12`) leaves the
destination unchanged. To inspect bytes and return a scalar, omit the
destination and its two effects.

## Read a stream

The [stream example](../../../tests/compiler/wasm/poll/stream.lyr) counts UTF-8
bytes without keeping the entire response in guest memory. Its declaration
uses the same named import as a one-shot read.

```lyren
let read_chunk : () -> result string u32 / async, net
```

Each `(future (read_chunk ())).await` returns the next piece. Consume the
string before requesting another one. An empty string marks the end.
After [setup](poll.md#prepare-the-example), run this offline example.

```bash
stream=tests/compiler/wasm/poll/stream.lyr
"$lyr" build --dialect full --wasm-poll --js "$stream" --out "$out/stream.wasm"
(
  cd "$out"
  node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises'
import { run, textChunks } from './stream.js'

const wasm = await readFile('./stream.wasm')
const read_chunk = textChunks(async ({ signal }) => {
  const url = 'data:text/plain,' + 'abc'.repeat(20000)
  const response = await fetch(url, { signal })
  return response.ok ? response.body : { errno: response.status }
})
process.stdout.write(await run({ wasm, imports: { read_chunk } }))
JS
)
```

Expect `value ok 60000`. In a browser, substitute a URL that the host
allows and omit `wasm` to load the sibling module. The adapter opens a
fresh source on the first request in each run. It accepts a byte stream,
`null` for an empty body or an errno. A rejected open or read rejects
the run. The [adapter](poll_stream.js) holds one incoming chunk at a time,
preserves a leading BOM and returns at most 4096 UTF-8 bytes per reply.
It skips empty network chunks and joins scalars split across reads.
Malformed or incomplete UTF-8 gives `err 84`. Overlapping reads on the
same adapter give `err 16`. Use separate adapters for independent streams.

If a read loses a race, its pending bytes stay with the reader for the next
call. The opener receives the run's lifetime signal so it can keep the
connection open between calls. Ending the run cancels any unfinished
reader and releases its lock, including when the guest returns early.

## Stream binary data

Use `byteChunks` to read a `ReadableStream<Uint8Array>` without UTF-8 decoding.
The [byte counter](../../../tests/compiler/wasm/poll/byte_stream.lyr) uses a
[byte destination](#exchange-bytes) and requests one piece per future.

```lyren
let read_chunk : mut (vec u8) -> result u32 u32 / alloc, async, net, state
```

Each `(future (read_chunk data)).await` appends the next piece. Process it
before calling `vec.truncate 0 data` to reuse the buffer. An empty reply
gives `ok 0` at EOF. The adapter skips empty chunks from the source.

After [setup](poll.md#prepare-the-example), try this offline example.
The source contains 70,001 bytes of `ff`, which would fail UTF-8 validation.

```bash
bytes=tests/compiler/wasm/poll/byte_stream.lyr
"$lyr" build --dialect full --wasm-poll --js "$bytes" --out "$out/byteStream.wasm"
(
  cd "$out"
  node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises'
import { byteChunks, run } from './byteStream.js'

const wasm = await readFile('./byteStream.wasm')
const read_chunk = byteChunks(
  () => new Response(new Uint8Array(70001).fill(255)).body,
  { chunkSize: 4096 },
)
process.stdout.write(await run({ wasm, imports: { read_chunk } }))
JS
)
```

Expect `value ok 70001`. The opener can also return `response.body` from
`fetch`, `null` or an errno. Both stream adapters share the cancellation
and concurrency rules [above](#read-a-stream). Each binary reply owns its
bytes. The adapter retains the unread part of the current source chunk.

`chunkSize` defaults to 4096. Use an integer from 1 to 16384. A smaller
limit helps when the guest arena is small. Leave space for vector growth
if a short piece arrives before a full one. An allocation failure returns
`err 12`. The example stops on error.

By default, `byteChunks` returns a short read as soon as bytes arrive.
For bulk transfers, use `byteChunks(open, { coalesce: true })` to wait for
`chunkSize` bytes or EOF. The last piece can be short. The next call
returns zero bytes. A read that loses a race keeps its partial buffer for
the next call. Leave coalescing off if the sender waits for a response
before sending more bytes.

Streaming bounds the size of each reply. The
[instruction budget](../../compiler/backends/wasm/README.md#poll-module)
still applies across all polls in the run. How much data fits depends
on the work per byte and the number of requests. The
[copy test](../../../tests/compiler/wasm/poll/write.test.mjs) combines
32,768 inputs of 256 bytes into 2,048 writes of 4096 bytes in one run.

For a [manual host](#supply-a-host), the Wasm is identical.

```bash
"$lyr" build --dialect full --wasm-poll "$bytes" --out "$out/byteBare.wasm"
cmp "$out/byteStream.wasm" "$out/byteBare.wasm"
```

Treat each call to `read_chunk` as one request with reply tag 2. Keep
the reader open between requests. At each suspension, obtain one piece
before resuming `poll`. Return its length at operation 18 and its bytes
at 19. Return zero length only at EOF. Operation 20 releases the current
reply. Close the reader when the program ends or the run is cancelled.

## Write a stream

Use `byteSink` with `byteChunks` to copy a binary response. The
[copy example](../../../tests/compiler/wasm/poll/write.lyr) passes a view
of the current chunk to `send`. It waits for the write before reusing its
vector, then awaits `finish` at EOF. These are ordinary named imports.

```lyren
let send : bytes -> result u32 u32 / async, io

let finish : () -> result () u32 / async, io
```

After [setup](poll.md#prepare-the-example), try this offline example.

```bash
copy=tests/compiler/wasm/poll/write.lyr
"$lyr" build --dialect full --wasm-poll --js "$copy" --out "$out/write.wasm"
(
  cd "$out"
  node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises'
import { byteChunks, byteSink, run } from './write.js'

const wasm = await readFile('./write.wasm')
const read_chunk = byteChunks(
  () => new Response(new Uint8Array(70001)).body, { coalesce: true },
)
const sink = byteSink(() => {
  let received = 0
  return new WritableStream({
    write(chunk) { received += chunk.length },
    close() { console.log('received', received) },
  })
})
const imports = { read_chunk, send: sink.write, finish: sink.close }
process.stdout.write(await run({ wasm, imports }))
JS
)
```

Expect `received 70001` followed by `value ok 70001`. Each write resolves
with its byte count after the destination accepts it. An empty write
sends an empty chunk. Only `close` ends the stream, including for empty input.

The [adapter](poll_sink.js) opens a fresh `WritableStream<Uint8Array>` on
the first write or close of each run. The opener receives `{ signal }`
and can return a stream or an errno, directly or through a Promise.
A rejected open, write or close rejects the run. An overlapping call
returns `err 16`. A call after close or abort returns `err 32`.

If an active write loses a race or the run ends before close, the adapter
signals cancellation to the opener, aborts the stream and releases its lock.
Use the signal to stop pending I/O. A write may already have reached its
destination, so the adapter never retries it.

## Stop a run

Pass `signal: controller.signal` to `run` and call `controller.abort(reason)`
to stop waiting. An already aborted signal prevents startup. During a
suspension, `run` rejects with the same reason and terminates the group's
workers. This cannot preempt synchronous Wasm or undo external writes.
Forward each request's `signal` to a one-shot operation such as `fetch`.
Use `lifetime` for a resource shared by several requests in one run.

## Supply a host

Run the [setup](poll.md#prepare-the-example) first. The first build writes
only Wasm. The second adds type declarations. The [TypeScript
host](../../../tests/compiler/wasm/poll/join_host.mts) imports those types
and runs the first module without any generated JavaScript.

| Type | What it describes |
| --- | --- |
| `HostImports` | The two callbacks used by this program. Both can return Promises. |
| `PollImports` | The synchronous Wasm imports `env.control` and `env.write`. |
| `PollExports` | The guest entry point `poll(ticket)`. |

This host handles just the two calls in [imports.lyr](../../../tests/compiler/wasm/poll/imports.lyr).
Let the sum finish first by delaying the text until the next turn of the
Node event loop.

```bash
input=tests/compiler/wasm/poll/imports.lyr
"$lyr" build --dialect full --wasm-poll "$input" --out "$out/namedOnly.wasm"
"$lyr" build --dialect full --wasm-poll --types "$input" --out "$out/bareImports.wasm"
cmp "$out/namedOnly.wasm" "$out/bareImports.wasm"
cp tests/compiler/wasm/poll/join_host.mts "$out/"
(
  cd "$out"
  node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises'
import { runJoin } from './join_host.mts'

const module = await WebAssembly.compile(await readFile('./namedOnly.wasm'))
const text = Promise.withResolvers()
const imports = {
  fetch_text(path) { return path === '/test' ? text.promise : { errno: 2 } },
  async count_after(a, b) {
    setImmediate(() => text.resolve('hello'))
    return a + b
  },
}
process.stdout.write(await runJoin(module, imports))
JS
)
```

Expect `value (ok "hello", 13)`. The guest joins in argument order.
After running the [JS example](#generate-javascript) in the same shell,
`cmp "$out/named.wasm" "$out/namedOnly.wasm"` should exit silently.
Node runs the example without checking types. To check it against the
generated declarations, follow [Check the examples](poll.md#check-the-examples).

### Two requests and two tickets

1. The host calls `poll(0)`. The guest submits both calls through
   `env.control`. The host records each request under its own ID and queues
   its callback. When the guest runs out of work, `poll` returns a ticket.
2. The sum resolves to 13. The host saves the reply and calls `poll(ticket)`.
   The guest asks which request finished, reads the sum and releases that
   request. The text is still pending, so the guest returns a new ticket.
3. The text arrives. The host resumes with the new ticket. The guest reads
   the UTF-8 bytes, releases the request, writes the result and returns 0.

A **request ID** selects a reply. A **ticket** resumes the whole instance
once. Keep all calls to `poll` in one loop. Passing a request ID as a
ticket or resuming from inside an import can trap.

This small host uses `Promise.race` for two requests. For longer runs,
timers and cancellation, see the [generated driver](poll.js) and its
[ready queue](poll_promises.js). A losing task in a Lyren `race` can
release its request before the callback finishes. Ignore a late reply
even if the guest has reused the ID.

### Control operations

Import `env.write(byte)` and synchronous `env.control(op, a, b) -> i32`.
The only export without workers is `poll(ticket) -> i32`. See the
[file example](files.md#supply-a-host) for a single read and the
[tests](../../../tests/compiler/wasm/poll/imports.mjs) for unsigned replies.

Use a fresh argument list and empty byte buffer at operation 14. Decode
only names and text arguments as UTF-8. Tag 1 denotes `u32`, 2 bytes,
3 text, 4 a boolean (0 or 1), 5 unit and 6 `i32`. Add 10 for a plain
return type. Tags below 10 allow an errno. All operands are i32.
Return zero unless specified.

| Op | Action |
| --- | --- |
| 14 | Start request `a` with reply tag `b`. |
| 15 | Append byte `a` to the buffer. |
| 21 | Decode the buffer as the callback name and clear it. |
| 22 | Append the decoded text to the arguments and clear the buffer. |
| 25 | Append a copy of the raw bytes to the arguments and clear the buffer. |
| 23 | Append scalar `a` of tag `b`. Interpret a `u32` as `a >>> 0`. |
| 16 | Submit request `a`. Schedule the callback outside the import. |
| 1 | If `b < 1000000000`, wait for a reply or a timer of `a >>> 0` seconds and `b` ns. Otherwise wait for any reply if `a = 0` or the direct file call if `a = -1`. |
| 17 | Return the ready request ID, 0 for a timer or the [elapsed time](#timed-replies) on request. Direct calls skip this step. |
| 18 | Return a negated errno, byte length or 0 for a scalar or unit. |
| 19 | Return byte `b` of reply `a`. |
| 24 | Return the scalar word for reply `a`. |
| 20 | Release or cancel request `a`. Its ID can be reused immediately. |

For [binary calls](../../../tests/compiler/wasm/poll/binary.test.mjs),
operation 25 also ends an empty argument. Reply tag 2 needs a byte length
at operation 18 and the raw bytes at 19, just as for a file read.
The host never receives a guest address.

Only operation 1 suspends for timers or host calls. Keep each request
separate from the [single-use poll ticket](poll.md#host-contract). Resume
once with the ticket after a reply or timer is ready. Keep other replies
queued and release only the call named by operation 20. Never reenter
`poll` from an import.

### Timed replies

Suppose a 300 ms timer starts alongside a request. The reply takes 200 ms
and starts another timer for 200 ms. The first timer has 100 ms left, so
it fires first. Both [generated hosts](poll.md#choose-a-host) measure the
time while the timer is pending. They keep the original alarm when its
remaining interval matches the next wait. If the deadline has already
passed, deliver the timer first and leave the reply queued.

A custom host can return the request ID directly for operation 17. This
leaves the guest clock unchanged. To count elapsed time when a reply wins
against a timer, use the following sequence within the same call to `poll`.

| Guest call | Host result |
| --- | --- |
| `control(17, 0, 1)` | Return −1 to report a partial wait, 0 for the timer or the ID alone. Only −1 leads to the next three calls. |
| `control(17, 1, 0)` | Whole seconds elapsed since the start of this wait, as a `u32`. |
| `control(17, 2, 0)` | Additional nanoseconds, from 0 through 999,999,999. |
| `control(17, 0, 0)` | The ready request ID. A wait without a timer asks only for this ID. |

Sample once per reply and count each interval once, even if the alarm
survives multiple replies. The [guest](../../generate/poll_promises.lyr)
rejects a partial wait that reaches or exceeds the deadline. The
[clock tests](../../../tests/compiler/wasm/poll/clock.mjs) exercise both
forms of operation 17.

## Test browser I/O

The `components` job checks the generated declarations and runs the
[Playwright test](../../../tests/compiler/wasm/poll/browser.mjs) on loopback
in Chromium, Firefox and WebKit. It checks 80,000 bytes of UTF-8,
70,001 raw bytes copied to a writable stream, a worker alongside a read,
a 404, cancellation and a page timer during a stream of immediate replies.

After `./x boot`, run from the repository root in Bash with Node.js 24
and Corepack. The tools stay in a private directory. On Linux, CI adds
`--with-deps` to the browser install to get system libraries. Skip that
install if the matching engines are already present.

```bash
set -euo pipefail
web=$(mktemp -d .work/poll-browser.XXXXXXXX)
cp tests/compiler/wasm/poll/{browser.mjs,package.json,pnpm-lock.yaml} "$web/"
(cd "$web" && corepack pnpm@12.23.0 install --frozen-lockfile --ignore-scripts)
PATH="$PWD/$web/node_modules/.bin:$PATH" node --test tests/compiler/wasm/poll/types.mjs
"$web/node_modules/.bin/playwright" install --only-shell chromium firefox webkit
node --test "$web/browser.mjs"
```

Expect one passing type check and three passing browser tests. If an
engine is missing, rerun the install with the Playwright binary in `$web`.
