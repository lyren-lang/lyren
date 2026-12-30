// A saved lifetime can retain the receiver of host.run() through the lazy
// AbortError stack. Call the async driver without a receiver and return its
// Promise directly, preserving the existing suspension order.
export const run = (options = {}) => runModule(options)

// The driver and the guest must agree before any Wasm start function or
// callback can run. Instantiate this exact module, even for mutable inputs.
async function hostModule(wasm, signal) {
  try {
    wasm ??= await load(signal)
  } catch (error) {
    // Reading a partial response can replace the caller's reason with a
    // generic AbortError. Preserve unrelated network and HTTP failures.
    if (signal?.aborted && error !== signal.reason && error?.name === 'AbortError') {
      throw signal.reason
    }
    throw error
  }
  const module = await WebAssembly.compile(wasm)
  signal?.throwIfAborted()
  if (!matchesSection(module, 'lyren.host', hostId)) {
    throw new TypeError('Incompatible Lyren async host. Rebuild the JS and Wasm together.')
  }
  return module
}

function requiredImport(imports, name, host) {
  const call = imports && Object.hasOwn(imports, name) && imports[name]
  if (typeof call !== 'function') throw new TypeError('Missing ' + host + ' import ' + name)
  return call
}

// A callback may ignore cancellation. Stop waiting for it and detach the
// listener after every suspension so a long stream retains no old waits.
async function interruptible(task, signal, wake) {
  let abort
  try {
    const result = await new Promise((resolve, reject) => {
      // Resolve after queued rejections. The task can retain this Promise
      // after cancellation, so keep the caller's reason out of its result.
      abort = () => {
        wake?.()
        queueMicrotask(resolve)
      }
      if (signal.aborted) abort()
      else signal.addEventListener('abort', abort, { once: true })
      Promise.resolve(task).then(resolve, reject)
    })
    signal.throwIfAborted()
    return result
  } finally {
    signal.removeEventListener('abort', abort)
  }
}

function nextTurn(signal) {
  if (typeof setImmediate === 'function') return new Promise(r => setImmediate(r))
  return timeout(0, signal)
}

// An application listener can stop propagation on a public signal.
// Follow its state on a separate signal for driver waits and stream cleanup.
function privateSignal(source) {
  return source && AbortSignal.any ? AbortSignal.any([source]) : source
}

// Ready Promises can keep a run in the microtask queue indefinitely. Give
// timers, input and worker messages a turn without advancing the guest clock.
function suspender(source) {
  const defaultSignal = privateSignal(source)
  let resumes = 0, settled
  return (task, wake, signal = defaultSignal) => {
    const yieldNow = ++resumes === 16
    if (yieldNow) resumes = 0
    // A queued reply or a lock that became free has no pending task.
    // The driver still awaits and checks cancellation before resuming.
    if (task === undefined) {
      if (yieldNow) return nextTurn(signal)
      return settled ??= Promise.resolve()
    }
    const ready = signal ? interruptible(task, signal, wake) : task
    if (!yieldNow) return ready
    return Promise.resolve(ready).then(async value => {
      await nextTurn(signal)
      signal?.throwIfAborted()
      return value
    })
  }
}

function timeout(ms, signal) {
  if (signal?.aborted) return
  return new Promise(resolve => {
    const timer = setTimeout(finish, ms)
    function finish() {
      clearTimeout(timer)
      signal?.removeEventListener('abort', finish)
      resolve()
    }
    signal?.addEventListener('abort', finish)
  })
}
