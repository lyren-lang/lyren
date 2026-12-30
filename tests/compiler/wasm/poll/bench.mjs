// Node host for the Lyren workloads in .x/bench/wasm_async.md.
// Each sample calls a fresh run. Compilation by lyr, file reads, JS module
// imports and waiting for terminated Workers to exit are outside the clock.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { pathToFileURL } from 'node:url'
import { promiseHooks } from 'node:v8'

const lyr = process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim()
const root = 'tests/compiler/wasm/poll/'
const dir = mkdtempSync('.work/wasm-async-bench-')
const jspi = typeof WebAssembly.Suspending === 'function' &&
  typeof WebAssembly.promising === 'function'

async function build(source, mode) {
  const name = source + '-' + mode
  const path = dir + '/' + name
  const target = mode === 'jspi' ? '--wasm-jspi' : '--wasm-poll'
  const flags = mode === 'workers' ? ['--workers'] : []
  execFileSync(lyr, [
    'build', '--dialect', 'full', target, ...flags, '--js',
    root + source + '.lyr', '--out', path + '.wasm',
  ], { stdio: ['ignore', 'ignore', 'inherit'] })
  const wasm = readFileSync(path + '.wasm')
  const { run } = await import(pathToFileURL(path + '.js'))
  sizes(name, path, mode, wasm)
  return { run, wasm, mode, name }
}

function sizes(name, path, mode, wasm) {
  const js = statSync(path + '.js').size
  const child = mode === 'workers' ? statSync(path + '.worker.js').size : 0
  console.log([name, wasm.length, js, child].join('\t'))
}

// Vary either the guest or its JS host. Check the other artifacts first.
async function previous(prefix, guest, hosts) {
  const files = [hosts ? '.wasm' : '.js', '.d.ts']
  if (guest.mode === 'workers') files.push('.worker.js')
  for (const ext of files) {
    assert.deepEqual(readFileSync(prefix + ext), readFileSync(dir + '/' + guest.name + ext))
  }
  const wasm = hosts ? guest.wasm : readFileSync(prefix + '.wasm')
  sizes(guest.name + '-previous', prefix, guest.mode, wasm)
  const { run } = hosts ? await import(pathToFileURL(prefix + '.js')) : guest
  return { ...guest, wasm, run }
}

const textReplies = {
  text: ['日', 'Ω🍏'],
  'text-1k': ['a'.repeat(1024), '🍏'.repeat(256)],
}

async function sample({ guest, count, workers, limit, task }) {
  const { run, wasm, mode } = guest
  let calls = 0, active = 0, peak = 0
  const options = { wasm }
  if (mode === 'workers') options.maxWorkers = limit
  if (task === 'sync') {
    options.imports = { next_frame(n) {
      calls++
      return Number(n + 1 < count)
    } }
  }
  const replies = textReplies[task]
  if (replies) {
    // Ten thousand KiB of replies exceed the shared instruction budget.
    if (task === 'text-1k') options.fuel = 'per-poll'
    options.imports = { next_frame(n) {
      calls++
      return replies[n % 2]
    } }
  }
  if (task === 'cancellable') options.signal = new AbortController().signal
  if (task === 'callbacks' || task === 'cancellable' || task === 'timers') {
    options.imports = { async next_frame(n) {
      calls++
      if (task === 'timers') await new Promise(resolve => setTimeout(resolve, 1))
      return Number(n + 1 < count)
    } }
  }
  if (task === 'batch') {
    options.imports = { async next_frame(n) {
      calls++
      peak = Math.max(peak, ++active)
      await Promise.resolve()
      active--
      return Number(n + 3 < count)
    } }
  }
  if (task === 'scopes') options.imports = { rounds() { calls++; return count } }
  const exits = []
  function started(worker) {
    exits.push(new Promise(resolve => worker.once('exit', resolve)))
  }
  process.on('worker', started)
  try {
    const begin = performance.now()
    const value = await run(options)
    const ms = performance.now() - begin
    if (task === 'mutex') {
      assert.equal(value, 'value ((31, 2, 3), (31, 5, 6))\n')
    } else if (replies) {
      assert.equal(calls, count)
      assert.equal(value, 'value "' + replies[(count - 1) % 2] + '"\n')
    } else if (task === 'batch') {
      assert.equal(calls, count)
      assert.equal(peak, 3)
      assert.equal(value, 'value ' + (count - 3) + '\n')
    } else {
      const result = task === 'scopes' ? count : count - 1
      assert.equal(calls, task === 'scopes' ? 1 : count)
      assert.equal(value, mode === 'jspi' ? result : 'value ' + result + '\n')
    }
    assert.equal(exits.length, workers)
    return ms
  } finally {
    process.off('worker', started)
    await Promise.all(exits)
  }
}

// Hook a separate checked run after timing so the hook cannot affect the samples.
async function countPromises(guest, task, count) {
  const limit = guest.mode === 'workers' ? 1 : undefined
  let total = 0
  const stop = promiseHooks.onInit(() => { total++ })
  try {
    await sample({ guest, task, count, workers: 0, limit })
    return total
  } finally {
    stop()
  }
}

async function compare(cases) {
  const samples = cases.map(() => [])
  // Rotate the first case to spread out JIT and scheduling effects.
  for (let round = 0; round < 15; round++) {
    for (let i = 0; i < cases.length; i++) {
      const index = (i + round) % cases.length
      const ms = await sample(cases[index])
      if (round >= 2) samples[index].push(ms)
    }
  }
  for (const [i, { task, count, guest, workers, limit, label }] of cases.entries()) {
    const times = samples[i].sort((a, b) => a - b)
    const stats = [times[3], times[6], times[9]].map(ms => ms.toFixed(3))
    console.log([task, count, label ?? guest.mode, limit ?? '-', workers, ...stats].join('\t'))
  }
}

try {
  writeFileSync(dir + '/package.json', '{"type":"module"}\n')
  console.log(process.version, process.versions.v8, process.platform, process.arch, cpus()[0].model)
  console.log('build\twasm_bytes\tjs_bytes\tworker_js_bytes')
  const poll = await build('heartbeat', 'poll')
  const parent = await build('heartbeat', 'workers')
  const pairs = []
  const text = process.argv[2] === '--text'
  const hosts = process.argv[2] === '--hosts'
  const [loop, worker, priorStack] = process.argv.slice(hosts || text ? 3 : 2)
  if ((hosts || text) && !loop) {
    throw new Error('Expected a previous poll build after ' + process.argv[2])
  }
  const textTasks = Object.keys(textReplies).map(task => [task, 10000])
  const texts = []
  for (const [prefix, guest] of [[loop, poll], [worker, parent]]) {
    const strings = await build('text', guest.mode)
    const limit = guest.mode === 'workers' ? 1 : undefined
    texts.push({ guest: strings, workers: 0, limit })
    if (!prefix) continue
    if (text) {
      pairs.push([await previous(prefix, strings, true), strings, textTasks])
      continue
    }
    const baseline = await previous(prefix, guest, hosts)
    pairs.push([baseline, guest])
    if (hosts) {
      // Both loops call next_frame. Check the host before reusing the
      // previous driver with the same batch Wasm as the current driver.
      const batch = await build('batch', guest.mode)
      const script = source => readFileSync(dir + '/' + source + '-' + guest.mode + '.js')
      assert.deepEqual(script('heartbeat'), script('batch'))
      pairs.push([{ ...baseline, wasm: batch.wasm }, batch, [['batch', 9000]]])
    }
  }
  const stack = jspi && await build('heartbeat', 'jspi')
  if (!jspi) console.error('JSPI unavailable: skipping its callback samples')
  const serial = [['callbacks', 10000], ['timers', 20], ['sync', 10000]]
  if (hosts) serial.push(['cancellable', 10000])
  if (hosts && priorStack && stack) {
    pairs.push([await previous(priorStack, stack, hosts), stack])
  }
  const scopes = await build('scopes', 'workers')
  const mutex = await build('workers', 'workers')
  console.log('task\tcount\tmode\tlimit\tthreads\tp25_ms\tmedian_ms\tp75_ms')
  const counts = []
  for (const [baseline, current, tasks = serial] of pairs) {
    const limit = current.mode === 'workers' ? 1 : undefined
    for (const [task, count] of tasks) {
      const controls = { task, count, workers: 0, limit }
      if (hosts && task !== 'timers') counts.push({ baseline, current, task, count })
      await compare([
        { ...controls, guest: baseline, label: current.mode + '-previous' },
        { ...controls, guest: current, label: current.mode + '-current' },
      ])
    }
  }
  for (const [task, count] of [['callbacks', 1], ...serial]) {
    const controls = { task, count, workers: 0 }
    const cases = [{ ...controls, guest: poll }, { ...controls, guest: parent, limit: 1 }]
    if (stack) cases.push({ ...controls, guest: stack })
    await compare(cases)
  }
  for (const [task, count] of textTasks) {
    await compare(texts.map(host => ({ ...host, task, count })))
  }
  for (const count of [1, 16]) {
    await compare([0, 1].map(limit =>
      ({ guest: scopes, task: 'scopes', count, limit, workers: limit })))
  }
  await compare([0, 3].map(limit =>
    ({ guest: mutex, task: 'mutex', count: 1, limit, workers: limit })))
  if (counts.length) {
    console.log('task\tmode\tcallbacks\tprevious_promises\tcurrent_promises')
    for (const { baseline, current, task, count } of counts) {
      const before = await countPromises(baseline, task, count)
      const after = await countPromises(current, task, count)
      console.log([task, current.mode, count, before, after].join('\t'))
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
