// Check the whole reply before a join can coerce a missing word to i32 zero.
function validWorkerResult(data) {
  if (!Array.isArray(data) || data.length !== 3) return false
  const [tag, a, b] = data
  return (tag === 0 || (tag === 1 && b === 0)) &&
    typeof a === 'number' && a === (a | 0) &&
    typeof b === 'number' && b === (b | 0)
}

// Scan at spawn, while the parent is paused. Transfer a private copy so
// later writes cannot change a job that is waiting for its Worker.
function captureMemory(buffer) {
  const words = new Uint32Array(buffer)
  const { ranges, size } = dataRanges(words)
  // Allow one word per endpoint when deciding whether packing saves space.
  if (size + ranges.length >= words.length) return { memory: buffer.slice(0) }
  const data = new Uint32Array(size)
  let next = 0
  for (let i = 0; i < ranges.length; i += 2) {
    const start = ranges[i], length = ranges[i + 1] - start
    copyWords(data, next, words, start, length)
    next += length
  }
  // Keep small lists inline. At 128 ranges, transferring a 1 KiB index
  // costs less than cloning hundreds of individual numbers.
  const index = ranges.length >= 256 ? new Uint32Array(ranges) : ranges
  return { memory: data.buffer, ranges: index }
}

function postSnapshot(worker, message) {
  const { memory, ranges } = message.snapshot
  const transfer = [memory]
  if (ArrayBuffer.isView(ranges)) transfer.push(ranges.buffer)
  worker.postMessage(message, transfer)
}

// Node can keep a stopped Worker alive through a lazy stack on a saved
// abort reason. Capture the stack outside both the event and the run.
function captureWorkerFailure(error) {
  Error.captureStackTrace?.(error)
}

// A fresh group per run. An unexpected exit must wake the parent even
// if it is waiting on a mutex owned by the failed worker.
async function runModule({
  wasm, wait = delay, now, readFile, imports = {}, signal: caller, maxWorkers = 16,
  fuel = 'total',
}) {
  caller?.throwIfAborted()
  const renew = renewal(fuel)
  if (!Number.isInteger(maxWorkers) || maxWorkers < 0 || maxWorkers > 16) {
    throw new RangeError('maxWorkers must be an integer between 0 and 16')
  }
  if (maxWorkers && typeof SharedArrayBuffer === 'undefined') {
    throw new Error('Lyren workers require SharedArrayBuffer (cross-origin isolation)')
  }
  let module = await hostModule(wasm, caller)
  const node = typeof process !== 'undefined' && process.versions?.node
  let url, Worker, fail, signal, forwardAbort
  if (maxWorkers) {
    url = new URL(import.meta.url)
    url.pathname = url.pathname.replace(/\.js$/, '.worker.js')
    Worker = node ? (await import('node:worker_threads')).Worker : globalThis.Worker
    // Combine failures once. A Promise.race per chunk would keep every
    // reaction until a Worker failed or the run ended.
    const failure = new AbortController()
    fail = error => failure.abort(error)
    signal = failure.signal
    if (caller) {
      if (AbortSignal.any) signal = AbortSignal.any([caller, signal])
      else forwardAbort = () => failure.abort(caller.reason)
    }
  } else {
    // With no children, cancellation works exactly as in plain poll.
    signal = privateSignal(caller)
  }
  const pool = []
  const jobs = new Map()
  let lockTable, next = 0
  const requests = promiseHost(imports, { wait, signal, readFile, now })
  const waits = suspender(signal)

  // Only recapture errors we create. Abort synchronously so a later
  // caller cancellation cannot replace the first failure.
  function workerFailed(error) {
    if (signal.aborted) return
    if (node) queueMicrotask(captureWorkerFailure.bind(null, error))
    fail(error)
  }

  function startWorker() {
    const worker = new Worker(url, node ? { execArgv: [] } : { type: 'module' })
    // A stale script can load without ever replying. Bound the handshake
    // alone so a long computation or a contended lock can still finish.
    const startup = setTimeout(() => {
      workerFailed(new Error('Lyren worker startup timed out'))
    }, 30_000)
    const slot = { worker, job: null, startup }
    pool.push(slot)
    const done = data => {
      if (slot.startup !== null) {
        if (data?.hostId !== workerHostId) {
          return workerFailed(new TypeError('Incompatible Lyren worker'))
        }
        clearTimeout(slot.startup)
        slot.startup = null
        if (!signal.aborted && slot.job) dispatch(slot, true)
        return
      }
      if (typeof data?.error === 'string') return workerFailed(new Error(data.error))
      // A delayed duplicate may arrive after this slot has been reused.
      const { job } = slot
      if (!job || job.result || data?.id !== job.id || !validWorkerResult(data.result)) {
        return workerFailed(new TypeError('Invalid worker result'))
      }
      job.result = data.result
      job.resolve()
    }
    if (node) {
      worker.on('message', done)
      worker.once('error', fail)
      worker.once('messageerror', fail)
      worker.once('exit', code => {
        if (pool.includes(slot)) {
          workerFailed(new Error('Worker exited early (' + code + ')'))
        }
      })
    } else {
      worker.onmessage = e => done(e.data)
      worker.onerror = e => fail(e.error ?? new Error(e.message))
      worker.onmessageerror = () => fail(new Error('Invalid worker message'))
    }
    return slot
  }

  // Send run state once per Worker, after it confirms compatibility.
  // Each job still has its own ID and memory captured at spawn.
  function dispatch(slot, first = false) {
    const { id, snapshot } = slot.job
    slot.job.snapshot = null
    try {
      const message = first
        ? { id, snapshot, module, words: host.words, renew } : { id, snapshot }
      postSnapshot(slot.worker, message)
    } catch (error) {
      fail(error)
    }
  }

  const host = {
    signal,
    renew,
    timeout: waits.sleep,
    // The parent can pin a lock before the first child receives its snapshot.
    get words() {
      return lockTable ??= new Int32Array(new SharedArrayBuffer(512 * 176))
    },
    wait: requests.suspend,
    control: requests.control,
    suspend(task, wake) {
      // Only the caller can interrupt a wait before the first spawn.
      // An idle Worker can still fail, even with no outstanding jobs.
      return waits.suspend(task, wake, !!caller || pool.length > 0)
    },
    available: () => Number(jobs.size < maxWorkers),
    spawn({ memory, pc, sp, rp }) {
      const id = ++next
      const slot = pool.find(s => s.job === null) ?? startWorker()
      const { promise, resolve } = Promise.withResolvers()
      const snapshot = {
        ...captureMemory(memory.buffer), pc: pc.value, sp: sp.value, rp: rp.value,
      }
      slot.job = { id, promise, resolve, snapshot, result: null }
      jobs.set(id, slot)
      if (slot.startup === null) dispatch(slot)
      else slot.worker.postMessage({ hostId: workerHostId })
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
    if (forwardAbort) {
      // Imports can abort the caller during setup, before we start listening.
      caller.throwIfAborted()
      caller.addEventListener('abort', forwardAbort)
    }
    return await drive(module, host)
  } finally {
    waits.close()
    if (forwardAbort) caller.removeEventListener('abort', forwardAbort)
    requests.close()
    // A saved Worker error can keep its handler's closure alive. Release
    // the compiled module, shared locks and any snapshots awaiting startup.
    module = lockTable = undefined
    jobs.clear()
    while (pool.length) {
      const slot = pool.pop()
      clearTimeout(slot.startup)
      slot.job = null
      slot.worker.terminate()
    }
  }
}
