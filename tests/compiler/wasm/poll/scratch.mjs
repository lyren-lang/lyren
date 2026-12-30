// Run in a separate Node process with --expose-gc. See scratch.test.mjs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setImmediate } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const base = process.argv[2]
const { run } = await import(pathToFileURL(base + '.js'))
const wasm = readFileSync(base + '.wasm')

// A full chunk hands its buffer to the callback. A partial chunk gives
// the callback a copy, so watch the source of that copy as well.
for (const size of [16384, 13000]) {
  const input = new Uint8Array(size).fill(255)
  const slice = Uint8Array.prototype.slice
  let scratch, sent
  Uint8Array.prototype.slice = function (start, end) {
    if (start === 0 && end === size) scratch = new WeakRef(this.buffer)
    return slice.call(this, start, end)
  }
  try {
    const imports = {
      read_chunk: () => input,
      async count(part) {
        if (!sent) {
          assert.deepEqual(part, input)
          sent = new WeakRef(part.buffer)
          return part.length
        }
        assert.deepEqual(part, Uint8Array.of(120))
        if (size === 13000) assert.ok(scratch)
        for (let i = 0; i < 4; i++) {
          await setImmediate()
          globalThis.gc()
        }
        assert.ok(!sent.deref(), 'retained byte argument')
        assert.ok(!scratch?.deref(), 'retained staging buffer')
        return part.length
      },
    }
    assert.equal(await run({ wasm, imports }), 'value (' + size + ', 1)\n')
  } finally {
    Uint8Array.prototype.slice = slice
  }
}
