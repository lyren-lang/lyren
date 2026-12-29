import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { getEventListeners } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync('.work/test-stream-')
after(() => rmSync(dir, { recursive: true, force: true }))
const lyr = process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim()
const source = readFileSync('tests/compiler/wasm/poll/stream.lyr', 'utf8')
const binary = readFileSync('tests/compiler/wasm/poll/byte_stream.lyr', 'utf8')
writeFileSync(dir + '/package.json', '{"type":"module"}\n')

async function build(name, program = source, workers = false) {
  const file = dir + '/' + name
  writeFileSync(file + '.lyr', program)
  execFileSync(lyr, [
    'build', '--dialect', 'full', '--wasm-poll', '--js', ...(workers ? ['--workers'] : []),
    file + '.lyr', '--out', file + '.wasm',
  ])
  const { run, textChunks, byteChunks } = await import(pathToFileURL(file + '.js'))
  const wasm = readFileSync(file + '.wasm')
  return {
    textChunks, byteChunks,
    files: readFile => run({ wasm, readFile }),
    read: (read_chunk, signal, wait) => run({ wasm, signal, wait, imports: { read_chunk } }),
  }
}

function bytes(...parts) {
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part)
      controller.close()
    },
  })
}

const { textChunks, read } = await build('stream')
const raw = await build('binary', binary)
const parallel = await build('binaryWorker', binary, true)

for (const [mode, host] of [['single', raw], ['workers', parallel]]) {
  test(mode + ' lets a timer abort immediately ready reads before EOF', async t => {
    const stop = new AbortController()
    const reason = new Error('cancelled by timer')
    const chunk = new Uint8Array(4096)
    let calls = 0, timer, lifetime
    t.after(() => clearTimeout(timer))
    const result = host.read(async options => {
      lifetime = options.lifetime
      if (++calls === 1) timer = setTimeout(() => stop.abort(reason), 0)
      return calls <= 256 ? chunk : new Uint8Array()
    }, stop.signal, assert.fail)
    await assert.rejects(result, error => error === reason)
    assert.ok(calls <= 256)
    assert.ok(lifetime.aborted)
    assert.equal(getEventListeners(stop.signal, 'abort').length, 0)
  })
}

test('binary streams preserve every byte and reuse a bounded guest vector', async () => {
  const input = Buffer.alloc(100003)
  for (let i = 0; i < input.length; i++) input[i] = i % 256
  assert.equal(await raw.read(() => input), 'value err 27\n')
  for (const host of [raw, parallel]) {
    const next = host.byteChunks(() => bytes(
      Buffer.alloc(0), input.subarray(0, 4000), Buffer.alloc(0), input.subarray(4000),
    ))
    const parts = []
    const output = await host.read(async options => {
      const chunk = await next(options)
      assert.ok(chunk instanceof Uint8Array)
      assert.ok(chunk.length <= 4096)
      assert.equal(chunk.buffer.byteLength, chunk.length)
      parts.push(chunk)
      return chunk
    })
    assert.equal(output, 'value ok 100003\n')
    assert.deepEqual(Buffer.concat(parts), input)
    assert.equal(parts.at(-1).length, 0)
  }
})

test('an eight MiB read fits the poll instruction budget', async () => {
  const part = new Uint8Array(65536).fill(255)
  const next = raw.byteChunks(() => bytes(...Array(128).fill(part)))
  assert.equal(await raw.read(next), 'value ok 8388608\n')
})

test('coalescing fills each reply and flushes a short tail at EOF', async () => {
  const open = () => bytes(
    Uint8Array.of(0), new Uint8Array(),
    Uint8Array.of(1, 2, 3, 4, 5, 6), Uint8Array.of(7, 8),
  )
  for (const options of [{ chunkSize: 4 }, { chunkSize: 4, coalesce: true }]) {
    const next = raw.byteChunks(open, options)
    const parts = []
    const result = await raw.read(async request => {
      const part = await next(request)
      assert.equal(part.buffer.byteLength, part.length)
      parts.push([...part])
      return part
    })
    assert.equal(result, 'value ok 9\n')
    assert.deepEqual(parts, options.coalesce
      ? [[0, 1, 2, 3], [4, 5, 6, 7], [8], []]
      : [[0], [1, 2, 3, 4], [5, 6], [7, 8], []])
  }
})

test('byte chunk sizes respect the reply limit and the guest arena', async () => {
  const { byteChunks } = raw
  assert.throws(() => byteChunks(assert.fail, { coalesce: 'false' }), TypeError)
  for (const chunkSize of [0, -1, 1.5, 16385, NaN]) {
    assert.throws(() => byteChunks(assert.fail, { chunkSize }), RangeError)
  }
  const small = await build('small', binary.replace('arena 16384', 'arena 8'))
  const full = () => bytes(new Uint8Array(16384))
  assert.equal(await raw.read(byteChunks(full, { chunkSize: 16384 })), 'value ok 16384\n')
  const open = () => bytes(Uint8Array.of(255, 0, 128, 0, 255, 0, 128, 0, 255))
  assert.equal(await small.read(byteChunks(open)), 'value err 12\n')
  assert.equal(await small.read(byteChunks(open, { chunkSize: 4 })), 'value ok 9\n')
  assert.equal(await raw.read(byteChunks(() => null)), 'value ok 0\n')
  assert.equal(await raw.read(byteChunks(() => bytes())), 'value ok 0\n')
  assert.equal(await raw.read(byteChunks(() => ({ errno: 5 }))), 'value err 5\n')
})

function buildByteRace() {
  const program = binary.slice(0, binary.indexOf('    receive 0 data'))
    .replace('async, future', 'async, future, race') + `
    let get := future (read_chunk data);
    let a := (race (get, future (pass_time 1 0; timeout ()))).await;
    let b := read_chunk data;
    let c := read_chunk data;
    let last := vec.pop data;
    (a, b, c, last, vec.pop data)
  )

let pass_time : u32 -> u32 -> () / async

let timeout : () -> result u32 u32 :=
  | () -> err 125

let read_chunk : mut (vec u8) -> result u32 u32 / alloc, async, net, state
`
  return build('byteRace', program)
}

const byteRace = await buildByteRace()

test('a cancelled byte read resumes at the same offset and unlocks', async () => {
  let controller, cancelled = 0, calls = 0
  const stream = new ReadableStream({
    start(c) { controller = c },
    cancel() { cancelled++ },
  })
  const next = byteRace.byteChunks(() => stream, { chunkSize: 1 })
  const output = await byteRace.read(options => {
    if (++calls === 2) controller.enqueue(Uint8Array.of(255, 0, 17))
    return next(options)
  }, undefined, async () => {})
  assert.equal(output, 'value (err 125, ok 1, ok 1, some 0, some 255)\n')
  assert.equal(cancelled, 1)
  assert.equal(stream.locked, false)
})

test('a coalesced read that loses a race keeps its partial reply', async () => {
  const waiting = Promise.withResolvers()
  let controller
  const split = new ReadableStream({
    start(c) {
      controller = c
      c.enqueue(Uint8Array.of(255))
    },
    pull() { waiting.resolve() },
  }, { highWaterMark: 0 })
  const fill = byteRace.byteChunks(() => split, { chunkSize: 2, coalesce: true })
  let requests = 0
  const resumed = await byteRace.read(options => {
    if (++requests === 2) {
      controller.enqueue(Uint8Array.of(0))
      controller.close()
    }
    return fill(options)
  }, undefined, () => waiting.promise)
  assert.equal(resumed, 'value (err 125, ok 2, ok 0, some 0, some 255)\n')
  assert.equal(split.locked, false)
})

test('aborting during a coalesced read unlocks the source', async () => {
  const waiting = Promise.withResolvers()
  const stop = new AbortController()
  const reason = new Error('stop')
  let cancelled
  const stream = new ReadableStream({
    start(c) { c.enqueue(Uint8Array.of(42)) },
    pull() { waiting.resolve() },
    cancel(error) { cancelled = error },
  }, { highWaterMark: 0 })
  const next = raw.byteChunks(() => stream, { coalesce: true })
  const task = raw.read(next, stop.signal)
  await waiting.promise
  stop.abort(reason)
  await assert.rejects(task, error => error === reason)
  assert.equal(cancelled, reason)
  assert.equal(stream.locked, false)
})

test('a single reply stays bounded while the same bytes stream through futures', async () => {
  const input = Buffer.from('\uFEFFxあ𠮷\0'.repeat(9200))
  assert.equal(await read(() => input.toString()), 'value err 27\n')
  let opened = 0
  const next = textChunks(async () => {
    opened++
    return bytes(input.subarray(0, 2), Buffer.alloc(0), input.subarray(2, 6), input.subarray(6))
  })
  for (const host of [read, (await build('parallel', source, true)).read]) {
    const parts = []
    const result = await host(async options => {
      const chunk = await next(options)
      assert.ok(Buffer.byteLength(chunk) <= 4096)
      parts.push(chunk)
      return chunk
    })
    assert.equal(result, 'value ok ' + input.length + '\n')
    assert.ok(input.equals(Buffer.from(parts.join(''))))
  }
  assert.equal(opened, 2)
})

test('empty, incomplete and invalid input are distinct from I/O failures', async () => {
  assert.equal(await read(textChunks(() => null)), 'value ok 0\n')
  assert.equal(await read(textChunks(() => bytes())), 'value ok 0\n')
  for (const data of [[0xe3], [0xf0, 0x90], [0x61, 0xff]]) {
    assert.equal(await read(textChunks(() => bytes(Uint8Array.from(data)))), 'value err 84\n')
  }
  assert.equal(await read(textChunks(() => ({ errno: 404 }))), 'value err 404\n')
  const failure = new Error('offline')
  await assert.rejects(read(textChunks(async () => { throw failure })), e => e === failure)
  const broken = new ReadableStream({ pull(controller) { controller.error(failure) } })
  await assert.rejects(read(textChunks(() => broken)), e => e === failure)
  assert.equal(broken.locked, false)
})

test('run abort interrupts a pending import even when it ignores cancellation', async () => {
  const controller = new AbortController()
  const failure = new Error('stop')
  const started = Promise.withResolvers()
  const pending = Promise.withResolvers()
  const task = read(({ signal }) => {
    started.resolve(signal)
    return pending.promise
  }, controller.signal)
  const signal = await started.promise
  controller.abort(failure)
  setImmediate(() => pending.resolve(''))
  await assert.rejects(task, error => error === failure)
  assert.equal(signal.reason, failure)
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0)
  await assert.rejects(read(assert.fail, controller.signal), error => error === failure)
})

const header = source.slice(0, source.indexOf('let main :='))
const signature = source.slice(source.indexOf('let read_chunk :'))
const single = header + signature + '\nlet main :=\n  | () -> '

test('a losing read keeps its outstanding bytes for the next future', async () => {
  const program = single.replace('async, future', 'async, future, race') + `(
    let a := (race (future (first ()), future (pass_time 1 0; u32 71))).await;
    (a, read_chunk (), read_chunk ())
  )

let pass_time : u32 -> u32 -> () / async

let first : () -> u32 / async, net :=
  | () -> match read_chunk () with
    | ok _  -> 1
    | err e -> e
`
  const host = await build('race', program)
  let source, count = 0
  const next = host.textChunks(() => new ReadableStream({
    start(controller) { source = controller },
  }))
  const answer = await host.read(options => {
    if (++count === 2) {
      source.enqueue(Buffer.from('after race'))
      source.close()
    }
    return next(options)
  }, undefined, async () => {})
  assert.equal(answer, 'value (71, ok "after race", ok "")\n')
})

test('one adapter opens independent streams and early return releases both', async () => {
  const host = await build('single', single + '(future (read_chunk ())).await\n')
  const opened = []
  let cancelled = 0
  const next = textChunks(() => {
    const value = String(opened.length + 1)
    const stream = new ReadableStream({
      start(controller) { controller.enqueue(Buffer.from(value)) },
      cancel() { cancelled++ },
    })
    opened.push(stream)
    return stream
  })
  const results = await Promise.all([host.read(next), host.read(next)])
  assert.deepEqual(results.sort(), ['value ok "1"\n', 'value ok "2"\n'])
  assert.equal(cancelled, 2)
  assert.ok(opened.every(stream => !stream.locked))
})

test('overlapping calls cannot consume the same stream position', async () => {
  const program = single.replace('async, future', 'async, future, join')
    + '(join (future (read_chunk ()), future (read_chunk ()))).await\n'
  const host = await build('overlap', program)
  const result = await host.read(textChunks(() => bytes(Buffer.from('first'))))
  assert.equal(result, 'value (ok "first", err 16)\n')
})

test('aborting during open discards and cancels a late stream', async () => {
  const stop = new AbortController()
  const opened = Promise.withResolvers()
  const late = Promise.withResolvers()
  const cancelled = Promise.withResolvers()
  const pending = read(textChunks(({ signal }) => {
    opened.resolve(signal)
    return late.promise
  }), stop.signal)
  const lifetime = await opened.promise
  stop.abort()
  await assert.rejects(pending, error => error === stop.signal.reason)
  assert.equal(lifetime.reason, stop.signal.reason)
  late.resolve(new ReadableStream({ cancel: cancelled.resolve }))
  assert.equal(await cancelled.promise, stop.signal.reason)
})

test('an in-flight stream is cancelled and unlocked when its run stops', async () => {
  const host = await build('workerStop', source, true)
  for (const run of [host.read, read]) {
    const abort = new AbortController()
    const reason = new Error('page closed')
    const started = Promise.withResolvers()
    const cancelled = []
    const stream = new ReadableStream({
      pull() { started.resolve() },
      cancel(error) { cancelled.push(error) },
    }, { highWaterMark: 0 })
    const task = run(textChunks(() => stream), abort.signal)
    await started.promise
    abort.abort(reason)
    await assert.rejects(task, error => error === reason)
    assert.deepEqual(cancelled, [reason])
    assert.equal(stream.locked, false)
  }
})

test('releasing a reply leaves its room available behind a live result', async () => {
  const host = await build('rooms', single + `(
    let a := read_chunk ();
    let b := read_chunk ();
    let first := count a;
    let c := count (read_chunk ());
    (first, b, c)
  )

let count : result string u32 -> u32 :=
  | ok text -> str.len (string.view text)
  | err e   -> e
`)
  const replies = ['a'.repeat(8192), 'held', 'c'.repeat(8192)]
  assert.equal(await host.read(() => replies.shift()), 'value (8192, ok "held", 8192)\n')
})

test('a malformed byte reply gives its room back before the next read', async () => {
  const host = await build('fileRooms', `let env.core.(
  mem.(ref), num.(u32), result.(err, ok, result),
  task.(async), text.(str, string),
)

let main :=
  | () -> (count "bad", count "good")

let count : ref string -> u32 / async, fs.read :=
  | path -> match take_text path with
    | ok text -> str.len (string.view text)
    | err e   -> e

let take_text : ref string -> result string u32 / async, fs.read
`)
  const result = await host.files(path => {
    const data = Buffer.alloc(16384, 97)
    if (path === 'bad') data[data.length - 1] = 0xff
    return data
  })
  assert.equal(result, 'value (84, 16384)\n')
})
