import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync('.work/test-write-')
after(() => rmSync(dir, { recursive: true, force: true }))
const lyr = process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim()
const program = readFileSync('tests/compiler/wasm/poll/write.lyr', 'utf8')
writeFileSync(dir + '/package.json', '{"type":"module"}\n')

async function build(name, source = program, flags = []) {
  const path = dir + '/' + name
  writeFileSync(path + '.lyr', source)
  execFileSync(lyr, ['build', '--dialect', 'full', '--wasm-poll', '--js',
    ...flags, path + '.lyr', '--out', path + '.wasm'])
  const { run, byteChunks, byteSink } = await import(pathToFileURL(path + '.js'))
  const wasm = readFileSync(path + '.wasm')
  const sourceBytes = byteChunks(() => new Response(Uint8Array.of(0, 255, 128)).body,
    { chunkSize: 2 })
  return {
    byteChunks, byteSink,
    send: ({ write, close }, { read_chunk = sourceBytes, ...options } = {}) => run({
      wasm, imports: { read_chunk, send: write, finish: close }, ...options,
    }),
  }
}

const host = await build('write')

test('a reusable guest vector copies eight MiB within the poll budget', async () => {
  for (const size of [0, 3, 4, 5, 15, 16, 17, 70001, 8 * 1024 * 1024]) {
    const data = Buffer.alloc(size)
    // Cover every byte value and distinguish adjacent 4096-byte chunks.
    for (let i = 0; i < size; i++) data[i] = (i + Math.floor(i / 4096)) % 256
    const read_chunk = host.byteChunks(() => new Response(data).body)
    const parts = []
    let closed = false
    const sink = host.byteSink(() => new WritableStream({
      write(chunk) { parts.push(chunk) },
      close() { closed = true },
    }))
    assert.equal(await host.send(sink, { read_chunk }), 'value ok ' + size + '\n')
    assert.deepEqual(Buffer.concat(parts), data)
    assert.equal(closed, true)
  }
})

test('writes and close apply backpressure', { timeout: 5000 }, async () => {
  const started = Promise.withResolvers(), blocked = Promise.withResolvers()
  const closing = Promise.withResolvers(), flushed = Promise.withResolvers()
  const parts = []
  const stream = new WritableStream({
    write(chunk) {
      parts.push([...chunk])
      started.resolve()
      if (parts.length === 1) return blocked.promise
    },
    close() { closing.resolve(); return flushed.promise },
  })
  const sink = host.byteSink(() => stream)
  let finished = false, calls = 0
  const result = host.send({
    ...sink, write(...args) { calls++; return sink.write(...args) },
  }).finally(() => { finished = true })
  await started.promise
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(calls, 1)
  blocked.resolve()
  await closing.promise
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(parts, [[0, 255], [128]])
  assert.equal(finished, false)
  flushed.resolve()
  assert.equal(await result, 'value ok 3\n')
  assert.equal(stream.locked, false)
})

test('a lost race aborts the sink without retrying', { timeout: 15000 }, async () => {
  const raced = await build('race', `let env.core.(
  num.(u32), result.(err, result), task.(async, future, race), text.(bytes),
)

let send : bytes -> result u32 u32 / async, io

let pass_time : u32 -> u32 -> () / async

let timeout : () -> result u32 u32 :=
  | () -> err 125

let main :=
  | () -> (
    let first := future (send (bytes "a"));
    let timer := future (pass_time 1 0; timeout ());
    let answer := (race (first, timer)).await;
    (answer, send (bytes "b"))
  )
`)
  const started = Promise.withResolvers(), cancelled = Promise.withResolvers()
  const blocked = Promise.withResolvers()
  const stream = new WritableStream({
    write() { started.resolve(); return blocked.promise },
    abort: cancelled.resolve,
  })
  let opens = 0
  const sink = raced.byteSink(({ signal }) => {
    opens++
    signal.addEventListener('abort', () => blocked.resolve(), { once: true })
    return stream
  })
  const output = await raced.send(sink, { wait: () => started.promise })
  assert.equal(output, 'value (err 125, err 32)\n')
  await cancelled.promise
  assert.equal(opens, 1)
  assert.equal(stream.locked, false)
})

test('overlapping calls are busy and an explicit close ends the sink', async () => {
  const signal = new AbortController().signal
  const options = { signal, lifetime: new AbortController().signal }
  const parts = []
  const sink = host.byteSink(() => new WritableStream({
    write(chunk) { parts.push([...chunk]) },
  }))
  await assert.rejects(sink.write(undefined, options), TypeError)
  const first = sink.write(new Uint8Array(), options)
  assert.deepEqual(await sink.close(options), { errno: 16 })
  assert.equal(await first, 0)
  assert.equal(await sink.close(options), undefined)
  assert.deepEqual(await sink.write(Uint8Array.of(1), options), { errno: 32 })
  assert.deepEqual(parts, [[]])
})

test('a read error aborts unfinished output and releases the writer', async () => {
  let reads = 0, aborted = 0
  const stream = new WritableStream({
    abort() { aborted++ },
    close: assert.fail,
  })
  const read_chunk = () => reads++ ? { errno: 5 } : Uint8Array.of(255)
  const output = await host.send(host.byteSink(() => stream), { read_chunk })
  assert.equal(output, 'value err 5\n')
  assert.equal(aborted, 1)
  assert.equal(stream.locked, false)
})

test('worker runs sharing an adapter each get their own writer', async () => {
  const worker = await build('parallel', program, ['--workers'])
  const outputs = []
  const sink = worker.byteSink(async () => {
    const output = []
    outputs.push(output)
    return new WritableStream({ write(chunk) { output.push(...chunk) } })
  })
  const runs = [0, 1].map(maxWorkers => worker.send(sink, { maxWorkers }))
  assert.deepEqual(await Promise.all(runs), ['value ok 3\n', 'value ok 3\n'])
  assert.deepEqual(outputs, [[0, 255, 128], [0, 255, 128]])
})

test('open errno reaches Lyren and rejected writes or close reject run', async () => {
  assert.equal(await host.send(host.byteSink(() => ({ errno: 28 }))), 'value err 28\n')
  for (const operation of ['open', 'write', 'close']) {
    const error = new Error(operation)
    const stream = new WritableStream({ [operation]() { throw error } })
    const sink = host.byteSink(() => {
      if (operation === 'open') throw error
      return stream
    })
    await assert.rejects(host.send(sink), e => e === error)
    assert.equal(stream.locked, false)
  }
})

test('abort while opening discards the late sink', { timeout: 5000 }, async () => {
  const controller = new AbortController()
  const opened = Promise.withResolvers(), pending = Promise.withResolvers()
  const cancelled = Promise.withResolvers()
  const sink = host.byteSink(({ signal }) => {
    opened.resolve(signal)
    return pending.promise
  })
  const run = host.send(sink, { signal: controller.signal })
  const opening = await opened.promise
  const reason = new Error('stop')
  controller.abort(reason)
  await assert.rejects(run, e => e === reason)
  assert.equal(opening.reason, reason)
  const stream = new WritableStream({ write: assert.fail, abort: cancelled.resolve })
  pending.resolve(stream)
  assert.equal(await cancelled.promise, reason)
  assert.equal(stream.locked, false)
})
