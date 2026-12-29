// A fresh group per run. An unexpected exit must wake the parent even
// if it is waiting on a mutex owned by the failed worker.
export async function run({
  wasm, wait = delay, now, readFile, imports = {}, signal: caller, maxWorkers = 16,
} = {}) {
  caller?.throwIfAborted()
  if (!Number.isInteger(maxWorkers) || maxWorkers < 0 || maxWorkers > 16) {
    throw new RangeError('maxWorkers must be an integer between 0 and 16')
  }
  if (maxWorkers && typeof SharedArrayBuffer === 'undefined') {
    throw new Error('Lyren workers require SharedArrayBuffer (cross-origin isolation)')
  }
  const module = await WebAssembly.compile(wasm ?? await load(caller))
  const words = maxWorkers ? new Int32Array(new SharedArrayBuffer(512 * 176)) : null
  const url = new URL(import.meta.url)
  url.pathname = url.pathname.replace(/\.js$/, '.worker.js')
  const node = typeof process !== 'undefined' && process.versions?.node
  const Worker = node && maxWorkers
    ? (await import('node:worker_threads')).Worker : globalThis.Worker
  const pool = []
  const jobs = new Map()
  let next = 0
  // Do not accumulate a Promise.race reaction on a pending worker failure
  // for each chunk. Every suspension detaches its abort listener.
  const failure = new AbortController()
  const fail = error => failure.abort(error)
  const signal = caller ? AbortSignal.any([caller, failure.signal]) : failure.signal
  const callbacks = readFile ? { ...imports, readFile } : imports
  const requests = promiseHost(callbacks, { wait, signal, now })

  function startWorker() {
    const worker = new Worker(url, node ? { execArgv: [] } : { type: 'module' })
    const slot = { worker, job: null }
    pool.push(slot)
    const done = data => {
      if (data.error) return fail(new Error(data.error))
      slot.job.result = data
      slot.job.resolve()
    }
    if (node) {
      worker.on('message', done)
      worker.once('error', fail)
      worker.once('exit', code => {
        if (pool.includes(slot)) fail(new Error('Worker exited early (' + code + ')'))
      })
    } else {
      worker.onmessage = e => done(e.data)
      worker.onerror = e => fail(e.error ?? new Error(e.message))
      worker.onmessageerror = () => fail(new Error('Invalid worker message'))
    }
    return slot
  }

  const host = {
    signal,
    wait: requests.suspend,
    control: requests.control,
    suspend: pollSuspender(signal),
    available: () => Number(jobs.size < maxWorkers),
    spawn({ memory, pc, sp, rp }) {
      const id = ++next
      const slot = pool.find(s => s.job === null) ?? startWorker()
      const { promise, resolve } = Promise.withResolvers()
      slot.job = { promise, resolve, result: null }
      jobs.set(id, slot)
      const snapshot = {
        memory: memory.buffer.slice(0), pc: pc.value, sp: sp.value, rp: rp.value,
      }
      slot.worker.postMessage({ module, words, snapshot }, [snapshot.memory])
      return id
    },
    join: id => jobs.get(id).job.promise,
    word(id, index) {
      const slot = jobs.get(id)
      const { result } = slot.job
      // Only the last read retires the job. Until then it counts against
      // maxWorkers and its result belongs to this join.
      if (index === 2) {
        jobs.delete(id)
        slot.job = null
      }
      return result[index]
    },
  }
  try {
    return await drive(module, words, host)
  } finally {
    requests.close()
    while (pool.length) pool.pop().worker.terminate()
  }
}
