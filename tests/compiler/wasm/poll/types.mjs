// Run separately from the Node-only tests with TypeScript on PATH.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { test } from 'node:test'

test('generated and custom hosts type-check against fresh declarations', t => {
  const dir = mkdtempSync('.work/types-poll-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const lyr = process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim()
  const fixtures = 'tests/compiler/wasm/poll/'
  writeFileSync(dir + '/package.json', '{"type":"module"}\n')

  function build(source, js, bare, ...flags) {
    const args = ['build', '--dialect', 'full', '--wasm-poll', ...flags]
    const input = fixtures + source + '.lyr'
    const output = name => dir + '/' + name + '.wasm'
    execFileSync(lyr, [...args, '--js', input, '--out', output(js)])
    if (!bare) return
    execFileSync(lyr, [...args, '--types', input, '--out', output(bare)])
    assert.ok(readFileSync(output(js)).equals(readFileSync(output(bare))), source)
  }

  build('timer', 'app', 'raw')
  build('workers', 'parallel', 'typed', '--workers')
  build('read', 'read', 'files')
  build('binary', 'binary', 'bareBinary')
  build('binary', 'workerBinary', undefined, '--workers')
  build('write', 'write')
  build('imports', 'named', 'bareImports')
  build('frames', 'frames', 'bareFrames')
  build('stream', 'stream')
  build('byte_stream', 'byteStream', 'byteOnly')
  for (const [source, name] of [['frames', 'jspi'], ['no_calls', 'plain']]) {
    execFileSync(lyr, ['build', '--dialect', 'full', '--wasm-jspi', '--js',
      fixtures + source + '.lyr', '--out', dir + '/' + name + '.wasm'])
  }

  const inputs = ['types.mts', 'join_host.mts'].map(name => {
    const path = dir + '/' + name
    copyFileSync(fixtures + name, path)
    return path
  })
  execFileSync('tsc', [
    '--strict', '--noEmit', '--module', 'nodenext', '--target', 'es2022', ...inputs,
  ], { stdio: 'inherit' })
})
