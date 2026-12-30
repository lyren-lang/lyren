import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { getEventListeners } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync('.work/test-jspi-')
after(() => rmSync(dir, { recursive: true, force: true }))
const lyr = process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim()
const source = name => 'tests/compiler/wasm/poll/' + name + '.lyr'
const file = name => dir + '/' + name
writeFileSync(file('package.json'), '{"type":"module"}\n')

function compile(...args) {
  return spawnSync(lyr, ['build', '--dialect', 'full', '--wasm-jspi', ...args],
    { encoding: 'utf8' })
}

function build(name, ...flags) {
  const result = compile(...flags, source(name), '--out', file(name + '.wasm'))
  assert.equal(result.status, 0, result.stderr)
  return readFileSync(file(name + '.wasm'))
}

test('a full syntax tree needs no spare node for an absent future', async () => {
  // Three nodes per indirect call fill the tree to 65,520 nodes without
  // filling the call graph. See direct_limits in refused_modules.lyr.
  const calls = 'f 1, '.repeat(21829)
  writeFileSync(file('full.lyr'), `let env.core.num.(u32)
let rest := | (f : u32 -> u32) -> [${calls}1]
let main := | () -> u32 42
`)
  const result = compile('--js', file('full.lyr'), '--out', file('full.wasm'))
  assert.equal(result.status, 0, result.stderr)
  const { run } = await import(pathToFileURL(file('full.js')))
  assert.equal(await run({ wasm: readFileSync(file('full.wasm')) }), 42)
})

test('one promising main keeps a counter across 100,000 suspensions', async () => {
  const wasm = build('heartbeat', '--js')
  assert.deepEqual(build('heartbeat'), wasm)
  const module = new WebAssembly.Module(wasm)
  assert.deepEqual(WebAssembly.Module.imports(module), [
    { module: 'lyren:jspi', name: 'next_frame', kind: 'function' },
  ])
  assert.deepEqual(WebAssembly.Module.exports(module), [{ name: 'main', kind: 'function' }])
  const { run } = await import(pathToFileURL(file('heartbeat.js')))
  let calls = 0
  const imports = { async next_frame(n) {
    assert.equal(n, calls++)
    return Number(n < 100000)
  } }
  assert.equal(await run({ wasm, imports }), 100000)
  assert.equal(calls, 100001)
})

test('the Lyren clock agrees with synchronous stepping for 20,000 frames', async () => {
  const wasm = build('clock', '--js')
  const { run } = await import(pathToFileURL(file('clock.js')))
  let calls = 0
  const step = i => i % 2 ? 16.75 : 16.625
  const imports = { async delta({ signal }) {
    assert.equal(signal.aborted, false)
    return step(calls++)
  } }
  let expected = 0.125
  for (let i = 0; i < 20000; i++) expected += step(i)
  assert.equal(await run({ wasm, imports }), expected)
  assert.equal(calls, 20000)
})

test('fractional inputs and locals survive a wait, including a final import', async () => {
  const wasm = build('frames', '--js')
  const { run } = await import(pathToFileURL(file('frames.js')))
  let frame = 0
  const seen = []
  const imports = {
    async elapsed(delta) {
      assert.equal(delta, 0.5)
      return ++frame + 0.125
    },
    blend(ms, weight) {
      seen.push([ms, weight])
      return ms + weight
    },
  }
  assert.equal(await run({ wasm, imports }), 3.75)
  assert.deepEqual(seen, [[1.125, 0.5], [2.125, 1.625]])
})

test('u32 reaches a named host unsigned in both directions', async () => {
  writeFileSync(file('words.lyr'), `let env.core.(num.(u32), task.(async, future))

let main := | () -> (future (exchange 4294967295)).await

let exchange : u32 -> u32 / async, net
`)
  const result = compile('--js', file('words.lyr'), '--out', file('words.wasm'))
  assert.equal(result.status, 0, result.stderr)
  const { run } = await import(pathToFileURL(file('words.js')))
  const wasm = readFileSync(file('words.wasm'))
  const call = exchange => run({ wasm, imports: { exchange } })
  assert.equal(await call(n => n), 0xffffffff)
  assert.equal(await call(async n => n), 0xffffffff)
  assert.equal(await call(n => ({ then(resolve) { resolve(n) } })), 0xffffffff)
  await assert.rejects(call(() => -1), RangeError)
  await assert.rejects(call(async () => '1'), TypeError)
  await assert.rejects(run({ wasm, imports: {} }), /Missing JSPI import exchange/)
})

test('mixed JSPI inputs keep their order before the callback options', async () => {
  writeFileSync(file('mixed.lyr'), `let env.core.(num.(u32, f32, f64), task.(async, future))

let main :=
  | () -> (
    let first := (future (blend 0.125 4294967295 0.5)).await;
    blend 1.25 first 0.75
  )

let blend : f64 -> u32 -> f32 -> u32 / async, io
`)
  const result = compile('--js', file('mixed.lyr'), '--out', file('mixed.wasm'))
  assert.equal(result.status, 0, result.stderr)
  const { run } = await import(pathToFileURL(file('mixed.js')))
  const wasm = readFileSync(file('mixed.wasm'))
  const seen = []
  const imports = { async blend(...args) {
    const options = args.pop()
    assert.equal(options.signal, options.lifetime)
    assert.equal(options.signal.aborted, false)
    seen.push(args)
    return args[1] - 1
  } }
  assert.equal(await run({ wasm, imports }), 0xfffffffd)
  assert.deepEqual(seen, [[0.125, 0xffffffff, 0.5], [1.25, 0xfffffffe, 0.75]])
})

test('rejection ends one stack and leaves another instance runnable', async () => {
  const wasm = build('heartbeat', '--js')
  const { run } = await import(pathToFileURL(file('heartbeat.js')))
  const problem = new Error('lost frame')
  let lifetime
  const failed = run({ wasm, imports: {
    async next_frame(n, options) {
      lifetime = options.lifetime
      if (n === 2) throw problem
      return 1
    },
  } })
  const other = run({ wasm, imports: { next_frame: n => Number(n < 3) } })
  await assert.rejects(failed, reason => reason === problem)
  assert.equal(lifetime.aborted, true)
  assert.equal(await other, 3)
})

test('a rejection and an abort in the same turn keep the first reason', async () => {
  const wasm = build('heartbeat', '--js')
  const { run } = await import(pathToFileURL(file('heartbeat.js')))
  for (const first of ['reply', 'abort']) {
    const started = Promise.withResolvers()
    const reply = Promise.withResolvers()
    const stop = new AbortController()
    const problem = new Error('lost frame')
    const imports = { next_frame() {
      started.resolve()
      return reply.promise
    } }
    const task = run({ wasm, imports, signal: stop.signal })
    await started.promise
    if (first === 'reply') reply.reject(problem)
    stop.abort()
    if (first === 'abort') reply.reject(problem)
    const expected = first === 'reply' ? problem : stop.signal.reason
    await assert.rejects(task, reason => reason === expected)
  }
})

test('abort interrupts an uncooperative callback and discards a late reply',
  { timeout: 5000 }, async () => {
    const wasm = build('heartbeat', '--js')
    const { run } = await import(pathToFileURL(file('heartbeat.js')))
    const stop = new AbortController()
    const started = Promise.withResolvers()
    const reply = Promise.withResolvers()
    let calls = 0
    const imports = { next_frame(n, options) {
      calls++
      options.signal.addEventListener('abort', event => event.stopImmediatePropagation(),
        { once: true })
      started.resolve(options.signal)
      return reply.promise
    } }
    const task = run({ wasm, imports, signal: stop.signal })
    const active = await started.promise
    stop.abort(new Error('stop'))
    const turn = new Promise(resolve => setImmediate(resolve))
    await assert.rejects(Promise.race([task, turn]), e => e === stop.signal.reason)
    assert.equal(active.reason, stop.signal.reason)
    reply.resolve(1)
    await new Promise(resolve => setImmediate(resolve))
    await assert.rejects(run({ wasm, imports, signal: stop.signal }),
      reason => reason === stop.signal.reason)
    assert.equal(calls, 1)
  })

test('JSPI can finish and stop pending calls without AbortSignal.any', async t => {
  const wasm = build('heartbeat', '--js')
  const { run } = await import(pathToFileURL(file('heartbeat.js')))
  const { any } = AbortSignal
  t.after(() => { AbortSignal.any = any })
  AbortSignal.any = undefined
  const stop = new AbortController()
  const options = { wasm, signal: stop.signal }
  await assert.rejects(run(options), /Missing JSPI import next_frame/)
  assert.equal(getEventListeners(stop.signal, 'abort').length, 0)
  let lifetime
  const ready = { next_frame(n, options) { lifetime = options.signal; return 0 } }
  assert.equal(await run({ ...options, imports: ready }), 0)
  assert.ok(lifetime.aborted)
  assert.equal(stop.signal.aborted, false)
  assert.equal(getEventListeners(stop.signal, 'abort').length, 0)

  const reason = new Error('stop')
  const reply = Promise.withResolvers()
  const imports = { next_frame(n, options) {
    lifetime = options.signal
    lifetime.addEventListener('abort', e => e.stopImmediatePropagation())
    queueMicrotask(() => stop.abort(reason))
    setImmediate(() => reply.resolve(0))
    return reply.promise
  } }
  const task = run({ ...options, imports })
  await assert.rejects(Promise.race([task, reply.promise]), error => error === reason)
  assert.equal(lifetime.reason, reason)
  assert.equal(getEventListeners(stop.signal, 'abort').length, 0)
})

test('JSPI shares one abort listener and detaches it on success', async t => {
  const wasm = build('heartbeat', '--js')
  const { run } = await import(pathToFileURL(file('heartbeat.js')))
  const stop = new AbortController()
  const imports = { async next_frame(n) { return Number(n < 32) } }
  const listen = t.mock.method(AbortSignal.prototype, 'addEventListener')
  assert.equal(await run({ wasm, imports, signal: stop.signal }), 32)
  const waits = listen.mock.calls.filter(c => c.arguments[0] === 'abort')
  assert.equal(waits.length, 1)
  assert.equal(waits[0].this.aborted, false)
  assert.equal(getEventListeners(waits[0].this, 'abort').length, 0)
})

test('a browser yield shares the listener and clears the timer on abort',
  { timeout: 5000 }, async t => {
    const wasm = build('heartbeat', '--js')
    const { run } = await import(pathToFileURL(file('heartbeat.js')))
    const stop = new AbortController()
    const { setImmediate, setTimeout } = globalThis
    let calls = 0, timer
    t.after(() => {
      globalThis.setImmediate = setImmediate
      clearTimeout(timer)
    })
    globalThis.setImmediate = undefined
    const listen = t.mock.method(AbortSignal.prototype, 'addEventListener')
    const clear = t.mock.method(globalThis, 'clearTimeout')
    const imports = { async next_frame() { return Number(++calls < 33) } }
    t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => {
      if (ms !== 0 || calls !== 32) return setTimeout(fn, ms, ...args)
      timer = setTimeout(fn, 60000, ...args)
      queueMicrotask(() => stop.abort(new Error('cancel second yield')))
      return timer
    })
    await assert.rejects(run({ wasm, imports, signal: stop.signal }),
      e => e === stop.signal.reason)
    assert.equal(calls, 32)
    assert.ok(clear.mock.calls.some(c => c.arguments[0] === timer))
    assert.equal(listen.mock.calls.filter(c => c.arguments[0] === 'abort').length, 1)
  })

test('JSPI without caller cancellation yields without abort listeners', async t => {
  const wasm = build('heartbeat', '--js')
  const { run } = await import(pathToFileURL(file('heartbeat.js')))
  let lifetime, listen, yielded = false
  const imports = { async next_frame(n, options) {
    if (n === 0) {
      lifetime = options.lifetime
      listen = t.mock.method(lifetime, 'addEventListener')
      setImmediate(() => { yielded = true })
    }
    assert.equal(options.signal, lifetime)
    assert.equal(lifetime.aborted, false)
    return Number(n < 32)
  } }
  assert.equal(await run({ wasm, imports }), 32)
  assert.equal(yielded, true)
  assert.equal(lifetime.aborted, true)
  assert.equal(listen.mock.callCount(), 0)
})

test('numeric replies observe queued cancellation without an abort listener', async t => {
  const wasm = build('heartbeat', '--js')
  const { run } = await import(pathToFileURL(file('heartbeat.js')))
  const stop = new AbortController()
  const problem = new Error('stop after a numeric reply')
  let listen, calls = 0
  const imports = { next_frame(n) {
    listen ??= t.mock.method(AbortSignal.prototype, 'addEventListener')
    assert.equal(n, calls++)
    if (n === 16) queueMicrotask(() => stop.abort(problem))
    return Number(n < 17)
  } }
  await assert.rejects(run({ wasm, imports, signal: stop.signal }), e => e === problem)
  assert.equal(calls, 17)
  assert.equal(listen.mock.callCount(), 0)
})

test('ready imports still let a timer cancel the loop', { timeout: 5000 }, async () => {
  const wasm = build('heartbeat', '--js')
  const { run } = await import(pathToFileURL(file('heartbeat.js')))
  const stop = new AbortController()
  const imports = { next_frame(n) {
    if (n === 0) setTimeout(() => stop.abort(), 0)
    return Number(n < 10000)
  } }
  await assert.rejects(run({ wasm, imports, signal: stop.signal }),
    reason => reason === stop.signal.reason)
})

test('a host without JSPI gets a diagnostic before any callback', async () => {
  const wasm = build('heartbeat', '--js')
  const { run } = await import(pathToFileURL(file('heartbeat.js')))
  const original = WebAssembly.promising
  try {
    WebAssembly.promising = undefined
    await assert.rejects(run({ wasm, imports: { next_frame: assert.fail } }), /--wasm-poll/)
  } finally {
    WebAssembly.promising = original
  }
})

test('a refused unit or flag leaves all three outputs intact', () => {
  const paths = ['.wasm', '.d.ts', '.js'].map(ext => file('saved' + ext))
  for (const path of paths) writeFileSync(path, 'unchanged')
  for (const args of [
    [source('timer')], [source('imports')], ['--workers', source('heartbeat')],
  ]) {
    const result = compile('--js', ...args, '--out', paths[0])
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /unsupported|Unexpected argument/)
    if (args.length === 1) assert.match(result.stderr, /--wasm-poll/)
    for (const path of paths) assert.equal(readFileSync(path, 'utf8'), 'unchanged')
  }
})
