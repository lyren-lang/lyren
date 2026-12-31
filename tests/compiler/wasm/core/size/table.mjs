// Print the table of README.md. Needs rustc with the target wasm32-unknown-unknown.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { build, call, cases, rust, size } from './cases.mjs'

const dir = mkdtempSync('.work/core-size-')
const lyr = resolve(process.env.LYREN || readFileSync('.work/boot-path', 'utf8').trim())

const made = (result, path) => {
  if (result.status !== 0) throw new Error(result.stdout + result.stderr)
  const { code, data } = size(path)
  return { path, code, data, all: code + data }
}

const shown = ({ code, data }) => data === 0 ? `${code}` : `${code} + ${data}`

try {
  console.log('| Case | Lyren | Rust `z` | Rust `3` | Lyren to `z` |')
  console.log('| --- | ---: | ---: | ---: | ---: |')
  for (const [name, [, ...calls]] of Object.entries(cases)) {
    const path = `${dir}/${name}`
    const own = made(build(lyr, name, path + '.wasm'), path + '.wasm')
    const [small, fast] = ['z', '3'].map(level =>
      made(rust(name, level, `${path}_${level}.wasm`), `${path}_${level}.wasm`))
    for (const [args] of calls) {
      const answers = [own, small, fast].map(({ path }) => call(path, args))
      if (new Set(answers).size > 1) throw new Error(`${name}: ${answers.join(', ')}`)
    }
    const ratio = (own.all / small.all).toFixed(2)
    console.log(`| \`${name}\` | ${shown(own)} | ${shown(small)} | ${shown(fast)} | ${ratio} |`)
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
