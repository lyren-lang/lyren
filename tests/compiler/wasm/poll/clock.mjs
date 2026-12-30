import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

export function testClock({ build, bytes, file, lyr, readTasks }) {
  test('poll preserves unsigned seconds and replaces both words on resume', async () => {
    for (const named of [false, true]) {
      const name = named ? 'wideControl' : 'wideTimer'
      writeFileSync(file(name + '.lyr'), `let env.core.(num.(u32), task.(async, future))

let main :=
  | () -> (future (
    pass_time 4294967295 17;
    let n := ${named ? 'step 42' : 'u32 42'};
    pass_time 0 23;
    n
  )).await

let pass_time : u32 -> u32 -> () / async
${named ? '\nlet step : u32 -> u32 / async, io\n' : ''}`)
      build(file(name + '.lyr'), name, '--js')
      const { run } = await import(pathToFileURL(file(name + '.js')))
      const events = []
      const imports = { async step(n) { events.push(n); return n } }
      const wait = (s, ns) => { events.push([s, ns]) }
      assert.equal(await run({ wasm: bytes(name), imports, wait }), 'value 42\n')
      assert.deepEqual(events, named
        ? [[0xffffffff, 17], 42, [0, 23]]
        : [[0xffffffff, 17], [0, 23]])
    }
  })

  test('a timer tie follows input order even when the first child yields', async () => {
    await checkTies('tie', 'ties.lyr', 'value (1, 1, 2, (1, 1))\n',
      [[0, 3000000], [0, 3000000], [0, 1000000], [0, 3000000]])
  })

  test('a race of handles alone keeps input order across scope turns', async () => {
    await checkTies('handles', 'handle_ties.lyr', 'value (1, 1, 2)\n',
      [[0, 3000000], [0, 3000000], [0, 1000000]])
  })

  test('cancelled cleanup waits for new and pending timers before publication', () => {
    // A synchronous poll loop cannot be interrupted by a JS timeout in its own process.
    for (const workers of [false, true]) {
      const name = workers ? 'workerCleanup' : 'cleanup'
      build('tests/compiler/wasm/poll/cleanup_timer.lyr', name, '--js', null, workers)
      const child = spawnSync(process.execPath, ['--input-type=module', '-', file(name)], {
        input: `
          import { readFileSync } from 'node:fs'
          import { pathToFileURL } from 'node:url'
          const base = process.argv[2]
          const { run } = await import(pathToFileURL(base + '.js'))
          const waits = []
          const wasm = readFileSync(base + '.wasm')
          const output = await run({ wasm, wait(s, ns) { waits.push([s, ns]) } })
          console.log(JSON.stringify({ waits, output }))
        `,
        encoding: 'utf8', timeout: 10000,
      })
      assert.ifError(child.error)
      assert.equal(child.status, 0, child.stderr)
      assert.deepEqual(JSON.parse(child.stdout), {
        waits: [[0, 1000000], [0, 2000000]],
        output: 'log start\nlog awake\nlog closed 1\nlog first\n' +
          'log pending\nlog resumed\nlog closed 2\nlog second\nvalue (3, 4)\n',
      })
    }
  })

  async function checkTies(label, fixture, expected, deadlines) {
    const source = 'tests/compiler/wasm/poll/' + fixture
    const answer = spawnSync(lyr, ['exec', '--dialect', 'full', '--interpret', source],
      { encoding: 'utf8' })
    assert.equal(answer.status, 0, answer.stderr)
    assert.equal(answer.stdout, expected)

    // A losing host call selects the Promise driver without changing the clock.
    const hosted = file('hosted-' + label + '.lyr')
    const text = readFileSync(source, 'utf8').replace('4000000; u32 1', '4000000; never 1')
    writeFileSync(hosted, text + '\nlet never : u32 -> u32 / async, io\n')
    for (const prefix of ['', 'worker-', 'hosted-']) {
      const name = prefix + label
      build(prefix === 'hosted-' ? hosted : source, name, '--js', null,
        prefix === 'worker-')
      const { run } = await import(pathToFileURL(file(name + '.js')))
      const waits = []
      const wait = (s, ns) => { waits.push([s, ns]) }
      const imports = { never: assert.fail }
      assert.equal(await run({ wasm: bytes(name), imports, wait }), expected)
      assert.deepEqual(waits, deadlines)
    }
  }

  // An import advances time before its Promise resolves. A wait that survives
  // the next turn fires at its original deadline, even across several replies.
  async function simulate(name, workers, source) {
    writeFileSync(file(name + '.lyr'), source)
    build(file(name + '.lyr'), name, '--js', null, workers)
    const { run } = await import(pathToFileURL(file(name + '.js')))
    let time = 0
    const waits = []
    const output = await run({
      wasm: bytes(name),
      now: () => 123.125 + time,
      imports: { async load(ms) { time += ms; return 1 } },
      wait(s, ns, signal) {
        const delay = s * 1000 + ns / 1_000_000
        const due = time + delay
        waits.push(delay)
        return new Promise(resolve => setImmediate(() => {
          if (!signal.aborted) time = Math.max(time, due)
          resolve()
        }))
      },
    })
    return { output, waits, time }
  }

  for (const workers of [false, true]) {
    const mode = workers ? 'workers' : 'single'
    test(mode + ' counts host waits towards a timeout', async () => {
      const result = await simulate(mode + 'Timeout', workers, `let env.core.effect.(diverge)
let env.core.num.(u32)
let env.core.task.(async, future, race)

let main :=
  | () -> (race (future (pass_time 0 290000000; u32 42), future (polls 5))).await

let polls : u32 -> u32 / async, net, diverge :=
  | n -> match n with
    | 0 -> 0
    | _ -> (
      let _ := load 80;
      pass_time 0 20000000;
      polls (n - 1)
    )

let load : u32 -> u32 / async, net

let pass_time : u32 -> u32 -> () / async
`)
      assert.equal(result.output, 'value 42\n')
      assert.equal(result.time, 290)
      assert.deepEqual(result.waits, [290, 20, 190, 20, 90])
    })

    test(mode + ' keeps an earlier deadline across a second boundary', async () => {
      const result = await simulate(mode + 'Order', workers, `let env.core.effect.(log)
let env.core.num.(u32)
let env.core.task.(async, future, join)

let main :=
  | () -> (
    pass_time 0 900000000;
    (join (
      future (pass_time 1 300000000; log "first"),
      future (let _ := load 1200; pass_time 0 200000000; log "second")
    )).await
  )

let load : u32 -> u32 / async, net

let pass_time : u32 -> u32 -> () / async
`)
      assert.match(result.output, /^log first\nlog second\n/)
      assert.deepEqual(result.waits, [900, 1300, 100])
      assert.equal(result.time, 2300)
    })
  }

  test('an overdue timer runs before a ready reply without losing it', async () => {
    const result = await simulate('overdue', false, `let env.core.effect.(log)
let env.core.num.(u32)
let env.core.task.(async, future, join)

let main :=
  | () -> (join (
    future (let _ := load 60; log "reply"),
    future (pass_time 0 50000000; log "timer")
  )).await

let load : u32 -> u32 / async, net

let pass_time : u32 -> u32 -> () / async
`)
    assert.equal(result.output, 'log timer\nlog reply\nvalue ((), ())\n')
    assert.deepEqual(result.waits, [50])
  })

  test('invalid clock readings cancel the outstanding wait and read', async () => {
    const { run } = await readTasks('badClock',
      '(join (future (read "a"), future (pass_time 1 0; u32 42))).await')
    for (const end of [NaN, Infinity, 9]) {
      let time = 10, alarm, request
      const task = run({
        wasm: bytes('badClock'),
        now: () => time,
        wait(s, ns, signal) { alarm = signal; return new Promise(() => {}) },
        readFile(_, { signal }) {
          request = signal
          time = end
          return new Uint8Array()
        },
      })
      await assert.rejects(task, RangeError)
      assert.ok(alarm.aborted)
      assert.ok(request.aborted)
    }
  })

  test('a custom host can report elapsed time or return just the request ID', async () => {
    await readTasks('elapsed',
      '(join (future (read "a"), future (pass_time 1 0; u32 42))).await')
    const module = new WebAssembly.Module(bytes('elapsed'))
    function resume(elapsed) {
      let id
      const waits = [], output = []
      const { poll } = new WebAssembly.Instance(module, { env: {
        write(byte) { output.push(byte) },
        control(op, a, b) {
          switch (op) {
            case 1: waits.push([a, b]); break
            case 14: id = a; break
            case 17:
              if (!elapsed) return id
              if (b === 1) return -1
              return a === 0 ? id : elapsed[a - 1]
            case 15: case 16: case 18: case 20: case 21: case 22: break
            default: assert.fail('unexpected operation ' + op)
          }
          return 0
        },
      } }).exports
      const ticket = poll(0)
      assert.deepEqual(waits, [[1, 0]])
      const next = poll(ticket)
      assert.ok(next > 0)
      assert.equal(poll(next), 0)
      assert.equal(Buffer.from(output).toString(), 'value (7, 42)\n')
      return waits[1]
    }
    assert.deepEqual(resume(), [1, 0])
    assert.deepEqual(resume([0, 1]), [0, 999_999_999])
    for (const invalid of [[0, 1_000_000_000], [1, 0], [0xffffffff, 1]]) {
      assert.throws(() => resume(invalid), WebAssembly.RuntimeError)
    }
  })
}
