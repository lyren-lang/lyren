// Runs inside the page. Times every case at every depth and checks each result.
const waits = 20000
const turns = 200000
const later = globalThis.setTimeout
const { port1, port2 } = new MessageChannel()
const ready = []

// The drivers yield every 16 waits. A page delays nested timers by 4 ms, which
// would hide all else, so a timer without a delay becomes a message here.
port1.onmessage = () => ready.shift()()
globalThis.setTimeout = (run, delay, ...inputs) => {
  if (delay > 0) return later(run, delay, ...inputs)
  ready.push(() => run(...inputs))
  port2.postMessage(0)
}

const load = async name => new Uint8Array(await (await fetch(name)).arrayBuffer())

const same = (found, wanted, name) => {
  if (String(found) !== String(wanted)) throw new Error(`${name}: ${found}, not ${wanted}`)
}

const sum = (count, step) => {
  let all = 0
  for (let n = 1; n <= count; n++) all ^= step(n)
  return all
}

// Every run compiles and instantiates its module, as the generated drivers do.
// Each case is a name, a depth, the number of suspensions and one run.
const casesAt = async (depth, stacks, waiting) => {
  const levels = sum(depth, n => n)
  const answer = sum(waits, n => n ^ levels)
  const tasks = sum(turns, n => n ^ levels)
  const cases = []

  for (const kind of ['poll', 'jspi']) {
    const { run } = await import(`./wait_${kind}_${depth}.js`)
    const wasm = await load(`wait_${kind}_${depth}.wasm`)
    cases.push([`wait ${kind}`, depth, waits, async () => {
      let calls = 0
      const imports = { next_frame: async n => { calls++; return n } }
      const fuel = kind === 'poll' ? { fuel: 'per-poll' } : {}
      const value = await run({ wasm, imports, ...fuel })
      same(String(value).trim().replace('value ', ''), answer, `wait ${kind}`)
      same(calls, waits, 'calls')
    }])
  }

  cases.push(['wait stack', depth, waits, async () => {
    const { start, step, value } = (await WebAssembly.instantiate(waiting)).instance.exports
    let calls = 0
    const reply = async n => { calls++; return n }
    let asks = start(waits, depth)
    while (asks) asks = step(await reply(value()))
    same(value(), answer, 'wait stack')
    same(calls, waits, 'calls')
  }])

  const inside = [
    ['turn', 2 * turns, 1, ({ main }) => main(turns, depth) ^ 1],
    ['quiet', 2 * turns, 1, ({ quiet }) => quiet(turns, depth) ^ quiet(turns, depth) ^ 1],
    ['once', turns, tasks, ({ once }) => once(turns, depth) ^ tasks],
  ]
  for (const [name, count, wanted, onStacks] of inside) {
    const { run } = await import(`./${name}_poll_${depth}.js`)
    const wasm = await load(`${name}_poll_${depth}.wasm`)
    const wait = () => { throw new Error(`${name} left Wasm`) }
    cases.push([`${name} poll`, depth, count, async () =>
      same((await run({ wasm, wait })).trim(), `value ${wanted}`, name)])
    cases.push([`${name} stack`, depth, count, async () => {
      const { instance } = await WebAssembly.instantiate(stacks)
      same(onStacks(instance.exports), wanted, name)
    }])
  }
  return cases
}

export default async ({ depths, samples, warmups }) => {
  const stacks = await load('turn.wasm')
  const waiting = await load('wait.wasm')
  const cases = []
  for (const depth of depths) cases.push(...await casesAt(depth, stacks, waiting))

  const times = cases.map(() => [])
  for (let round = 0; round < warmups + samples; round++) {
    for (let k = 0; k < cases.length; k++) {
      const index = (k + round * 7) % cases.length
      const begin = performance.now()
      await cases[index][3]()
      const nanos = (performance.now() - begin) * 1e6 / cases[index][2]
      if (round >= warmups) times[index].push(nanos)
    }
  }
  return cases.map(([name, depth], index) => {
    const sorted = times[index].sort((a, b) => a - b)
    const at = part => Math.round(sorted[Math.floor(part * (sorted.length - 1))])
    return { name, depth, low: at(0.25), median: at(0.5), high: at(0.75) }
  })
}
