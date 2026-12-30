export type RunOptions = {
  /** Omit in a browser to fetch the sibling .wasm. */
  wasm?: ArrayBuffer | Uint8Array
  signal?: AbortSignal
} & (keyof HostImports extends never
  ? { imports?: HostImports }
  : { imports: HostImports })

/** Invoke main once on a fresh instance. This requires WebAssembly JSPI. */
export function run(
  ...args: keyof HostImports extends never ? [options?: RunOptions] : [options: RunOptions]
): Promise<number>
