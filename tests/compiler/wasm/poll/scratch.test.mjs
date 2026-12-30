import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { after, test } from 'node:test'

const dir = mkdtempSync('.work/test-async-scratch-')
after(() => rmSync(dir, { recursive: true, force: true }))
const lyr = process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim()
const fixtures = 'tests/compiler/wasm/poll/'
writeFileSync(dir + '/package.json', '{"type":"module"}\n')

for (const mode of ['poll', 'workers']) {
  test(mode + ' releases a large byte buffer on the next small argument', () => {
    const base = dir + '/' + mode
    const flags = mode === 'workers' ? ['--workers'] : []
    execFileSync(lyr, [
      'build', '--dialect', 'full', '--wasm-poll', ...flags, '--js',
      fixtures + 'byte_inputs.lyr', '--out', base + '.wasm',
    ])
    execFileSync(process.execPath, [
      '--expose-gc', fixtures + 'scratch.mjs', base,
    ], { stdio: 'inherit', timeout: 30000 })
  })
}
