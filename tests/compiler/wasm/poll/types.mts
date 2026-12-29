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
// @ts-expect-error A wait gets a numeric duration.
run({ wait: async (seconds: string) => {} })
// @ts-expect-error A clock must return milliseconds synchronously.
run({ now: async () => 0 })
// @ts-expect-error The result is the transcript, not a numeric main value.
const wrong: Promise<number> = run()

import { run as parallel } from './parallel.js'
import type { PollImports as WorkerImports, PollExports as WorkerExports } from './typed.d.ts'

const answer: Promise<string> = parallel({ ...options, now: () => 0, maxWorkers: 2 })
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

const bytes: BinaryImports = {
  async exchange(data, n, { signal }) {
    if (signal.aborted) return { errno: 125 }
    return data.subarray(0, n)
  },
}
const exchanged: Promise<string> = binary({ imports: bytes })
fileHost.env.control(25, 0, 0)
local.env.control(25, 0, 0)
// @ts-expect-error The guest receives a count, the callback returns bytes.
binary({ imports: { exchange: data => data.length } })
// @ts-expect-error A binary argument is a Uint8Array.
binary({ imports: { exchange: (data: string) => new Uint8Array() } })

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
