
const maxReplyBytes = 16384

// An iframe has its own Uint8Array constructor. A subclass can override
// the tag and size. Read both from the underlying typed array.
const typedArrayGetter = key => Object.getOwnPropertyDescriptor(
  Object.getPrototypeOf(Uint8Array.prototype), key,
).get
const typedArrayName = typedArrayGetter(Symbol.toStringTag)
const byteLength = typedArrayGetter('byteLength')

function isByteArray(value) {
  return typedArrayName.call(value) === 'Uint8Array'
}

function observe(task, target) {
  // Only objects and functions can be thenables. Keep the same microtask
  // order as await so a primitive cannot pass an earlier ready Promise.
  if (task !== null && (typeof task === 'object' || typeof task === 'function')) {
    observePromise(task, target)
  } else {
    queueMicrotask(() => target.finish?.(true, task))
  }
}

// The application may keep a Promise pending indefinitely. The only link
// back to the run is target.finish, cleared on request or timer cancellation.
async function observePromise(task, target) {
  let value
  try {
    value = await task
  } catch (error) {
    target.finish?.(false, error)
    return
  }
  target.finish?.(true, value)
}

// Read the reason in the microtask without capturing the job or its arguments.
function abortRequest(controller, signal) {
  controller.abort(signal?.reason)
}

// A ticket identifies a suspension, an ID identifies a request. Several
// Promises may be in flight, but only the driver resumes the guest.
function promiseHost(imports, { wait, signal, readFile, now = () => performance.now() }) {
  // Bind exactly the reachable callbacks once, before any guest code runs.
  // The optional file capability is checked only when a file is requested.
  let callbacks = Object.create(null)
  for (const [name] of signatures) {
    const fn = requiredImport(imports, name, 'Lyren')
    callbacks[name] = directSinks.get(fn) ?? fn
  }
  let lifetime
  const jobs = new Map()
  const ready = []
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  let call, winner, selected, receive, notify, timer
  // Keep the short prefix private. A stream often sends the same chunk
  // size repeatedly, with short import names between chunks.
  let small = new Uint8Array(32), bytes = small, used = 0, hint = 0
  // Convert synchronously. Each pending reply owns its words across suspensions.
  const bits = new DataView(new ArrayBuffer(8))

  function growBytes() {
    const next = new Uint8Array(Math.max(2 * used, hint))
    next.set(bytes)
    bytes = next
  }

  // Repeated calls can skip name decoding. Finish each text or byte
  // argument independently so a short one releases excess capacity.
  function finishInput(handedOff) {
    if (used > small.length) hint = used
    if (handedOff || (bytes.length > 4096 && used * 4 < bytes.length)) bytes = small
    used = 0
  }

  function takeBytes() {
    // Only hand off an exact-sized buffer. The callback can detach it
    // immediately, so the private prefix always stays with the host.
    const full = bytes !== small && used === bytes.length
    const data = full ? bytes : bytes.slice(0, used)
    finishInput(full)
    return data
  }

  // Tight loops often call the same import. Keep just its last UTF-8 name
  // in this run, separate from the buffer used for arguments.
  let nameBytes, lastName
  function takeName() {
    if (nameBytes?.length === used) {
      let i = 0
      while (i < used && bytes[i] === nameBytes[i]) i++
      if (i === used) {
        used = 0
        return lastName
      }
    }
    nameBytes = takeBytes()
    lastName = decoder.decode(nameBytes)
    return lastName
  }

  let encoder, spareText
  function storeData(job, kind, value) {
    if (kind === 2) {
      if (byteLength.call(value) > maxReplyBytes) return false
      // A fresh direct read already copied the source into a private array.
      job.data = job.freshRead ? value : new Uint8Array(value)
      job.status = job.data.length
      return true
    }
    // A text reply owns its bytes until release. Keep one spare per run.
    // A UTF-16 code unit needs at most three UTF-8 bytes.
    if (value.length > maxReplyBytes) return false
    encoder ??= new TextEncoder()
    const size = Math.min(maxReplyBytes, value.length * 3)
    if (!spareText || spareText.length < size) spareText = new Uint8Array(size)
    const { read, written } = encoder.encodeInto(value, spareText)
    if (read !== value.length) return false
    job.data = spareText
    spareText = undefined
    job.status = written
    return true
  }

  // The result tag is part of the call. Only result t u32 accepts an errno.
  function complete(job, value) {
    const errno = job.kind < 10 ? value?.errno : undefined
    if (Number.isInteger(errno) && errno > 0 && errno <= 0x7fffffff) {
      job.status = -errno
      return
    }
    const kind = job.kind % 10
    job.status = 0
    if ((kind === 2 && isByteArray(value)) ||
        (kind === 3 && typeof value === 'string')) {
      if (storeData(job, kind, value)) return
      if (job.kind >= 10) throw new RangeError(job.name + ' returned too much data')
      job.status = -27
    } else if ((kind === 1 && value === (value >>> 0)) ||
               (kind === 6 && value === (value | 0))) {
      job.word = value
    } else if (kind === 4 && typeof value === 'boolean') {
      job.word = Number(value)
    } else if (kind === 7 && typeof value === 'number') {
      bits.setFloat32(0, value, true)
      job.word = bits.getInt32(0, true)
    } else if (kind === 8 && typeof value === 'number') {
      bits.setFloat64(0, value, true)
      job.word = bits.getInt32(0, true)
      job.high = bits.getInt32(4, true)
    } else if (kind !== 5 || value !== undefined) {
      throw new TypeError('Invalid result for Lyren import ' + job.name)
    }
  }

  function submit(job) {
    const { id, name } = job
    job.controller = new AbortController()
    jobs.set(id, job)
    // Copy the arguments in the import and invoke user code after it returns.
    queueMicrotask(() => {
      function finish(ok, value) {
        if (ok) {
          try {
            complete(job, value)
          } catch (error) {
            job.error = error
          }
        } else {
          job.error = value
        }
        if (receive) {
          winner = job.id
          receive()
          receive = undefined
          return
        }
        ready.push(job)
        notify?.()
      }
      if (signal?.aborted || jobs.get(id) !== job) return
      try {
        const fn = name === 'readFile'
          ? readFile ?? requiredImport(imports, name, 'Lyren')
          : callbacks[name]
        if (typeof fn !== 'function') throw new TypeError('Missing Lyren import ' + name)
        // Timer waits have their own signals. Only callbacks use the run lifetime.
        lifetime ??= new AbortController()
        const options = { signal: job.controller.signal, lifetime: lifetime.signal }
        const read = !job.args.length && directReaders.get(fn)
        if (read) {
          const request = read(options)
          job.freshRead = request.fresh
          job.target = observeRead(request, finish)
          return
        }
        job.target = { finish }
        observe(fn(...job.args, options), job.target)
      } catch (error) {
        finish(false, error)
      } finally {
        // Let the callback decide which inputs to keep while its Promise is pending.
        job.args = undefined
      }
    })
  }

  function release(id) {
    const job = jobs.get(id)
    jobs.delete(id)
    if (selected === job) selected = undefined
    if (job.target) job.target.finish = undefined
    if (job.data && job.kind % 10 === 3) spareText = job.data
    // A consumed reply already left the queue when the guest selected it.
    if (job.consumed) return
    // Even a ready reply may have lost a race before the guest took it.
    queueMicrotask(abortRequest.bind(null, job.controller, signal))
    const index = ready.indexOf(job)
    if (index >= 0) ready.splice(index, 1)
  }

  function stopTimer() {
    if (!timer) return
    timer.target.finish = undefined
    timer.controller.abort(signal?.reason)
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

  function suspend(seconds, nanos) {
    // Untimed waits take replies in order. An existing reply needs no wait.
    if (!timer && seconds === 0 && nanos >= 1_000_000_000) {
      if (!ready.length) return new Promise(resolve => { receive = resolve })
      winner = ready.shift().id
      return
    }
    return waitForReply(seconds, nanos)
  }

  async function waitForReply(seconds, nanos) {
    const timed = nanos < 1_000_000_000
    const direct = !timed && seconds === 0xffffffff
    const duration = timed && BigInt(seconds) * nanosPerSecond + BigInt(nanos)
    if (timed && timer?.remaining !== duration) {
      stopTimer()
      const alarm = {
        remaining: duration, controller: new AbortController(), target: { finish },
      }
      if (jobs.size) alarm.start = sample()
      timer = alarm
      function finish(ok, value) {
        if (!ok) alarm.error = value
        alarm.done = true
        queueMicrotask(() => { if (timer === alarm) notify?.() })
      }
      observe(wait(seconds, nanos, alarm.controller.signal), alarm.target)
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
      case 15:
        if (used === bytes.length) growBytes()
        bytes[used++] = a
        break
      case 21: call.name = takeName(); break
      case 22:
        call.args.push(decoder.decode(bytes.subarray(0, used)))
        finishInput(false)
        break
      case 25: call.args.push(takeBytes()); break
      case 23:
        if (b === 7) {
          bits.setInt32(0, a, true)
          call.args.push(bits.getFloat32(0, true))
        } else {
          call.args.push(b === 4 ? Boolean(a) : b === 1 ? a >>> 0 : a)
        }
        break
      case 26:
        bits.setInt32(0, a, true)
        bits.setInt32(4, b, true)
        call.args.push(bits.getFloat64(0, true))
        break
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
        // Reading the status normally precedes a sequence of byte reads.
        selected = job
        return job.status
      }
      case 19: {
        const job = selected?.id === a ? selected : jobs.get(a)
        return b < job.status ? job.data[b] : 0
      }
      case 20: release(a); break
      case 24: return b === 1 ? jobs.get(a).high : jobs.get(a).word
      default: throw new Error('Unknown Lyren import operation ' + op)
    }
    return 0
  }

  return {
    control, suspend,
    close() {
      stopTimer()
      for (const id of jobs.keys()) release(id)
      lifetime?.abort(signal?.reason)
      // A saved signal can retain these closures via its AbortError stack.
      callbacks = imports = readFile = undefined
      wait = now = signal = lifetime = undefined
      call = bytes = small = nameBytes = spareText = undefined
    },
  }
}
