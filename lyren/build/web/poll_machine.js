// Version the messages between the two scripts independently of the Wasm.
// Version 4 expected the module and lock table with every job.
const workerHostId = hostId + ':5'

// A 512-byte block divides a Wasm page exactly. Keep at most one half-open
// range of 32-bit words per block, even when live words alternate with zeros.
const blockWords = 128

function dataRanges(words) {
  const ranges = []
  let size = 0
  for (let start = 0; start < words.length; start += blockWords) {
    const end = start + blockWords
    for (let i = start; i < end; i += 4) {
      if (!(words[i] | words[i + 1] | words[i + 2] | words[i + 3])) continue
      let first = i, last = end
      while (!words[first]) first++
      while (!words[last - 1]) last--
      // Copy a small gap when two new endpoints would cost as much.
      const tail = ranges.length - 1
      if (tail >= 0 && first - ranges[tail] <= 2) {
        first = ranges[tail]
        ranges[tail] = last
      } else ranges.push(first, last)
      size += last - first
      break
    }
  }
  return { ranges, size }
}

// Avoid a temporary view for every short run on both sides of a transfer.
function copyWords(target, offset, source, start, length) {
  if (length <= 8) {
    for (let i = 0; i < length; i++) target[offset + i] = source[start + i]
  } else target.set(source.subarray(start, start + length), offset)
}

function restoreMemory(buffer, snapshot, initial) {
  // Only this copy needs the payload. The child may park with the message live.
  const { memory, ranges } = snapshot
  snapshot.memory = snapshot.ranges = undefined
  const target = new Uint32Array(buffer)
  const source = new Uint32Array(memory)
  if (!ranges) {
    target.set(source)
    return
  }
  // A single job costs less with a bulk clear. On reuse, each fresh instance
  // starts with the same module data. Find its populated ranges once, before
  // writing the snapshot, and keep only their offsets.
  if (!initial.used) {
    initial.used = true
    target.fill(0)
  } else {
    const clear = initial.ranges ??= dataRanges(target).ranges
    for (let i = 0; i < clear.length; i += 2) target.fill(0, clear[i], clear[i + 1])
  }
  let next = 0
  for (let i = 0; i < ranges.length; i += 2) {
    const start = ranges[i], length = ranges[i + 1] - start
    copyWords(target, start, source, next, length)
    next += length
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
  if (!busy(state, request)) return host.suspend()
  // The timer already yields a turn and wakes on parent cancellation.
  if (!Atomics.waitAsync) return host.timeout(1, signal)
  // A release between load and wait returns "not-equal" immediately.
  const wait = Atomics.waitAsync(words, index, state)
  if (!wait.async) return host.suspend()
  if (!signal) return wait.value
  // The owner's exit may strand the parent. Wake the atomic wait without
  // unlocking, using the same listener that interrupts the suspension.
  return host.suspend(wait.value, () => Atomics.notify(words, index))
}

// Each instance owns its stacks, poll tickets and fuel. Only the mutex
// records are shared. A child starts with a fresh zero reply to operation 3.
async function drive(module, host, snapshot) {
  // Look up this parent's handler once, before any byte transfers.
  const forward = host.control
  let pending, first, second, result
  // Each ticket suspends one operation. Save its operands until poll
  // returns so the driver can start the wait without binding a callback.
  function control(op, a, b) {
    switch (op) {
      case 1:
      case 4:
      case 10:
        pending = op
        first = a
        second = b
        return host.renew
      case 3: return host.spawn(machine)
      case 5: return host.word(a, b)
      case 6: result = [0, a, b]; break
      case 7: return Atomics.load(host.words, a)
      case 8: return Atomics.exchange(host.words, a, b)
      case 9: return reserve(host.words, a, b)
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
    if (pending === 10) await park(host, first, second)
    else {
      const task = pending === 1 ? host.wait(first >>> 0, second) : host.join(first)
      await host.suspend(task)
    }
    host.signal?.throwIfAborted()
    ticket = output.poll(machine.poll, ticket)
  }
  const text = output.text()
  if (ticket < 0) throw new Error(text.trimEnd())
  if (!snapshot) return text
  if (!result || text) throw new Error(text || 'Worker exited without a result')
  return result
}
