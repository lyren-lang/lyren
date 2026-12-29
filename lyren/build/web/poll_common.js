// Keep this module beside its .wasm or pass the bytes to run().
async function load(signal) {
  const url = new URL(import.meta.url)
  url.pathname = url.pathname.replace(/\.js$/, '.wasm')
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Cannot load ${url} (HTTP ${response.status})`)
  return response.arrayBuffer()
}

// A callback may ignore cancellation. Stop waiting for it and detach the
// listener after every suspension so a long stream retains no old waits.
function interruptible(task, signal) {
  if (!signal) return task
  const stop = Promise.withResolvers()
  const abort = () => stop.reject(signal.reason)
  if (signal.aborted) abort()
  else signal.addEventListener('abort', abort, { once: true })
  return Promise.race([stop.promise, task])
    .finally(() => signal.removeEventListener('abort', abort))
}

// Ready Promises can keep poll in the microtask queue indefinitely. Give
// timers, input and worker messages a turn without advancing the guest clock.
function pollSuspender(signal) {
  let resumes = 0
  return task => {
    const ready = interruptible(task, signal)
    if (++resumes < 16) return ready
    resumes = 0
    return Promise.resolve(ready).then(() => {
      if (typeof setImmediate === 'function') return new Promise(r => setImmediate(r))
      return timeout(0, signal)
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

async function delay(seconds, nanos, signal) {
  let ms = seconds * 1000 + Math.ceil(nanos / 1_000_000)
  while (ms > 0 && !signal?.aborted) {
    const chunk = Math.min(ms, 0x7fff_ffff)
    await timeout(chunk, signal)
    ms -= chunk
  }
}
