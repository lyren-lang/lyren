// The cases of README.md: the most bytes that the code and the data of each may take, the
// arguments of its calls and what the Rust twin answers to them. A text or bytes go through
// the host buffer.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

export const here = 'tests/compiler/wasm/core/size'

const words = 'The quick brown fox, 7 times.'

export const cases = {
  ascii_same: [430, [['', ''], 1], [[words, words.toUpperCase()], 1], [['ab[', 'AB{'], 0]],
  base64_enc: [2560, [[''], 0], [['a'], 1113], [['any carnal pleas'], 6233],
    [[words.repeat(9)], 89174]],
  bytes_le: [100, [['........', 0x0123456789abcdefn], 'ef2e2e2e2e2e2e010000000000000000'],
    [['.......', -1n], '2e2e2e2e2e2e2e000000000000000000']],
  char_count: [790, [[''], 0], [['aé日🙂'], 4], [['日本語'.repeat(40)], 120]],
  count_byte: [90, [[''], 0], [['a\nb\n\n'], 3]],
  crc32: [1350, [[''], 0], [['123456789'], 0xcbf43926 | 0],
    [[words.repeat(9)], -963462775]],
  gcd: [45, [[48, 36], 12], [[0, 7], 7], [[1071, 462], 21]],
  hash_text: [250, [[''], 0xcbf29ce484222325n - 2n ** 64n], [['a'], -5808556873153909620n],
    [[words], 9087722896422481341n]],
  hex_decode: [2470, [['00ff7F'], 768], [['0g'], 0], [['61'.repeat(100)], 25697]],
  hex_encode: [1470, [[''], 0], [['az'], 1078], [[words.repeat(9)], 133685]],
  join_text: [620, [['key', 0], 1643], [['', 4294967295], 3133], [[words, 12345], 9300]],
  list_map: [510, [[0], 0], [[1], 3], [[100], 15150]],
  parse_f64: [9400, [['1.5'], 1.5], [['-2.5e-3'], -0.0025], [['1e400'], Infinity], [['x'], 0],
    [['9007199254740993'], 9007199254740992], [['4.9e-324'], 5e-324]],
  parse_i64: [520, [['-9223372036854775808'], -(2n ** 63n)], [['12'], 12n], [['1x'], 0n]],
  parse_u32: [220, [['4294967295'], -1], [['4294967296'], 0], [['17'], 17], [[''], 0]],
  power: [140, [[3, 5], 243], [[2, 31], -(2 ** 31)], [[7, 0], 1]],
  show_f64: [4350, [[1.5], 817], [[0.1], 816], [[-3], 557]],
  show_u32: [570, [[0], 304], [[4294967295], 2612]],
  str_find: [1390, [[words, 'fox'], 16], [[words, 'cat'], -1], [['', ''], 0]],
  str_starts: [270, [[words, 'The '], 1], [['Th', 'The'], 0], [['é', 'é'], 1]],
  upper: [1850, [['aé'], 833], [[''], 0], [[words.repeat(9)], 66900]],
  vec_push: [780, [[0], 0], [[1000], 500500]],
}

export const build = (lyr, name, path) => spawnSync(lyr,
  ['build', '--dialect', 'full', '--wasm-core',
    `${here}/${name}.lyr`, '--out', path], { encoding: 'utf8' })

export const rust = (name, level, path) => spawnSync('rustc', [
  '--edition', '2021', '--target', 'wasm32-unknown-unknown', '--crate-type', 'cdylib',
  ...[`opt-level=${level}`, 'panic=abort', 'lto=fat', 'codegen-units=1', 'strip=symbols']
    .flatMap(x => ['-C', x]),
  `${here}/${name}.rs`, '-o', path], { encoding: 'utf8' })

const number = (bytes, at) => {
  let value = 0
  for (let shift = 0; ; shift += 7) {
    const byte = bytes[at++]
    value |= (byte & 127) << shift
    if (byte < 128) return [value >>> 0, at]
  }
}

// How many bytes the code and the data sections have.
export const size = path => {
  const bytes = readFileSync(path)
  const found = { code: 0, data: 0 }
  for (let at = 8; at < bytes.length;) {
    const id = bytes[at]
    const [length, from] = number(bytes, at + 1)
    if (id === 10) found.code = length
    if (id === 11) found.data = length
    at = from + length
  }
  return found
}

// Call `run` and return its answer, or the buffer if it has none. Where Lyren can run out of
// memory, a word in front of the answer says so.
export const call = (path, args) => {
  const module = new WebAssembly.Module(readFileSync(path))
  const { run, memory, host_buffer } = new WebAssembly.Instance(module).exports
  const base = host_buffer ? host_buffer()[0] : memory.grow(1) * 65536
  let at = base
  const given = args.flatMap(arg => {
    if (typeof arg !== 'string') return [arg]
    const text = new TextEncoder().encode(arg)
    const from = at
    new Uint8Array(memory.buffer).set(text, from)
    at += (text.length + 15) & ~15
    return [from, text.length]
  })
  const answer = run(...given)
  if (Array.isArray(answer)) {
    const [failed, value] = answer
    if (failed) throw new Error('no memory')
    return value
  }
  if (answer !== undefined) return answer
  return Buffer.from(memory.buffer, base, at - base).toString('hex')
}
