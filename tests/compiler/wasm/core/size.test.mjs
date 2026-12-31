// The size of each case stays below its bound, and its answers are those of the Rust twin.
// To see the sizes of both, run size/table.mjs.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, readdirSync } from 'node:fs'
import { after, test } from 'node:test'
import { resolve } from 'node:path'
import { build, call, cases, here, size } from './size/cases.mjs'

mkdirSync('.work', { recursive: true })
const dir = mkdtempSync('.work/core-size-')
after(() => rmSync(dir, { recursive: true, force: true }))
const lyr = resolve(process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim())

test('each case has a program in both languages', () => {
  const files = readdirSync(here)
  const named = end => files.filter(file => file.endsWith(end) && file !== 'prelude.rs')
    .map(file => file.slice(0, -end.length)).sort()
  assert.deepEqual(named('.lyr'), Object.keys(cases))
  assert.deepEqual(named('.rs'), Object.keys(cases))
})

for (const [name, [most, ...calls]] of Object.entries(cases)) {
  test(`${name} takes at most ${most} bytes`, () => {
    const path = `${dir}/${name}.wasm`
    const built = build(lyr, name, path)
    assert.equal(built.status, 0, built.stdout + built.stderr)
    for (const [args, wanted] of calls) assert.equal(call(path, args), wanted)
    const { code, data } = size(path)
    assert.ok(code + data <= most, `${code} bytes of code and ${data} of data`)
  })
}
