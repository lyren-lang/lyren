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

function nextTurn(signal, watch) {
  if (typeof setImmediate === 'function') return new Promise(r => setImmediate(r))
  return timeout(0, signal, signal && watch)
}

// An application listener can stop propagation on a public signal.
// Follow its state on a separate signal for driver waits and stream cleanup.
function privateSignal(source) {
  return source && AbortSignal.any ? AbortSignal.any([source]) : source
}

// Several requests can be in flight, but only one suspension can resume
// the guest. Keep one listener per run pointing at just the current wait.
function suspender(signal) {
  let count = 0, settled
  let listening = false, resume, notify

  function abort() {
    notify?.()
    // Let queued rejections win. An uncooperative task can retain the
    // Promise after cancellation, so keep the reason out of its result.
    if (resume) queueMicrotask(resume)
  }

  function watch(wake) {
    notify = wake
    if (!listening && !signal.aborted) {
      signal.addEventListener('abort', abort, { once: true })
      listening = true
    }
  }

  // Browser yields and lock retries occupy the same slot as a pending
  // reply. Guest timers and stream reads can overlap it and stay separate.
  function sleep(ms, active) {
    return timeout(ms, active, active && watch)
  }

  async function interruptible(task, wake) {
    try {
      const result = await new Promise((resolve, reject) => {
        resume = resolve
        watch(wake)
        if (signal.aborted) abort()
        Promise.resolve(task).then(resolve, reject)
      })
      signal.throwIfAborted()
      return result
    } finally {
      resume = notify = undefined
    }
  }

  // Ready Promises can keep a run in the microtask queue indefinitely. Give
  // timers, input and worker messages a turn without advancing the guest clock.
  function suspend(task, wake, canAbort = true) {
    const active = canAbort ? signal : undefined
    const yieldNow = ++count === 16
    if (yieldNow) count = 0
    // A queued reply or a lock that became free has no pending task.
    // The driver still awaits and checks cancellation before resuming.
    if (task === undefined) {
      if (yieldNow) return nextTurn(active, watch)
      return settled ??= Promise.resolve()
    }
    const ready = active ? interruptible(task, wake) : task
    if (!yieldNow) return ready
    return Promise.resolve(ready).then(async value => {
      await nextTurn(active, watch)
      active?.throwIfAborted()
      return value
    })
  }

  function close() {
    if (listening) signal.removeEventListener('abort', abort)
  }

  return { suspend, sleep, close }
}

function timeout(ms, signal, watch) {
  if (signal?.aborted) return
  return new Promise(resolve => {
    const timer = setTimeout(finish, ms)
    function finish() {
      clearTimeout(timer)
      if (watch) watch(undefined)
      else signal?.removeEventListener('abort', finish)
      resolve()
    }
    if (watch) watch(finish)
    else signal?.addEventListener('abort', finish)
  })
}
