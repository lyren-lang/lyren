import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

const lyr = process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim()
const tools = dirname(realpathSync(lyr))
const runtime = readFileSync(join(tools, 'poll_runtime'))

// Use S0 to reach invalid handles and offsets that the full dialect rules out.
// Reuse the same block with a new stamp and a drop kind in the extent word.
function access(expression, fault) {
  const source = `
// No generated destructors in this probe.
let drop_cell_word := | (_ : bytes) (_ : u32) : u32 -> write 256

let drop_vec_word := | (_ : bytes) (_ : u32) : u32 -> write 256

let drop_array_items := | (_ : bytes) (_ _ _ : u32) : u32 -> write 256

let drop_row := | (_ : bytes) (_ : u32) : u32 -> write 256

let main := | (_ : u32) : u32 -> (
  let m     := alloc machine_size;
  let old   := block_new m 3;
  let _     := block_drop m old;
  let fresh := box_block m 3 1;
  let _     := match fresh = old + block_places with
    | true  -> 0
    | false -> write 256;
  let _     := block_put m fresh 2 65;
  write (${expression})
)
`
  const image = execFileSync(join(tools, 'c0_wide'), {
    input: Buffer.concat([runtime, Buffer.from(source)]),
  })
  const wasm = execFileSync(join(tools, 'wasm_poll'), { input: image })
  const output = []
  const env = { wait() { assert.fail() }, write(byte) { output.push(byte) } }
  const { poll } = new WebAssembly.Instance(new WebAssembly.Module(wasm), { env }).exports
  if (fault) assert.throws(() => poll(0), WebAssembly.RuntimeError)
  else assert.equal(poll(0), 0)
  assert.equal(Buffer.from(output).toString(), fault ? 'fault: ' + fault + '\n' : 'A')
}

test('checked block access distinguishes the current owner from an old handle', () => {
  const stale = 'use of an array that is not live'
  access('block_word m fresh 2')
  access('block_word m old 2', stale)
  access('block_put m old 2 66', stale)
})

test('word indices respect the byte extent and cannot wrap to the first word', () => {
  const past = 'index past the end of an array'
  for (const index of [3, 1073741824]) {
    access('block_word m fresh ' + index, past)
    access('block_put m fresh ' + index + ' 66', past)
  }
})
