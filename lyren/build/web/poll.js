// The imports are synchronous. Start the Promise only after poll has
// unwound, then acknowledge exactly that suspension on fulfillment.
async function runModule({
  wasm, wait = delay, now, readFile, imports = {}, signal, fuel = 'total',
}) {
  signal?.throwIfAborted()
  const renew = renewal(fuel)
  const module = await hostModule(wasm, signal)
  const output = transcript()
  const requests = promiseHost(imports, { wait, signal, readFile, now })
  let pending
  const instance = await WebAssembly.instantiate(module, {
    env: {
      wait(s, ns) { pending = () => requests.suspend(s >>> 0, ns) },
      control(op, a, b) {
        if (op !== 1) return requests.control(op, a, b)
        // Capturing a and b in a closure can allocate a context on every
        // control call, including each byte. Bind them only on suspension.
        pending = requests.suspend.bind(requests, a >>> 0, b)
        return renew
      },
      write: output.write,
    },
  })
  const { poll } = instance.exports
  const suspend = suspender(signal)
  try {
    signal?.throwIfAborted()
    if (renew && !WebAssembly.Module.imports(module).some(
      item => item.module === 'env' && item.name === 'control')) {
      throw new TypeError("fuel 'per-poll' requires a module with env.control")
    }
    let ticket = output.poll(poll, 0)
    while (ticket > 0) {
      await suspend(pending())
      signal?.throwIfAborted()
      ticket = output.poll(poll, ticket)
    }
    const text = output.text()
    if (ticket < 0) throw new Error(text.trimEnd())
    return text
  } finally {
    requests.close()
  }
}
