import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads'

const dir = mkdtempSync('.work/test-async-scratch-')
after(() => rmSync(dir, { recursive: true, force: true }))
const lyr = process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim()
const fixtures = 'tests/compiler/wasm/poll/'
writeFileSync(dir + '/package.json', '{"type":"module"}\n')

function build(name, guest, ...flags) {
  const base = dir + '/' + name
  execFileSync(lyr, [
    'build', '--dialect', 'full', '--wasm-poll', ...flags, '--js',
    fixtures + guest + '.lyr', '--out', base + '.wasm',
  ])
  return base
}

for (const mode of ['poll', 'workers']) {
  test(mode + ' releases a large byte buffer on the next small argument', () => {
    const flags = mode === 'workers' ? ['--workers'] : []
    const base = build(mode, 'byte_inputs', ...flags)
    execFileSync(process.execPath, [
      '--expose-gc', fixtures + 'scratch.mjs', base,
    ], { stdio: 'inherit', timeout: 30000 })
  })
}

test('fragmented Worker snapshots transfer the index with the data', async t => {
  const path = build('fragmented', 'scopes', '--workers') + '.js'
  // Expose the helpers only in this temporary driver.
  appendFileSync(path, '\nexport { captureMemory, postSnapshot, restoreMemory }\n')
  const { captureMemory, postSnapshot, restoreMemory } = await import(pathToFileURL(path))
  const { port1, port2 } = new MessageChannel()
  t.after(() => { port1.close(); port2.close() })

  const words = new Uint32Array(17 * 16384)
  for (let i = 0; i < words.length; i += 128) words[i] = i + 1
  const snapshot = captureMemory(words.buffer)
  postSnapshot(port1, { snapshot })
  const received = receiveMessageOnPort(port2).message.snapshot
  const target = new Uint32Array(words.length).fill(1)
  restoreMemory(target.buffer, received, {})
  assert.deepEqual(target, words)
  assert.equal(snapshot.memory.byteLength, 0)
  assert.equal(snapshot.ranges.length, 0, 'sender retained the index')
})
