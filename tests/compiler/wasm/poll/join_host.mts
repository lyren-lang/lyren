// A host for imports.lyr only. It joins one text request and one unsigned sum.
// Copy this file beside the declarations from --types. See promises.md.
import type { HostImports, PollExports, PollImports } from './bareImports.d.ts'

type Call = { id: number, name: string, path: string, numbers: number[] }
type Reply = { id: number, status: number, value?: Uint8Array | number }
type Job = { controller: AbortController, reply: Promise<Reply> }

export async function runJoin(module: WebAssembly.Module, imports: HostImports) {
  const output: number[] = []
  const input: number[] = []
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const pending = new Map<number, Job>()
  const lifetime = new AbortController()
  let call: Call
  let ready: Reply

  function takeText() {
    const text = decoder.decode(Uint8Array.from(input))
    input.length = 0
    return text
  }

  async function submit(request: Call, signal: AbortSignal): Promise<Reply> {
    const { id, name, path, numbers } = request
    const options = { signal, lifetime: lifetime.signal }
    if (name === 'count_after') {
      const word = await imports.count_after(numbers[0], numbers[1], options)
      if (word !== (word >>> 0)) throw new TypeError('Expected a u32')
      return { id, status: 0, value: word }
    }
    if (name !== 'fetch_text') throw new Error('Unexpected import ' + name)
    const text = await imports.fetch_text(path, options)
    if (typeof text !== 'string') {
      const { errno } = text
      if (errno <= 0 || errno !== (errno | 0)) throw new TypeError('Invalid errno')
      return { id, status: -errno }
    }
    const bytes = new TextEncoder().encode(text)
    if (bytes.length > 16384) return { id, status: -27 }
    return { id, status: bytes.length, value: bytes }
  }

  const host: PollImports = { env: {
    write(byte) { output.push(byte) },
    control(op, a, b) {
      switch (op) {
        case 14: call = { id: a, name: '', path: '', numbers: [] }; break
        case 15: input.push(a); break
        case 21: call.name = takeText(); break
        case 22: call.path = takeText(); break
        case 23: call.numbers.push(a >>> 0); break
        case 16: {
          // Capture this call before the next one starts. Run JS after poll returns.
          const request = call
          const controller = new AbortController()
          const reply = Promise.resolve().then(() => submit(request, controller.signal))
          pending.set(a, { controller, reply })
          break
        }
        case 1:
          if (a !== 0 || b !== 1_000_000_000) throw new Error('Unexpected wait')
          break
        case 17: return ready.id
        case 18: return ready.status
        case 19:
          if (!(ready.value instanceof Uint8Array)) throw new Error('Expected text')
          return ready.value[b]
        case 24:
          if (typeof ready.value !== 'number') throw new Error('Expected a word')
          return ready.value
        case 20: pending.delete(a); break
        default: throw new Error('Unexpected operation ' + op)
      }
      return 0
    },
  } }

  const { poll } = new WebAssembly.Instance(module, host).exports as PollExports
  try {
    let ticket = poll(0)
    while (ticket > 0) {
      if (!pending.size) throw new Error('No pending call')
      ready = await Promise.race(Array.from(pending.values(), job => job.reply))
      ticket = poll(ticket)
    }
    const text = new TextDecoder().decode(Uint8Array.from(output))
    if (ticket < 0) throw new Error(text.trimEnd())
    return text
  } finally {
    for (const { controller } of pending.values()) controller.abort()
    lifetime.abort()
  }
}
