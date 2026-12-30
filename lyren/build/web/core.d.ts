export function instantiate(options?: {
  wasm?: ArrayBuffer | Uint8Array
  write?: (this: void, byte: number) => void
}): Promise<Core>

type Numeric =
  | 'u8' | 'i8' | 'u16' | 'i16' | 'u32' | 'i32' | 'u64' | 'i64'
  | 'f32' | 'f64'
type Item<K extends Numeric> = K extends 'i64' | 'u64' ? bigint : number
declare const element: unique symbol

/** A numeric slice owned by one instance for the duration of withSlice. */
export interface Slice<K extends Numeric> {
  readonly [element]: K
  readonly length: number
  get(index: number): Item<K>
  set(index: number, value: Item<K>): void
  copyFrom(values: ArrayLike<Item<K>>, offset?: number): void
}

/** Reserve zeroed storage. The slice expires when the synchronous callback exits. */
export function withSlice<K extends Numeric, R>(
  app: Core, kind: K, length: number,
  use: (this: void, slice: Slice<K>) => R extends PromiseLike<unknown> ? never : R
): R
