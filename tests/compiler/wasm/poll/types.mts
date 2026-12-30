// Check beside the generated app.js, app.d.ts and raw.d.ts.
import { run, type RunOptions } from './app.js'
import type { PollImports, PollExports } from './raw.d.ts'

const options: RunOptions = {
  wasm: new Uint8Array(8),
  signal: new AbortController().signal,
  now: () => performance.now(),
  wait: async (seconds, nanos) => {
    const ms: number = seconds * 1000 + nanos / 1_000_000
    await new Promise<void>(resolve => setTimeout(resolve, ms))
  },
}
const result: Promise<string> = run(options)
// @ts-expect-error The timer-only module has no env.control to renew its budget.
run({ fuel: 'per-poll' })
const envImports: PollImports = {
  env: {
    wait(s, ns) { console.log(s >>> 0, ns) },
    write(byte) { console.log(byte) },
  },
}
declare const module: WebAssembly.Module
const instance = new WebAssembly.Instance(module, envImports)
const { poll } = instance.exports as PollExports
const ticket: number = poll(0)
// @ts-expect-error Poll tickets must be numbers.
poll('0')
// @ts-expect-error No JS entry point is declared for a bare instance.
type RawRun = typeof import('./raw.d.ts').run
// @ts-expect-error Only a custom host drives the raw poll entry.
type AppExports = import('./app.js').PollExports
// @ts-expect-error Worker opcodes are private to the generated host.
type WorkerOperation = import('./parallel.js').PollOperation
// @ts-expect-error JS accepts callbacks, not synchronous Wasm imports.
type NamedImports = import('./named.js').PollImports
// @ts-expect-error A wait gets a numeric duration.
run({ wait: async (seconds: string) => {} })
// @ts-expect-error A clock must return milliseconds synchronously.
run({ now: async () => 0 })
// @ts-expect-error The result is the transcript, not a numeric main value.
const wrong: Promise<number> = run()

import { run as parallel } from './parallel.js'
import {
  run as jspi, type HostImports as JspiImports, type RunOptions as FrameOptions,
} from './jspi.js'
import { run as plain, type RunOptions as PlainOptions } from './plain.js'
import type { PollImports as WorkerImports, PollExports as WorkerExports } from './typed.d.ts'

const answer: Promise<string> = parallel({ ...options, now: () => 0, maxWorkers: 2 })
const clock: JspiImports = {
  elapsed: async (delta, { signal }) => signal.aborted ? 0 : delta,
  blend: (ms, weight) => ms + weight,
}
const frameOptions: FrameOptions = { imports: clock, signal: options.signal }
const tick: Promise<number> = jspi(frameOptions)
// The unused declaration in no_calls.lyr needs no callback.
const loaded: Promise<number> = plain()
const noCallbacks: PlainOptions = { wasm: new Uint8Array() }
plain(noCallbacks)
plain({ signal: options.signal })
plain({ imports: {} })
// @ts-expect-error No JSPI build takes Worker settings.
plain({ maxWorkers: 0 })
// @ts-expect-error The frame loop has reachable callbacks.
jspi()
// @ts-expect-error Supplying Wasm bytes does not supply the frame callbacks.
jspi({ wasm: new Uint8Array() })
// @ts-expect-error The JSPI host must supply both callbacks.
jspi({ imports: { elapsed: clock.elapsed } })
// @ts-expect-error No poll fuel is available on the native Wasm stack.
jspi({ imports: clock, fuel: 'total' })
parallel({ ...options, fuel: 'per-poll' })
const local: WorkerImports = {
  env: {
    control(op, a, b) {
      if (op === 12) return 0
      if (op === 1) { console.log(a >>> 0, b); return 0 }
      throw new Error('Unexpected worker command')
    },
    write(byte) { console.log(byte) },
  },
}
declare const workerModule: WebAssembly.Module
const child = new WebAssembly.Instance(workerModule, local).exports as WorkerExports
const pc: number = child.pc.value
child.sp.value = pc
const memory: ArrayBufferLike = child.memory.buffer
// @ts-expect-error The default ABI has no worker controls.
run({ maxWorkers: 1 })
// @ts-expect-error Control replies are synchronous.
local.env.control = async () => 0

import { run as read } from './read.js'
import type { PollImports as FileImports, PollExports as FileExports } from './files.d.ts'

const readFile = async (path: string, { signal }: { signal: AbortSignal }) => {
  if (path !== 'hello.txt') return { errno: 2 }
  const response = await fetch('./hello.txt', { signal })
  return new Uint8Array(await response.arrayBuffer())
}
const text: Promise<string> = read({ readFile })
read({ readFile, fuel: 'per-poll' })
const viaWorker: Promise<string> = parallel({ readFile })
const fileHost: FileImports = {
  env: {
    control(op, id, arg) { return op === 19 ? arg : id },
    write(byte) { console.log(byte) },
  },
}
declare const files: FileExports
// @ts-expect-error File replies are bytes or an errno.
read({ readFile: async () => 'text' })
// @ts-expect-error No worker memory is exposed by the file ABI.
files.memory
// @ts-expect-error Only workers can launch a child.
fileHost.env.control(3, 0, 0)
// @ts-expect-error Await the Promise outside of the raw Wasm import.
fileHost.env.control = async () => 0

import { run as binary, type HostImports as BinaryImports } from './binary.js'
import type { HostImports as ManualBinary } from './bareBinary.d.ts'
import type { HostImports as WorkerBinary } from './workerBinary.js'

const bytes: BinaryImports = {
  async exchange(data, n, { signal }) {
    if (signal.aborted) return { errno: 125 }
    await fetch('/upload', { method: 'POST', body: data.subarray(0, n), signal })
    return data.subarray(0, n)
  },
}
const exchanged: Promise<string> = binary({ imports: bytes })
const sharedReply: BinaryImports['exchange'] = data =>
  new Uint8Array(new SharedArrayBuffer(data.length))
const manualExchange: ManualBinary['exchange'] = bytes.exchange
const workerExchange: WorkerBinary['exchange'] = bytes.exchange
fileHost.env.control(25, 0, 0)
local.env.control(25, 0, 0)
// @ts-expect-error The guest receives a count, the callback returns bytes.
binary({ imports: { exchange: data => data.length } })
// @ts-expect-error A binary argument is a Uint8Array.
binary({ imports: { exchange: (data: string) => new Uint8Array() } })

import { run as frames, type HostImports as FrameImports } from './frames.js'
import type { HostImports as BareFrames } from './bareFrames.d.ts'

const frameImports: FrameImports = {
  async elapsed(delta) { return 16.125 + delta },
  blend(ms, weight) { return ms * weight },
}
const manualFrames: BareFrames = frameImports
const rendered: Promise<string> = frames({ imports: frameImports })

// A manual host can choose the receiver. Generated hosts call functions directly.
type Timer = { base: number }
const timer = {
  base: 1,
  now(this: Timer) { return this.base },
  wait(this: Timer) { this.base++ },
  elapsed(this: Timer, delta: number) { return this.base + delta },
  unavailable(this: Timer) { return { errno: this.base } },
}
const customElapsed: BareFrames['elapsed'] = timer.elapsed
const bound = { ...frameImports, elapsed: timer.elapsed.bind(timer) }
frames({ imports: bound, now: timer.now.bind(timer) })
jspi({ imports: bound })
// @ts-expect-error Poll does not pass a receiver to elapsed.
frames({ imports: { ...frameImports, elapsed: timer.elapsed } })
// @ts-expect-error JSPI calls the same callback without a receiver.
jspi({ imports: { ...clock, elapsed: timer.elapsed } })
// @ts-expect-error Worker callbacks run as plain functions on the parent.
const unboundExchange: WorkerBinary['exchange'] = timer.unavailable
// @ts-expect-error The clock does not receive the options object as this.
run({ now: timer.now })
// @ts-expect-error The Worker parent calls wait without a receiver.
parallel({ wait: timer.wait })
// @ts-expect-error A file callback also needs binding inside imports.
read({ imports: { readFile: timer.unavailable } })

frames({ imports: frameImports, fuel: 'total' })
frames({ imports: frameImports, fuel: 'per-poll' })
// @ts-expect-error No mode removes the budget within a poll.
frames({ imports: frameImports, fuel: 'unlimited' })
fileHost.env.control(26, 0, 0)
local.env.control(26, 0, 0)
// @ts-expect-error A plain f64 reply must be a number.
frames({ imports: { ...frameImports, elapsed: async () => '16.625' } })
// @ts-expect-error The f32 weight is a number.
frames({ imports: { ...frameImports, blend: (ms: number, weight: string) => ms } })

import {
  run as output, byteChunks as source, byteSink, type HostImports as SinkImports,
} from './write.js'
import { byteSink as workerSink } from './parallel.js'

const sink = byteSink(async ({ signal }) => {
  if (signal.aborted) return { errno: 125 }
  return new WritableStream<Uint8Array>()
})
const outputImports: SinkImports = {
  read_chunk: source(() => null), send: sink.write, finish: sink.close,
}
const writing: Promise<string> = output({ imports: outputImports })
const fromWorkerSink: typeof sink = workerSink(() => new WritableStream<Uint8Array>())
// @ts-expect-error The sink invokes its opener as a plain function.
byteSink(timer.unavailable)
// @ts-expect-error A byte sink cannot write strings.
byteSink(() => new WritableStream<string>())
// @ts-expect-error The guest expects a byte count from send.
output({ imports: { ...outputImports, send: sink.close } })

import { run as named, type HostImports } from './named.js'
import type { HostImports as BareImports } from './bareImports.d.ts'

const imports: HostImports = {
  async fetch_text(path, { signal }) {
    if (signal.aborted) return { errno: 125 }
    return path.toUpperCase()
  },
  count_after: (a, b) => a + b,
}
const manualImports: BareImports = imports
const joined: Promise<string> = named({ imports })
// @ts-expect-error Required host operations come from the Lyren declarations.
named()
// @ts-expect-error A synchronous result still has to match the declaration.
named({ imports: { ...imports, count_after: () => 'oops' } })
// @ts-expect-error A result string u32 needs text or an errno.
named({ imports: { ...imports, fetch_text: async () => false } })
// @ts-expect-error Missing count_after.
named({ imports: { fetch_text: imports.fetch_text } })
// @ts-expect-error Only the declared host operations are available.
imports.undeclared()

import { run as stream, textChunks } from './stream.js'
import { textChunks as workerChunks } from './parallel.js'

const read_chunk = textChunks(async ({ signal }) => {
  const response = await fetch('./stream', { signal })
  return response.ok ? response.body : { errno: response.status }
})
const reading: Promise<string> = stream({ imports: { read_chunk }, signal: options.signal })
const fromWorker: typeof read_chunk = workerChunks(() => null)
// @ts-expect-error Stream openers also run without a receiver.
textChunks(timer.unavailable)
// @ts-expect-error A stream supplies byte chunks.
textChunks(() => new ReadableStream<string>())
// @ts-expect-error A complete string belongs in a regular named callback.
textChunks(async () => 'text')
// @ts-expect-error The caller passes the controller's signal.
stream({ imports: { read_chunk }, signal: new AbortController() })

import { byteChunks, run as readBytes } from './byteStream.js'
import { byteChunks as workerBytes } from './parallel.js'
import type { HostImports as ByteImports } from './byteOnly.d.ts'

const readBytesChunk = byteChunks(async ({ signal }) => {
  const response = await fetch('./data', { signal })
  return response.ok ? response.body : { errno: response.status }
}, { chunkSize: 1024, coalesce: true })
const byteImports: ByteImports = { read_chunk: readBytesChunk }
const { signal } = new AbortController()
const chunk = await readBytesChunk({ signal, lifetime: signal })
if (!('errno' in chunk)) new Response(chunk)
const received: Promise<string> = readBytes({ imports: byteImports })
const fromWorkerBytes: typeof readBytesChunk = workerBytes(() => null)
// @ts-expect-error A text chunk cannot fill a byte vector.
readBytes({ imports: { read_chunk } })
// @ts-expect-error A byte chunk cannot satisfy a text import.
stream({ imports: byteImports })
// @ts-expect-error The limit is a byte count.
byteChunks(() => null, { chunkSize: '512' })
// @ts-expect-error Coalescing takes an explicit boolean.
byteChunks(() => null, { coalesce: 'false' })
// @ts-expect-error A manual host supplies its own adapter.
type BareReader = typeof import('./byteOnly.d.ts').byteChunks
