
// A signature starts with the reply tag. Wasm receives signed i32 bits
// for u32 (1) and numbers for f32 (7) and f64 (8).
function fromWasm(tag, value) {
  return tag === '1' ? value >>> 0 : value
}

function toWasm(name, tag, value) {
  if (typeof value !== 'number') throw new TypeError(name + ' must return a number')
  if (tag === '1' && value !== (value >>> 0)) {
    throw new RangeError(name + ' must return a u32')
  }
  return value
}

async function runModule({ wasm, imports, signal }) {
  signal?.throwIfAborted()
  if (typeof WebAssembly.Suspending !== 'function' ||
      typeof WebAssembly.promising !== 'function') {
    throw new Error('This host lacks WebAssembly JSPI. Build with --wasm-poll instead.')
  }
  const module = await hostModule(wasm, signal)
  const scope = new AbortController()
  let lifetime = scope.signal, forwardAbort
  if (signal) {
    if (AbortSignal.any) lifetime = AbortSignal.any([signal, lifetime])
    else forwardAbort = () => scope.abort(signal.reason)
  }
  // Only the caller can interrupt a wait. A callback can stop propagation
  // on its own lifetime, and normal scope cleanup follows the last wait.
  const { suspend, close } = suspender(privateSignal(signal))
  const bindings = Object.create(null)
  try {
    if (forwardAbort) {
      signal.throwIfAborted()
      signal.addEventListener('abort', forwardAbort)
    }
    for (const [name, tags] of signatures) {
      const call = requiredImport(imports, name, 'JSPI')
      bindings[name] = new WebAssembly.Suspending(async (...args) => {
        lifetime.throwIfAborted()
        // Each invocation owns its rest array, including across suspensions.
        for (let i = 0; i < args.length; i++) args[i] = fromWasm(tags[i + 1], args[i])
        args.push({ signal: lifetime, lifetime })
        let reply = call(...args)
        // A number needs only the scheduling and cancellation checkpoint.
        if (typeof reply === 'number') await suspend()
        else reply = await suspend(reply)
        lifetime.throwIfAborted()
        return toWasm(name, tags[0], reply)
      })
    }
    const instance = await WebAssembly.instantiate(module, { 'lyren:jspi': bindings })
    lifetime.throwIfAborted()
    const result = await WebAssembly.promising(instance.exports.main)()
    return fromWasm(resultTag, result)
  } finally {
    close()
    if (forwardAbort) signal.removeEventListener('abort', forwardAbort)
    scope.abort()
  }
}
