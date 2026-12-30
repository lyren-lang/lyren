// Version the messages between the two scripts independently of the Wasm.
// Version 2 expected every snapshot to contain the entire memory.
const workerHostId = hostId + ':3'

// A 4 KiB block divides a Wasm page exactly. Offsets count 32-bit words.
const blockWords = 1024

function nonzeroBlocks(words) {
  const offsets = []
  for (let start = 0; start < words.length; start += blockWords) {
    for (let i = start; i < start + blockWords; i += 4) {
      if (words[i] | words[i + 1] | words[i + 2] | words[i + 3]) {
        offsets.push(start)
        break
      }
    }
  }
  return offsets
}

function restoreMemory(buffer, snapshot, initial) {
  // Only this copy needs the payload. The child may park with the message live.
  const { memory, offsets } = snapshot
  snapshot.memory = snapshot.offsets = undefined
  const target = new Uint32Array(buffer)
  const source = new Uint32Array(memory)
  if (!offsets) {
    target.set(source)
    return
  }
  // A single job costs less with a bulk clear. On reuse, each fresh instance
  // starts with the same module data. Find its nonzero blocks once, before
  // writing the snapshot, and keep only their offsets.
  if (!initial.used) {
    initial.used = true
    target.fill(0)
  } else {
    initial.offsets ??= nonzeroBlocks(target)
    for (const offset of initial.offsets) target.fill(0, offset, offset + blockWords)
  }
  let start = 0
  for (const offset of offsets) {
    target.set(source.subarray(start, start + blockWords), offset)
    start += blockWords
  }
}

// The shared record layout is defined in generate/program_mutexes.lyr.
// Only the state word arbitrates ownership. The holder publishes the
// payload before releasing it. State 3 grants exclusive recovery.
function busy(state, request) {
  return state === 1 || (state >= 4 && request < 2)
}

function reserve(words, index, request) {
  for (;;) {
    const state = Atomics.load(words, index)
    if (busy(state, request)) return 1
    const next = state === 3 || request < 2 ? 1 : state + 4
    if (Atomics.compareExchange(words, index, state, next) === state) {
      return state === 3 ? 3 : 0
    }
  }
}

function park(host, index, request) {
  const { words, signal } = host
  const state = Atomics.load(words, index)
  if (!busy(state, request)) return
  if (!Atomics.waitAsync) return host.timeout(1, signal)
  // A release between load and wait returns "not-equal" immediately.
  const wait = Atomics.waitAsync(words, index, state)
  if (!wait.async || !signal) return wait.value
  // Rejecting the parent's suspension leaves its atomic wait registered.
  // The lock owner may have exited, so wake the wait without unlocking.
  const wake = () => Atomics.notify(words, index)
  if (signal.aborted) wake()
  else signal.addEventListener('abort', wake, { once: true })
  return wait.value.finally(() => signal.removeEventListener('abort', wake))
}

// Each instance owns its stacks, poll tickets and fuel. Only the mutex
// records are shared. A child starts with a fresh zero reply to operation 3.
async function drive(module, host, snapshot) {
  // Look up this parent's handler once, before any byte transfers.
  const forward = host.control
  let pending, result
  // Bind operands only for suspensions. Capturing the parameters of control
  // in a closure can allocate a context even for an ordinary byte transfer.
  function control(op, a, b) {
    switch (op) {
      case 1: pending = host.wait.bind(host, a >>> 0, b); return host.renew
      case 3: return host.spawn(machine)
      case 4: pending = host.join.bind(host, a); return host.renew
      case 5: return host.word(a, b)
      case 6: result = [0, a, b]; break
      case 7: return Atomics.load(host.words, a)
      case 8: return Atomics.exchange(host.words, a, b)
      case 9: return reserve(host.words, a, b)
      case 10:
        pending = park.bind(null, host, a, b)
        return host.renew
      case 11: {
        const { words } = host
        if (b === 6) {
          // Only the last reader can unblock a writer.
          if (Atomics.sub(words, a, 4) !== 4) return 0
        } else Atomics.store(words, a, b === 5 ? 3 : 0)
        Atomics.notify(words, a)
        break
      }
      case 12: return snapshot ? 0 : host.available()
      case 13: result = [1, a, b]; break
      default:
        if (!snapshot && op >= 14 && op <= 26) return forward(op, a, b)
        throw new Error('Unknown Lyren worker operation ' + op)
    }
    return 0
  }
  const output = transcript()
  const env = { control, write: output.write }
  const machine = (await WebAssembly.instantiate(module, { env })).exports
  if (snapshot) {
    restoreMemory(machine.memory.buffer, snapshot, host.initial)
    for (const key of ['pc', 'sp', 'rp']) machine[key].value = snapshot[key]
  }
  host.signal?.throwIfAborted()
  let ticket = output.poll(machine.poll, 0)
  while (ticket > 0) {
    await host.suspend(pending())
    host.signal?.throwIfAborted()
    ticket = output.poll(machine.poll, ticket)
  }
  const text = output.text()
  if (ticket < 0) throw new Error(text.trimEnd())
  if (!snapshot) return text
  if (!result || text) throw new Error(text || 'Worker exited without a result')
  return result
}
