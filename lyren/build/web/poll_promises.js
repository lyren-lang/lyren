
const maxReplyBytes = 16384

// A ticket identifies a suspension, an ID identifies a request. Several
// Promises may be in flight, but only the driver resumes the guest.
function promiseHost(imports, { wait, signal, now = () => performance.now() }) {
  const lifetime = new AbortController()
  const jobs = new Map()
  const ready = []
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  let call, winner, notify, timer
  const bytes = []

  function takeBytes() {
    const data = Uint8Array.from(bytes)
    bytes.length = 0
    return data
  }

  // The result tag is part of the call. Only result t u32 accepts an errno.
  function complete(job, value) {
    if (job.kind < 10 && Number.isInteger(value?.errno) &&
        value.errno > 0 && value.errno <= 0x7fffffff) {
      job.status = -value.errno
      return
    }
    const kind = job.kind % 10
    job.status = 0
    if ((kind === 2 && value instanceof Uint8Array) ||
        (kind === 3 && typeof value === 'string')) {
      const data = kind === 2 || value.length > maxReplyBytes
        ? value : new TextEncoder().encode(value)
      if (data.length > maxReplyBytes) {
        if (job.kind >= 10) throw new RangeError(job.name + ' returned too much data')
        job.status = -27
      } else {
        job.data = kind === 2 ? new Uint8Array(data) : data
        job.status = data.length
      }
    } else if ((kind === 1 && value === (value >>> 0)) ||
               (kind === 6 && value === (value | 0))) {
      job.word = value
    } else if (kind === 4 && typeof value === 'boolean') {
      job.word = Number(value)
    } else if (kind !== 5 || value !== undefined) {
      throw new TypeError('Invalid result for Lyren import ' + job.name)
    }
  }

  function submit(job) {
    const { id, name, args } = job
    job.controller = new AbortController()
    jobs.set(id, job)
    // Copy the arguments in the import and invoke user code after it returns.
    Promise.resolve().then(async () => {
      if (signal?.aborted || jobs.get(id) !== job) return
      try {
        const fn = Object.hasOwn(imports, name) && imports[name]
        if (typeof fn !== 'function') throw new Error('Missing Lyren import ' + name)
        const options = { signal: job.controller.signal, lifetime: lifetime.signal }
        const value = await fn(...args, options)
        if (jobs.get(id) !== job) return
        complete(job, value)
      } catch (error) {
        job.error = error
      }
      if (jobs.get(id) !== job) return
      ready.push(job)
      notify?.()
    })
  }

  function release(id) {
    const job = jobs.get(id)
    jobs.delete(id)
    // Even a ready reply may have lost a race before the guest took it.
    if (!job.consumed) queueMicrotask(() => job.controller.abort(signal?.reason))
    const index = ready.indexOf(job)
    if (index >= 0) ready.splice(index, 1)
  }

  function stopTimer() {
    timer?.controller.abort(signal?.reason)
    timer = undefined
  }

  // Keep the full u32 seconds range exact when comparing relative waits.
  const nanosPerSecond = 1_000_000_000n

  function sample() {
    const ms = now()
    if (!Number.isFinite(ms)) throw new RangeError('Expected a finite clock reading')
    return BigInt(Math.round(ms * 1_000_000))
  }

  // Sample once per reply. Start the next interval at that reading if
  // the guest keeps the same alarm, so no part of the wait counts twice.
  function deadlineReached() {
    const time = sample()
    const elapsed = time - timer.start
    if (elapsed < 0n) throw new RangeError('Clock moved backwards')
    timer.elapsed = elapsed
    timer.start = time
    return elapsed >= timer.remaining
  }

  async function suspend(seconds, nanos) {
    const timed = nanos < 1_000_000_000
    const direct = !timed && seconds === 0xffffffff
    const duration = timed && BigInt(seconds) * nanosPerSecond + BigInt(nanos)
    if (timed && timer?.remaining !== duration) {
      stopTimer()
      const alarm = { remaining: duration, controller: new AbortController() }
      if (jobs.size) alarm.start = sample()
      timer = alarm
      Promise.resolve(wait(seconds, nanos, alarm.controller.signal)).then(
        () => { alarm.done = true },
        error => { alarm.error = error; alarm.done = true },
      ).then(() => { if (timer === alarm) notify?.() })
    } else if (!timed && !direct) stopTimer()
    for (;;) {
      const index = direct ? ready.findIndex(job => job.id === -1) : 0
      if (timed && timer.done) {
        const alarm = timer
        timer = undefined
        if ('error' in alarm) throw alarm.error
        winner = 0
        return
      }
      if (ready[index]) {
        // The event loop may not have delivered the timer yet. Leave the
        // reply queued until the guest resumes or cancels its request.
        if (timed && deadlineReached()) {
          stopTimer()
          winner = 0
          return
        }
        winner = ready.splice(index, 1)[0].id
        return
      }
      await new Promise(resolve => { notify = resolve })
      notify = undefined
    }
  }

  function control(op, a, b) {
    switch (op) {
      case 14: call = { id: a, kind: b, args: [] }; break
      case 15: bytes.push(a); break
      case 21: call.name = decoder.decode(takeBytes()); break
      case 22: call.args.push(decoder.decode(takeBytes())); break
      case 25: call.args.push(takeBytes()); break
      case 23: call.args.push(b === 4 ? Boolean(a) : b === 1 ? a >>> 0 : a); break
      case 16: submit(call); call = undefined; break
      case 17:
        // Only a timed guest that opts in consumes the elapsed interval.
        // Its next wait can reuse this alarm with the reduced duration.
        if (b === 1 && timer?.elapsed) {
          timer.remaining -= timer.elapsed
          return -1
        }
        if (a === 1) return Number(timer.elapsed / nanosPerSecond)
        if (a === 2) return Number(timer.elapsed % nanosPerSecond)
        return winner
      case 18: {
        const job = jobs.get(a)
        job.consumed = true
        if ('error' in job) throw job.error
        return job.status
      }
      case 19: return jobs.get(a).data[b]
      case 20: release(a); break
      case 24: return jobs.get(a).word
      default: throw new Error('Unknown Lyren import operation ' + op)
    }
    return 0
  }

  return {
    control, suspend,
    close() {
      stopTimer()
      for (const id of jobs.keys()) release(id)
      lifetime.abort(signal?.reason)
    },
  }
}
