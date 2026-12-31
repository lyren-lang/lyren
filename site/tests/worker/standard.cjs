const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

module.exports = function standardPrograms({ test, example, read, full }) {
  const program = name => example('full/' + name)

  test('standard chapters link to the same full programs in both languages', async () => {
    const { standard } = await import('../../public/playground/standard.js')
    const seen = new Set()
    for (const [chapter, { title, programs }] of Object.entries(standard)) {
      assert.equal(title.length, 2)
      for (const [name, labels] of Object.entries(programs)) {
        assert.ok(!seen.has(name), name)
        seen.add(name)
        assert.equal(labels.length, 2)
        const source = program(name)
        assert.equal(source, read(name + '.lyr'), name)
        for (const [i, lang] of ['en', 'ja'].entries()) {
          const file = path.join(__dirname, '../../guide', chapter + '.' + lang + '.md')
          const guide = fs.readFileSync(file, 'utf8')
          const root = lang === 'ja' ? '/ja' : ''
          assert.ok(title[i] && labels[i])
          assert.ok(guide.includes('](' + root + '/playground/?example=full/' + name + ')'), file)
          if (name !== 'forgotten') assert.ok(guide.includes(source), name + ' in ' + file)
        }
      }
    }
    assert.equal(seen.size, 38)
  })

  async function output(source, expected) {
    const reply = await full('run', source)
    assert.ok(reply.ok, reply.error)
    assert.equal(reply.output, expected)
    assert.equal(reply.written, Buffer.byteLength(expected))
  }

  async function refused(source, expected) {
    const reply = await full('check', source)
    assert.equal(reply.ok, false)
    const { code, line, column, start, end } = reply.diagnostics[0]
    assert.deepEqual([code, line, column, source.slice(start, end)], ['N30', ...expected])
  }

  test('standard chapters select the same two words as the stable sort', async () => {
    const sample = 'the tea and the cake and the tea'
    for (const name of ['common', 'leaders']) {
      const source = program(name)
      assert.ok(source.includes(sample))
      for (const [text, expected] of [
        ['', ''],
        ['tea tea', 'tea: 2\n'],
        [sample, 'the: 3\ntea: 2\n'],
        ['a a a b c c d', 'a: 3\nc: 2\n'],
        ['a b b c c c', 'c: 3\nb: 2\n'],
        ['a a b c', 'a: 2\nc: 1\n'],
        ['b a c', 'c: 1\nb: 1\n'],
        ['c b a', 'c: 1\nb: 1\n'],
        ['tea 茶\\ncafé 茶\\tcoffee', '茶: 2\ntea: 1\n']
      ]) {
        await output(source.replace(sample, text), expected)
      }
    }
  })

  test('standard chapters repair a missing branch and a second use of a list', async () => {
    const clock = program('clock')
    const missing = program('forgotten')
    assert.equal(missing, clock.replace(/^    \| err what .*\n/m, ''))
    await refused(missing, [19, 13, 'match'])
    await output(clock, '7:30 is minute 450 of the day\n7 is minute 420 of the day\n' +
      '7:3o has no digit at offset 1\n7:90 is too large\n')

    const twice = program('twice')
    const answer = '480 euros for 5 days\n'
    await refused(twice, [9, 45, 'pays'])
    const before = twice.replace('list.size pays', 'days')
      .replace('let total', 'let days := list.size pays\n    let total')
    await output(before, answer)
    const borrowed = twice.replace('list.fold', 'list.look')
    await refused(borrowed, [8, 28, 'add'])
    await output(borrowed.replace('add : u32 -> u32', 'add : u32 -> ref u32'), answer)
  })

  test('standard chapters preserve test output and distinguish a failed suite', async () => {
    const transcript = read('transcript.txt')
    for (const name of ['plural', 'refuse', 'midpoint', 'boxes']) {
      const section = transcript.split('$ test ' + name + '.lyr\n')[1].split('\n$ ')[0]
      const failed = name === 'boxes'
      const suffix = failed ? 'lyr: Test failed.\n[1]' : '[0]'
      assert.ok(section.endsWith(suffix))
      const reply = await full('run', program(name))
      assert.equal(reply.ok, !failed)
      assert.equal(reply.output, section.slice(0, -suffix.length))
      assert.equal(reply.written, Buffer.byteLength(reply.output))
      if (failed) assert.match(reply.error, /status 1$/)
    }

    const fixed = program('boxes')
      .replace('let env.std.testing', 'let env.std.text\nlet env.std.testing')
      .replace('  | n word ->', '  | n word when text.ends "x" word -> "${n} ${word}es"\n  | n word ->')
    await output(fixed, 'ok leaves one thing alone\nok adds an s to several things\n' +
      'ok knows words that end in x\n3 passed\n')
    const broken = program('midpoint').replace('a + div (b - a) 2', 'div (a + b) 2')
    const overflow = await full('run', broken)
    assert.equal(overflow.ok, false)
    assert.match(overflow.error, /status 1$/)
    assert.match(overflow.output, /expected 9223372036854775808, found 0\n/)
    assert.match(overflow.output, /1 passed, 2 failed\n$/)
    await output(program('gaps'), 'ok adds an s to several things\n1 passed\n')
  })

  test('standard chapters run edited examples from the staged files', async () => {
    await output(program('menu').replace('Tea & cake', 'A < B'),
      '<h1>Menu</h1>\n<ul>\n  <li>A &lt; B, 900 yen</li>\n' +
      '  <li>&lt;Soup&gt;, 700 yen</li>\n</ul>\n')
    await output(program('prices').replace('asked "juice"', 'asked "cake"'),
      'tea costs 3 euros\ncake costs 5 euros\n')
    await output(program('total').replace('Leo: twelve', 'Leo: 12'), '28 hours\n12 hours\n')
    await output(program('due').replace('2026-01', '2028-01'),
      'pay until 2028-02-29\nthere is no 2026-02-30\n')
    await output(program('codes').replace('TE2045', 'AB123'),
      'TE204 is an order number\ntea is no order number\nAB123 is an order number\n')
  })
}
