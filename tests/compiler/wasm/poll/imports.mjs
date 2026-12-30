import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { getEventListeners } from 'node:events'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

export function testImports({ build, bytes, file, lyr }) {
  const named = 'tests/compiler/wasm/poll/imports.lyr'
  const frames = 'tests/compiler/wasm/poll/frames.lyr'

  for (const workers of [false, true]) {
    const mode = workers ? 'workers' : 'single'
    test(mode + ' passes fractional frame times and rounds f32 replies once', async () => {
      const name = mode + 'Frames'
      build(frames, name, '--js', null, workers)
      const { run } = await import(pathToFileURL(file(name + '.js')))
      const wasm = bytes(name)
      const calls = []
      const imports = {
        async elapsed(delta) {
          calls.push(delta)
          return 16.625
        },
        blend(ms, weight) {
          calls.push([ms, weight])
          return weight === 0.5 ? 0.1 : 1.5
        },
      }
      assert.equal(await run({ wasm, imports }), 'value 0x1.8p+0\n')
      assert.deepEqual(calls, [0.5, [16.625, 0.5], 0.5, [16.625, Math.fround(0.1)]])
      for (const invalid of [undefined, '16.625', { errno: 2 }, 1n]) {
        await assert.rejects(run({ wasm, imports: { ...imports, elapsed: () => invalid } }),
          TypeError)
        await assert.rejects(run({ wasm, imports: { ...imports, blend: () => invalid } }),
          TypeError)
      }
    })

    test(mode + ' distinguishes repeated names from text and similar names', async () => {
      const name = mode + 'Names'
      writeFileSync(file(name + '.lyr'), `let env.core.(
  num.(u32), task.(async, future), text.(string),
)

let read_a : string -> u32 / async, io

let read_b : string -> u32 / async, io

let main :=
  | () -> (
    let a := (future (read_a "read_b")).await;
    let b := read_a "second";
    let c := read_b "third";
    (a, b, c, read_a "fourth")
  )
`)
      build(file(name + '.lyr'), name, '--js', null, workers)
      const { run } = await import(pathToFileURL(file(name + '.js')))
      const calls = []
      const imports = {
        read_a(text) { calls.push(text); return 1 },
        read_b(text) { calls.push(text); return 2 },
      }
      assert.equal(await run({ wasm: bytes(name), imports }), 'value (1, 1, 2, 1)\n')
      assert.deepEqual(calls, ['read_b', 'second', 'third', 'fourth'])
    })

    test(mode + ' keeps overlapping and shorter UTF-8 replies separate', async () => {
      const name = mode + 'Text'
      writeFileSync(file(name + '.lyr'), `let env.core.(
  num.(u32), task.(async, future, join), text.(string),
)

let main :=
  | () -> (
    let (a, b) := (join (future (word 0), future (word 1))).await;
    let c := word 2;
    (a, b, c, word 3)
  )

let word : u32 -> string / async, io
`)
      build(file(name + '.lyr'), name, '--js', null, workers)
      const { run } = await import(pathToFileURL(file(name + '.js')))
      const wasm = bytes(name)
      // The first buffer would fit the second reply if reused too early.
      const words = ['a🍏b', '日本語', 'x', '']
      const imports = { word: n => words[n] }
      assert.equal(await run({ wasm, imports }), 'value ("a🍏b", "日本語", "x", "")\n')

      // Leave all guest text storage available to the reply at the limit.
      let full = '🍏'.repeat(4096)
      const edge = () => run({ wasm, imports: { word: n => n === 2 ? full : '' } })
      assert.equal(await edge(), `value ("", "", "${full}", "")\n`)
      full += 'x'
      await assert.rejects(edge(), /word returned too much data/)
    })

    test(mode + ' resumes simultaneous replies in settlement order', async t => {
      const name = mode + 'Replies'
      writeFileSync(file(name + '.lyr'), `let env.core.(
  effect.(log), num.(u32), task.(async, future, join),
)

let main :=
  | () -> (join (
    future (let x := sample 1; log "one"; x),
    future (let y := sample 2; log "two"; y),
    future (let z := sample 3; log "three"; z)
  )).await

let sample : u32 -> u32 / async, io
`)
      build(file(name + '.lyr'), name, '--js', null, workers)
      const { run } = await import(pathToFileURL(file(name + '.js')))
      const replies = new Map()
      const imports = { sample(n) {
        const { promise, resolve } = Promise.withResolvers()
        replies.set(n, resolve)
        // Settle all three before the guest resumes for the first reply.
        if (replies.size === 3) queueMicrotask(() => {
          for (const i of [3, 1, 2]) replies.get(i)(i * 10)
        })
        return promise
      } }
      const { signal } = new AbortController()
      const listen = t.mock.method(AbortSignal.prototype, 'addEventListener')
      assert.equal(await run({ wasm: bytes(name), imports, signal }),
        'log three\nlog one\nlog two\nvalue (10, 20, 30)\n')
      // Both drivers wait on a private signal. Only the first reply can block.
      const waits = listen.mock.calls.filter(c => c.arguments[0] === 'abort')
      assert.equal(waits.length, 1)
      assert.notEqual(waits[0].this, signal)

      // A plain value must not overtake an earlier fulfilled Promise.
      // A function can itself be a thenable.
      const mixed = { sample(n) {
        if (n === 1) return Promise.resolve(11)
        if (n === 2) return 22
        return Object.assign(() => assert.fail(), { then(resolve) { resolve(33) } })
      } }
      assert.equal(await run({ wasm: bytes(name), imports: mixed }),
        'log one\nlog two\nlog three\nvalue (11, 22, 33)\n')
    })

    test(mode + ' counts queued replies towards the next event loop turn', async () => {
      const name = mode + 'Batch'
      build('tests/compiler/wasm/poll/batch.lyr', name, '--js', null, workers)
      const { run } = await import(pathToFileURL(file(name + '.js')))
      const stop = new AbortController()
      const imports = { async next_frame(n) {
        // The second turn (reply 32) falls in the middle of a batch.
        if (n === 18) setImmediate(() => stop.abort())
        return Number(n < 33)
      } }
      await assert.rejects(run({ wasm: bytes(name), imports, signal: stop.signal }),
        reason => reason === stop.signal.reason)
    })

    test(mode + ' keeps both words of concurrent f64 replies per request', async () => {
      const name = mode + 'Samples'
      writeFileSync(file(name + '.lyr'), `let env.core.(
  num.(f64, u32), result.(result), task.(async, future, join),
)

let main :=
  | () -> (join (future (sample 1), future (sample 2))).await

let sample : u32 -> result f64 u32 / async, io
`)
      build(file(name + '.lyr'), name, '--js', null, workers)
      const { run } = await import(pathToFileURL(file(name + '.js')))
      const wasm = bytes(name)
      const pair = (first, second) => run({
        wasm, imports: { async sample(n) { return n === 1 ? first : second } },
      })
      assert.equal(await pair(Number.MIN_VALUE, 1 + 2 * Number.EPSILON),
        'value (ok 0x0.0000000000001p-1022, ok 0x1.0000000000002p+0)\n')
      assert.equal(await pair(-0, { errno: 42 }), 'value (ok -0, err 42)\n')
      assert.equal(await pair(NaN, Infinity), 'value (ok nan, ok inf)\n')
    })
  }

  test('Worker builds can finish and cancel without AbortSignal.any', async t => {
    build('tests/compiler/wasm/poll/heartbeat.lyr', 'localAbort', '--js', null, true)
    const { run } = await import(pathToFileURL(file('localAbort.js')))
    const wasm = bytes('localAbort')
    const { any } = AbortSignal
    t.after(() => { AbortSignal.any = any })
    AbortSignal.any = undefined
    for (const maxWorkers of [0, 1]) {
      const stop = new AbortController()
      const options = { wasm, maxWorkers, signal: stop.signal }
      await assert.rejects(run(options), /Missing Lyren import next_frame/)
      assert.equal(getEventListeners(stop.signal, 'abort').length, 0)
      const ready = { next_frame: n => Number(n < 32) }
      assert.equal(await run({ ...options, imports: ready }), 'value 32\n')
      assert.equal(getEventListeners(stop.signal, 'abort').length, 0)
      const reason = new Error('stop')
      const imports = { next_frame() {
        stop.abort(reason)
        return new Promise(() => {})
      } }
      await assert.rejects(run({ ...options, imports }), error => error === reason)
      assert.equal(getEventListeners(stop.signal, 'abort').length, 0)
    }
    const setup = new AbortController()
    const imports = { get next_frame() { setup.abort(); return assert.fail } }
    await assert.rejects(run({ wasm, imports, signal: setup.signal }),
      error => error === setup.signal.reason)
    assert.equal(getEventListeners(setup.signal, 'abort').length, 0)
  })

  test('a custom host exchanges f32 and f64 bit patterns low word first', async () => {
    writeFileSync(file('rawFrames.lyr'), `let env.core.(num.(f32, f64), task.(async, future))

let main :=
  | () -> (future (sample 0.5 0.1)).await

let sample : f32 -> f64 -> f64 / async, io
`)
    build(file('rawFrames.lyr'), 'rawFrames', '--types')
    const args = [], reads = [], output = []
    let id
    const { instance } = await WebAssembly.instantiate(bytes('rawFrames'), { env: {
      write(byte) { output.push(byte) },
      control(op, a, b) {
        switch (op) {
          case 14: id = a; assert.equal(b, 18); break
          case 23: args.push([a, b]); break
          case 26: args.push([a >>> 0, b >>> 0]); break
          case 17: return id
          case 24:
            assert.equal(a, id)
            reads.push(b)
            return [1, 0x3ff00000][b]
          case 20: assert.deepEqual(reads, [0, 1]); break
        }
        return 0
      },
    } })
    const { poll } = instance.exports
    const ticket = poll(0)
    assert.ok(ticket > 0)
    assert.deepEqual(args, [[0x3f000000, 7], [0x9999999a, 0x3fb99999]])
    assert.equal(poll(ticket), 0)
    assert.equal(Buffer.from(output).toString(), 'value 0x1.0000000000001p+0\n')
  })

  test('a cache hit retains named imports and rejects a timer-only guest', async () => {
    build(named, 'plainImports')
    build(named, 'named', '--js')
    build(named, 'importTypes', '--types')
    assert.deepEqual(bytes('named'), bytes('plainImports'))
    assert.deepEqual(bytes('named'), bytes('importTypes'))
    const types = readFileSync(file('importTypes.d.ts'), 'utf8')
    const api = readFileSync(file('named.d.ts'), 'utf8')
    assert.doesNotMatch(api, /PollImports|PollExports|PollOperation/)
    assert.match(types, /same build/)
    assert.match(types, /export type PollImports/)
    assert.match(types, /'fetch_text': \(arg0: string,/)
    assert.match(types, /'count_after': \(arg0: number, arg1: number,/)
    const { run } = await import(pathToFileURL(file('named.js')))
    await assert.rejects(run({ wasm: bytes('app') }), /Incompatible Lyren async host/)
    const wasm = bytes('named')
    const inherited = Object.create({ fetch_text: () => 'ok', count_after: () => 0 })
    await assert.rejects(run({ wasm, imports: inherited }), /Missing Lyren import/)
  })

  test('the two hosts join the same Promises in argument order', async () => {
    build(named, 'pair', '--js')
    build(named, 'barePair')
    const { run } = await import(pathToFileURL(file('pair.js')))
    const { runJoin } = await import('./join_host.mts')
    const wasm = bytes('pair')
    const module = new WebAssembly.Module(bytes('barePair'))
    await checkJoin(imports => run({ wasm, imports }))
    await checkJoin(imports => runJoin(module, imports))
  })

  async function checkJoin(start) {
    const gate = Promise.withResolvers()
    const imports = {
      fetch_text(path, { signal }) {
        assert.equal(path, '/test')
        assert.equal(signal.aborted, false)
        return gate.promise
      },
      async count_after(x, y) {
        setImmediate(() => gate.resolve('こんにちは'))
        return x + y
      },
    }
    assert.equal(await start(imports), 'value (ok "こんにちは", 13)\n')
    imports.count_after = (x, y) => x + y
    imports.fetch_text = () => ({ errno: 404 })
    assert.equal(await start(imports), 'value (err 404, 13)\n')
    imports.fetch_text = () => 'a'.repeat(16385)
    assert.equal(await start(imports), 'value (err 27, 13)\n')
    imports.fetch_text = () => '🍏'.repeat(4096) + 'x'
    assert.equal(await start(imports), 'value (err 27, 13)\n')
    imports.fetch_text = () => 'ok'
    for (const invalid of [-1, 0x100000000, 1.5, true, { errno: 2 }]) {
      imports.count_after = () => invalid
      await assert.rejects(start(imports), TypeError)
    }
    const waiting = Promise.withResolvers()
    imports.count_after = (_, __, options) => {
      waiting.resolve(options)
      return new Promise(() => {})
    }
    const failure = new Error('refused')
    imports.fetch_text = async () => { await waiting.promise; throw failure }
    await assert.rejects(start(imports), error => error === failure)
    const { signal, lifetime } = await waiting.promise
    assert.equal(signal.aborted, true)
    assert.equal(lifetime.aborted, true)
  }

  test('race drops both late and queued replies before the next call', async () => {
    writeFileSync(file('contest.lyr'), `let env.core.(
  mem.(ref), num.(u32), result.(result),
  task.(async, future, race), text.(string),
)

let main :=
  | () -> (
    let win := (race (future (read_file "a"), future (fetch_text "b"))).await;
    (win, read_file "c")
  )

let fetch_text : ref string -> result string u32 / async, net

let read_file : ref string -> result string u32 / async, fs.read
`)
    build(file('contest.lyr'), 'contest', '--js')
    const { run } = await import(pathToFileURL(file('contest.js')))
    const late = Promise.withResolvers()
    let signal
    const imports = {
      async fetch_text() { return 'first' },
      read_file(path, options) {
        if (path === 'a') { signal = options.signal; return late.promise }
        assert.equal(path, 'c')
        late.resolve('ignored')
        return 'last'
      },
    }
    const output = await run({ wasm: bytes('contest'), imports })
    assert.equal(output, 'value (ok "first", ok "last")\n')
    assert.equal(signal.aborted, true)

    // The losing rejection can already be queued when the winner resumes.
    let loser
    imports.read_file = path => path === 'a' ? 'won' : 'next'
    imports.fetch_text = async (_, options) => {
      loser = options.signal
      throw new Error('lost')
    }
    assert.equal(await run({ wasm: bytes('contest'), imports }),
      'value (ok "won", ok "next")\n')
    assert.equal(loser.aborted, true)

    // An earlier fulfilled Promise still wins against a synchronous reply.
    imports.read_file = path => path === 'a' ? Promise.resolve('first') : 'last'
    imports.fetch_text = () => 'second'
    assert.equal(await run({ wasm: bytes('contest'), imports }), output)
  })

  test('a custom host can return a full u32, independently of the status', async () => {
    const source = readFileSync(named, 'utf8').replace(/^  \| \(\) -> .*$/m,
      '  | () -> count_after 8 5')
    writeFileSync(file('word.lyr'), source)
    build(file('word.lyr'), 'word', '--types')
    assert.doesNotMatch(readFileSync(file('word.d.ts'), 'utf8'), /fetch_text/)
    const name = [], args = [], output = []
    let id, released
    const { instance } = await WebAssembly.instantiate(bytes('word'), { env: {
      write(byte) { output.push(byte) },
      control(op, a, b) {
        switch (op) {
          case 14: id = a; assert.equal(b, 11); break
          case 15: name.push(a); break
          case 21: assert.equal(Buffer.from(name).toString(), 'count_after'); break
          case 23: assert.equal(b, 1); args.push(a); break
          case 16: assert.equal(a, id); break
          case 1: assert.deepEqual([a, b], [0, 1_000_000_000]); break
          case 17: return id
          case 18: return 0
          case 24: assert.equal(a, id); return 0xffffffff
          case 20: released = a; break
          default: assert.fail('unexpected operation ' + op)
        }
        return 0
      },
    } })
    const { poll } = instance.exports
    const ticket = poll(0)
    assert.ok(ticket > 0)
    assert.deepEqual(args, [8, 5])
    assert.equal(poll(ticket), 0)
    assert.equal(released, id)
    assert.equal(Buffer.from(output).toString(), 'value 4294967295\n')
  })

  test('typed calls preserve boolean, signed integer, string and unit values', async () => {
    writeFileSync(file('scalars.lyr'), `let env.core.(
  bool.(bool, true), num.(i32), task.(async, future), text.(string),
)

let changed : bool -> i32 -> string -> bool / async, io

let signed : () -> i32 / async, io

let finish : () -> () / async, io

let main :=
  | () -> (
    let number := (future (signed ())).await;
    let value := changed true number "hello";
    finish ();
    (value, number)
  )
`)
    build(file('scalars.lyr'), 'scalars', '--js')
    const { run } = await import(pathToFileURL(file('scalars.js')))
    let ended = false
    const imports = {
      signed: () => -6,
      changed(flag, value, text) {
        assert.deepEqual([flag, value, text], [true, -6, 'hello'])
        return false
      },
      async finish({ signal }) { ended = !signal.aborted },
    }
    assert.equal(await run({ wasm: bytes('scalars'), imports }), 'value (false, -6)\n')
    assert.equal(ended, true)
  })

  test('named imports require poll and both async and a host effect', () => {
    const source = readFileSync(named, 'utf8')
    // Outside the poll extension the bodyless declaration is an operation.
    const operation = /error\[N30\].*row has to name fetch_text/
    const effect = /error\[N30\] Rejected by the effect check/
    for (const [name, row, reason] of [
      ['sync', 'net', operation],
      ['pure', 'async', effect],
      ['local', 'async, log', effect],
    ]) {
      writeFileSync(file(name + '.lyr'), source.replace('async, net', row))
      build(file(name + '.lyr'), name, '--js', reason)
    }
    const invalid = source.replace('result string u32', 'result string string')
    writeFileSync(file('unsupported.lyr'), invalid)
    const unsupported = spawnSync(lyr, ['build', '--dialect', 'full', '--wasm-poll',
      '--js', file('unsupported.lyr'), '--out', file('unsupported.wasm')], { encoding: 'utf8' })
    assert.equal(unsupported.status, 2)
    assert.match(unsupported.stderr, /unsupported poll import/)
    assert.equal(existsSync(file('unsupported.wasm')), false)
    const result = spawnSync(lyr, ['build', '--dialect', 'full', named, '--out', file('native')],
      { encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.match(result.stderr, operation)
    assert.equal(existsSync(file('native')), false)
  })
}
