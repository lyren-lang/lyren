// Only serve the generated modules and fixtures.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { after, test } from 'node:test'
import { chromium, firefox, webkit } from 'playwright'

const dir = mkdtempSync('.work/browser-poll-')
after(() => rmSync(dir, { recursive: true, force: true }))
const lyr = process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim()
const files = new Map()
serve('step', '--wasm-core', 'tests/compiler/wasm/core/step.lyr')
serve('locks', '--wasm-poll', 'tests/compiler/wasm/poll/workers.lyr', true)
serve('plain', '--wasm-jspi', 'tests/compiler/wasm/poll/no_calls.lyr')
const pairs = readFileSync('tests/compiler/schedules/pairs.lyr', 'utf8')
writeFileSync(dir + '/pairs.lyr', `let env.core.(
  bool.(bool, decide_bool, false), effect.(state), mem.(mut, ref), num.(u32),
  result.(err, ok), task.(async, future, scope, spawn),
)
` + pairs)
serve('pairs', '--wasm-poll', dir + '/pairs.lyr', true)
const pause = `addEventListener('message', ${pausePair}, { once: true })\n`
files.set('/pairs.worker.js', pause + files.get('/pairs.worker.js'))
for (const name of ['stream', 'parallel', 'byte_stream', 'write', 'frames', 'jspi']) {
  const parallel = name === 'parallel'
  const target = name === 'jspi' ? '--wasm-jspi' : '--wasm-poll'
  const input = parallel ? 'stream' : name === 'jspi' ? 'frames' : name
  const source = readFileSync('tests/compiler/wasm/poll/' + input + '.lyr', 'utf8')
  const path = dir + '/' + name
  const program = parallel ? source
    .replace('async, future', 'async, future, scope, spawn')
    .replace('-> receive 0', `-> with (scope 2) (
    let first := spawn (future (u32 40));
    let x := first.await;
    let a := spawn (future (x + 2));
    let b := receive 0;
    (a.await, b)
  )`) : source
  writeFileSync(path + '.lyr', program)
  serve(name, target, path + '.lyr', parallel)
}
// Simulate a stale script next to a newly deployed guest.
files.set('/mixed.js', files.get('/frames.js'))
files.set('/mixed.wasm', files.get('/stream.wasm'))
files.set('/partial.js', files.get('/frames.js'))
// Deliver messageerror inside a child just after it confirms the handshake.
files.set('/unreadable.js', files.get('/parallel.js'))
files.set('/unreadable.wasm', files.get('/parallel.wasm'))
files.set('/unreadable.worker.js', files.get('/parallel.worker.js') + `
  addEventListener('message', () => {
    dispatchEvent(new MessageEvent('messageerror'))
  }, { once: true })
`)

function serve(name, target, source, parallel = false) {
  const path = dir + '/' + name
  execFileSync(lyr, [
    'build', '--dialect', 'full', target, '--js', ...(parallel ? ['--workers'] : []),
    source, '--out', path + '.wasm',
  ])
  for (const suffix of parallel ? ['.js', '.wasm', '.worker.js'] : ['.js', '.wasm']) {
    files.set('/' + name + suffix, readFileSync(path + suffix))
  }
}

// The first task writes a pair. Stop between its stores until the reader
// and the other writer have both queued on the real lock.
function pausePair(event) {
  event.stopImmediatePropagation()
  const { gate, first, timers } = event.data
  if (timers) Atomics.waitAsync = undefined
  function advance() {
    Atomics.add(gate, 0, 1)
    Atomics.notify(gate, 0)
  }
  function until(n) {
    for (;;) {
      const count = Atomics.load(gate, 0)
      if (count >= n) return
      if (Atomics.wait(gate, 0, count, 5000) === 'timed-out') {
        throw new Error('Pair stalled at step ' + count)
      }
    }
  }
  if (first) {
    const exchange = Atomics.exchange
    Atomics.exchange = (...args) => {
      Atomics.exchange = exchange
      const old = exchange(...args)
      advance()
      until(3)
      return old
    }
  } else {
    until(1)
    // Count the first suspension in each Worker, even if its timer retries.
    const [target, key] = timers ? [globalThis, 'setTimeout'] : [Atomics, 'waitAsync']
    const wait = target[key]
    target[key] = (...args) => {
      target[key] = wait
      const queued = wait(...args)
      if (timers || queued.async) advance()
      return queued
    }
  }
}

// Send a separate test message before the generated host starts its handshake.
async function runContendedPair(timers) {
  const { run } = await import('/pairs.js')
  const gate = new Int32Array(new SharedArrayBuffer(4))
  const Original = Worker
  let started = 0
  globalThis.Worker = class extends Original {
    constructor(...args) {
      super(...args)
      this.postMessage({ gate, timers, first: started++ === 0 })
    }
  }
  try {
    return [await run({ maxWorkers: 3 }), Atomics.load(gate, 0)]
  } finally {
    globalThis.Worker = Original
  }
}

const data = Buffer.from('あ𠮷\0'.repeat(10000))
const binary = Buffer.alloc(70001, 255)
const server = createServer((req, res) => {
  if (req.url !== '/local') {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
  }
  if (req.url === '/' || req.url === '/local') {
    return res.setHeader('Content-Type', 'text/html').end('<!doctype html>')
  }
  if (files.has(req.url)) {
    const type = req.url.endsWith('.js') ? 'text/javascript' : 'application/wasm'
    return res.setHeader('Content-Type', type).end(files.get(req.url))
  }
  if (req.url === '/text') {
    res.write(data.subarray(0, 2))
    return setImmediate(() => res.end(data.subarray(2)))
  }
  if (req.url === '/partial.wasm') {
    res.setHeader('Content-Type', 'application/wasm')
    return res.write(files.get('/frames.wasm').subarray(0, 16))
  }
  if (req.url === '/bytes') return res.end(binary)
  if (req.url === '/unfinished') return res.write('partial')
  res.writeHead(404).end()
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
after(() => {
  server.close()
  server.closeAllConnections()
})

for (const engine of [chromium, firefox, webkit]) {
  test(engine.name() + ' frames, fetch, workers and cancellation', { timeout: 30000 }, async t => {
    const browser = await engine.launch()
    t.after(() => browser.close())
    const page = await browser.newPage()
    const children = []
    page.on('worker', worker => children.push(new URL(worker.url()).pathname))
    const origin = 'http://127.0.0.1:' + server.address().port
    const runLocks = options => page.evaluate(async options => {
      const { run } = await import('/locks.js')
      return run(options)
    }, options)
    const expected = 'value ((31, 2, 3), (31, 5, 6))\n'
    await page.goto(origin + '/local')
    assert.equal(await page.evaluate(() => crossOriginIsolated), false)
    await assert.rejects(runLocks(), /require SharedArrayBuffer/)
    assert.equal(await runLocks({ maxWorkers: 0 }), expected)
    assert.deepEqual(children, [])
    await page.goto(origin)
    for (const maxWorkers of [0, 1, 3]) {
      assert.equal(await runLocks({ maxWorkers }), expected)
      assert.deepEqual(children, Array(maxWorkers).fill('/locks.worker.js'))
      children.length = 0
    }
    for (const timers of [false, true]) {
      const pair = await page.evaluate(runContendedPair, timers)
      assert.deepEqual(pair, ['value (true, (31, 62))\n', 3])
      assert.deepEqual(children, Array(3).fill('/pairs.worker.js'))
      children.length = 0
    }
    const step = await page.evaluate(async () => {
      const { instantiate, withSlice } = await import('/step.js')
      const app = await instantiate()
      return withSlice(app, 'u32', 1, xs => {
        xs.copyFrom(new Uint32Array([0xffffffff]))
        return [app.advance(0.125, 0.5), app.first(xs)]
      })
    })
    assert.deepEqual(step, [[1, 0.625], 0xffffffff])
    const decoded = await page.evaluate(async () => {
      const { run, textChunks } = await import('/stream.js')
      const results = []
      const buffers = [
        new SharedArrayBuffer(7),
        new ArrayBuffer(7, { maxByteLength: 9 }),
      ]
      for (const buffer of buffers) {
        const bytes = new Uint8Array(buffer)
        // Invalid delimiters surround AあB. Split inside the three-byte scalar.
        bytes.set([255, 65, 0xe3, 0x81, 0x82, 66, 255])
        const read_chunk = textChunks(() => new ReadableStream({
          start(controller) {
            controller.enqueue(bytes.subarray(1, 3))
            controller.enqueue(bytes.subarray(3, 6))
            controller.close()
          },
        }))
        const imports = { read_chunk }
        results.push(await run({ imports }))
        bytes[3] = 255
        results.push(await run({ imports }))
      }
      return results
    })
    assert.deepEqual(decoded, [
      'value ok 5\n', 'value err 84\n', 'value ok 5\n', 'value err 84\n',
    ])
    const copied = await page.evaluate(async () => {
      const { run, byteChunks, byteSink } = await import('/write.js')
      const frame = document.body.appendChild(document.createElement('iframe'))
      const Bytes = frame.contentWindow.Uint8Array
      const part = Bytes.of(7, 255, 128, 9).subarray(1, 3)
      const pull = byteChunks(() => new ReadableStream({
        start(controller) {
          controller.enqueue(part)
          controller.close()
        },
      }))
      const output = []
      const sink = byteSink(() => new WritableStream({
        write(chunk) { output.push(...chunk) },
      }))
      let first = true
      const value = await run({ imports: {
        read_chunk(options) {
          if (!first) return pull(options)
          first = false
          return part
        },
        send(chunk, options) { return sink.write(new Bytes(chunk), options) },
        finish: sink.close,
      } })
      frame.remove()
      return [value, output]
    })
    assert.deepEqual(copied, ['value ok 4\n', [255, 128, 255, 128]])
    const mismatch = await page.evaluate(async () => {
      const { run } = await import('/mixed.js')
      return run().catch(error => error.message)
    })
    assert.match(mismatch, /Incompatible Lyren async host/)
    const interrupted = await page.evaluate(async () => {
      const { run } = await import('/partial.js')
      const stop = new AbortController()
      const reason = new Error('page closed')
      const read = Response.prototype.arrayBuffer
      // Abort after the headers arrive, while the body is still pending.
      Response.prototype.arrayBuffer = function () {
        const pending = read.call(this)
        stop.abort(reason)
        return pending
      }
      try {
        return await run({ signal: stop.signal }).catch(error => error === reason)
      } finally {
        Response.prototype.arrayBuffer = read
      }
    })
    assert.equal(interrupted, true)
    const frames = await page.evaluate(async () => {
      const { run } = await import('/frames.js')
      const times = [], calls = []
      const output = await run({ fuel: 'per-poll', imports: {
        async elapsed(delta) {
          const ms = await new Promise(requestAnimationFrame)
          times.push(ms)
          return ms + delta
        },
        blend(ms, weight) {
          calls.push([ms, weight])
          return weight + 0.5
        },
      } })
      return { times, calls, output }
    })
    assert.deepEqual(frames.calls, [[frames.times[0] + 0.5, 0.5], [frames.times[1] + 0.5, 1]])
    assert.equal(frames.output, 'value 0x1.8p+0\n')
    const jspi = await page.evaluate(async () => {
      const { run } = await import('/jspi.js')
      if (!WebAssembly.Suspending || !WebAssembly.promising) {
        return run().catch(error => error.message.includes('--wasm-poll') && 'unsupported')
      }
      const imports = {
        async elapsed(delta) {
          await new Promise(requestAnimationFrame)
          return delta + 0.125
        },
        blend: (ms, weight) => ms + weight,
      }
      const plain = await import('/plain.js')
      return [await run({ imports }), await plain.run()]
    })
    if (engine === chromium || jspi !== 'unsupported') assert.deepEqual(jspi, [1.75, 42])
    const results = await page.evaluate(async () => {
      const stream = await import('/stream.js')
      const parallel = await import('/parallel.js')
      const bytes = await import('/byte_stream.js')
      const from = (url, chunks = stream.textChunks) => chunks(async ({ signal }) => {
        const response = await fetch(url, { signal })
        return response.ok ? response.body : { errno: response.status }
      })
      const imports = { read_chunk: from('/text') }
      const single = await stream.run({ imports })
      const pair = await parallel.run({ imports })
      const read_chunk = from('/bytes', open =>
        bytes.byteChunks(open, { coalesce: true }))
      const raw = await bytes.run({ imports: { read_chunk } })
      // Even without a signal, let the page run a task during a stream of
      // already-resolved replies. Bound the stream so starvation fails at EOF.
      let ready = false, reads = 0
      const chunk = new Uint8Array(4096)
      await bytes.run({ imports: { async read_chunk() {
        if (++reads === 1) setTimeout(() => { ready = true }, 0)
        return ready || reads > 256 ? new Uint8Array() : chunk
      } } })
      if (!ready || reads > 256) throw new Error('Reached EOF before the page timer ran')
      // A single coalesced reply can itself take many immediately ready reads.
      let yielded = false, pulls = 0
      const tiny = bytes.byteChunks(() => new ReadableStream({
        pull(controller) {
          if (++pulls === 1) setTimeout(() => { yielded = true }, 0)
          if (pulls > 1024) controller.close()
          else controller.enqueue(Uint8Array.of(42))
        },
      }), { coalesce: true })
      const total = await bytes.run({ imports: { read_chunk: tiny } })
      if (!yielded) throw new Error('Reached EOF before the page timer ran')
      if (total !== 'value ok 1024\n') throw new Error('Lost coalesced bytes')
      const copy = await import('/write.js')
      let size = 0, writes = 0, closed = false
      const output = new WritableStream({
        write(chunk) {
          if (!chunk.every(b => b === 255)) throw new Error('Corrupt output')
          size += chunk.length
          writes++
        },
        close() { closed = true },
      })
      const sink = copy.byteSink(() => output)
      const copied = await copy.run({
        imports: { read_chunk, send: sink.write, finish: sink.close },
      })
      const missing = await stream.run({ imports: { read_chunk: from('/missing') } })
      const stop = new AbortController()
      const next = from('/unfinished')
      let calls = 0, lifetime
      const task = stream.run({
        signal: stop.signal,
        imports: { read_chunk(options) {
          lifetime = options.lifetime
          const result = next(options)
          if (++calls === 2) stop.abort(new Error('page closed'))
          return result
        } },
      })
      const cancelled = await task.catch(error => error === stop.signal.reason)
      return [single, pair, raw, copied, size, writes, closed, output.locked,
        missing, cancelled, lifetime.aborted]
    })
    assert.deepEqual(results, [
      'value ok ' + data.length + '\n', 'value (42, ok ' + data.length + ')\n',
      'value ok ' + binary.length + '\n', 'value ok ' + binary.length + '\n',
      binary.length, Math.ceil(binary.length / 4096), true, false,
      'value err 404\n', true, true,
    ])
    assert.deepEqual(children, ['/parallel.worker.js'])
    const unreadable = await page.evaluate(async () => {
      const { run } = await import('/unreadable.js')
      return run({ imports: { read_chunk: () => '' } }).catch(error => error.message)
    })
    assert.equal(unreadable, 'Invalid worker message')
  })
}
