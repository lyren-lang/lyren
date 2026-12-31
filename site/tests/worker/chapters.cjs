const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const read = file => fs.readFileSync(path.resolve(__dirname, '../../..', file), 'utf8')
const folder = 'lyren/compiler/examples/next/'

// Keep the imports from the first block. For callbacks, the final main
// replaces the unfinished one. In variants the second program is excerpts.
const chapters = [
  ['callbacks', 'functions', [3, 1, 2]],
  ['arrays', 'arrays', [3, 0, 2, 1]],
  ['failures', 'failures', [2, 3, 1, 0]],
  ['variants', 'sounds', [0, 1, 2, 3, 4, 5]],
  ['variants', 'tune', []],
]

module.exports = ({ test, example, full }) => {
  const program = name => example('full/' + name)
  async function run(source, expected) {
    const reply = await full('run', source)
    assert.ok(reply.ok, reply.error)
    assert.equal(reply.output, expected)
  }

  test('guide chapters assemble into programs with the recorded results', async () => {
    const transcript = read(folder + 'transcript.txt')
    for (const [chapter, name, order] of chapters) {
      const source = program(name)
      assert.equal(source, read(folder + name + '.lyr'))
      const block = transcript.split('$ exec --interpret ' + name + '.lyr\n')[1]
      const expected = block.split('[0]\n')[0].replace(/value \(\)\n$/, '')
      await run(source, expected)
      for (const lang of ['en', 'ja']) {
        const guide = read('site/guide/' + chapter + '.' + lang + '.md')
        const prefix = lang === 'en' ? '' : '/ja'
        assert.ok(guide.includes('](' + prefix + '/playground/?example=full/' + name + ')'))
        if (!order.length) continue
        const pieces = [...guide.matchAll(/^```lyren\n([^]*?)^```/gm)].map(m => m[1])
        // The formatter can put a blank line between core and std.
        const end = pieces[0].search(/^let (?!env\.)/m)
        assert.ok(end > 0)
        const imports = pieces[0].slice(0, end)
        pieces[0] = pieces[0].slice(end)
        await run(imports + order.map(i => pieces[i]).join('\n'), expected)
      }
    }
  })

  test('guide edits exercise fallback, bounds, failure order and coverage', async () => {
    const pipeline = program('functions')
    await run(pipeline.replace('some 4', 'some 0'), 'value 8\n')
    await run(pipeline.replace('n + 1', 'n * 10').replace('n * 10)\n', 'n + 1)\n'), 'value 57\n')
    const months = program('arrays')
    await run(months.replace('in_month 1 with', 'in_month 12 with'), '28\nvalue 0\n')
    await run(program('failures').replace('quarter 12', 'quarter 5').replace('quarter 6', 'quarter 8'),
      '5 is odd\na quarter is 2\n')
    for (const source of [
      months.replace('days[n & 7]', 'days[n]'),
      program('failures').replace('/ fail string, alloc, fail oom', '/ alloc, fail oom'),
      program('tune').replace('let tune := (', 'let tune := (\n  | twice tune')
    ]) {
      const reply = await full('check', source)
      assert.equal(reply.ok, false)
      assert.equal(reply.diagnostics[0].code, 'N30')
    }
  })
}
