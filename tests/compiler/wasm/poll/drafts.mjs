import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

export function testDrafts({ build, bytes, lyr, run }) {
  const source = 'tests/compiler/wasm/poll/drafts.lyr'
  const tools = dirname(realpathSync(lyr))

  function filter(name, letter, ...parts) {
    const input = Buffer.concat([Buffer.from(letter), ...parts])
    const result = spawnSync(join(tools, name), [], { input })
    assert.equal(result.error, undefined)
    assert.equal(result.signal, null)
    return result
  }

  function output(...args) {
    const { status, stdout, stderr } = filter(...args)
    assert.equal(status, 0, args[0] + ': ' + stderr + stdout)
    return stdout
  }

  test('giving up drafts preserves the poll request', () => {
    const image = output('lsp_parse', 'J', readFileSync(source))
    const known = output('lsp_check', 'C', image)
    const solved = output('lsp_settle', 'E', known, image)
    const table = output('next_collect', '', image)
    function generate(letter) {
      const loaded = filter('next_load', letter, image, table, solved)
      if (loaded.status) return loaded
      const lowered = filter('next_generate', '', loaded.stdout)
      return lowered.status ? lowered : filter('next_finish', '', lowered.stdout)
    }

    // The resting program reaches the variable limit. Without the S bit
    // the retry used to succeed with a program for a different runtime.
    for (const letter of ['S', 'R', 'W', 'V']) {
      const direct = generate(letter.toLowerCase())
      const retry = generate(letter)
      if (letter === 'S' || letter === 'R') {
        assert.equal(direct.status, 1)
        assert.match(direct.stdout.toString(), /^limit 6@\d+\n$/)
      } else {
        assert.equal(direct.status, 0)
        assert.ok(direct.stdout.length)
      }
      assert.equal(retry.status, direct.status, letter)
      assert.deepEqual(retry.stdout, direct.stdout, letter)
    }
  })

  test('poll runs the fallback with the same drops as native code', async () => {
    const args = ['exec', '--dialect', 'full', '--native', source]
    const native = spawnSync(lyr, args, { encoding: 'utf8' })
    assert.equal(native.status, 0, native.stderr)
    assert.equal(native.stdout, 'start\n14\ndrop 18\ndrop 19\nvalue 1\n')
    build(source, 'drafts')
    const text = await run({ wasm: bytes('drafts'), wait() {} })
    assert.equal(text, 'log start\nlog 14\nlog drop 18\nlog drop 19\nvalue 1\n')
    assert.equal(text.replace(/^log /gm, ''), native.stdout)
  })
}
