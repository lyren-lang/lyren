import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { getEventListeners } from 'node:events'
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

test('a direct byte read only copies the source once', async t => {
  const source = Uint8Array.of(255, 0, 42)
  const read_chunk = host.byteChunks(() => new ReadableStream({
    start(c) { c.enqueue(source); c.close() },
  }))
  const arrays = t.mock.method(globalThis, 'Uint8Array')
  const parts = []
  const result = await host.send({
    write(chunk) { parts.push(...chunk); return chunk.length },
    close() {},
  }, { read_chunk })
  assert.equal(result, 'value ok 3\n')
  assert.deepEqual(parts, [255, 0, 42])
  const copies = arrays.mock.calls.map(call => call.arguments[0])
    .filter(from => ArrayBuffer.isView(from) && from.byteLength === source.length)
  assert.equal(copies.length, 1)
  assert.equal(copies[0], source)
})

for (const state of ['pending', 'settled']) {
  test('replaying a ' + state + ' read preserves transferred bytes', async () => {
    const run = new AbortController()
    const first = new AbortController()
    const lifetime = run.signal
    let source
    const stream = new ReadableStream({ start(c) { source = c } })
    const read = host.byteChunks(() => stream, { chunkSize: 1 })
    const original = read({ signal: first.signal, lifetime })
    const supply = () => source.enqueue(Uint8Array.of(42, 17))
    if (state === 'settled') {
      supply()
      await original
    }
    first.abort()
    const retry = read({ signal: lifetime, lifetime })
    if (state === 'pending') supply()
    const part = await original
    assert.equal(part[0], 42)
    part[0] = 7
    structuredClone(part, { transfer: [part.buffer] })
    assert.equal((await retry)[0], 42)
    assert.equal((await read({ signal: lifetime, lifetime }))[0], 17)
    run.abort()
    assert.equal(stream.locked, false)
  })
}

test('a cancellable byte read keeps its turn beside a run-wide read', async () => {
  const run = new AbortController()
  const lifetime = run.signal
  const open = () => new ReadableStream({
    start(c) { c.enqueue(Uint8Array.of(42)); c.close() },
  })
  const first = host.byteChunks(open)
  const second = host.byteChunks(open)
  const order = []
  await Promise.all([
    first({ signal: new AbortController().signal, lifetime }).then(() => order.push(1)),
    second({ signal: lifetime, lifetime }).then(() => order.push(2)),
  ])
  run.abort()
  assert.deepEqual(order, [1, 2])
})

test('a direct read isolates a reply already promised to a caller', async () => {
  const prelude = program.slice(0, program.indexOf('let main :='))
    .replace('async, future', 'async, future, race')
  const app = await build('sharedReply', prelude + `
let main :=
  | () -> (
    let data := mut (vec.empty_in desk ());
    let _ := finish ();
    let read := future (read_chunk data);
    let timer := future (pass_time 1 0; timeout ());
    let won := (race (read, timer)).await;
    (won, vec.pop data)
  )

let pass_time : u32 -> u32 -> () / async

let timeout : () -> result u32 u32 :=
  | () -> err 125

let read_chunk : mut (vec u8) -> result u32 u32 / alloc, async, io, state

let finish : () -> result () u32 / async, io
`)
  for (const pending of [false, true]) {
    let source, reply, samples = 0
    const stream = new ReadableStream({ start(c) { source = c } })
    const read_chunk = app.byteChunks(() => stream)
    const supply = () => source.enqueue(Uint8Array.of(42))
    const result = await app.send({
      async close({ lifetime }) {
        const stop = new AbortController()
        const first = read_chunk({ signal: stop.signal, lifetime })
          .then(value => { reply = value })
        if (pending) setImmediate(supply)
        else {
          supply()
          await first
        }
        stop.abort()
      },
    }, {
      read_chunk,
      wait: () => new Promise(() => {}),
      now() {
        // The second sample falls between queuing and consuming the reply.
        if (++samples === 2) reply[0] = 7
        return 0
      },
    })
    assert.equal(reply[0], 7)
    assert.equal(result, 'value (ok 1, some 42)\n')
    assert.equal(stream.locked, false)
  }
})

test('a reusable guest vector copies eight MiB within the poll budget', async () => {
  for (const size of [0, 3, 4, 5, 15, 16, 17, 31, 32, 33, 70001, 8 * 1024 * 1024]) {
    const data = Buffer.alloc(size)
    // Cover every byte value and distinguish adjacent 4096-byte chunks.
    for (let i = 0; i < size; i++) data[i] = (i + Math.floor(i / 4096)) % 256
    const read_chunk = host.byteChunks(() => new Response(data).body)
    const parts = []
    let closed = false
    const sink = host.byteSink(() => new WritableStream({
      write(chunk) {
        assert.equal(chunk.buffer.byteLength, chunk.length)
        parts.push(chunk)
      },
      close() { closed = true },
    }))
    assert.equal(await host.send(sink, { read_chunk }), 'value ok ' + size + '\n')
    assert.deepEqual(Buffer.concat(parts), data)
    assert.equal(closed, true)
  }
})

test('coalescing 256-byte reads copies eight MiB within the poll budget', async () => {
  const data = new Uint8Array(8 * 1024 * 1024)
  for (let i = 0; i < data.length; i++) data[i] = i + (i >>> 8) + (i >>> 16)
  let offset = 0, copied = 0, writes = 0, closed = false
  const read_chunk = host.byteChunks(() => new ReadableStream({
    pull(controller) {
      if (offset === data.length) return controller.close()
      controller.enqueue(data.subarray(offset, offset + 256))
      offset += 256
    },
  }), { coalesce: true })
  const sink = host.byteSink(() => new WritableStream({
    write(chunk) {
      assert.deepEqual(chunk, data.subarray(copied, copied + chunk.length))
      copied += chunk.length
      writes++
    },
    close() { closed = true },
  }))
  assert.equal(await host.send(sink, { read_chunk }), 'value ok 8388608\n')
  assert.equal(copied, data.length)
  assert.equal(writes, 2048)
  assert.equal(closed, true)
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

const race = `let env.core.(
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
`

test('a lost race aborts the sink without retrying', { timeout: 15000 }, async () => {
  const raced = await build('race', race)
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
  const output = await raced.send({
    ...sink,
    write(chunk, options) {
      // Run cleanup could otherwise hide a lock left by the losing write.
      assert.equal(stream.locked, false)
      options.signal.addEventListener('abort', e => e.stopImmediatePropagation())
      return sink.write(chunk, options)
    },
  }, { wait: () => started.promise })
  assert.equal(output, 'value (err 125, err 32)\n')
  await cancelled.promise
  assert.equal(opens, 1)
  assert.equal(stream.locked, false)
})

for (const mode of ['poll', 'workers']) {
  test(mode + ' direct writes need only one signal for the sink lifetime', async t => {
    const web = mode === 'poll' ? host : await build('direct', program, ['--workers'])
    const parts = []
    const stream = new WritableStream({ write(chunk) { parts.push(...chunk) } })
    const sink = web.byteSink(() => stream)
    const follow = t.mock.method(AbortSignal, 'any')
    let i = 0
    const read_chunk = () => i < 4 ? Uint8Array.of(i++) : new Uint8Array()
    assert.equal(await web.send(sink, { read_chunk }), 'value ok 4\n')
    assert.deepEqual(parts, [0, 1, 2, 3])
    assert.equal(stream.locked, false)
    assert.equal(follow.mock.callCount(), 1)
  })

  test(mode + ' can transfer EOF and read again without reopening', async () => {
    const web = mode === 'poll' ? host : await build('eof', program, ['--workers'])
    for (const source of [null, new ReadableStream({ start(c) { c.close() } })]) {
      let opens = 0
      const next = web.byteChunks(() => { opens++; return source })
      const result = await web.send({ write: assert.fail, close() {} }, {
        async read_chunk(options) {
          const end = await next(options)
          assert.equal(end.length, 0)
          structuredClone(end, { transfer: [end.buffer] })
          return next(options)
        },
      })
      assert.equal(result, 'value ok 0\n')
      assert.equal(opens, 1)
    }
  })

  test(mode + ' can transfer every byte argument before the next call', async () => {
    const flags = mode === 'poll' ? [] : ['--workers']
    const echo = await build(mode + 'Transfer', program, flags)
    const sizes = [16384, 16384, 13000, 1, 13000, 32, 33, 64, 4096, 4095, 4096]
    const parts = sizes.map((n, i) => new Uint8Array(n).fill(255 - i))
    const received = []
    let index = 0
    const result = await echo.send({
      async write(chunk) {
        await Promise.resolve()
        const size = chunk.length
        assert.equal(chunk.buffer.byteLength, size)
        received.push(structuredClone(chunk, { transfer: [chunk.buffer] }))
        assert.equal(chunk.byteLength, 0)
        return size
      },
      close() {},
    }, { read_chunk: () => parts[index++] ?? new Uint8Array() })
    assert.equal(result, 'value ok ' + sizes.reduce((a, b) => a + b) + '\n')
    assert.equal(received.length, parts.length)
    for (const [i, chunk] of received.entries()) assert.deepEqual(chunk, parts[i])
  })

  test(mode + ' stops a sink when a ready write loses at the deadline', async () => {
    const flags = mode === 'poll' ? [] : ['--workers']
    const raced = await build(mode + 'Deadline', race, flags)
    for (const elapsed of [999, 1000]) {
      let time = 0
      const parts = []
      const stream = new WritableStream({
        write(chunk) {
          parts.push(...chunk)
          time = elapsed
        },
      })
      const output = await raced.send(raced.byteSink(() => stream), {
        now: () => time,
        wait: () => new Promise(() => {}),
      })
      if (elapsed < 1000) {
        assert.equal(output, 'value (ok 1, ok 1)\n')
        assert.deepEqual(parts, [97, 98])
      } else {
        assert.equal(output, 'value (err 125, err 32)\n')
        assert.deepEqual(parts, [97])
      }
      assert.equal(stream.locked, false)
    }
  })
}

test('an abort listener cannot replace a losing write before cleanup', async () => {
  const lifetime = new AbortController().signal
  const first = new AbortController()
  const events = []
  const stream = new WritableStream({
    write(chunk) { events.push(...chunk) },
    abort(reason) { events.push(reason) },
  })
  const sink = host.byteSink(() => stream)
  let retry
  first.signal.addEventListener('abort', event => {
    event.stopImmediatePropagation()
    retry = sink.write(Uint8Array.of(2), { signal: lifetime, lifetime })
  })
  const options = { signal: first.signal, lifetime }
  assert.equal(await sink.write(Uint8Array.of(1), options), 1)
  first.abort('lost')
  assert.deepEqual(await retry, { errno: 32 })
  assert.deepEqual(events, [1, 'lost'])
  assert.equal(stream.locked, false)
})

test('successive writes drop old listeners but keep watching the run', async () => {
  const run = new AbortController()
  const lifetime = run.signal
  const stream = new WritableStream()
  const sink = host.byteSink(() => stream)
  const signals = [lifetime, new AbortController().signal, new AbortController().signal]
  for (const signal of signals) {
    assert.equal(await sink.write(Uint8Array.of(1), { signal, lifetime }), 1)
  }
  assert.equal(getEventListeners(signals[1], 'abort').length, 0)
  run.abort()
  assert.equal(stream.locked, false)
  for (const signal of signals) {
    assert.equal(getEventListeners(signal, 'abort').length, 0)
  }
})

test('a sink counts the bytes of the view sent to the writer', async () => {
  class Packet extends Uint8Array {
    get byteLength() { return 0 }
  }
  const signal = new AbortController().signal
  const options = { signal, lifetime: signal }
  const sink = host.byteSink(() => new WritableStream({
    write(chunk) { assert.deepEqual([...chunk], [1, 2]) },
  }))
  assert.equal(await sink.write(new Packet([1, 2]), options), 2)
  await sink.close(options)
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

for (const stage of ['callback', 'source', 'sink']) {
  test(stage + ' delivers the first errno without rereading it', async () => {
    let reads = 0
    const error = () => ({ get errno() { return ++reads } })
    const sink = host.byteSink(stage === 'sink' ? error : assert.fail)
    let read_chunk
    if (stage === 'source') read_chunk = host.byteChunks(error)
    if (stage === 'callback') read_chunk = error
    assert.equal(await host.send(sink, { read_chunk }), 'value err 1\n')
    assert.equal(reads, 1)
  })
}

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

test('aborting while acquiring a writer prevents both write and close', async () => {
  for (const operation of ['write', 'close']) {
    const run = new AbortController(), call = new AbortController()
    const options = { signal: call.signal, lifetime: run.signal }
    for (const signal of [options.signal, options.lifetime]) {
      signal.addEventListener('abort', event => event.stopImmediatePropagation())
    }
    const events = []
    const reason = new Error('stop')
    class Sink extends WritableStream {
      getWriter() {
        const writer = super.getWriter()
        const stop = operation === 'write' ? call : run
        stop.abort(reason)
        return writer
      }
    }
    const stream = new Sink({
      write() { events.push('write') },
      close() { events.push('close') },
      abort(error) { events.push(error) },
    })
    const sink = host.byteSink(() => stream)
    const result = operation === 'write'
      ? await sink.write(Uint8Array.of(1), options) : await sink.close(options)
    assert.deepEqual(events, [reason])
    assert.equal(stream.locked, false)
    assert.deepEqual(result, { errno: 32 })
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
