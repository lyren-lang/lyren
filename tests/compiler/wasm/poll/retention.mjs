// Run in a separate Node process with --expose-gc. See compat.test.mjs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setImmediate } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { promiseHooks } from 'node:v8'
import { Worker } from 'node:worker_threads'

// The application can keep a Promise pending after its run was cancelled.
const pending = Promise.withResolvers()
const refs = []

async function collect() {
  // A newly created WeakRef keeps its target alive through the current turn.
  for (let i = 0; i < 4; i++) {
    await setImmediate()
    globalThis.gc()
  }
}

async function cancel(prefix) {
  const { run } = await import(pathToFileURL(prefix + '.js'))
  const wasm = readFileSync(prefix + '.wasm')
  const stop = new AbortController()
  const started = Promise.withResolvers()
  function wait() {
    started.resolve()
    return pending.promise
  }
  let argument
  const imports = {
    next_frame: wait,
    exchange(data) {
      assert.deepEqual(Array.from(data), [0, 255])
      argument = new WeakRef(data.buffer)
      return wait()
    },
  }
  refs.push([prefix + ' imports', new WeakRef(imports)])
  const task = run({ wasm, signal: stop.signal, imports, wait })
  await started.promise
  if (prefix.endsWith('binary')) {
    await collect()
    assert.equal(argument.deref(), undefined, prefix + ' pending argument')
  }
  const reason = { stopped: true }
  refs.push([prefix + ' reason', new WeakRef(reason)])
  stop.abort(reason)
  await assert.rejects(task, error => error === reason)
}

// Repeating the same import can skip name decoding. A short string should
// still release the scratch buffer used for a previous large argument.
async function textInputs(prefix) {
  const { run } = await import(pathToFileURL(prefix + '.js'))
  const wasm = readFileSync(prefix + '.wasm')
  const large = '𠮷'.repeat(3000)
  const seen = []
  let scratch
  const decode = TextDecoder.prototype.decode
  TextDecoder.prototype.decode = function (input, ...rest) {
    if (input?.byteLength === 12000) scratch = new WeakRef(input.buffer)
    return decode.call(this, input, ...rest)
  }
  try {
    const imports = {
      large: () => large,
      async count(text) {
        seen.push(text)
        if (text === 'x') {
          await collect()
          assert.ok(scratch)
          assert.ok(!scratch.deref(), prefix + ' text scratch')
        }
        return text.length
      },
    }
    assert.equal(await run({ wasm, imports }), 'value (6000, 1, 1)\n')
    assert.deepEqual(seen, [large, 'x', 'y'])
  } finally {
    TextDecoder.prototype.decode = decode
  }
}

// A saved lifetime can retain the receiver of a method call via the lazy
// stack of its default AbortError, even after a successful return.
const finished = []
async function finish(prefix) {
  const { run } = await import(pathToFileURL(prefix + '.js'))
  const host = { run }
  refs.push([prefix + ' receiver', new WeakRef(host)])
  const wasm = readFileSync(prefix + '.wasm')
  const imports = { next_frame(_n, { lifetime }) {
    finished.push(lifetime)
    return 0
  } }
  const result = await host.run({ wasm, imports })
  assert.equal(result, prefix.endsWith('jspiHeartbeat') ? 0 : 'value 0\n')
  assert.equal(finished.at(-1).aborted, true)
}

// Direct stream imports can hand an unfinished pull to the next request.
// A Promise per expired deadline would accumulate until the first byte.
async function deadlines(prefix) {
  const { run, byteChunks } = await import(pathToFileURL(prefix + '.js'))
  const wasm = readFileSync(prefix + '.wasm')
  const waiting = Promise.withResolvers()
  let source, pulls = 0, timers = 0
  const stream = new ReadableStream({
    start(c) { source = c },
    pull() { pulls++ },
  }, { highWaterMark: 0 })
  const imports = { read_chunk: byteChunks(() => stream) }
  const promises = []
  const stop = promiseHooks.onInit(p => promises.push(new WeakRef(p)))
  const task = run({ wasm, imports, maxWorkers: 0, fuel: 'per-poll', async wait() {
    if (++timers === 1000) waiting.resolve()
  } })
  try {
    await Promise.race([waiting.promise, task])
    await collect()
    assert.equal(timers, 1000)
    assert.equal(pulls, 1)
    const live = promises.filter(ref => ref.deref()).length
    assert.ok(live < timers, prefix + ' retained ' + live + ' Promises')
  } finally {
    stop()
    source.enqueue(Uint8Array.of(42))
    source.close()
  }
  assert.equal(await task, 'value ok 1\n')
  assert.equal(stream.locked, false)
}

// A read can lose many races before its source produces a single byte.
// Keep the first Promise, but let each new caller replace the old signal.
async function replayRead(prefix) {
  const { byteChunks } = await import(pathToFileURL(prefix + '.js'))
  const run = new AbortController()
  const lifetime = run.signal
  let source
  const stream = new ReadableStream({ start(c) { source = c } })
  const next = byteChunks(() => stream)
  const lost = []
  function lose() {
    const stop = new AbortController()
    const reason = { expired: true }
    lost.push(new WeakRef(stop.signal), new WeakRef(reason))
    const reply = next({ signal: stop.signal, lifetime })
    stop.abort(reason)
    return reply
  }
  const first = lose()
  for (let i = 0; i < 32; i++) lose()
  const options = { signal: lifetime, lifetime }
  const current = next(options)
  await collect()
  assert.equal(lost.filter(ref => ref.deref()).length, 0, prefix + ' lost reads')
  assert.deepEqual(await next(options), { errno: 16 })
  source.enqueue(Uint8Array.of(42))
  source.close()
  assert.deepEqual(await first, Uint8Array.of(42))
  assert.deepEqual(await current, Uint8Array.of(42))
  assert.deepEqual(await next(options), new Uint8Array())
  run.abort()
  assert.equal(stream.locked, false)
}

// Applications may keep both a reusable adapter and a finished run's signal.
// Neither should keep a replayable reply after the reader has been released.
const retained = []
async function readOnce(prefix, coalesce) {
  const { run, byteChunks } = await import(pathToFileURL(prefix + '.js'))
  const wasm = readFileSync(prefix + '.wasm')
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(Uint8Array.of(128, 0))
      if (coalesce) controller.close()
    },
  })
  const next = byteChunks(() => stream, { coalesce })
  const imports = { async exchange(_, n, options) {
    const chunk = await next(options)
    retained.push([next, options.lifetime])
    refs.push([prefix + (coalesce ? ' at EOF' : ' before EOF'), new WeakRef(chunk)])
    return chunk
  } }
  refs.push([prefix + ' finished import', new WeakRef(imports.exchange)])
  assert.equal(await run({ wasm, imports }), 'value (ok 2, some 0, some 128)\n')
  assert.equal(stream.locked, false)
}

// A saved cancellation signal can keep the default AbortError's stack alive.
const losers = []
async function race(prefix, timeout) {
  const { run } = await import(pathToFileURL(prefix + '.js'))
  const wasm = readFileSync(prefix + '.wasm')
  const imports = {
    count(data, { signal }) {
      refs.push([prefix + ' bytes', new WeakRef(data)])
      if (!timeout) return 5
      losers.push(signal)
      return pending.promise
    },
  }
  function wait(s, ns, signal) {
    if (timeout) return setImmediate()
    losers.push(signal)
    return pending.promise
  }
  const label = prefix + (timeout ? ' request' : ' timer')
  refs.push([label + ' imports', new WeakRef(imports)])
  refs.push([label + ' callback', new WeakRef(imports.count)])
  refs.push([label + ' wait', new WeakRef(wait)])
  const now = () => 0
  const readFile = () => assert.fail('unexpected file request')
  refs.push([label + ' clock', new WeakRef(now)])
  refs.push([label + ' file', new WeakRef(readFile)])
  const result = await run({ wasm, imports, wait, now, readFile })
  assert.equal(result, timeout ? 'value 42\n' : 'value 5\n')
}

// Keep the adapter and the run signal alive. A closed sink only needs to
// remember that it cannot be reopened, even if opening itself failed.
async function writeOnce(prefix, outcome) {
  const { byteSink } = await import(pathToFileURL(prefix + '.js'))
  const sink = byteSink(({ signal }) => {
    refs.push([prefix + ' opener ' + outcome, new WeakRef(signal)])
    if (outcome === 'refused') return { errno: 28 }
    if (outcome === 'failed') throw new Error('opening')
    return new WritableStream()
  })
  const run = new AbortController()
  const options = { lifetime: run.signal, signal: new AbortController().signal }
  retained.push([sink.write, run.signal])
  const chunk = Uint8Array.of(1)
  if (outcome === 'failed') await assert.rejects(sink.write(chunk, options), /opening/)
  else if (outcome === 'refused') {
    assert.deepEqual(await sink.write(chunk, options), { errno: 28 })
  } else {
    assert.equal(await sink.write(chunk, options), 1)
    if (outcome === 'closed') await sink.close(options)
  }
  if (outcome !== 'aborted') {
    assert.deepEqual(await sink.write(chunk, options), { errno: 32 })
  }
  run.abort('finished')
}

// A slow opener may ignore cancellation. Its first write is still needed
// before cancellation, but no stream can receive those bytes afterwards.
async function abortOpening(prefix, target) {
  const { byteSink } = await import(pathToFileURL(prefix + '.js'))
  const opening = Promise.withResolvers()
  const sink = byteSink(() => opening.promise)
  const request = new AbortController(), run = new AbortController()
  const options = { signal: request.signal, lifetime: run.signal }
  let chunk = new Uint8Array(16384)
  const ref = new WeakRef(chunk.buffer)
  const write = sink.write(chunk, options)
  chunk = undefined
  await collect()
  assert.ok(ref.deref())
  const stop = target === 'request' ? request : run
  stop.abort(target)
  await collect()
  assert.ok(!ref.deref(), prefix + ' unsent bytes after ' + target + ' abort')
  let reason
  opening.resolve(new WritableStream({
    write: assert.fail,
    abort(value) { reason = value },
  }))
  assert.deepEqual(await write, { errno: 32 })
  assert.equal(reason, target)
}

// Keep a pending request's signals and original error without reading its lazy stack.
const failures = []
async function workerFailure(prefix, mode) {
  const { run } = await import(pathToFileURL(prefix + '.js'))
  const host = { run }
  refs.push([mode + ' host', new WeakRef(host)])
  const wasm = readFileSync(prefix + '.wasm')
  const caller = new AbortController()
  let request, exited
  const imports = { pause(options) {
    request = options
    failures.push(options)
    return pending.promise
  } }
  const send = Worker.prototype.postMessage
  Worker.prototype.postMessage = function (message, ...rest) {
    if (!message.snapshot) return send.call(this, message, ...rest)
    refs.push([mode + ' Worker', new WeakRef(this)])
    refs.push(['worker module', new WeakRef(message.module)])
    refs.push(['worker lock table', new WeakRef(message.words.buffer)])
    exited = new Promise(resolve => this.once('exit', resolve))
    if (mode === 'exit') return void this.terminate()
    this.emit('message', mode === 'invalid' ? {} : { error: 'first failure' })
    // Neither a later failure nor a caller abort may replace the first reason.
    this.emit('message', { error: 'second failure' })
    caller.abort('too late')
  }
  try {
    const task = host.run({ wasm, imports, signal: caller.signal })
    await assert.rejects(task, error => {
      assert.equal(error.name, mode === 'invalid' ? 'TypeError' : 'Error')
      if (mode === 'exit') assert.match(error.message, /Worker exited early/)
      else {
        const message = mode === 'invalid' ? 'Invalid worker result' : 'first failure'
        assert.equal(error.message, message)
      }
      assert.equal(request.signal.reason, error)
      assert.equal(request.lifetime.reason, error)
      return true
    })
    await exited
  } finally {
    Worker.prototype.postMessage = send
  }
}

for (const prefix of process.argv.slice(2)) {
  if (prefix.endsWith('read_deadlines')) {
    await deadlines(prefix)
    continue
  }
  if (prefix.endsWith('text_inputs')) {
    await textInputs(prefix)
    continue
  }
  if (prefix.endsWith('workerExit')) {
    for (const mode of ['exit', 'invalid', 'child']) await workerFailure(prefix, mode)
    const { any } = AbortSignal
    try {
      AbortSignal.any = undefined
      await workerFailure(prefix, 'child')
    } finally {
      AbortSignal.any = any
    }
    continue
  }
  if (prefix.endsWith('Deadline')) {
    await race(prefix, false)
    await race(prefix, true)
    continue
  }
  await cancel(prefix)
  if (prefix.endsWith('Heartbeat')) await finish(prefix)
  if (prefix.endsWith('binary')) {
    await replayRead(prefix)
    await readOnce(prefix, false)
    await readOnce(prefix, true)
    await abortOpening(prefix, 'request')
    await abortOpening(prefix, 'run')
    for (const outcome of ['closed', 'aborted', 'refused', 'failed']) {
      await writeOnce(prefix, outcome)
    }
  }
}
await collect()
const kept = refs.filter(([, ref]) => ref.deref()).map(([name]) => name)
assert.equal(finished.length, 3)
for (const signal of finished) assert.equal(signal.reason.name, 'AbortError')
assert.equal(failures.length, 4)
for (const { signal } of failures) {
  assert.equal(signal.aborted, true)
  assert.ok(signal.reason.stack.startsWith(String(signal.reason)))
}
assert.equal(losers.length, 4)
for (const signal of losers) {
  assert.equal(signal.aborted, true)
  assert.equal(signal.reason.name, 'AbortError')
}
assert.equal(retained.length, 12)
for (const [adapter, lifetime] of retained) {
  assert.equal(typeof adapter, 'function')
  assert.equal(lifetime.aborted, true)
}
pending.reject(new Error('late rejection'))
await setImmediate()
assert.deepEqual(kept, [])
