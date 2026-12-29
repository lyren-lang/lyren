// What a command of WASI Preview 1 asks its host for, and what it does with an answer that
// no shell can bring about.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { after, test } from 'node:test'

const lyr = resolve(process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim())
const dir = mkdtempSync('.work/test-command-')
after(() => rmSync(dir, { recursive: true, force: true }))
const names = ['given', 'moment', 'drawn']
mkdirSync(dir + '/app')
writeFileSync(dir + '/.config.lyr', `let env.std.build.(full, member, profile, wasip1, workspace)

let {pub} root := workspace (
  members  := [member (name := "app", path := "app")],
  profiles := [profile (name := "one", backend := wasip1 ())],
  dialect  := full,
)
`)
writeFileSync(dir + '/app/.config.lyr', `let env.std.build.(binary, package)

let {pub} app := package (targets := [
${names.map(name => `  binary (name := "${name}", source := "${name}.lyr"),\n`).join('')}])
`)

const built = Object.fromEntries(names.map(name => {
  copyFileSync(`tests/compiler/wasm/command/${name}.lyr`, `${dir}/app/${name}.lyr`)
  const { status, stdout, stderr } = spawnSync(
    lyr, ['build', '//app:' + name, '--profile', 'one'], { cwd: dir, encoding: 'utf8' })
  assert.equal(status, 0, stdout + stderr)
  const bytes = readFileSync(`${dir}/.work/one/app/${name}.wasm`)
  return [name, { size: bytes.length, module: new WebAssembly.Module(bytes) }]
}))

const encoded = text => new TextEncoder().encode(text)

// Run a command with functions of WASI that see its memory. The answer is what it writes to
// each stream, its status, and whether it trapped.
function run(name, functions = {}) {
  const wrote = ['', '', '']
  let memory
  let status = 0
  const view = () => new DataView(memory.buffer)
  const own = {
    fd_write(stream, vectors, count, result) {
      let total = 0
      for (let i = 0; i < count; i++) {
        const at = view().getUint32(vectors + 8 * i, true)
        const size = view().getUint32(vectors + 8 * i + 4, true)
        wrote[stream] += Buffer.from(memory.buffer, at, size).toString('utf8')
        total += size
      }
      view().setUint32(result, total, true)
      return 0
    },
    proc_exit(code) {
      status = code
      throw new Error('exit')
    },
  }
  for (const [key, value] of Object.entries(functions))
    own[key] = (...inputs) => value(view(), ...inputs)
  const { module } = built[name]
  const { exports } = new WebAssembly.Instance(module, { wasi_snapshot_preview1: own })
  memory = exports.memory
  let trapped = false
  try {
    exports._start()
  } catch (error) {
    if (error instanceof WebAssembly.RuntimeError) trapped = true
    else if (error.message !== 'exit') throw error
  }
  return { out: wrote[1], error: wrote[2], status, trapped, pages: memory.buffer.byteLength / 65536 }
}

// The bytes come one behind the other, as in each host so far, or the last ones first.
function withArguments(texts, { sizes = 0, get = 0, backwards = false } = {}) {
  const calls = []
  const all = [encoded('command'), ...texts.map(text =>
    typeof text === 'string' ? encoded(text) : text)]
  const answer = run('given', {
    args_sizes_get(view, count, size) {
      calls.push('sizes')
      view.setUint32(count, all.length, true)
      view.setUint32(size, all.reduce((sum, text) => sum + text.length + 1, 0), true)
      return sizes
    },
    args_get(view, places, bytes) {
      calls.push('get')
      const order = all.map((_, i) => backwards ? all.length - 1 - i : i)
      for (const i of order) {
        view.setUint32(places + 4 * i, bytes, true)
        new Uint8Array(view.buffer).set(all[i], bytes)
        view.setUint8(bytes + all[i].length, 0)
        bytes += all[i].length + 1
      }
      return get
    },
  })
  return { ...answer, calls }
}

test('a command asks the host once for all of its arguments', () => {
  const none = withArguments([])
  assert.equal(none.out, 'none\nnone\nnone\nvalue ()\n')
  const texts = ['one', '', 'two words', '日本', 'x'.repeat(70000)]
  const lines = texts.map((text, i) => `${i} ${text}\n`).join('')
  for (const backwards of [false, true]) {
    const some = withArguments(texts, { backwards })
    assert.equal(some.out, lines + 'one\nnone\nnone\nvalue ()\n')
    assert.deepEqual(some.calls, ['sizes', 'get'])
  }
})

test('many arguments keep their order', () => {
  const texts = Array.from({ length: 5000 }, (_, i) => 'n' + i)
  const { out } = withArguments(texts)
  assert.equal(out, texts.map((text, i) => `${i} ${text}\n`).join('') +
    'n0\nnone\nnone\nvalue ()\n')
})

test('an argument has to be text once the program asks for it', () => {
  for (const wrong of [[0xff], [0x61, 0xe6, 0x97], [0xc0, 0x80], [0xed, 0xa0, 0x80]]) {
    const answer = withArguments(['first', Uint8Array.from(wrong)])
    assert.equal(answer.out, '0 first\n')
    assert.equal(answer.error, 'An argument is not text\n')
    assert.equal(answer.status, 1)
  }
})

test('the arguments have 8 MiB with the copies of those that are asked for', () => {
  const most = withArguments([new Uint8Array(4_194_000).fill(97)])
  assert.equal(most.status, 0)
  for (const size of [4_194_400, 9 << 20]) {
    const answer = withArguments([new Uint8Array(size).fill(97)])
    assert.equal(answer.error, 'Not completed: the text space is full\n')
    assert.equal(answer.status, 3)
  }
})

test('an error of the host for the arguments traps', () => {
  assert.equal(withArguments(['one'], { sizes: 28 }).trapped, true)
  assert.equal(withArguments(['one'], { get: 28 }).trapped, true)
})

// Node.js 22 loses the memory of a module with 1,024 pages or more once it is hot.
test('no command has more than 1,023 pages, and none grows', () => {
  assert.equal(withArguments([]).pages, 1023)
  for (const { module } of Object.values(built))
    assert.deepEqual(WebAssembly.Module.exports(module).map(({ name }) => name).sort(),
      ['_start', 'memory'])
})

// The library asks for whole seconds of 32 bits, so 2 ** 61 is near the end.
test('the time comes from a clock that never goes back', () => {
  for (const time of [0n, 999_999_999n, 1_000_000_000n, 2n ** 53n + 1n, 2n ** 61n + 7n]) {
    const { out } = run('moment', {
      clock_time_get(view, clock, precision, place) {
        assert.equal(clock, 1)
        assert.equal(precision, 0n)
        view.setBigUint64(place, time, true)
        return 0
      },
    })
    assert.equal(out, `${time}\nvalue ()\n`)
  }
  // The program needs neither a heap nor the code of any other part.
  assert.ok(built.moment.size < 512, String(built.moment.size))
})

test('random bytes go behind those of the program, or the host says why not', () => {
  const hash = bytes => bytes.reduce((sum, x) => (Math.imul(sum, 31) + x) >>> 0, 0)
  const kept = [1, 2, 3]
  const good = run('drawn', {
    random_get(view, at, size) {
      for (let i = 0; i < size; i++) {
        const x = i * 7 + size & 255
        view.setUint8(at + i, x)
        kept.push(x)
      }
      return 0
    },
  })
  const line = size => `${size} ${hash(kept.slice(0, size))}\n`
  assert.equal(good.out, line(3) + line(14) + line(5014) + 'value ()\n')
  const bad = run('drawn', { random_get: () => 6 })
  assert.equal(bad.out, 'the system could not do it\n'.repeat(3) + 'value ()\n')
})
