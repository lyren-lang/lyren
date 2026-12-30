
type SinkTarget = WritableStream<Uint8Array> | { errno: number }
type SinkRequest = { signal: AbortSignal, lifetime: AbortSignal }

/** Open one writable stream per run. Await each write, then explicitly close it. */
export function byteSink(
  open: (this: void, options: { signal: AbortSignal }) =>
    SinkTarget | PromiseLike<SinkTarget>
): {
  write: (chunk: Uint8Array, options: SinkRequest) => Promise<number | { errno: number }>
  close: (options: SinkRequest) => Promise<void | { errno: number }>
}
