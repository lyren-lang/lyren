const assert = require('node:assert/strict')
const { test } = require('node:test')
const { example, full, read } = require('./worker/client.cjs')

test('shopping replays the file commands and preserves the list after a refusal', async () => {
  const source = example('full/shopping')
  assert.equal(source, read('shopping.lyr'))
  const command = read('shop.lyr').split('let main :=\n')[1]
  assert.ok(command && source.endsWith(command))
  const show = '1. milk\n1 to buy\n'
  const usage = 'shop [add ITEM | clear]\n'
  const line = 'give one nonempty line\n'
  for (const [args, expected] of [
    [['add', 'tea', 'coffee'], usage + show], [['clear', 'now'], usage + show],
    [['add'], usage + show], [['add', ''], line + show],
    [['add', 'a\nb'], line + show], [['add', 'a\rb'], line + show],
    [['add', 'a\r\nb'], line + show],
    [['add', '青い 茶'], 'done\n1. milk\n2. 青い 茶\n2 to buy\n'],
    [[], show + show], [['clear'], 'done\nnothing to buy\n']
  ]) {
    const words = args.reduceRight((tail, item) =>
      'cons (' + JSON.stringify(item) + ', ' + tail + ')', 'nil')
    const edit = source.replace('cons ("add", cons ("bread", nil))', () => words)
    const result = await full('run', edit)
    assert.ok(result.ok, result.error)
    const cleared = args.length === 1 && args[0] === 'clear'
    const message = cleared ? 'there is no such file' : 'done'
    assert.equal(result.output, 'done\n' + expected + message + '\nnothing to buy\n')
  }
})

test('programs of the full dialect print here what lyr exec --interpret prints', async () => {
  const runs = [...read('transcript.txt').matchAll(/^\$ exec --interpret (\S+)\n([^]*?)^\[0\]$/gm)]
  assert.ok(30 < runs.length)
  for (const [, name, printed] of runs) {
    let source = read(name)
    let reply = await full('run', source)
    if (reply.fixable) {
      assert.equal(reply.diagnostics[0].code, 'N42', name)
      source = (await full('fix', source)).output
      reply = await full('run', source)
    }
    assert.ok(reply.ok, name + ': ' + reply.error)
    assert.equal(reply.output, printed.replace(/value \(\)\n$/, ''), name)
    assert.equal(reply.written, Buffer.byteLength(reply.output))
    assert.equal((await full('format', source)).output, source, name)
  }
})

test('the full dialect names the place and the reason of an error', async () => {
  const place = async (source, action = 'check') => {
    const { ok, diagnostics: [{ code, line, column, start, end }] } = await full(action, source)
    assert.equal(ok, false)
    return [code, line, column, source.slice(start, end)]
  }
  assert.deepEqual((await place(read('forgotten.lyr'))).slice(0, 3), ['N30', 19, 13])
  const print = 'let env.core.io.(println)\n\n'
  const unknown = print + '// 𠮷\nlet main :=\n  | () -> println "𠮷${total}"\n'
  assert.deepEqual(await place(unknown), ['N30', 5, 24, 'total'])
  assert.equal((await place(print + 'let main := (\n'))[0], 'N5')
  const far = 'let env.std.nothing\n\nlet main :=\n  | () -> ()\n'
  const reply = await full('run', far)
  assert.equal(reply.ok, false)
  assert.match(reply.error, /does not have this module/)
})

test('a word of env.core without its import has a repair', async () => {
  const source = '// Two.\nlet main :=\n  | () -> println "${u32 2}"\n'
  for (const action of ['run', 'check']) {
    const { ok, fixable, diagnostics } = await full(action, source)
    assert.deepEqual([ok, fixable], [false, true])
    assert.deepEqual(diagnostics.map(p => [p.line, p.column, p.message]), [
      [3, 11, 'Missing import let env.core.io.(println)'],
      [3, 22, 'Missing import let env.core.num.(u32)']
    ])
  }
  const fixed = await full('fix', source)
  assert.match(fixed.output, /^let env\.core\.\(io\.\(println\), num\.\(u32\)\)$/m)
  assert.equal((await full('run', fixed.output)).output, '2\n')
  assert.equal((await full('fix', fixed.output)).output, fixed.output)
})

test('the full dialect has bounds and no host', async () => {
  assert.match((await full('run', 'a'.repeat(81920))).error, /limit/)
  assert.equal((await full('lint', '')).ok, false)
  const [files] = (await full('run', read('greet.lyr'))).diagnostics
  assert.equal(files.code, 'N35')
})
