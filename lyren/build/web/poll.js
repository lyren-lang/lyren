// The imports are synchronous. Start the Promise only after poll has
// unwound, then acknowledge exactly that suspension on fulfillment.
export async function run({
  wasm, wait = delay, now, readFile, imports = {}, signal,
} = {}) {
  signal?.throwIfAborted()
  const output = []
  const callbacks = readFile ? { ...imports, readFile } : imports
  const requests = promiseHost(callbacks, { wait, signal, now })
  let pending
  const { instance } = await WebAssembly.instantiate(wasm ?? await load(signal), {
    env: {
      wait(s, ns) { pending = () => requests.suspend(s >>> 0, ns) },
      control(op, a, b) {
        if (op !== 1) return requests.control(op, a, b)
        pending = () => requests.suspend(a >>> 0, b)
        return 0
      },
      write(byte) { output.push(byte) },
    },
  })
  const { poll } = instance.exports
  const suspend = pollSuspender(signal)
  try {
    signal?.throwIfAborted()
    let ticket = poll(0)
    while (ticket > 0) {
      await suspend(pending())
      signal?.throwIfAborted()
      ticket = poll(ticket)
    }
    const text = new TextDecoder().decode(Uint8Array.from(output))
    if (ticket < 0) throw new Error(text.trimEnd())
    return text
  } finally {
    requests.close()
  }
}
