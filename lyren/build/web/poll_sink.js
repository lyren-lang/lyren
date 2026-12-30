
// Only a directly installed method sees the fresh request signal first.
// A wrapper can already have registered a listener that stops propagation.
const directSinks = new WeakMap()

// Share an adapter across runs. Each run opens and closes its own stream.
export function byteSink(open) {
  const sinks = new WeakMap()
  function send(chunk, { signal, lifetime }, direct) {
    lifetime.throwIfAborted()
    signal.throwIfAborted()
    let write = sinks.get(lifetime)
    if (write === null) return { errno: 32 }
    if (!write) {
      write = sinkWriter(open, lifetime, sinks)
      sinks.set(lifetime, write)
    }
    const request = signal === lifetime ? undefined : signal
    return write(chunk, direct ? request : privateSignal(request))
  }

  function methods(direct) {
    return {
      async write(chunk, options) {
        if (!isByteArray(chunk)) throw new TypeError('Expected a byte chunk')
        return send(chunk, options, direct)
      },
      async close(options) { return send(undefined, options, direct) },
    }
  }
  const sink = methods(false), direct = methods(true)
  directSinks.set(sink.write, direct.write)
  directSinks.set(sink.close, direct.close)
  return sink
}

function sinkWriter(open, lifetime, sinks) {
  const controller = new AbortController()
  const end = privateSignal(lifetime)
  let writer, request, unsent, busy = false

  // A ready write can still lose to a deadline before the guest takes it.
  // Watch it until the next call starts or the sink ends.
  function watch(signal) {
    request?.removeEventListener('abort', stop)
    request = signal
    request?.addEventListener('abort', stop, { once: true })
  }

  function release() {
    // Mark the sink closed without keeping the opener's signal and listeners.
    sinks.set(lifetime, null)
    watch()
    end.removeEventListener('abort', stop)
    writer?.releaseLock()
    writer = unsent = undefined
  }

  // An active write can have external effects even when it loses a race.
  // Abort the sink instead of retrying it or accepting further writes.
  function stop(event) {
    const reason = event.target.reason
    controller.abort(reason)
    writer?.abort(reason).catch(() => {})
    release()
  }
  end.addEventListener('abort', stop, { once: true })

  return async (chunk, signal) => {
    // A public abort listener can reenter before our stop handler runs.
    if (request?.aborted) return { errno: 32 }
    if (busy) return { errno: 16 }
    busy = true
    watch(signal)
    try {
      if (!writer) {
        // The opener may stay pending after cancellation. Keep the first
        // chunk where release can drop it while this call is suspended.
        unsent = chunk
        chunk = undefined
        const stream = await open({ signal: controller.signal })
        chunk = unsent
        unsent = undefined
        const errno = stream?.errno
        if (errno !== undefined) {
          release()
          return { errno }
        }
        // A stream subclass can cancel the request inside getWriter.
        if (!controller.signal.aborted) writer = stream.getWriter()
        if (controller.signal.aborted) {
          const target = writer ?? stream
          target.abort(controller.signal.reason).catch(() => {})
          writer?.releaseLock()
          return { errno: 32 }
        }
      }
      if (chunk === undefined) {
        await writer.close()
        release()
        return
      }
      const length = byteLength.call(chunk)
      await writer.write(chunk)
      return length
    } catch (error) {
      release()
      throw error
    } finally {
      busy = false
    }
  }
}
