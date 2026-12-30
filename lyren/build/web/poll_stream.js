
export function textChunks(open) {
  // A previous slice may end with up to three bytes of a scalar.
  return streamChunks(open, { chunkSize: 4096 - 3, decodeText: true })
}

export function byteChunks(open, { chunkSize = 4096, coalesce = false } = {}) {
  if (!Number.isInteger(chunkSize) || chunkSize < 1 || chunkSize > maxReplyBytes) {
    throw new RangeError('chunkSize must be an integer from 1 to ' + maxReplyBytes)
  }
  if (typeof coalesce !== 'boolean') throw new TypeError('coalesce must be a boolean')
  return streamChunks(open, { chunkSize, coalesce })
}

// Only a directly installed adapter can hand its pending read to the host.
// A wrapper owns its Promise and may transform or reject the reply.
const directReaders = new WeakMap()

// A reader belongs to one run. The host may use the same adapter in
// simultaneous runs, each of which opens its own source on the first pull.
function streamChunks(open, options) {
  const streams = new WeakMap()
  function request({ signal, lifetime }) {
    lifetime.throwIfAborted()
    signal.throwIfAborted()
    let stream = streams.get(lifetime)
    if (!stream) {
      stream = chunkReader(open, lifetime, options, streams)
      streams.set(lifetime, stream)
    }
    return stream(signal)
  }
  function next(input) {
    try {
      const { signal, lifetime } = input
      const read = request({ signal, lifetime })
      // A cancelled caller can still write or transfer its reply. A signal
      // that ends the entire run leaves no opportunity for another pull.
      if (options.decodeText || signal === lifetime) return streamReply(read)
      return read.pending.then(copyChunk)
    } catch (error) {
      return Promise.reject(error)
    }
  }
  directReaders.set(next, request)
  return next
}

// Keep the reaction independent of the caller and its request signal.
function copyChunk(value) {
  return isByteArray(value) ? new Uint8Array(value) : value
}

// Preserve the public adapter's Promise adoption step for a new reply.
async function streamReply(request) {
  return request.pending
}

function observeRead(request, finish) {
  // A pending request is reused only after release cleared its old finish.
  // Adding another observer on every retry would retain every lost race.
  if (request.target) request.target.finish = finish
  else {
    request.target = { finish }
    observePromise(streamReply(request), request.target)
  }
  return request.target
}

const byteBuffer = typedArrayGetter('buffer')
const byteOffset = typedArrayGetter('byteOffset')

function chunkReader(open, lifetime, { chunkSize, decodeText, coalesce }, streams) {
  const decoder = decodeText
    ? new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }) : null
  let reader, bytes, last, offset = 0, remaining = 0
  let end = false, wake

  // Even a zero-length buffer can be transferred before the next pull.
  function empty() {
    return decoder ? '' : new Uint8Array()
  }

  function close() {
    end = true
    bytes = undefined
    if (reader) {
      reader.cancel(lifetime.reason).catch(() => {})
      reader.releaseLock()
      reader = undefined
    }
  }

  // One pull at a time can yield. A lost race keeps the pull alive, so
  // only the reader's lifetime can interrupt its timer.
  function watch(finish) {
    wake = finish
  }

  // Even a final partial batch may lose a race and need replay after EOF.
  // Retire it with the run, even if the application keeps the signal.
  const stop = privateSignal(lifetime)
  stop.addEventListener('abort', () => {
    streams.delete(lifetime)
    wake?.()
    close()
  }, { once: true })

  // subarray calls the subclass constructor, which may ignore its range.
  // Make a plain view only when we need part of the input.
  function take(size) {
    let chunk = bytes
    if (offset || size < remaining) {
      const start = byteOffset.call(bytes) + offset
      chunk = new Uint8Array(byteBuffer.call(bytes), start, size)
    }
    offset += size
    remaining -= size
    if (!remaining) bytes = undefined
    return chunk
  }

  async function pull() {
    if (end) return empty()
    if (!reader) {
      const source = await open({ signal: lifetime })
      const errno = source?.errno
      if (source === null || errno !== undefined) {
        close()
        return source === null ? empty() : { errno }
      }
      if (end) {
        source.cancel(lifetime.reason).catch(() => {})
        return empty()
      }
      reader = source.getReader()
      // A stream subclass can end the run before returning the lock.
      if (end) {
        close()
        return empty()
      }
    }
    // A losing race leaves this pull pending, including any bytes already copied.
    let batch, used = 0, reads = 0
    for (;;) {
      if (!bytes) {
        // Empty or coalesced chunks can keep a single reply in the microtask
        // queue. Give timers a turn even before the guest can resume.
        if (reads === 256) {
          await nextTurn(stop, watch)
          if (end) return empty()
          reads = 0
        }
        reads++
        const result = await reader.read()
        if (end) return empty()
        if (result.done) close()
        else {
          const part = result.value
          if (!isByteArray(part)) throw new TypeError('Expected a byte stream')
          remaining = byteLength.call(part)
          if (!remaining) continue
          bytes = part
          offset = 0
        }
      }
      const size = Math.min(chunkSize - used, remaining)
      const chunk = end ? undefined : take(size)
      if (!decoder) {
        if (end) return batch ? batch.slice(0, used) : empty()
        // A view would also expose the unread part through chunk.buffer.
        if (!coalesce || size === chunkSize) return new Uint8Array(chunk)
        batch ??= new Uint8Array(chunkSize)
        batch.set(chunk, used)
        used += size
        if (used === chunkSize) return batch
        continue
      }
      // Flush at EOF so a truncated scalar cannot look like clean EOF.
      try {
        if (end) return decoder.decode()
        // Some browsers reject shared or resizable buffers at decode.
        // Copy only this bounded piece, keeping the decoder's pending bytes.
        const buffer = byteBuffer.call(chunk)
        const input = buffer instanceof ArrayBuffer && !buffer.resizable
          ? chunk : new Uint8Array(chunk)
        const text = decoder.decode(input, { stream: true })
        if (text) return text
      } catch (error) {
        if (!(error instanceof TypeError)) throw error
        close()
        return { errno: 84 }
      }
    }
  }

  async function read(request, replay) {
    try {
      return await (replay ?? pull())
    } finally {
      request.done = true
    }
  }

  return signal => {
    const replay = last?.signal.aborted ? last.pending : undefined
    if (last && !last.done) {
      // A cancelled pull can lose several races before the source replies.
      // Keep one waiter and replace its owner so old signals can be collected.
      if (!replay) return { pending: Promise.resolve({ errno: 16 }) }
      last.signal = signal
      return last
    }
    // Reserve the position before the opener can call back synchronously.
    // A completed reply can also lose a race and need replay.
    const request = { signal }
    last = request
    request.pending = read(request, replay)
    return request
  }
}
