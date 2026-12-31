import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

const heartbeat = 'tests/compiler/wasm/poll/heartbeat.lyr'

// The native task fixtures get these imports implicitly. Only import drop
// for explicit releases, since some programs define their own destructor.
const taskImports = `let env.core.(
  bool.(bool, decide_bool, false, true), effect.(attempt, fail, log, state),
  failure.(oom, out_of_range), mem.(alloc, box, cell, mut, ref), num.(u8, u32),
  option.(none, some), result.(err, ok), task.(async, future, join, race, scope, spawn),
)
`
const release = 'let env.core.mem.(drop)\n'
const owned = 'let env.core.text.(string)\n'

// Native output has one line per log, then the value and exit status.
function nativeTrace(path) {
  const lines = readFileSync(path, 'utf8').split('\n')
  assert.deepEqual(lines.splice(-2), ['[0]', ''])
  const value = lines.pop()
  assert.match(value, /^value /)
  return [...lines.map(line => 'log ' + line), value, ''].join('\n')
}

function countWorkers(t) {
  let count = 0
  function started() { count++ }
  process.on('worker', started)
  t.after(() => process.off('worker', started))
  return () => count
}

async function frames(run, wasm) {
  const seen = []
  let lifetime
  const imports = { async next_frame(n, options) {
    lifetime ??= options.lifetime
    assert.equal(options.lifetime, lifetime)
    assert.equal(lifetime.aborted, false)
    seen.push(n)
    return Number(n < 3)
  } }
  assert.equal(await run({ wasm, imports }), 'value 3\n')
  assert.deepEqual(seen, [0, 1, 2, 3])
  assert.equal(lifetime.aborted, true)
}

export function testRest({ build, bytes, file, lyr, run, timer }) {
  const installed = dirname(realpathSync(lyr))

  test('a timer alone leaves no callback lifetime to abort', async t => {
    const abort = t.mock.method(AbortController.prototype, 'abort')
    for (const workers of [false, true]) {
      const name = workers ? 'workerLifetime' : 'pollLifetime'
      build(timer, name, '--js', null, workers)
      const timed = await import(pathToFileURL(file(name + '.js')))
      const start = abort.mock.callCount()
      assert.equal(await timed.run({ wasm: bytes(name), wait() {} }), 'value 42\n')
      assert.equal(abort.mock.callCount(), start)
    }
  })

  test('a named callback resumes without the B0 dispatch table', async () => {
    build(heartbeat, 'resting', '--js')
    build(heartbeat, 'restingRaw')
    const wasm = bytes('resting')
    assert.deepEqual(bytes('restingRaw'), wasm)
    const mod = new WebAssembly.Module(wasm)
    assert.deepEqual(WebAssembly.Module.imports(mod), [
      { module: 'env', name: 'control', kind: 'function' },
      { module: 'env', name: 'write', kind: 'function' },
    ])
    assert.deepEqual(WebAssembly.Module.exports(mod), [
      { name: 'poll', kind: 'function' },
    ])
    assert.ok(wasm.length < 50000, `${wasm.length} bytes`)
    const host = await import(pathToFileURL(file('resting.js')))
    await frames(host.run, wasm)
  })

  test('callbacks that stay on the parent keep the Worker exports', async t => {
    build(heartbeat, 'parentOnly', '--js', null, true)
    build(heartbeat, 'parentRaw', '--types', null, true)
    const wasm = bytes('parentOnly')
    assert.deepEqual(bytes('parentRaw'), wasm)
    const output = []
    let id
    const { exports } = new WebAssembly.Instance(new WebAssembly.Module(wasm), { env: {
      control(op, a) {
        if (op === 14) id = a
        assert.notEqual(op, 3)
        return op === 17 ? id : 0
      },
      write(byte) { output.push(byte) },
    } })
    assert.ok(exports.memory instanceof WebAssembly.Memory)
    const ticket = exports.poll(0)
    assert.ok(ticket > 0)
    // The reserved snapshot fields must not alias the suspended guest.
    for (const [i, key] of ['pc', 'sp', 'rp'].entries()) {
      assert.ok(exports[key] instanceof WebAssembly.Global)
      exports[key].value = i + 1
    }
    assert.equal(exports.poll(ticket), 0)
    assert.equal(Buffer.from(output).toString(), 'value 0\n')
    const { run } = await import(pathToFileURL(file('parentOnly.js')))
    const threads = countWorkers(t)
    const listen = t.mock.method(AbortSignal.prototype, 'addEventListener')
    await frames(run, wasm)
    assert.equal(threads(), 0)
    assert.equal(listen.mock.calls.filter(c => c.arguments[0] === 'abort').length, 0)
    assert.ok(wasm.length < 50000, `${wasm.length} bytes`)
  })

  test('an idle Worker exit interrupts a later parent callback',
    { timeout: 10000 }, async t => {
      writeFileSync(file('idleExit.lyr'), `let env.core.(
  num.(u32), task.(async, future, scope, spawn),
)

let main :=
  | () -> (
    let seed := (future (pause 1)).await;
    let done := with scope 2
      let child := spawn (future (seed + 1))
      child.await;
    pause done
  )

let pause : u32 -> u32 / async, io
`)
      build(file('idleExit.lyr'), 'idleExit', '--js', null, true)
      const { run } = await import(pathToFileURL(file('idleExit.js')))
      let child, request
      function started(worker) { child = worker }
      process.once('worker', started)
      t.after(() => process.off('worker', started))
      const imports = { pause(n, { signal }) {
        if (n === 1) return 1
        assert.equal(n, 2)
        request = signal
        child.terminate()
        return new Promise(() => {})
      } }
      const result = run({ wasm: bytes('idleExit'), imports, maxWorkers: 1 })
      await assert.rejects(result, error => {
        assert.match(error.message, /Worker exited early/)
        return request.reason === error
      })
    })

  test('a callback followed by offload keeps the Worker snapshot', async t => {
    build('tests/compiler/wasm/poll/scopes.lyr', 'withChild', '--js', null, true)
    const { run } = await import(pathToFileURL(file('withChild.js')))
    const threads = countWorkers(t)
    const wasm = bytes('withChild')
    // Suspend the parent while another instance handles the same import.
    const imports = { async rounds() {
      const local = { rounds: () => 2 }
      assert.equal(await run({ wasm, imports: local, maxWorkers: 0 }), 'value 2\n')
      assert.equal(threads(), 0)
      return 3
    } }
    assert.equal(await run({ wasm, imports, maxWorkers: 1 }), 'value 3\n')
    assert.equal(threads(), 1)
  })

  // Each outstanding job needs a Worker. Sequential repairs reuse one.
  // A cell stays local, as does a lock reached through a record.
  // Units with counted handles keep all tasks on the parent.
  for (const [name, children, extra = ''] of [
    ['mutex_tasks', 3],
    ['mutex_busy', 2],
    ['mutex_held', 1],
    ['mutex_cell', 0],
    ['mutex_poison', 1],
    ['mutex_repair', 1],
    ['rw_tasks', 2],
    ['rw_repair', 1],
    ['shared_mutex', 0, release],
    ['shared_counts', 0, release],
    ['count_cleanup', 0, release],
    ['count_drop', 0],
    ['count_logs', 0, owned],
    ['count_cancel', 0],
    ['count_race', 0],
    ['count_join', 0],
    ['count_row', 0],
    ['count_submitted', 0],
  ]) {
    test(name + ' matches the native result at both Worker limits', async t => {
      const path = 'tests/compiler/program/' + name
      const expected = nativeTrace(path + '.out')
      const source = readFileSync(path + '.lyr', 'utf8')
      writeFileSync(file(name + '.lyr'), taskImports + extra + source)
      build(file(name + '.lyr'), name, '--js', null, true)
      const { run } = await import(pathToFileURL(file(name + '.js')))
      const wasm = bytes(name)
      const threads = countWorkers(t)
      assert.equal(await run({ wasm, maxWorkers: 0 }), expected)
      assert.equal(threads(), 0)
      assert.equal(await run({ wasm }), expected)
      assert.equal(threads(), children)
    })
  }

  for (const workers of [false, true]) {
    const labels = workers ? 'workerLabels' : 'localLabels'
    test(labels + ' keeps join fields across a Promise and a race', async t => {
      build('tests/compiler/wasm/poll/task_labels.lyr', labels, '--js', null, workers)
      const { run } = await import(pathToFileURL(file(labels + '.js')))
      const wasm = bytes(labels)
      const threads = countWorkers(t)
      for (const maxWorkers of workers ? [0, 1] : [0]) {
        const imports = { fetch_number: t.mock.fn(async () => 42) }
        assert.equal(await run({ wasm, imports, maxWorkers }), 'value (71, 5, 3, 42)\n')
        assert.equal(imports.fetch_number.mock.callCount(), 1)
        assert.equal(threads(), maxWorkers)
      }
      const failure = new Error('no number')
      const imports = { async fetch_number() { throw failure } }
      await assert.rejects(run({ wasm, imports }), error => error === failure)
    })

    const submitted = workers ? 'workerSubmitted' : 'localSubmitted'
    test(submitted + ' collects started children on race and failed join', async t => {
      build('tests/compiler/wasm/poll/submitted.lyr', submitted, '--js', null, workers)
      const { run } = await import(pathToFileURL(file(submitted + '.js')))
      const wasm = bytes(submitted)
      const threads = countWorkers(t)
      const start = (ready, maxWorkers) =>
        run({ wasm, imports: { submit: () => ready }, maxWorkers })

      // Without a turn neither cancelled task may touch the mutex.
      assert.equal(await start(false, 1), 'value (7, 1, err 9, 1)\n')
      assert.equal(threads(), 0)
      const expected = 'value (7, 11, err 9, 31)\n'
      assert.equal(await start(true, 0), expected)
      assert.equal(threads(), 0)
      assert.equal(await start(true, 1), expected)
      assert.equal(threads(), workers ? 1 : 0)
    })

    const name = workers ? 'workerRace' : 'localRace'
    test(name + ' keeps only the winning owner across Promise replies', async t => {
      build('tests/compiler/wasm/poll/owner_race.lyr', name, '--js', null, workers)
      const { run } = await import(pathToFileURL(file(name + '.js')))
      const wasm = bytes(name)
      const threads = countWorkers(t)

      async function race(winner) {
        const loser = 3 - winner
        const late = Promise.withResolvers()
        let losingSignal
        const imports = { pause(n, { signal }) {
          if (n === winner) return new Promise(resolve => setImmediate(resolve))
          assert.equal(n, loser)
          losingSignal = signal
          return late.promise
        } }
        const output = await run({ wasm, imports })
        assert.equal(losingSignal.aborted, true)
        late.reject(new Error('late reply'))
        assert.equal(output,
          `log closed ${loser}\nlog won\nlog closed ${winner}\nlog after\n` +
          `value (${winner === 1}, ${winner === 2}, false)\n`)
      }

      // Overlap two runs of the same bytes with opposite winners.
      await Promise.all([race(1), race(2)])
      assert.equal(threads(), 0)
    })
  }

  test('a Worker parent can resume timers without any Promise imports', async t => {
    const values = 'tests/compiler/placement/values/'
    build(timer, 'parentTimer', '--js', null, true)
    build(timer, 'timerRaw', '--types', null, true)
    build(values + 'turn_times.lyr', 'parentRace', null, null, true)
    const wasm = bytes('timerRaw')
    assert.deepEqual(wasm, bytes('parentTimer'))
    const delays = []
    const output = []
    const { exports } = new WebAssembly.Instance(new WebAssembly.Module(wasm), { env: {
      control(op, s, ns) {
        assert.equal(op, 1)
        delays.push([s, ns])
        return 1
      },
      write(byte) { output.push(byte) },
    } })
    const ticket = exports.poll(0)
    assert.ok(ticket > 0)
    assert.deepEqual(delays.splice(0), [[0, 1_000_000]])
    assert.throws(() => exports.poll(0), WebAssembly.RuntimeError)
    assert.equal(exports.poll(ticket), 0)
    assert.throws(() => exports.poll(ticket), WebAssembly.RuntimeError)
    assert.equal(Buffer.from(output).toString(), 'value 42\n')

    const { run } = await import(pathToFileURL(file('parentTimer.js')))
    const threads = countWorkers(t)
    const wait = (s, ns) => { delays.push([s, ns]) }
    assert.equal(await run({ wasm: bytes('parentRace'), wait, fuel: 'per-poll' }),
      'log d\nlog b\nlog c\nlog fast\nlog body\nlog a\nvalue 670\n')
    assert.deepEqual(delays, [50_000, 50_000, 100_000, 20_000, 80_000].map(n => [0, n]))
    assert.equal(threads(), 0)
    assert.ok(wasm.length < 50000, `${wasm.length} bytes`)
  })

  test('a Worker parent can finish or fail without a host turn', async () => {
    const values = 'tests/compiler/placement/values/'
    build(values + 'future_join.lyr', 'parentReady', '--js', null, true)
    build(values + 'stored_failure.lyr', 'parentFail', null, null, true)
    const { run } = await import(pathToFileURL(file('parentReady.js')))
    const ready = bytes('parentReady')
    const module = new WebAssembly.Module(ready)
    assert.deepEqual(WebAssembly.Module.imports(module), [
      { module: 'env', name: 'control', kind: 'function' },
      { module: 'env', name: 'write', kind: 'function' },
    ])
    const output = []
    const { exports } = new WebAssembly.Instance(module, { env: {
      control: assert.fail, write(byte) { output.push(byte) },
    } })
    assert.ok(exports.memory instanceof WebAssembly.Memory)
    for (const key of ['pc', 'sp', 'rp']) exports[key].value = 1
    assert.equal(exports.poll(0), 0)
    assert.equal(Buffer.from(output).toString(), 'value 7\n')
    assert.throws(() => exports.poll(0), WebAssembly.RuntimeError)
    assert.equal(await run({ wasm: ready, wait: assert.fail }), 'value 7\n')
    await assert.rejects(run({ wasm: bytes('parentFail'), wait: assert.fail }),
      { message: 'fail 8' })
    assert.ok(ready.length < 50000, `${ready.length} bytes`)
  })

  test('checked parents read slices with and without a Promise import', async () => {
    const source = 'tests/compiler/placement/values/slice_passed.lyr'
    const hosted = readFileSync(source, 'utf8')
      .replace('task.(future)', 'task.(async, future)')
      .replace('future (high[1])', 'future (load (high[1]))')
    writeFileSync(file('slices.lyr'), hosted + '\nlet load : u32 -> u32 / async, io\n')
    build(source, 'slicesLocal', '--js', null, true)
    const local = await import(pathToFileURL(file('slicesLocal.js')))
    assert.equal(await local.run({ wasm: bytes('slicesLocal') }),
      'value (3722, 307, 4000, 6)\n')
    for (const workers of [false, true]) {
      const name = workers ? 'slicesParent' : 'slicesSingle'
      build(file('slices.lyr'), name, '--js', null, workers)
      const { run } = await import(pathToFileURL(file(name + '.js')))
      const imports = { load: n => n + 1 }
      assert.equal(await run({ wasm: bytes(name), imports }),
        'value (3722, 307, 4001, 6)\n')
    }
  })

  test('a unit that Coda refuses gets the machine of a test', async () => {
    const tools = file('tools')
    cpSync(installed, tools, { recursive: true })
    rmSync(tools + '/compile_wasi')
    writeFileSync(tools + '/compile_wasi',
      '#!/bin/sh\ncat > /dev/null\necho unsupported size\nexit 1\n', { mode: 0o755 })
    function refused(source, name, workers = false) {
      // Another source, for the cache does not know the tool by its bytes.
      writeFileSync(file(name + '.lyr'), readFileSync(source, 'utf8') + '// refused\n')
      execFileSync(resolve(tools, 'lyr'), [
        'build', '--dialect', 'full', '--wasm-poll', ...(workers ? ['--workers'] : []),
        '--js', file(name + '.lyr'), '--out', file(name + '.wasm'),
      ])
      return bytes(name)
    }
    const slow = refused(timer, 'refused')
    assert.ok(slow.length > 20 * bytes('app').length)
    assert.equal(await run({ wasm: slow }), 'value 42\n')

    build(timer, 'localTimer', '--js', null, true)
    const stacked = refused(timer, 'stackedTimer', true)
    assert.ok(stacked.length > 3 * bytes('localTimer').length)
    const parent = await import(pathToFileURL(file('localTimer.js')))
    const delays = []
    const wait = (s, ns) => { delays.push([s, ns]) }
    assert.equal(await parent.run({ wasm: stacked, wait }), 'value 42\n')
    assert.deepEqual(delays, [[0, 1_000_000]])

    for (const workers of [false, true]) {
      const fast = workers ? 'fastParent' : 'fast'
      const slow = workers ? 'fallbackParent' : 'fallback'
      build(heartbeat, fast, '--js', null, workers)
      const fallback = refused(heartbeat, slow, workers)
      assert.ok(fallback.length > 3 * bytes(fast).length)
      const files = ['.js', '.d.ts']
      if (workers) files.push('.worker.js')
      for (const ext of files) {
        assert.deepEqual(readFileSync(file(slow + ext)), readFileSync(file(fast + ext)))
      }
      const host = await import(pathToFileURL(file(fast + '.js')))
      await frames(host.run, fallback)
    }
  })

  test('direct file calls after a callback each read their own reply', async () => {
    writeFileSync(file('directAfter.lyr'), `let env.core.(
  mem.(ref), num.(u32), result.(result), task.(async, future), text.(string),
)

let main :=
  | () -> (
    let n := (future (next_frame 2)).await;
    (n, take_text "hello.txt", take_text "missing", take_text "次")
  )

let next_frame : u32 -> u32 / async, io

let take_text : ref string -> result string u32 / fs.read
`)
    const imports = { next_frame: n => n + 1 }
    const readFile = async path =>
      path === 'missing' ? { errno: 2 } : new TextEncoder().encode(path)
    for (const workers of [false, true]) {
      const name = workers ? 'directParent' : 'directAfter'
      build(file('directAfter.lyr'), name, '--js', null, workers)
      const host = await import(pathToFileURL(file(name + '.js')))
      assert.equal(await host.run({ wasm: bytes(name), imports, readFile }),
        'value (3, ok "hello.txt", err 2, ok "次")\n')
    }
  })

  test('a named reply can fail the guest after a suspension', async () => {
    writeFileSync(file('failAfter.lyr'), `let env.core.(
  effect.(fail), num.(u32), task.(async, future),
)

let next_frame : u32 -> u32 / async, io

let main :=
  | () -> match (future (next_frame 2)).await with
    | 0 -> fail 8
    | n -> n
`)
    build(file('failAfter.lyr'), 'failAfter', '--js')
    const host = await import(pathToFileURL(file('failAfter.js')))
    const wasm = bytes('failAfter')
    const imports = { next_frame: () => 0 }
    await assert.rejects(host.run({ wasm, imports }), { message: 'fail 8' })
    imports.next_frame = n => n
    assert.equal(await host.run({ wasm, imports }), 'value 2\n')
  })

  test('a non-byte reply traps and cannot be resumed', () => {
    build('tests/compiler/wasm/poll/read.lyr', 'badByte')
    const mod = new WebAssembly.Module(bytes('badByte'))
    for (const invalid of [-1, 256]) {
      let id
      const { poll } = new WebAssembly.Instance(mod, { env: {
        write: assert.fail,
        control(op, a) {
          if (op === 14) id = a
          if (op === 1) assert.throws(() => poll(0), WebAssembly.RuntimeError)
          if (op === 17) return id
          if (op === 18) return 1
          if (op === 19) return invalid
          return 0
        },
      } }).exports
      const ticket = poll(0)
      assert.equal(ticket, 1)
      assert.throws(() => poll(ticket), WebAssembly.RuntimeError)
      assert.throws(() => poll(ticket), WebAssembly.RuntimeError)
    }
  })

  test('both control adapters refuse guests without fuel accounting', () => {
    const tool = name => resolve(installed, name)
    const image = execFileSync(tool('c0_wide'), {
      input: 'let main := | (_ : u32) : u32 -> write (read 0)\n',
    })
    const input = Buffer.concat([Buffer.from('F'), image])
    const module = execFileSync(tool('lift'), { input })
    for (const adapter of ['control', 'worker']) {
      const result = spawnSync(tool('compile_wasi'), [], {
        input: Buffer.concat([Buffer.from(adapter + '\n'), module]), encoding: 'utf8',
      })
      assert.equal(result.status, 1)
      assert.equal(result.stdout.trim(), 'unsupported control')
    }
  })
}
