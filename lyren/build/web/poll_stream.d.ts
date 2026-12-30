
type ChunkSource = ReadableStream<Uint8Array> | { errno: number } | null
type OpenStream = (this: void, options: { signal: AbortSignal }) =>
  ChunkSource | PromiseLike<ChunkSource>
type ReadChunk<T> = (options: {
  signal: AbortSignal
  lifetime: AbortSignal
}) => Promise<T | { errno: number }>

/** Open one UTF-8 stream per run. Empty text marks EOF. */
export function textChunks(open: OpenStream): ReadChunk<string>

/**
 * Return up to chunkSize bytes per pull (1–16384, default 4096) in a new ArrayBuffer.
 * Empty means EOF.
 * Set coalesce to wait for a full chunk or EOF. Short reads normally return at once.
 */
export function byteChunks(
  open: OpenStream, options?: { chunkSize?: number, coalesce?: boolean }
): ReadChunk<ReturnType<Uint8Array['slice']>>
