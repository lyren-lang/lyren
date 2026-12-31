const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const { ask, example, full, load } = require('./worker/client.cjs')

// Examples and expected output follow lyren/playground/README.md.
const examples = [
  ['uppercase', 'hello, playground\n', 'HELLO, PLAYGROUND\n'],
  ['count', 'one two\nthree\n', '2 3 14\n'],
  ['frames', '5:hello,5:lyren,\n12:cut short,',
    'hello\nlyren\nerror at byte 20: frame past the input\n'],
  ['identifiers', '', 'post 42 by user 7\n'],
  ['postfix', '3 4 + 2 *\n10 2 - 4 /\n7 0 /\n1 +\n2 3\n',
    '14\n2\nerror: division by zero\n' +
    'error: missing operand\nerror: missing operator\n'],
  ['tree', '', 'A'],
  ['example', '', 'A\n'],
  ['clauses', '', 'zero\nsome bytes\n']
]

test('S0 source to B0 to wasm1 and standard output', async () => {
  for (const [name, input, expected] of examples) {
    const reply = await ask('run', example(name), input)
    assert.ok(reply.ok, name + ': ' + reply.error)
    assert.ok(WebAssembly.validate(reply.wasm))
    assert.equal(Buffer.from(reply.b0).toString('ascii', 0, 3), 'LB0')
    assert.equal(reply.output, expected)
    assert.equal(reply.written, Buffer.byteLength(expected))
  }
  assert.equal((await ask('run', example('uppercase'), 'Ωβabc')).output, 'ΩβABC')
})

test('each lesson runs in its own dialect and produces the documented bytes', async () => {
  const { lessonDialect, lessonProgram } = await import('../public/playground/lessons.js')
  for (const name of ['hello', 'functions', 'guards', 'wrappers', 'streams', 'packets']) {
    const source = example(name)
    const fetched = load('examples/' + name + '.in').toString()
    const { source: listing, input } = lessonProgram(name, source, fetched)
    assert.equal(listing, source, name)
    const expected = fs.readFileSync(path.join(__dirname, '../guide/examples', name + '.out'), 'utf8')
    const dialect = lessonDialect(name)
    assert.equal(dialect, 'full', name)
    assert.equal(input, '', name)
    const check = await full('check', source)
    assert.ok(check.ok, name + ': ' + check.error)
    const reply = await ask('run', source, input, dialect)
    assert.ok(reply.ok, name + ': ' + reply.error)
    assert.equal(reply.output, expected, name)
    assert.equal(reply.written, Buffer.byteLength(expected), name)
  }
})

test('lesson edits keep their dialect when opened in the Playground', async () => {
  const { lessonDialect, programFragment } = await import('../public/playground/lessons.js')
  for (const name of ['hello', 'functions']) {
    const edit = name === 'hello' ? example(name).replace('"L"', '"M"')
      : example(name).replace('signal true', 'signal false')
    const link = new URLSearchParams(programFragment(lessonDialect(name), edit, '').slice(1))
    assert.equal(link.get('dialect'), 'full')
    const reply = await ask('run', link.get('code'), '', link.get('dialect'))
    assert.ok(reply.ok, reply.error)
    assert.equal(reply.output, name === 'hello' ? 'M\n' : '--\n')
  }
  const legacy = programFragment(lessonDialect('uppercase'), example('uppercase'), '7')
  const link = new URLSearchParams(legacy.slice(1))
  assert.equal(link.has('dialect'), false)
  assert.equal(link.get('input'), '7')
  const bad = await full('check', example('functions').replace('signal true', 'signal 1'))
  assert.equal(bad.ok, false)
  assert.equal(bad.diagnostics[0].code, 'N30')
})

test('indexed lessons distinguish missing bytes from data', async () => {
  await checkLessons([
    ['guards', '7', 'D\n', [
      ['', '-\n'], ['\n', '?\n'], ['/', '?\n'], ['0', 'D\n'], ['9', 'D\n'], [':', '?\n'],
      ['7A', 'D\n'], ['あ', '?\n'], ['7A', '?\n', ['slice.get 0', 'slice.get 1']],
      ['9', '?\n', ['b < 58', 'b < 57']],
      ['7', '7\n',
        ['mem.(ref)', 'effect.(fail), failure.(oom), mem.(alloc, ref)'],
        ['-> string :=', '-> string / alloc, fail oom :='],
        ['"D"', '"${u8 b - 48}"']]
    ]],
    ['packets', 'AZ', 'Z\n', [
      ['', '?\n'], ['A', '?\n'], ['A\n', 'A\n'], ['ZA', 'Z\n'], ['ZZ', 'Z\n'],
      ['AZ!', 'Z\n'], ['?', '?\n'], ['??', '?\n'], ['é', 'C3\n']
    ]]
  ])
})

test('the packet lesson can distinguish a missing first byte from a short record', async () => {
  const source = example('packets')
    .replace('  | missing\n', '  | missing\n  | empty\n')
    .replace(/none( +)-> missing/, 'none$1-> empty')
    .replace(/(    \| missing +->)/, '    | empty -> println "0"\n$1')
  for (const [input, output] of [['', '0\n'], ['A', '?\n'], ['AA', 'A\n']]) {
    const reply = await full('run', source.replace('"AZ"', JSON.stringify(input)))
    assert.ok(reply.ok, reply.error)
    assert.equal(reply.output, output)
  }
})

test('lesson edits distinguish absent bytes from literal question marks', async () => {
  const guards = example('guards').replace('println (classify (slice.get 0 input))',
    'println "${classify (slice.get 0 input)}${classify (slice.get 1 input)}"')
  for (const [input, marks] of [['7', 'D-'], ['7\n', 'D?'], ['', '--'], ['?7', '?D']]) {
    const reply = await full('run', guards.replace('"7"', JSON.stringify(input)))
    assert.ok(reply.ok, reply.error)
    assert.equal(reply.output, marks + '\n')
  }

  const packets = example('packets')
    .replace('io.(println)', 'io.(print, println)')
    .replace('let data :=', 'print "+";\n      let data :=')
  for (const [input, marks] of [['A', '?'], ['AZ', '+Z'], ['??', '+?'], ['é', '+C3']]) {
    const reply = await full('run', packets.replace('"AZ"', JSON.stringify(input)))
    assert.ok(reply.ok, reply.error)
    assert.equal(reply.output, marks + '\n')
  }
})

test('the two wrappers keep equal numbers distinct', async () => {
  const source = example('wrappers')
  for (const [volume, output] of [[63, 'A-\n'], [64, 'A+\n'], [256, 'A+\n']]) {
    const reply = await full('run', source.replace('volume_of 65', 'volume_of ' + volume))
    assert.ok(reply.ok, reply.error)
    assert.equal(reply.output, output)
  }
  for (const argument of ['loud', '65']) {
    const bad = await full('check', source.replace('play note', 'play ' + argument))
    assert.equal(bad.ok, false)
    assert.equal(bad.diagnostics[0].code, 'N30')
  }
  const invalid = await full('run', source.replace('note_of 65', 'note_of 255'))
  assert.ok(invalid.ok, invalid.error)
  assert.equal(invalid.output, '\ufffd+\n')
  const high = await full('run', source.replace('note_of 65', 'note_of 256'))
  assert.equal(high.ok, false)
  assert.match(high.diagnostics[0].message, /out_of_range/)
})

test('counting lessons distinguish line feeds from changes of byte', async () => {
  await checkLessons([
    ['ex-count', 'red\n\nblue\n', '3\n', [
      ['red\n\nblue', '2\n'], ['', '0\n'], ['\n'.repeat(12), '12\n'], ['a\r\nb\r', '1\n']
    ]],
    ['ex-run', 'aaabbacca\n', '5\n', [
      ['', '0\n'], ['\nignore', '0\n'], ['aaabbbaaa', '3\n'], ['aaaaaaaaa', '1\n'],
      ['aa\nbb', '1\n'], ['éé', '4\n']
    ]]
  ])
})

test('ASCII lessons keep byte boundaries and non-ASCII text', async () => {
  await checkLessons([
    ['ex-letter', 'Az9_B\n', 'UL..U\n', [
      ['@AZ[az{', '.UU.LL.\n'], ['', '\n'], ['\nfoo', '\n'], ['éA\nZ', '..U\n'],
      ['@AZ[az{', '.U..LL.\n', ['b < 91', 'b < 90']]
    ]],
    ['ex-hex', 'Ok\n', '4F6B0A\n', [
      ['', '\n'], ['Ok', '4F6B\n'], ['é', 'C3A9\n'], ['\n\t', '0A09\n'],
      ['Ok\n', '4f6b0a\n', ['hex.upper', 'hex.lower']],
      ['Ok', '4f6b\n', ['hex.upper', 'hex.lower']]
    ]],
    ['ex-rotate', 'xyz! Zoo\n', 'abc! Zrr\n', [
      ['', ''], ['azAZ-9', 'dcAZ-9'], ['éø\nabc', 'éø\ndef'], ['wxyz', 'zabc'],
      ['az', 'vu', ['rotate 3', 'rotate 4294967295']],
      ['abc! Zrr\n', 'xyz! Zoo\n', ['rotate 3', 'rotate 23']]
    ]]
  ])
})

test('byte lessons stop at LF and expose invalid UTF-8 in hex', async () => {
  await checkLessons([
    ['ex-pair', 'ABCDE\n', 'BADCE\n', [
      ['ABCDEF', 'BADCFE\n'], ['BADCE', 'ABCDE\n'], ['', '\n'], ['\nnext', '\n'],
      ['A', 'A\n'], ['AB\nC', 'BA\n'], ['é', 'A9C3\n'],
      ['A😀B', 'F041989F4280\n'],
      ['1234567890123456789', '2143658709214365879\n']
    ]],
    ['ex-buffer', 'straw\n', 'warts\n', [
      ['', '\n'], ['q', 'q\n'], ['abc\ndef', 'cba\n'], ['abcd', 'dcba\n'], ['é', 'A9C3\n'],
      ['0123456789abcdeé', 'C3656463626139383736353433323130\n'],
      ['abcdefghijklmnop', 'ponmlkjihgfedcba\n'], ['abcdefghijklmnopq', 'ponmlkjihgfedcba\n']
    ]]
  ])
})

// The sample lives in the source. Some exercises also change a guard or argument.
async function checkLessons(lessons) {
  const { lessonDialect, programFragment } = await import('../public/playground/lessons.js')
  for (const [name, sample, expected, edits] of lessons) {
    const dialect = lessonDialect(name)
    assert.equal(dialect, 'full')
    assert.equal(load('examples/' + name + '.in').length, 0)
    const source = example(name)
    const literal = JSON.stringify(sample)
    assert.ok(source.includes(literal), name)
    for (const [input, output, ...changes] of [[sample, expected], ...edits]) {
      let code = source.replace(literal, () => JSON.stringify(input))
      for (const edit of changes) {
        assert.ok(code.includes(edit[0]), name)
        code = code.replace(...edit)
      }
      const link = new URLSearchParams(programFragment(dialect, code, '').slice(1))
      assert.equal(link.get('dialect'), 'full')
      assert.equal(link.get('code'), code)
      const reply = await ask('run', link.get('code'), '', link.get('dialect'))
      assert.ok(reply.ok, name + ': ' + reply.error)
      assert.equal(reply.output, output, name + ' ' + JSON.stringify(input))
      assert.equal(reply.written, Buffer.byteLength(output), name)
    }
  }
}

test('the tree lesson visits every branch in the chosen order', async () => {
  const { lessonDialect } = await import('../public/playground/lessons.js')
  const dialect = lessonDialect('ex-tree')
  assert.equal(dialect, 'full')
  const source = example('ex-tree')
  const input = load('examples/ex-tree.in').toString()
  assert.equal(input, '')
  const reversed = source.replace(/walk a;(\s+)walk b/, 'walk b;$1walk a')
  for (const [code, expected] of [[source, 'ABC\n'], [reversed, 'CBA\n']]) {
    const reply = await ask('run', code, input, dialect)
    assert.ok(reply.ok, reply.error)
    assert.equal(reply.output, expected)
    assert.equal(reply.written, 4)
  }
})

test('the Galois lesson counts fixed maps and includes each distinct root once', async () => {
  const { lessonDialect } = await import('../public/playground/lessons.js')
  assert.equal(lessonDialect('ex-galois'), 'full')
  assert.equal(load('examples/ex-galois.in').length, 0)
  const source = example('ex-galois')
  const sample = JSON.stringify('0110\n')
  assert.ok(source.includes(sample))
  async function run(input) {
    const reply = await full('run', source.replace(sample, JSON.stringify(input)))
    assert.ok(reply.ok, reply.error)
    assert.equal(reply.written, Buffer.byteLength(reply.output))
    return reply.output
  }

  // Opposite roots give (T² - 5)² - 24.
  const expected = 'map   image in basis [1,r2,r3,r6]\n' +
    '++    0 1 1 0  fixes input\n-+    0 -1 1 0\n' +
    '+-    0 1 -1 0\n--    0 -1 -1 0\n' +
    'degree 4 / stabilizer size 1\nminimal polynomial, leading first: 1 0 -10 0 1\n'
  for (const input of ['0110\n', '0110', '0110\n1234']) {
    assert.equal(await run(input), expected)
  }
  for (const [input, fixed, polynomial] of [
    // Pair (1 ± √2)(1 ± √3) by the sign of √2. Each pair contributes
    // T² - 2aT - 2a², where a is 1 + √2 or 1 - √2.
    ['1111', ['++'], '1 -4 -16 -8 4'],
    ['0001', ['++', '--'], '1 0 -6'],
    ['0100', ['++', '+-'], '1 0 -2'],
    ['0010', ['++', '-+'], '1 0 -3'],
    ['7000', ['++', '-+', '+-', '--'], '1 -7'],
    ['0000', ['++', '-+', '+-', '--'], '1 0']
  ]) {
    const lines = (await run(input)).split('\n')
    const marks = lines.filter(line => line.endsWith('fixes input'))
    assert.deepEqual(marks.map(line => line.slice(0, 2)), fixed)
    assert.equal(lines[5], 'degree ' + 4 / fixed.length + ' / stabilizer size ' + fixed.length)
    assert.equal(lines[6], 'minimal polynomial, leading first: ' + polynomial)
  }
  for (const input of ['', '011', '01x0', '01100', '0000\r\n']) {
    assert.equal(await run(input), 'Expected four digits followed by LF or EOF.\n')
  }
})

test('each repair lesson fails before the suggested edit and passes after it', async () => {
  const { lessonDialect } = await import('../public/playground/lessons.js')
  const repairs = [
    ['byte', '49 + n', '48 + n'],
    ['call', 'convert extra + extra', 'convert hours + extra'],
    ['guard', 'n < 8', 'n < 9'],
    ['order', '| _ when n < 5 -> 1\n    | 0            -> 0',
              '| 0            -> 0\n    | _ when n < 5 -> 1'],
    ['wrap', '(tickets n) -> 0', '(tickets n) -> n'],
    ['pair', '(w, h) -> h', '(w, h) -> w'],
    ['loop', 'total + 1', 'total + n'],
    ['list', 'x + count rest', '1 + count rest']
  ]
  for (const [part, mistake, fix] of repairs) {
    const name = 'repair-' + part
    const source = example(name)
    const input = load('examples/' + name + '.in').toString()
    const dialect = lessonDialect(name)
    assert.equal(dialect, 'full', name)
    assert.equal(input, '', name)
    const repaired = source.replace(mistake, fix)
    assert.notEqual(repaired, source, name)
    for (const [code, expected] of [[source, 'F'], [repaired, 'P']]) {
      const reply = await ask('run', code, input, dialect)
      assert.ok(reply.ok, name + ': ' + reply.error)
      assert.equal(reply.output, expected, name)
      assert.equal(reply.written, 1, name)
    }
  }
})

test('the kernel lesson retries waits, rotates at the quantum and stops at 36 ticks', async () => {
  const { lessonDialect } = await import('../public/playground/lessons.js')
  assert.equal(lessonDialect('ex-os'), 'full')
  assert.equal(load('examples/ex-os.in').length, 0)
  const source = example('ex-os')
  const sample = '4\n?+!?+!\n?*!?*!\n7!+!??\n'
  const literal = JSON.stringify(sample)
  assert.ok(source.includes(literal))
  async function run(input) {
    const reply = await full('run', source.replace(literal, JSON.stringify(input)))
    assert.ok(reply.ok, reply.error)
    assert.equal(reply.written, Buffer.byteLength(reply.output))
    return reply.output
  }

  const trace = fs.readFileSync(path.join(__dirname, '../guide/examples/ex-os.out'), 'utf8')
  assert.equal(await run(sample), trace)
  assert.equal(await run(sample.trimEnd().replaceAll('\n', '\r\n')), trace)
  const short = await run('1' + sample.slice(1))
  assert.match(short, /5 A@0 \? r=7\n/)
  assert.match(short, /8 C@3 ! 8 -> A\n/)
  assert.ok(short.endsWith('25 C@6 halt\n' + trace.slice(trace.indexOf('complete'))))
  assert.equal(await run('4\n?\n?\n?\n'),
    '1 A@0 ? wait empty\n2 B@0 ? wait empty\n3 C@0 ? wait empty\ndeadlock\n' +
    'A pc=0 r=0 receiving\nB pc=0 r=0 receiving\nC pc=0 r=0 receiving\n')
  assert.match(await run('4\n1^\n?\n?\n'), /36 A@1 \^ pc=0\ntick limit\nA pc=0 r=1 ready\n/)
  assert.match(await run('9\n!!\n!!\n!!\n'), /6 C@1 ! wait full\ndeadlock\nA pc=1 r=0 sending\n/)
  assert.match(await run('9\n-+^\n9*****\n0^'), /1 A@0 - r=255\n2 A@1 \+ r=0\n3 A@2 \^ pc=3\n/)
  assert.match(await run('1\n0!\n?\n?\n'), /B@0 \? r=0\n/)

  // Three programs with eleven loads and a halt each take exactly 36 ticks.
  const boundary = '1\n' + '00000000000\n'.repeat(3)
  assert.match(await run(boundary), /36 C@11 halt\ncomplete\n/)
  assert.match(await run(boundary.trimEnd() + '0'), /36 C@11 0 r=0\ntick limit\n/)
  assert.match(await run('9\n' + '+'.repeat(16) + '\n1\n2'), /A@16 halt\ncomplete\n/)
  for (const bad of ['0' + sample.slice(1), '1\n\n?\n?', '2\n?\n?', '1\n!\n@\n!',
    '2\n?\n+\n?\r', '9\n!\n?\n' + '1'.repeat(17)]) {
    assert.equal(await run(bad), 'Need quantum 1-9 and 3 lines of 1-16 ops: 0-9 + * - ^ ! ?\n')
  }
})

test('fragments and compilation do not execute the program', async () => {
  const fragment = 'let next :=\n  | (x : u32) -> x + 1\n'
  for (const action of ['check', 'compile']) {
    const reply = await ask(action, fragment)
    assert.ok(reply.ok && reply.fragment)
    assert.equal(reply.wasm, undefined)
  }
  const reject = await ask('run', fragment)
  assert.equal(reject.ok, false)
  assert.equal(reject.diagnostics[0].code, 'E22')
  const result = await ask('compile', example('example'))
  assert.equal(result.output, '')
  assert.ok(result.wasm)
})

test('unknown name and invalid source point at the original UTF-16 text', async () => {
  const source = example('unknown')
  const reply = await ask('run', source)
  assert.equal(reply.ok, false)
  const { code, line, column, start, end } = reply.diagnostics[0]
  assert.deepEqual([code, line, column], ['E19', 10, 17])
  assert.equal(source.slice(start, end), 'total')
  const bad = 'let n := 10\r\n// 𠮷\n'
  const result = await ask('check', bad)
  const where = result.diagnostics[0]
  assert.equal(where.code, 'E2')
  assert.equal(bad.slice(where.start, where.end), '𠮷')
})

test('the formatter stabilizes and the linter reports a missing blank', async () => {
  const once = await ask('format', example('uppercase'))
  assert.ok(once.ok && once.output.length > 0)
  assert.equal(once.output, (await ask('format', once.output)).output)
  const lint = await ask('lint', 'let x := 2\nlet y := 3\n')
  assert.ok(lint.ok)
  assert.equal(lint.diagnostics[0].code, 'L4')
})

test('the compiler lesson checks structure before running proposed code', async () => {
  const { lessonDialect } = await import('../public/playground/lessons.js')
  assert.equal(lessonDialect('ex-compiler'), 'full')
  assert.equal(load('examples/ex-compiler.in').length, 0)
  const source = example('ex-compiler')
  const sample = source.match(/let input := """[^]*?"""/)[0]
  async function check(input, output) {
    const code = input === undefined ? source :
      source.replace(sample, () => 'let input := ' + JSON.stringify(input))
    const reply = await full('run', code)
    assert.ok(reply.ok, reply.error)
    assert.equal(reply.output, output)
    assert.equal(reply.written, Buffer.byteLength(output))
  }
  const file = path.join(__dirname, '../guide/examples/ex-compiler.out')
  await check(undefined, fs.readFileSync(file, 'utf8'))
  await require('./worker/compiler.cjs')(check)
})

test('worker bounds source, input and output', async () => {
  assert.equal((await ask('run', 'a'.repeat(81920))).ok, false)
  assert.equal((await ask('run', example('count'), 'é'.repeat(32769))).ok, false)
  const endless = [
    'let main :=', '  | (_ : u32) : u32 -> (',
    '    let _ := write 65;', '    main 0', '  )', ''
  ].join('\n')
  const stopped = await ask('run', endless)
  assert.equal(stopped.ok, false)
  assert.equal(stopped.written, 65536)
  assert.match(stopped.error, /limit/)
})

function invoke(name, input) {
  const module = new WebAssembly.Module(load('wasm/' + name + '.wasm'))
  const bytes = []
  let at = 0
  const read = () => at < input.length ? input[at++] : -1
  const write = byte => bytes.push(byte)
  const { exports } = new WebAssembly.Instance(module, { env: { read, write } })
  ;(exports.main || exports.run)()
  return Buffer.from(bytes)
}

function fullStep(code, result = '', failed = false, size = Buffer.byteLength(result)) {
  const header = Buffer.alloc(10)
  header[0] = code
  header[1] = Number(failed)
  header.writeUInt32LE(size, 2)
  header.writeUInt32LE(17, 6)
  return JSON.parse(invoke('full_actions', Buffer.concat([header, Buffer.from(result)])))
}

test('full actions preserve run and check through comptime evaluation', () => {
  const run = 32, comptime = 16
  const grouped = 3, checked = 4, settled = 5, staged = 8, ran = 9
  for (const aim of [0, run]) {
    assert.equal(fullStep(aim + grouped, 'accepted\n').next, aim + checked)
    const check = fullStep(aim + grouped, 'accepted comptime\n')
    assert.equal(check.next, aim + comptime + checked)
    assert.equal(fullStep(check.next).next, aim + comptime + settled)
    const stage = fullStep(aim + comptime + settled)
    assert.equal(stage.next, aim + comptime + staged)
    assert.equal(stage.keep, 17)
    assert.deepEqual(stage.head, [83]) // S
    const after = fullStep(stage.next, 'accepted\n')
    if (aim === run) {
      assert.equal(after.next, run + comptime + ran)
      assert.deepEqual(after.head, [80]) // P
    } else {
      assert.equal(after.reply.ok, true)
    }
  }
  assert.throws(() => fullStep(14), WebAssembly.RuntimeError)
  assert.throws(() => fullStep(run + 15), WebAssembly.RuntimeError)
})

test('full actions distinguish source limits, verdicts and failed tools', () => {
  assert.equal(fullStep(0, 'run', false, 81919).next, 33)
  assert.equal(fullStep(0, 'run', false, 81920).fail, 'Source limit is 81,919 bytes')
  assert.equal(fullStep(0, 'run\0').fail, 'Unknown action')
  assert.equal(fullStep(0, 'fix').next, 65)
  assert.deepEqual(fullStep(0, 'format').input, ['source'])
  assert.deepEqual(fullStep(13).input, ['fixed'])

  // Grouping can add fields. The staging success line must match in full.
  assert.equal(fullStep(3, 'accepted value comptime\n').next, 20)
  assert.equal(fullStep(3, 'accepted comptime').next, 4)
  assert.equal(fullStep(8, 'accepted\nextra').tool, 'next_observe')
  assert.equal(fullStep(5, '', true).next, 6)
  assert.deepEqual(fullStep(6, 'bad', true).head, [118, 0])
  assert.equal(fullStep(6, 'x'.repeat(256)).head[1], 255)
  assert.equal(fullStep(2, 'x'.repeat(33), true).head[1], 32)
  assert.equal(fullStep(9, '', true).fail, 'The evaluator stopped without a result.')
})

test('full actions decode observer bytes before hiding one final unit result', () => {
  const observed = report => fullStep(11, report).reply
  const output = observed('a\0\0b\0dé\nvalue ()\n\0')
  assert.equal(output.output, 'a\0bé\n')
  assert.equal(output.written, 6)
  assert.equal(output.ok, true)
  assert.equal(observed('value ()\nvalue ()\n\0').output, 'value ()\n')
  assert.equal(observed('value ()\0').output, 'value ()')
  assert.equal(observed('\0').written, 0)
  const stopped = observed('before\0d42\n\0exit 19\n')
  assert.equal(stopped.output, 'before42\n')
  assert.equal(stopped.error, 'The program ended with status 19')
  assert.equal(stopped.ok, false)
  assert.throws(() => observed('no separator'), WebAssembly.RuntimeError)
})

test('import edits skip commented delimiters and keep the line ending', () => {
  for (const eol of ['\n', '\r', '\r\n']) {
    const before = ['let env.core.(', '  bool.(bool), // ), (', '  text.(str),',
      ')', '', 'let x : u32 := 42', '']
    const source = Buffer.from(before.join(eol))
    const row = Buffer.from('env.core.num.(u32)@' + source.indexOf('u32') + '@0\n')
    const header = Buffer.alloc(8)
    header.writeUInt32LE(row.length, 4)
    const repair = () => invoke('imports', Buffer.concat([header, row, source]))
    const after = [...before]
    after.splice(2, 0, '  num.(u32),')
    assert.equal(repair().toString(), after.join(eol))

    // A use belonging to a library must leave the edited source alone.
    header.writeUInt32LE(source.length, 0)
    assert.deepEqual(repair(), source)
  }
})

test('import edits merge new names once and keep aliases in numeric order', () => {
  const tail = '\n\nlet x : u16 := 42\n'
  const line = names => 'let env.core.num.(' + names + ')' + tail
  for (const [before, names, after] of [
    ['u8, u32, u64', 'u16, u32', 'u8, u16, u32, u64'],
    ['u8, a := u16, u32', 'u16, u32, u64', 'u8, a := u16, u16, u32, u64'],
    ['i8, u8, u16, u64', 'i8, i16, u16, u32', 'i8, i16, u8, u16, u32, u64'],
    ['u8, // keep\n  u32', 'u16, u64', 'u16, u64, u8, // keep\n  u32']
  ]) {
    const source = line(before)
    const row = 'env.core.num.(' + names + ')@' + source.lastIndexOf('u16') + '@0\n'
    const header = Buffer.alloc(8)
    header.writeUInt32LE(Buffer.byteLength(row), 4)
    const input = Buffer.concat([header, Buffer.from(row + source)])
    assert.equal(invoke('imports', input).toString(), line(after))
  }
})

test('full diagnostics map byte offsets to UTF-16 across CRLF and astral text', () => {
  const source = 'é\r\n𠮷foo_2\n'
  const library = 17
  // The compiler reports offsets in the joined unit, including the library.
  const offsets = [0, library + 4, library + 8, library + Buffer.byteLength(source)]
  const rows = Buffer.from(offsets.map(n => 'N30@' + n + ' test\n').join(''))
  const header = Buffer.alloc(10)
  header[0] = 10 // placed
  header.writeUInt32LE(rows.length, 2)
  header.writeUInt32LE(library, 6)
  const frame = Buffer.concat([header, rows, Buffer.from(source)])
  const { reply } = JSON.parse(invoke('full_actions', frame))
  assert.deepEqual(reply.diagnostics.map(({ line, column, start, end }) =>
    [line, column, start, end, source.slice(start, end)]
  ), [
    [1, 1, 0, 1, 'é'],
    [2, 1, 3, 5, '𠮷'],
    [2, 3, 5, 10, 'foo_2'],
    [3, 1, 11, 11, '']
  ])
})

test('full diagnostics restart on earlier offsets and keep hints on their row', () => {
  const source = 'é\r\n𠮷foo_2\n'
  // The library in fullStep takes 17 bytes. Return to the astral character
  // after the name, then move to the library and finally past the source.
  const rows = 'N1@25 name\nN2@21 here\twhy\nN3@21 again\nN4@0 early\nN5@99 late\n'
  const { reply } = fullStep(10, rows + source, false, rows.length)
  assert.equal(reply.error, 'name')
  assert.deepEqual(reply.diagnostics.map(({ start, end, message }) =>
    [start, end, message]
  ), [
    [5, 10, 'name'],
    [3, 5, 'here. why'],
    [3, 5, 'again'],
    [0, 1, 'early'],
    [11, 11, 'late']
  ])
  const imports = 'env.a@0@0\nenv.b@25@0\nenv.c@21@0\n'
  const fixed = fullStep(7, imports + source, false, imports.length).reply
  assert.equal(fixed.fixable, true)
  assert.deepEqual(fixed.diagnostics.map(({ code, start, end }) =>
    [code, start, end]
  ), [['N42', 5, 10], ['N42', 3, 5]])
})

function listing(mode, address, bytes) {
  const header = Buffer.alloc(5)
  header[0] = mode
  header.writeUInt32LE(address, 1)
  return invoke('listing', Buffer.concat([header, bytes])).toString()
}

// GNU Intel syntax spells out memory widths, zero displacements and
// implicit movsb operands. Keep all explicit addresses and registers.
function operands(text) {
  return text.toLowerCase()
    .replace(/(?:byte|dword|word) ptr /g, '')
    .replace(/ds:(0x[\da-f]+)/g, '[$1]')
    .replace(/0x[\da-f]+/g, value => String(Number(value)))
    .replace(/\+0\]/g, ']')
    .replace(/\s/g, '')
}

test('B0 and x86-64 listings use the generated instruction boundaries', async t => {
  const compare = process.platform === 'linux' && fs.existsSync('/usr/bin/objdump')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lyren-listing-'))
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  if (!compare) t.diagnostic('GNU objdump unavailable. Skipping address comparison.')
  for (const [name] of examples) {
    const { b0 } = await ask('compile', example(name))
    const count = (b0.length - 4) / 5
    const lines = listing(0, 0, b0.slice(4, 8004)).trim().split('\n')
    assert.equal(lines.length, Math.min(count, 1600))
    lines.forEach((line, i) => assert.ok(line.startsWith(i + '    ')))
    const elf = invoke('native', b0)
    assert.equal(elf.toString('ascii', 0, 4), '\x7fELF')
    assert.equal(elf.length, 323 + count * 64)
    const code = elf.subarray(256)
    const baseAddress = 0x400100
    let native = ''
    for (let at = 0; at < code.length; at += 8192) {
      native += listing(1, baseAddress + at, code.subarray(at, at + 8192))
    }
    assert.doesNotMatch(native, /\.byte/)
    assert.match(native, /^00400100  mov/)
    if (!compare) continue
    const file = path.join(tmp, 'text.bin')
    fs.writeFileSync(file, code)
    const reference = execFileSync('/usr/bin/objdump', [
      '-D', '-z', '-b', 'binary', '-m', 'i386:x86-64', '-M', 'intel',
      '--adjust-vma=0x400100', '--no-show-raw-insn', file
    ], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
    // The site hides the backend's single-byte NOP padding.
    const pattern = /^\s*([0-9a-f]+):\s+(\w+)(.*)$/gm
    const instructions = Array.from(reference.matchAll(pattern))
      .filter(([, , op]) => op !== 'nop')
    const actual = native.trim().split('\n')
    assert.equal(actual.length, instructions.length, name)
    instructions.forEach(([, address, op, args], i) => {
      const [pc, mnemonic, ...rest] = actual[i].split(/\s+/)
      assert.equal(parseInt(pc, 16), parseInt(address, 16), name + ': ' + actual[i])
      const expected = ({ movabs: 'mov', movs: 'movsb' })[op] || op
      assert.equal(mnemonic, expected, name + ': ' + actual[i])
      if (mnemonic !== 'movsb') {
        assert.equal(operands(rest.join(' ')), operands(args), name + ': ' + actual[i])
      }
    })
  }
})
