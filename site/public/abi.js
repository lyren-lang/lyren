// Each call runs a fresh WebAssembly instance with no retained local state.
export async function moduleFor(name) {
  const response = await fetch('/playground/wasm/' + name + '.wasm')
  if (!response.ok) throw new Error('Missing module ' + name)
  return WebAssembly.compile(await response.arrayBuffer())
}

export function run(module, input, limit) {
  const output = new Uint8Array(limit)
  let i = 0, n = 0
  const read = () => input[i++] ?? -1
  const write = b => {
    if(n >= output.length) throw new Error('Output limit')
    output[n++] = b
  }
  const { exports } = new WebAssembly.Instance(module, { env: { read, write } })
  ;(exports.main || exports.run)()
  return output.subarray(0,n)
}
