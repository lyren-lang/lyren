import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync('.work/test-async-scratch-')
after(() => rmSync(dir, { recursive: true, force: true }))
const lyr = process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim()
writeFileSync(dir + '/package.json', '{"type":"module"}\n')

test('a small byte argument releases a large staging buffer',
  { skip: typeof globalThis.gc !== 'function' }, async () => {
    const name = 'pollScratch'
    const text = readFileSync('tests/compiler/wasm/poll/write.lyr', 'utf8')
      .replace(
        '      | ok n  -> (\n        vec.truncate 0 data;',
        '      | ok n  -> match (future (small (bytes "x"))).await with\n'
          + '        | err e -> err e\n'
          + '        | ok _  -> (\n'
          + '          vec.truncate 0 data;',
      )
      .replace(
        'let finish : () -> result () u32 / async, io',
        'let small : bytes -> result u32 u32 / async, io\n\n'
          + 'let finish : () -> result () u32 / async, io',
      )
    const base = dir + '/' + name
    writeFileSync(base + '.lyr', text)
    execFileSync(lyr, [
      'build', '--dialect', 'full', '--wasm-poll', '--js',
      base + '.lyr', '--out', base + '.wasm',
    ])
    const { run } = await import(pathToFileURL(base + '.js'))
    const wasm = readFileSync(base + '.wasm')
    const input = new Uint8Array(16 * 1024)
    let sent = false
    let retained
    const imports = {
      read_chunk: () => sent ? new Uint8Array() : input,
      send: part => { sent = true; return part.length },
      small: part => {
        assert.deepEqual(Array.from(part), [120])
        globalThis.gc()
        retained = process.memoryUsage().arrayBuffers
        return part.length
      },
      finish: () => undefined,
    }
    assert.equal(await run({ wasm, imports }), 'value ok 16384\n')
    // Guest memory and the module account for most of this. A retained 16 KiB
    // staging buffer would push the value above this bound.
    assert.ok(retained < 210_000, `${retained} bytes retained`)
  })