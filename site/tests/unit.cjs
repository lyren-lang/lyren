// Exercise the unit builder with the same library framing as the Playground.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const base = process.env.LYREN_PLAYGROUND ??
  path.resolve(__dirname, '../public/playground')

function join(library, source) {
  const input = Buffer.from(library + '\0' + source)
  const output = []
  let i = 0
  const code = fs.readFileSync(path.join(base, 'wasm/unit.wasm'))
  const unit = new WebAssembly.Instance(new WebAssembly.Module(code), {
    env: {
      read: () => i < input.length ? input[i++] : -1,
      write: byte => output.push(byte)
    }
  })
  unit.exports.main()
  return Buffer.from(output).toString()
}

test('package imports keep the last library module in the joined unit', () => {
  const file = (name, text) => 'lyren/std/next/' + name + '.lyr\n' + text + '\0'
  // Rebuilding each prefix of the list used to fill the record area before
  // the final module was looked up. All the modules fit in one unit.
  const names = Array.from({ length: 112 }, (_, i) => 'item_' + 'a'.repeat(192) + i)
  const parts = names.map((name, i) =>
    file(name, 'let {pub} n' + i + ' := ' + i + '\n'))
  const lines = names.map(name => 'let env.package.' + name + '\n')
  const total = lines.join('') +
    'let env.package.last\n\nlet {pub} value := last.answer\n'
  const source = 'let env.std.total\n\nlet main := | () -> total.value\n'
  const last = 'let {pub} answer := 42\n'
  const library = file('total', total) + parts.join('') + file('last', last)
  const unit = join(library, source)
  for (const name of names) {
    assert.ok(unit.includes('let env.module := env.std.' + name + '\n'))
  }
  assert.ok(unit.includes(last + '\nlet env.module := env.std.last'))
  assert.ok(unit.endsWith(source))
})

test('qualified words retain only the typed declarations used in each module', () => {
  const file = (name, value) => 'lyren/std/next/' + name + '.lyr\n' +
    'let {pub} left : u32 := ' + value + '\n' +
    'let {pub} right : u32 := ' + (value + 1) + '\n\0'
  const source = 'let env.std.a\nlet env.std.b\n\n' +
    'let main := | () -> a.left + b.right\n'
  const unit = join(file('a', 10) + file('b', 20), source)
  assert.match(unit, /left : u32 := 10\n/)
  assert.match(unit, /right : u32 := 21\n/)
  assert.doesNotMatch(unit, /right : u32 := 11|left : u32 := 20/)
  assert.ok(unit.endsWith(source))
})
