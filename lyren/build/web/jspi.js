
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
  const lifetime = signal ? AbortSignal.any([signal, scope.signal]) : scope.signal
  // Without a caller signal, only the finally block can end this lifetime.
  // It runs after the last suspension, so no wait needs an abort listener.
  const suspend = suspender(signal ? lifetime : undefined)
  const bindings = Object.create(null)
  try {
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
    scope.abort()
  }
}
