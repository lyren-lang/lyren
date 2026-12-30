type Options = {
  /** Omit in a browser to fetch the sibling .wasm. */
  wasm?: ArrayBuffer | Uint8Array
  /** Abort this run and reject with the caller's reason. */
  signal?: AbortSignal
  /** Each instance shares one fuel budget across waits unless renewed per poll. */
  fuel?: Fuel
  /** Called after suspension. Resolving acknowledges the whole interval. */
  wait?: (this: void, seconds: number, nanos: number, signal: AbortSignal) =>
    void | PromiseLike<void>
  /** Monotonic milliseconds for timed replies. Defaults to performance.now(). */
  now?: (this: void) => number
  /** Explicit file capability. Return a positive errno for a guest I/O error. */
  readFile?: (
    this: void, path: string, options: { signal: AbortSignal, lifetime: AbortSignal }
  ) => Uint8Array | { errno: number } | PromiseLike<Uint8Array | { errno: number }>
  /** Workers per run, 0..16. Reused across scopes. Zero runs every task locally. */
  maxWorkers?: number
}

type Imports = HostImports & Pick<Options, 'readFile'>
export type RunOptions = Options & (keyof HostImports extends never
  ? { imports?: Imports }
  : { imports: Imports })

/** Run a fresh group and return its UTF-8 transcript, including the value. */
export function run(
  ...args: keyof HostImports extends never ? [options?: RunOptions] : [options: RunOptions]
): Promise<string>
