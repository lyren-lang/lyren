import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { Worker } from 'node:worker_threads'
import { line, program as logLoop } from './transcript.mjs'

const dir = mkdtempSync('.work/test-async-host-')
after(() => rmSync(dir, { recursive: true, force: true }))
const lyr = process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim()
const source = name => readFileSync('tests/compiler/wasm/poll/' + name + '.lyr', 'utf8')
writeFileSync(dir + '/package.json', '{"type":"module"}\n')

function build(name, mode, text, flag = '--js') {
  const base = dir + '/' + name
  writeFileSync(base + '.lyr', text)
  const flags = mode === 'workers' ? ['--wasm-poll', '--workers'] : ['--wasm-' + mode]
  execFileSync(lyr, [
    'build', '--dialect', 'full', ...flags, ...(flag ? [flag] : []),
    base + '.lyr', '--out', base + '.wasm',
  ])
  return readFileSync(base + '.wasm')
}

const driver = name => import(pathToFileURL(dir + '/' + name + '.js'))
const heartbeat = source('heartbeat')
const boolean = heartbeat.replace('num.(u32)', 'bool.(bool, true), num.(u32)')
  .replace('next_frame n', 'next_frame true').replace('next_frame : u32', 'next_frame : bool')
const incompatible = /incompatible Lyren async host/i

for (const mode of ['poll', 'workers']) {
  test(mode + ' can retry a large reserve without a host callback', async () => {
    const name = mode + 'Reserve'
    const wasm = build(name, mode, source('reserve'))
    const { run } = await driver(name)
    assert.equal(await run({ wasm }), 'value (err oom, 9, ok (), 21, some 7)\n')
  })

  test(mode + ' refuses vec growth without charging for missing storage', async () => {
    const name = mode + 'Backing'
    const wasm = build(name, mode, source('backing'))
    const { run } = await driver(name)
    const start = n => run({ wasm, imports: { count: () => n } })
    assert.equal(await start(3),
      'value (ok (), 4, 4, some 91, ok (), ok (), 8192, ok (), 4096)\n')
    // The first vec spent 8191 slots. Both attempts to get 8192 more
    // fit the quota but lack backing. Two smaller requests consume
    // the remaining quota by using the same 4096-word block in turn.
    assert.equal(await start(4096),
      'value (err (91, oom), 4096, 4096, some 1, err oom, ok (), 4096, ok (), 4096)\n')
  })

  test(mode + ' returns a refused owner across a Promise and a child task', async t => {
    const name = mode + 'OwnedPush'
    const wasm = build(name, mode, source('owned_push'))
    const { run } = await driver(name)
    let workers = 0
    const spawn = () => { workers++ }
    process.on('worker', spawn)
    t.after(() => process.off('worker', spawn))
    const imports = n => ({
      count: () => n,
      resume: () => new Promise(resolve => setImmediate(resolve, 72)),
    })
    assert.equal(await run({ wasm, imports: imports(3), maxWorkers: 0 }),
      'value (4, 73, (90, 91), (1, 2))\n')
    // At 2048 two-word elements the next buffer fits the quota but lacks
    // backing. Pop the old tail, then push the returned owner into its slot.
    assert.equal(await run({ wasm, imports: imports(2048), maxWorkers: 1 }),
      'value (2048, 73, (1, 2), (90, 91))\n')
    assert.equal(workers, mode === 'workers' ? 1 : 0)
  })

  test(mode + ' keeps the runtime fault when a resumed guest traps', async () => {
    const name = mode + 'Trap'
    const wasm = build(name, mode, source('trap'))
    const { run } = await driver(name)
    const start = (count, maxWorkers = 0) => run({ wasm, maxWorkers, imports: { count } })
    assert.equal(await start(() => 0), 'log before\nvalue 0\n')
    const reason = new WebAssembly.RuntimeError('host')
    await assert.rejects(start(() => Promise.reject(reason)), error => error === reason)
    assert.equal(reason.message, 'host')

    // The fixed buffer alone would take all 64 KiB, leaving no room for its header.
    const large = () => 1
    const fault = /fault: array space full$/
    await assert.rejects(start(large), error => {
      assert.ok(error instanceof WebAssembly.RuntimeError)
      assert.doesNotMatch(error.message, /log before/)
      assert.match(error.message, fault)
      return true
    })
    if (mode === 'workers') {
      await assert.rejects(start(large, 1), { name: 'Error', message: fault })
    }
  })

  test(mode + ' keeps long UTF-8 logs across waits and failures', async () => {
    const name = mode + 'Log'
    const wasm = build(name, mode, logLoop)
    const { run } = await driver(name)
    const imports = { next_frame: n => Number(n < 129) }
    const output = await run({ wasm, imports })
    assert.equal(output, ('log ' + line + '\n').repeat(129) + 'value 129\n')

    const failed = name + 'Failed'
    const path = 'tests/compiler/placement/values/turn_refused.lyr'
    const example = readFileSync(path, 'utf8')
    const bytes = build(failed, mode, example.replace('work "a"', `work "${line}"`))
    const host = await driver(failed)
    await assert.rejects(host.run({ wasm: bytes, maxWorkers: 0 }), {
      message: 'log ' + line + '\nfail oom',
    })
  })
}

test('pending Promises and retained lifetimes release runs and stream replies', () => {
  const builds = []
  for (const mode of ['poll', 'workers']) {
    for (const fixture of ['binary', 'timer', 'text_inputs', 'read_deadlines']) {
      const name = mode + fixture
      build(name, mode, source(fixture))
      builds.push(dir + '/' + name)
    }
    const name = mode + 'Deadline'
    build(name, mode, `let env.core.(num.(u32), task.(async, future, race), text.(bytes))

let main :=
  | () -> (race (future (count (bytes "abc")), future (pass_time 1 0; u32 42))).await

let count : bytes -> u32 / async, io

let pass_time : u32 -> u32 -> () / async
`)
    builds.push(dir + '/' + name)
  }
  for (const mode of ['poll', 'workers', 'jspi']) {
    const name = mode + 'Heartbeat'
    build(name, mode, heartbeat)
    builds.push(dir + '/' + name)
  }
  build('workerExit', 'workers', `let env.core.(
  num.(u32),
  task.(async, future, scope, spawn),
)

let main :=
  | () -> with scope 2
    let child := spawn (future (u32 42))
    give_turn ()
    let n := pause ()
    child.await + n

let give_turn : () -> () / async

let pause : () -> u32 / async, io
`)
  builds.push(dir + '/workerExit')
  execFileSync(process.execPath, [
    '--expose-gc', 'tests/compiler/wasm/poll/retention.mjs', ...builds,
  ], { stdio: 'inherit', timeout: 30000 })
})

for (const mode of ['poll', 'workers', 'jspi']) {
  test(mode + ' validates every required callback before starting the guest', async t => {
    const name = mode + 'Required'
    const wasm = build(name, mode, source('frames'))
    const { run } = await driver(name)
    const instantiate = t.mock.method(WebAssembly, 'instantiate')
    const calls = []
    const elapsed = x => { calls.push(x); return x }
    for (const imports of [
      { elapsed }, { elapsed, blend: 1 },
      Object.assign(Object.create({ blend: assert.fail }), { elapsed }),
    ]) {
      await assert.rejects(run({ wasm, imports }), /Missing (Lyren|JSPI) import blend/)
      assert.deepEqual(calls, [])
      assert.equal(instantiate.mock.callCount(), 0)
    }
  })

  test(mode + ' keeps the checked callbacks for one run only', async () => {
    const name = mode + 'Bound'
    const wasm = build(name, mode, source('frames'))
    const { run } = await driver(name)
    let reads = 0
    const imports = {
      elapsed(x) {
        assert.equal(this, undefined)
        delete imports.blend
        return x
      },
      get blend() { reads++; return (x, y) => x + y },
      get unused() { assert.fail('unreachable callback') },
    }
    const answer = await run({ wasm, imports })
    assert.equal(answer, mode === 'jspi' ? 1.5 : 'value 0x1.8p+0\n')
    assert.equal(reads, 1)
    await assert.rejects(run({ wasm, imports }), /Missing (Lyren|JSPI) import blend/)
  })

  test(mode + ' accepts changed code and reordered imports with the same signatures', async () => {
    const text = source('frames')
    const reversed = text.replace(/(let elapsed[^\n]+)\n\n(let blend[^\n]+)/, '$2\n\n$1')
    assert.notEqual(reversed, text)
    const before = build(mode, mode, text)
    const wasm = build(mode + 'Changed', mode, reversed.replace('0.5', '1.5'), '')
    assert.notDeepEqual(wasm, before)
    const { run } = await driver(mode)
    const calls = []
    const imports = {
      elapsed(x) { calls.push(x); return x },
      blend(x, y) { return x + y },
    }
    const answer = await run({ wasm, imports })
    assert.deepEqual(calls, [1.5, 0.5])
    assert.equal(answer, mode === 'jspi' ? 2.5 : 'value 0x1.4p+1\n')
  })

  test(mode + ' rejects changed input types before calling the host', async () => {
    const name = mode + 'Args'
    build(name, mode, heartbeat)
    const { run } = await driver(name)
    const other = mode === 'jspi'
      ? heartbeat.replace('num.(u32)', 'num.(f64, u32)')
        .replace('next_frame n', 'next_frame 0.5').replace('next_frame : u32', 'next_frame : f64')
      : boolean
    const wasm = build(name + 'Other', mode, other, '')
    const calls = []
    const imports = { next_frame(x) { calls.push(x); return 0 } }
    await assert.rejects(run({ wasm, imports }), incompatible)
    assert.deepEqual(calls, [])
  })

  test(mode + ' checks missing, duplicate and stale metadata before instantiation', async t => {
    const name = mode + 'Meta'
    const wasm = build(name, mode, heartbeat)
    const { run } = await driver(name)
    const sections = WebAssembly.Module.customSections(new WebAssembly.Module(wasm), 'lyren.host')
    assert.equal(sections.length, 1)
    const section = Buffer.concat([Buffer.from('\x00\x1b\x0alyren.host'), Buffer.from(sections[0])])
    const at = wasm.indexOf(section)
    assert.ok(at > 0)
    const bare = Buffer.concat([wasm.subarray(0, at), wasm.subarray(at + section.length)])
    const stale = Buffer.from(wasm)
    stale[at + section.length - 1] ^= 1
    const instantiate = t.mock.method(WebAssembly, 'instantiate')
    for (const data of [bare, Buffer.concat([wasm, section]), stale]) {
      await assert.rejects(run({ wasm: data, imports: { next_frame: assert.fail } }), incompatible)
    }
    assert.equal(instantiate.mock.callCount(), 0)
  })
}

test('a name or a fallible reply changes the poll host even with identical inputs', async () => {
  const input = `let env.core.(num.(u32), result.(result), task.(async, future))

let main := | () -> (future (read_word 1)).await

let read_word : u32 -> u32 / async, io
`
  build('word', 'poll', input)
  const { run } = await driver('word')
  const imports = { read_word: assert.fail, other: assert.fail }
  for (const program of [
    input.replaceAll('read_word', 'other'),
    input.replace('-> u32 /', '-> result u32 u32 /'),
  ]) {
    const wasm = build('otherWord', 'poll', program, '--types')
    await assert.rejects(run({ wasm, imports }), incompatible)
  }
})

test('JSPI checks the result of main even when the imports match', async () => {
  const text = source('frames')
  build('floatResult', 'jspi', text)
  const other = text.replace('blend second weight', 'let _ := blend second weight; second')
  const wasm = build('doubleResult', 'jspi', other, '')
  const { run } = await driver('floatResult')
  const imports = { elapsed: assert.fail, blend: assert.fail }
  await assert.rejects(run({ wasm, imports }), incompatible)
})

test('poll rejects different modes even when import names and types match', async () => {
  const wasm = build('single', 'poll', heartbeat)
  const parallel = build('multi', 'workers', heartbeat)
  const stack = build('stack', 'jspi', heartbeat)
  const imports = { next_frame: assert.fail }
  const { run } = await driver('single')
  for (const bytes of [parallel, stack]) {
    await assert.rejects(run({ wasm: bytes, imports }), incompatible)
  }
  await assert.rejects((await driver('multi')).run({ wasm, imports, maxWorkers: 0 }), incompatible)
  await assert.rejects((await driver('stack')).run({ wasm, imports }), incompatible)
})

test('a local run skips the shared lock table even when Workers are enabled', async t => {
  const local = build('local', 'workers', source('timer'))
  const wasm = build('conditional', 'workers', source('scopes'))
  const timer = await driver('local')
  const { run } = await driver('conditional')
  const allocate = t.mock.method(globalThis, 'SharedArrayBuffer')
  assert.equal(await timer.run({ wasm: local, wait() {} }), 'value 42\n')
  const turns = n => run({ wasm, imports: { rounds: () => n } })
  assert.equal(await turns(0), 'value 0\n')
  assert.equal(allocate.mock.callCount(), 0)
  assert.equal(await turns(3), 'value 3\n')
  assert.equal(allocate.mock.callCount(), 1)
})

test('local mutexes work without shared memory when Workers are disabled', async t => {
  const wasm = build('noSharedMemory', 'workers', source('workers'))
  const { run } = await driver('noSharedMemory')
  const original = globalThis.SharedArrayBuffer
  t.after(() => { globalThis.SharedArrayBuffer = original })
  globalThis.SharedArrayBuffer = undefined
  await assert.rejects(run({ wasm }), /require SharedArrayBuffer/)
  assert.equal(await run({ wasm, maxWorkers: 0 }), 'value ((31, 2, 3), (31, 5, 6))\n')
})

test('cancelling a lock wait clears its retry timer', { timeout: 10000 }, async t => {
  const wasm = build('retryLock', 'workers', source('workers'))
  const { run } = await driver('retryLock')
  const stop = new AbortController()
  const { load, waitAsync } = Atomics
  const started = t.mock.method(Worker.prototype, 'postMessage')
  const clear = t.mock.method(globalThis, 'clearTimeout')
  const listen = t.mock.method(AbortSignal.prototype, 'addEventListener')
  const schedule = setTimeout
  const parked = Promise.withResolvers()
  let held, timer, retries = 0
  t.after(() => {
    Atomics.waitAsync = waitAsync
    stop.abort()
    clearTimeout(timer)
  })
  Atomics.waitAsync = undefined
  // Hold the lock before the parent's first acquisition after a spawn.
  t.mock.method(Atomics, 'load', (words, index) => {
    if (!held && started.mock.callCount()) {
      assert.equal(Atomics.compareExchange(words, index, 0, 1), 0)
      held = { words, index, start: listen.mock.callCount() }
    }
    return load(words, index)
  })
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => {
    // Let one retry finish, then cancel the next one while still parked.
    if (!held || ms !== 1 || ++retries !== 2) return schedule(fn, ms, ...args)
    timer = schedule(fn, 60000, ...args)
    parked.resolve()
    return timer
  })
  const task = run({ wasm, maxWorkers: 1, signal: stop.signal })
  await parked.promise
  const listeners = listen.mock.calls.slice(held.start)
    .filter(call => call.arguments[0] === 'abort')
  stop.abort(new Error('cancelled'))
  await assert.rejects(task, error => error === stop.signal.reason)
  assert.equal(load(held.words, held.index), 1)
  assert.ok(clear.mock.calls.some(call => call.arguments[0] === timer))
  assert.equal(listeners.length, 1)
})

test('a child retries a lock without waitAsync', { timeout: 10000 }, async () => {
  const wasm = build('childRetry', 'workers', source('workers'))
  const path = dir + '/childRetry.worker.js'
  // Make the first acquisition wait for a turn of the child's event loop.
  writeFileSync(path, `
    {
      Atomics.waitAsync = undefined
      const load = Atomics.load
      Atomics.load = (words, index) => {
        Atomics.load = load
        if (Atomics.compareExchange(words, index, 0, 1)) throw new Error('already held')
        setImmediate(() => Atomics.store(words, index, 0))
        return load(words, index)
      }
    }
  ` + readFileSync(path, 'utf8'))
  const { run } = await driver('childRetry')
  assert.equal(await run({ wasm, maxWorkers: 1 }), 'value ((31, 2, 3), (31, 5, 6))\n')
})

test('only the last shared reader wakes a parked writer', async t => {
  const tasks = readFileSync('tests/compiler/program/rw_tasks.lyr', 'utf8')
  const wasm = build('readers', 'workers', `let env.core.(
  effect.(state), mem.(mut, ref), num.(u32),
  result.(err, ok), task.(async, future, scope, spawn),
)
` + tasks)
  const { run } = await driver('readers')
  const { sub } = Atomics
  // With one Worker starting up, the second read runs on the parent.
  for (const otherReader of [false, true]) {
    let parked, stillWaiting
    const release = t.mock.method(Atomics, 'sub', (words, index, step) => {
      if (otherReader) Atomics.add(words, index, step)
      const wait = Atomics.waitAsync(words, index, Atomics.load(words, index))
      assert.equal(wait.async, true)
      parked = wait.value
      queueMicrotask(() => {
        // Release the extra reader, then count and wake any remaining waiter.
        if (otherReader) sub(words, index, step)
        stillWaiting = Atomics.notify(words, index)
      })
      return sub(words, index, step)
    })
    const output = await run({ wasm, maxWorkers: 1 })
    release.mock.restore()
    assert.equal(output, 'value ((1, 1, 31), (1, 1, 31))\n')
    assert.equal(stillWaiting, otherReader ? 1 : 0)
    assert.equal(await parked, 'ok')
  }
})

test('a mismatched worker never receives guest memory', { timeout: 10000 }, async t => {
  const wasm = build('pool', 'workers', source('workers'))
  build('other', 'workers', heartbeat)
  writeFileSync(dir + '/pool.worker.js', readFileSync(dir + '/other.worker.js'))
  const { run } = await driver('pool')
  const send = Worker.prototype.postMessage
  let snapshots = 0
  t.mock.method(Worker.prototype, 'postMessage', function (message, ...rest) {
    if (message.snapshot || message.words) snapshots++
    return send.call(this, message, ...rest)
  })
  await assert.rejects(run({ wasm, maxWorkers: 1 }), /incompatible Lyren worker/i)
  assert.equal(snapshots, 0)
  // Older Workers expect different snapshots or a module with every job.
  const [id] = WebAssembly.Module.customSections(new WebAssembly.Module(wasm), 'lyren.host')
  for (const suffix of ['', ':2', ':3', ':4']) {
    writeFileSync(dir + '/pool.worker.js', `
      import { parentPort } from 'node:worker_threads'
      const hostId = ${JSON.stringify(new TextDecoder().decode(id) + suffix)}
      parentPort.on('message', () => parentPort.postMessage({ hostId }))
    `)
    await assert.rejects(run({ wasm, maxWorkers: 1 }), /incompatible Lyren worker/i)
    assert.equal(snapshots, 0)
  }
  writeFileSync(dir + '/pool.worker.js', `
    import { parentPort } from 'node:worker_threads'
    parentPort.on('message', () => parentPort.postMessage([0, 1, 2]))
  `)
  await assert.rejects(run({ wasm, maxWorkers: 1 }), /incompatible Lyren worker/i)
  assert.equal(snapshots, 0)
  assert.equal(await run({ wasm, maxWorkers: 0 }), 'value ((31, 2, 3), (31, 5, 6))\n')
})

test('restoring a spawn snapshot preserves every byte and releases the copy', async t => {
  build('copy', 'workers', source('scopes'))
  // Expose the private helpers only in this temporary test module.
  writeFileSync(dir + '/capture.js', readFileSync(dir + '/copy.js', 'utf8') +
    '\nexport { captureMemory, restoreMemory }\n')
  const { captureMemory, restoreMemory } = await driver('capture')
  const sourceBytes = new Uint8Array(65536)
  function check(target, initial = {}) {
    const expected = sourceBytes.slice()
    const snapshot = captureMemory(sourceBytes.buffer)
    const bytes = snapshot.memory.byteLength
    sourceBytes.fill(99)
    restoreMemory(target.buffer, snapshot, initial)
    assert.deepEqual(target, expected)
    // The child can keep the message while waiting for a contended lock.
    assert.ok(!snapshot.memory && !snapshot.ranges, 'still holding the spawn copy')
    return bytes
  }
  function sparse() {
    sourceBytes.fill(0)
    for (const i of [0, 511, 520, 4095, 4096, 16388, 32776, 65535]) sourceBytes[i] = 128
  }
  const dirty = () => new Uint8Array(sourceBytes.length).fill(55)
  check(dirty())
  sparse()
  check(dirty())
  const views = t.mock.method(Uint32Array.prototype, 'subarray')
  for (const span of [8192, 4096]) {
    sourceBytes.fill(0)
    for (let i = 0; i < sourceBytes.length; i += span) {
      sourceBytes[i] = 1
      sourceBytes[i + span - 1] = 255
    }
    const bytes = check(dirty())
    if (span === 8192) {
      assert.ok(bytes < 4096, 'transferred the zero padding in ' + span)
    }
  }
  assert.equal(views.mock.callCount(), 0, 'allocated views for isolated words')
  for (let i = 0; i < sourceBytes.length; i++) sourceBytes[i] = i
  check(dirty())

  // Each fresh instance starts with the same data, even in a reused Worker.
  const initial = {}
  const data = new Uint8Array(sourceBytes.length)
  data[4095] = data[16384] = data[24576] = 55
  for (let i = 0; i < 2; i++) {
    sparse()
    check(data.slice(), initial)
  }
  let cleared = 0
  const fill = Uint32Array.prototype.fill
  t.mock.method(Uint32Array.prototype, 'fill', function (v, from = 0, to = this.length) {
    if (this.buffer === data.buffer) cleared += (to - from) * 4
    return fill.call(this, v, from, to)
  })
  sourceBytes.fill(0)
  check(data, initial)
  assert.ok(cleared < data.byteLength, 'cleared the entire memory')
})

test('a reused Worker receives less than a full memory for sparse tasks', async t => {
  const wasm = build('sparse', 'workers', source('scopes'))
  const { run } = await driver('sparse')
  const { instance } = await WebAssembly.instantiate(wasm, {
    env: { write: assert.fail, control: assert.fail },
  })
  const size = instance.exports.memory.buffer.byteLength
  const sent = []
  const send = Worker.prototype.postMessage
  t.mock.method(Worker.prototype, 'postMessage', function (message, transfer) {
    if (transfer) sent.push(transfer.reduce((n, part) => n + part.byteLength, 0))
    return send.call(this, message, transfer)
  })
  const imports = { rounds: () => 4 }
  assert.equal(await run({ wasm, maxWorkers: 1, imports }), 'value 4\n')
  assert.equal(sent.length, 4)
  for (const bytes of sent) assert.ok(bytes > 0 && bytes < size, String(bytes))
})

test('a worker must send a complete result after startup', { timeout: 10000 }, async () => {
  const wasm = build('reply', 'workers', source('scopes'))
  const { run } = await driver('reply')
  const imports = { rounds: () => 1 }
  function reply(data) {
    writeFileSync(dir + '/reply.worker.js', `
      import { parentPort } from 'node:worker_threads'
      parentPort.on('message', message => {
        if (!message.snapshot) return parentPort.postMessage(message)
        const result = ${JSON.stringify(data)}
        parentPort.postMessage(result?.error ? result : { id: message.id, result })
      })
    `)
    return run({ wasm, imports })
  }
  for (const data of [
    null, [], [0, 99], [0, 1.5, 0], [0, 0, 2147483648], [2, 0, 0], [1, 0, 1],
  ]) {
    await assert.rejects(reply(data), /Invalid worker result/)
  }
  await assert.rejects(reply({ error: 'child stopped' }), /child stopped/)
  await assert.rejects(reply([1, 0, 0]), { message: 'fail oom' })
  assert.equal(await reply([0, -1, 0]), 'value 4294967295\n')
})

test('a delayed duplicate cannot complete the next join', { timeout: 10000 }, async t => {
  const wasm = build('duplicate', 'workers', source('scopes'))
  const { run } = await driver('duplicate')
  const options = { wasm, maxWorkers: 1, imports: { rounds: () => 2 } }
  assert.equal(await run(options), 'value 2\n')

  const send = Worker.prototype.postMessage
  let first, worker
  t.mock.method(Worker.prototype, 'postMessage', function (message, ...rest) {
    if (message.snapshot) {
      if (!worker) {
        worker = this
        this.once('message', reply => { first = reply })
      } else {
        assert.equal(this, worker)
        assert.ok(first)
        queueMicrotask(() => this.emit('message', first))
      }
    }
    return send.call(this, message, ...rest)
  })
  await assert.rejects(run(options), /Invalid worker result/)
})

test('a worker message error interrupts a pending join', { timeout: 10000 }, async t => {
  const wasm = build('messageError', 'workers', source('scopes'))
  const { run } = await driver('messageError')
  const send = Worker.prototype.postMessage
  const error = new Error('could not read reply')
  const stack = error.stack
  t.mock.method(Worker.prototype, 'postMessage', function (message, ...rest) {
    if (message.snapshot) this.emit('messageerror', error)
    return send.call(this, message, ...rest)
  })
  await assert.rejects(run({ wasm, imports: { rounds: () => 1 } }), e => e === error)
  assert.equal(error.stack, stack)
})

test('a child reports unreadable input after startup', { timeout: 10000 }, async () => {
  const wasm = build('unreadable', 'workers', source('scopes'))
  const { run } = await driver('unreadable')
  const path = dir + '/unreadable.worker.js'
  // Deliver messageerror to the child just after it confirms the handshake.
  writeFileSync(path, readFileSync(path, 'utf8') + `
    import { parentPort as port } from 'node:worker_threads'
    port.once('message', () => port.emit('messageerror', new Error('bad input')))
  `)
  const imports = { rounds: () => 1 }
  await assert.rejects(run({ wasm, imports }), /Invalid worker message/)
})

test('a silent worker times out before receiving guest memory', { timeout: 10000 }, async t => {
  const wasm = build('silent', 'workers', source('workers'))
  writeFileSync(dir + '/silent.worker.js', `
    import { parentPort } from 'node:worker_threads'
    parentPort.on('message', () => {})
  `)
  const { run } = await driver('silent')
  const stop = new AbortController()
  t.after(() => stop.abort())
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const started = Promise.withResolvers()
  const send = Worker.prototype.postMessage
  let snapshots = 0
  t.mock.method(Worker.prototype, 'postMessage', function (message, ...rest) {
    if (message.snapshot || message.words) snapshots++
    started.resolve(this)
    return send.call(this, message, ...rest)
  })
  const task = run({ wasm, signal: stop.signal, maxWorkers: 1 }).catch(e => e)
  const worker = await started.promise
  const exited = new Promise(resolve => worker.once('exit', resolve))
  const state = () => Promise.race([task, new Promise(resolve => setImmediate(resolve, 'pending'))])
  t.mock.timers.tick(29999)
  assert.equal(await state(), 'pending')
  t.mock.timers.tick(1)
  assert.match(String(await state()), /Lyren worker startup timed out/)
  await exited
  assert.equal(snapshots, 0)
})

test('the startup deadline ends at the first worker reply', { timeout: 10000 }, async t => {
  const wasm = build('ready', 'workers', source('scopes'))
  const { run } = await driver('ready')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const send = Worker.prototype.postMessage
  let snapshots = 0, greetings = 0
  t.mock.method(Worker.prototype, 'postMessage', function (message, ...rest) {
    if (message.snapshot) {
      snapshots++
      t.mock.timers.tick(60000)
    } else greetings++
    return send.call(this, message, ...rest)
  })
  const imports = { rounds: () => 4 }
  assert.equal(await run({ wasm, imports, maxWorkers: 1 }), 'value 4\n')
  assert.equal(greetings, 1)
  assert.equal(snapshots, 4)
})

test('caller cancellation wins during worker startup', { timeout: 10000 }, async t => {
  const wasm = build('stop', 'workers', source('workers'))
  const { run } = await driver('stop')
  const stop = new AbortController()
  const reason = new Error('page closed')
  let exited
  t.mock.method(Worker.prototype, 'postMessage', function (message) {
    assert.equal(message.snapshot, undefined)
    exited = new Promise(resolve => this.once('exit', resolve))
    stop.abort(reason)
  })
  await assert.rejects(run({ wasm, signal: stop.signal, maxWorkers: 1 }), e => e === reason)
  assert.ok(exited)
  await exited
})
